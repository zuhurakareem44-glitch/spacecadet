import { describe, expect, it } from 'vitest';
import {
  addMoney,
  compareMoney,
  formatMoney,
  money,
  parseDecimalToMoney,
  percentOf,
  subtractMoney,
} from './money.js';

describe('money (SPEC PAY-010)', () => {
  it('parses decimal strings into exact minor units', () => {
    expect(parseDecimalToMoney('150000.50', 'TZS').minor).toBe(15000050n);
    expect(parseDecimalToMoney('0.01', 'USD').minor).toBe(1n);
    expect(parseDecimalToMoney('5000', 'UGX').minor).toBe(5000n);
    expect(parseDecimalToMoney('-12.34', 'EUR').minor).toBe(-1234n);
  });

  it('rejects precision beyond the currency exponent', () => {
    expect(() => parseDecimalToMoney('1.234', 'USD')).toThrow(/exponent/);
    expect(() => parseDecimalToMoney('1.5', 'RWF')).toThrow(/exponent/);
  });

  it('formats minor units back to decimal strings', () => {
    expect(formatMoney(money(15000050n, 'TZS'))).toBe('150000.50');
    expect(formatMoney(money(5000n, 'UGX'))).toBe('5000');
    expect(formatMoney(money(5n, 'USD'))).toBe('0.05');
    expect(formatMoney(money(-1234n, 'EUR'))).toBe('-12.34');
  });

  it('round-trips parse → format', () => {
    const value = parseDecimalToMoney('999999999999.99', 'TZS');
    expect(formatMoney(value)).toBe('999999999999.99');
  });

  it('adds and subtracts with currency checks', () => {
    const a = money(100n, 'TZS');
    const b = money(250n, 'TZS');
    expect(addMoney(a, b).minor).toBe(350n);
    expect(subtractMoney(b, a).minor).toBe(150n);
    expect(() => addMoney(a, money(1n, 'USD'))).toThrow(/Currency mismatch/);
  });

  it('computes percentages with half-up rounding in basis points', () => {
    // 10% of TZS 100.05 = 10.005 → 10.01 (1001 minor)
    expect(percentOf(money(10005n, 'TZS'), 1000).minor).toBe(1001n);
    // 2.5% of 100000 minor = 2500
    expect(percentOf(money(100000n, 'TZS'), 250).minor).toBe(2500n);
  });

  it('never loses precision on values floats cannot represent', () => {
    const big = parseDecimalToMoney('9007199254740993.00', 'TZS'); // > 2^53
    expect(addMoney(big, money(1n, 'TZS')).minor).toBe(900719925474099300n + 1n);
    expect(compareMoney(big, money(1n, 'TZS'))).toBe(1);
  });
});
