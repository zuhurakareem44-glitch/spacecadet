import { describe, expect, it } from 'vitest';
import { accountBalance, creditBalance, postJournalEntry, reverseJournalEntry } from './ledger.js';
import { money } from './money.js';

describe('double-entry ledger (SPEC PAY-009)', () => {
  it('posts a balanced booking-payment entry', () => {
    const entry = postJournalEntry({
      memo: 'Booking payment captured',
      sourceType: 'payment_intent',
      sourceId: 'pi_1',
      lines: [
        { account: 'provider_clearing_tzs', side: 'debit', amount: money(100000n, 'TZS') },
        { account: 'booking_revenue_tzs', side: 'credit', amount: money(95000n, 'TZS') },
        { account: 'seller_payable_tzs', side: 'credit', amount: money(5000n, 'TZS') },
      ],
    });
    expect(entry.lines).toHaveLength(3);
    expect(accountBalance([entry], 'provider_clearing_tzs').minor).toBe(100000n);
    expect(creditBalance([entry], 'booking_revenue_tzs').minor).toBe(95000n);
  });

  it('rejects unbalanced entries', () => {
    expect(() =>
      postJournalEntry({
        memo: 'bad',
        sourceType: 'test',
        sourceId: 'x',
        lines: [
          { account: 'a', side: 'debit', amount: money(100n, 'TZS') },
          { account: 'b', side: 'credit', amount: money(99n, 'TZS') },
        ],
      }),
    ).toThrow(/does not balance/);
  });

  it('balances per currency, not across currencies', () => {
    expect(() =>
      postJournalEntry({
        memo: 'mixed',
        sourceType: 'test',
        sourceId: 'x',
        lines: [
          { account: 'a', side: 'debit', amount: money(100n, 'TZS') },
          { account: 'b', side: 'credit', amount: money(100n, 'USD') },
        ],
      }),
    ).toThrow(/does not balance for TZS/);
  });

  it('rejects non-positive line amounts and single-line entries', () => {
    expect(() =>
      postJournalEntry({
        memo: 'x',
        sourceType: 't',
        sourceId: 'x',
        lines: [{ account: 'a', side: 'debit', amount: money(0n, 'TZS') }],
      }),
    ).toThrow();
  });

  it('reversals mirror the original without editing history (case: correction)', () => {
    const original = postJournalEntry({
      memo: 'capture',
      sourceType: 'payment_intent',
      sourceId: 'pi_2',
      lines: [
        { account: 'clearing', side: 'debit', amount: money(5000n, 'KES') },
        { account: 'rev', side: 'credit', amount: money(5000n, 'KES') },
      ],
    });
    const reversal = reverseJournalEntry(original, 'duplicate capture correction');
    expect(reversal.reversalOfEntryId).toBe(original.id);
    expect(accountBalance([original, reversal], 'clearing').minor).toBe(0n);
    // Original entry object is untouched.
    expect(original.lines[0]?.side).toBe('debit');
  });
});
