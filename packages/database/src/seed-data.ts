/**
 * Reference data (SPEC §10): Tanzania launch configuration, Mwanza locality
 * hierarchy, regional currencies (inactive until country activation), category
 * catalogue and ledger chart of accounts. Activation is approval-gated data,
 * never just a row (§10.1).
 */
import { currencyExponent, type CurrencyCode } from '@spacecadet/domain';

export const TANZANIA = {
  code: 'TZ',
  name: 'Tanzania',
  defaultLocale: 'en',
  defaultCurrency: 'TZS',
  defaultTimeZone: 'Africa/Dar_es_Salaam',
  callingCode: '255',
  hierarchyLevels: ['region', 'district', 'ward'] as const,
} as const;

export const REGIONAL_COUNTRIES = [
  {
    code: 'KE',
    name: 'Kenya',
    defaultLocale: 'en',
    defaultCurrency: 'KES',
    defaultTimeZone: 'Africa/Nairobi',
    callingCode: '254',
    hierarchyLevels: ['county', 'sub_county', 'ward'],
  },
  {
    code: 'UG',
    name: 'Uganda',
    defaultLocale: 'en',
    defaultCurrency: 'UGX',
    defaultTimeZone: 'Africa/Kampala',
    callingCode: '256',
    hierarchyLevels: ['district', 'county', 'sub_county'],
  },
  {
    code: 'RW',
    name: 'Rwanda',
    defaultLocale: 'en',
    defaultCurrency: 'RWF',
    defaultTimeZone: 'Africa/Kigali',
    callingCode: '250',
    hierarchyLevels: ['province', 'district', 'sector'],
  },
] as const;

export const CURRENCIES: readonly { code: CurrencyCode; exponent: number; isActive: boolean }[] = [
  { code: 'TZS', exponent: currencyExponent('TZS'), isActive: true },
  { code: 'KES', exponent: currencyExponent('KES'), isActive: false },
  { code: 'UGX', exponent: currencyExponent('UGX'), isActive: false },
  { code: 'RWF', exponent: currencyExponent('RWF'), isActive: false },
  { code: 'USD', exponent: currencyExponent('USD'), isActive: false },
];

/** Mwanza region → districts → wards (launch market, SPEC §1). Coordinates are
 *  Mwanza city reference points for locality search, not exact addresses. */
export const MWANZA_AREAS = [
  { level: 'region', name: 'Mwanza', parentName: null },
  { level: 'district', name: 'Nyamagana', parentName: 'Mwanza' },
  { level: 'district', name: 'Ilemela', parentName: 'Mwanza' },
  { level: 'district', name: 'Buchosa', parentName: 'Mwanza' },
  { level: 'ward', name: 'Mbugani', parentName: 'Nyamagana' },
  { level: 'ward', name: 'Mikuyuni', parentName: 'Nyamagana' },
  { level: 'ward', name: 'Kitangiri', parentName: 'Ilemela' },
  { level: 'ward', name: 'Nyasaka', parentName: 'Ilemela' },
] as const;

export const MWANZA_LOCALITIES = [
  { name: 'Mwanza City Centre', slug: 'mwanza-city-centre', kind: 'city', latitude: -2.5164, longitude: 32.9017, areaName: 'Nyamagana' },
  { name: 'Rock City', slug: 'rock-city', kind: 'suburb', latitude: -2.4831, longitude: 32.8833, areaName: 'Nyamagana' },
  { name: 'Mbugani', slug: 'mbugani', kind: 'suburb', latitude: -2.5306, longitude: 32.9144, areaName: 'Mbugani' },
  { name: 'Kitangiri', slug: 'kitangiri', kind: 'suburb', latitude: -2.5600, longitude: 32.8600, areaName: 'Kitangiri' },
  { name: 'Nyasaka', slug: 'nyasaka', kind: 'suburb', latitude: -2.5750, longitude: 32.9000, areaName: 'Nyasaka' },
  { name: 'Igoma', slug: 'igoma', kind: 'suburb', latitude: -2.5450, longitude: 32.9250, areaName: 'Nyamagana' },
] as const;

export const TZ_POLICY_VERSION = 'tz-launch-v1';

/** Zero platform fee until ADR-004 decides the revenue model. */
export const TZ_FEE_RULE = {
  countryCode: 'TZ',
  categorySlug: null as string | null,
  platformFeeBps: 0,
} as const;

/** Double-entry chart of accounts (§7.7). Codes include currency suffix. */
export const LEDGER_ACCOUNTS = [
  { code: 'provider_clearing', name: 'Provider clearing (receivable)', kind: 'asset' },
  { code: 'cash_bank', name: 'Operating bank account', kind: 'asset' },
  { code: 'booking_revenue', name: 'Booking revenue', kind: 'revenue' },
  { code: 'platform_fee_revenue', name: 'Platform fee revenue', kind: 'revenue' },
  { code: 'seller_payable', name: 'Seller payable (collections on behalf)', kind: 'liability' },
  { code: 'customer_refunds_payable', name: 'Customer refunds payable', kind: 'liability' },
  { code: 'provider_fees_expense', name: 'Payment provider fees', kind: 'expense' },
  { code: 'deposits_held_on_behalf', name: 'Rental deposits (held on behalf, itemized)', kind: 'liability' },
] as const;

export const FEATURE_FLAGS_SEED = [
  { key: 'payments.sandbox', description: 'Sandbox payment adapter (ADR-003)', enabled: true },
  { key: 'bookings.managed_stays', description: 'Managed booking for approved accommodation (Phase 2)', enabled: true },
  { key: 'bookings.managed_vehicles', description: 'Managed booking for approved vehicle suppliers', enabled: false },
  { key: 'bookings.managed_equipment', description: 'Managed booking for approved equipment suppliers', enabled: false },
  { key: 'listings.bulk_import', description: 'Bulk import for business accounts (LST-009)', enabled: true },
  { key: 'countries.kenya', description: 'Kenya activation (ADR-010 gates)', enabled: false },
  { key: 'countries.uganda', description: 'Uganda activation (ADR-010 gates)', enabled: false },
  { key: 'countries.rwanda', description: 'Rwanda activation (ADR-010 gates)', enabled: false },
  { key: 'payouts.enabled', description: 'Seller payouts (PAY-014 clearance required)', enabled: false },
  { key: 'escrow.enabled', description: 'Escrow/wallet custody — prohibited in v1 (PAY-013)', enabled: false },
] as const;
