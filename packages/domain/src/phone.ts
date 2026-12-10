/**
 * Phone normalization (SPEC §6.1 ID-006): E.164 storage; the country calling
 * code must never be inferred solely from UI locale.
 */

export interface CountryCallingCode {
  readonly iso2: string;
  readonly callingCode: string;
  readonly nationalLength: readonly number[];
}

export const EAST_AFRICA_CALLING_CODES: readonly CountryCallingCode[] = [
  { iso2: 'TZ', callingCode: '255', nationalLength: [9] },
  { iso2: 'KE', callingCode: '254', nationalLength: [9] },
  { iso2: 'UG', callingCode: '256', nationalLength: [9] },
  { iso2: 'RW', callingCode: '250', nationalLength: [9] },
];

export function normalizePhone(input: string, countryIso2?: string): string {
  const cleaned = input.replace(/[\s\-()]/g, '');
  let e164: string;
  if (cleaned.startsWith('+')) {
    e164 = cleaned;
  } else if (cleaned.startsWith('00')) {
    e164 = `+${cleaned.slice(2)}`;
  } else {
    if (!countryIso2) {
      throw new Error('Phone number without international prefix requires a country context');
    }
    const country = EAST_AFRICA_CALLING_CODES.find((c) => c.iso2 === countryIso2.toUpperCase());
    if (!country) throw new Error(`Unsupported country for phone normalization: ${countryIso2}`);
    const national = cleaned.startsWith('0') ? cleaned.slice(1) : cleaned;
    e164 = `+${country.callingCode}${national}`;
  }
  if (!/^\+\d{8,15}$/.test(e164)) {
    throw new Error(`Invalid E.164 phone number: ${JSON.stringify(input)}`);
  }
  return e164;
}

export function assertPhoneCountry(phoneE164: string, countryIso2: string): void {
  const country = EAST_AFRICA_CALLING_CODES.find((c) => c.iso2 === countryIso2.toUpperCase());
  if (!country) throw new Error(`Unsupported country: ${countryIso2}`);
  if (!phoneE164.startsWith(`+${country.callingCode}`)) {
    throw new Error(`Phone ${phoneE164} does not belong to ${countryIso2} (+${country.callingCode})`);
  }
}
