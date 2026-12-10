/**
 * Append-only double-entry ledger (SPEC §6.8 PAY-009).
 * Journal entries must balance per currency; corrections are reversal entries,
 * never destructive edits. A mutable `balance` field is never the source of truth.
 */
import {
  addMoney,
  money,
  subtractMoney,
  type CurrencyCode,
  type Money,
} from './money.js';

export type JournalSide = 'debit' | 'credit';

export interface JournalLineInput {
  readonly account: string;
  readonly side: JournalSide;
  readonly amount: Money;
}

export interface JournalLine extends JournalLineInput {
  readonly debit: Money;
  readonly credit: Money;
}

export interface JournalEntry {
  readonly id: string;
  readonly entryDate: Date;
  readonly memo: string;
  readonly sourceType: string;
  readonly sourceId: string;
  /** Set on the consuming side: the posted entry's effect is negated by reversal. */
  readonly reversalOfEntryId?: string;
  readonly lines: readonly JournalLine[];
  readonly createdAt: Date;
}

let sequence = 0;
function nextId(prefix: string): string {
  sequence += 1;
  return `${prefix}_${Date.now().toString(36)}_${sequence.toString(36)}`;
}

const ZERO_BY_CURRENCY = new Map<CurrencyCode, Money>();
function zero(currency: CurrencyCode): Money {
  let value = ZERO_BY_CURRENCY.get(currency);
  if (!value) {
    value = money(0n, currency);
    ZERO_BY_CURRENCY.set(currency, value);
  }
  return value;
}

/**
 * Build an immutable, balanced journal entry. Throws if debits ≠ credits
 * for any currency, if amounts are non-positive, or if there are < 2 lines.
 */
export function postJournalEntry(input: {
  entryDate?: Date;
  memo: string;
  sourceType: string;
  sourceId: string;
  lines: readonly JournalLineInput[];
}): JournalEntry {
  if (input.lines.length < 2) {
    throw new Error('A journal entry needs at least two lines');
  }
  const lines: JournalLine[] = input.lines.map((line) => {
    if (line.amount.minor <= 0n) {
      throw new Error(`Journal line amounts must be positive (account ${line.account})`);
    }
    return {
      ...line,
      debit: line.side === 'debit' ? line.amount : zero(line.amount.currency),
      credit: line.side === 'credit' ? line.amount : zero(line.amount.currency),
    };
  });

  const totals = new Map<CurrencyCode, { debit: Money; credit: Money }>();
  for (const line of lines) {
    const currency = line.amount.currency;
    const current = totals.get(currency) ?? { debit: zero(currency), credit: zero(currency) };
    totals.set(currency, {
      debit: addMoney(current.debit, line.debit),
      credit: addMoney(current.credit, line.credit),
    });
  }
  for (const [currency, total] of totals) {
    if (total.debit.minor !== total.credit.minor) {
      throw new Error(
        `Journal entry does not balance for ${currency}: debits ${total.debit.minor} != credits ${total.credit.minor}`,
      );
    }
  }

  return Object.freeze({
    id: nextId('je'),
    entryDate: input.entryDate ?? new Date(),
    memo: input.memo,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    lines: Object.freeze(lines),
    createdAt: new Date(),
  });
}

/**
 * Create the exact mirror of a posted entry (PAY-009 corrections).
 * The reversal is a NEW entry referencing the original; history is never edited.
 */
export function reverseJournalEntry(original: JournalEntry, memo = 'Reversal'): JournalEntry {
  const flipped = original.lines.map((line) => ({
    account: line.account,
    side: (line.side === 'debit' ? 'credit' : 'debit') as JournalSide,
    amount: line.amount,
  }));
  const reversal = postJournalEntry({
    memo,
    sourceType: original.sourceType,
    sourceId: original.sourceId,
    lines: flipped,
  });
  return Object.freeze({ ...reversal, reversalOfEntryId: original.id });
}

/** Net balance of an account across entries (debits positive, credits negative). */
export function accountBalance(entries: readonly JournalEntry[], account: string): Money {
  let currency: CurrencyCode | undefined;
  let balance: Money | undefined;
  for (const entry of entries) {
    for (const line of entry.lines) {
      if (line.account !== account) continue;
      currency ??= line.amount.currency;
      if (line.amount.currency !== currency) {
        throw new Error(`Account ${account} used with multiple currencies`);
      }
      const signed = line.side === 'debit' ? line.amount : money(-line.amount.minor, currency);
      balance = balance === undefined ? signed : addMoney(balance, signed);
    }
  }
  if (balance === undefined || currency === undefined) {
    throw new Error(`No journal lines for account ${account}`);
  }
  return balance;
}

/** Net balance expressed as credits-minus-debits (for revenue/liability accounts). */
export function creditBalance(entries: readonly JournalEntry[], account: string): Money {
  return subtractMoney(money(0n, accountBalance(entries, account).currency), accountBalance(entries, account));
}
