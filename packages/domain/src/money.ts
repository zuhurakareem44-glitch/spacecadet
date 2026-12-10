/**
 * Money (SPEC §6.8 PAY-010, §10.3): integer minor units + ISO currency/exponent.
 * Binary floating point is NEVER used for money. All arithmetic is bigint.
 */

export type CurrencyCode = 'TZS' | 'KES' | 'UGX' | 'RWF' | 'USD' | 'EUR' | 'GBP';

/** ISO 4217 minor-unit exponents for every currency SpaceCadet may price in. */
export const CURRENCY_EXPONENTS: Readonly<Record<CurrencyCode, number>> = {
  TZS: 2,
  KES: 2,
  UGX: 0,
  RWF: 0,
  USD: 2,
  EUR: 2,
  GBP: 2,
};

export function currencyExponent(code: CurrencyCode): number {
  const exponent = CURRENCY_EXPONENTS[code];
  if (exponent === undefined) throw new Error(`Unsupported currency: ${code}`);
  return exponent;
}

export interface Money {
  /** Amount in minor units (e.g. cents for USD, itself for UGX). */
  readonly minor: bigint;
  readonly currency: CurrencyCode;
}

export function money(minor: bigint | number, currency: CurrencyCode): Money {
  const value = typeof minor === 'bigint' ? minor : BigInt(Math.trunc(minor));
  return Object.freeze({ minor: value, currency });
}

/** Parse a decimal string like "150000.50" into minor units, exactly (no float). */
export function parseDecimalToMoney(text: string, currency: CurrencyCode): Money {
  const exponent = currencyExponent(currency);
  const trimmed = text.trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) throw new Error(`Invalid decimal amount: ${JSON.stringify(text)}`);
  const [, sign, whole, fraction = ''] = match;
  if (fraction.length > exponent) {
    throw new Error(
      `Amount ${text} has more precision than ${currency} allows (exponent ${exponent})`,
    );
  }
  const padded = fraction.padEnd(exponent, '0') || '0'.repeat(exponent);
  const digits = `${whole}${padded}`.replace(/^0+(?=\d)/, '');
  const value = BigInt(digits === '' ? '0' : digits);
  return money(sign === '-' ? -value : value, currency);
}

/** Format minor units back to a decimal string ("150000.50", "5000" for UGX). */
export function formatMoney(value: Money): string {
  const exponent = currencyExponent(value.currency);
  const negative = value.minor < 0n;
  const digits = (negative ? -value.minor : value.minor).toString().padStart(exponent + 1, '0');
  const whole = exponent === 0 ? digits : digits.slice(0, -exponent);
  const fraction = exponent === 0 ? '' : `.${digits.slice(-exponent)}`;
  return `${negative ? '-' : ''}${whole}${fraction}`;
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.minor + b.minor, a.currency);
}

export function subtractMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.minor - b.minor, a.currency);
}

export function negateMoney(a: Money): Money {
  return money(-a.minor, a.currency);
}

export function isZeroMoney(a: Money): boolean {
  return a.minor === 0n;
}

export function isNegativeMoney(a: Money): boolean {
  return a.minor < 0n;
}

/**
 * Percentage of an amount, rounded half-up to the nearest minor unit.
 * basisPoints: 1% = 100. E.g. 250 bps = 2.5%.
 */
export function percentOf(amount: Money, basisPoints: number): Money {
  if (!Number.isInteger(basisPoints) || basisPoints < 0) {
    throw new Error('basisPoints must be a non-negative integer');
  }
  const product = amount.minor * BigInt(basisPoints);
  const negative = product < 0n;
  const abs = negative ? -product : product;
  const rounded = (abs + 5000n) / 10000n;
  return money(negative ? -rounded : rounded, amount.currency);
}

/** Compare two Money values of the same currency: -1, 0, 1. */
export function compareMoney(a: Money, b: Money): number {
  assertSameCurrency(a, b);
  if (a.minor < b.minor) return -1;
  if (a.minor > b.minor) return 1;
  return 0;
}
