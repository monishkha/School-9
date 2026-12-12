export interface CountryCallingCode {
  code: string;
  name: string;
  short: string;
}

export const DEFAULT_COUNTRY_CODE = '+91';

export const COUNTRY_CALLING_CODES: CountryCallingCode[] = [
  { code: '+91', name: 'India', short: 'IN' },
  { code: '+971', name: 'United Arab Emirates', short: 'AE' },
  { code: '+1', name: 'United States / Canada', short: 'US' },
  { code: '+44', name: 'United Kingdom', short: 'UK' },
  { code: '+966', name: 'Saudi Arabia', short: 'SA' },
  { code: '+974', name: 'Qatar', short: 'QA' },
  { code: '+965', name: 'Kuwait', short: 'KW' },
  { code: '+968', name: 'Oman', short: 'OM' },
  { code: '+973', name: 'Bahrain', short: 'BH' },
  { code: '+65', name: 'Singapore', short: 'SG' },
  { code: '+61', name: 'Australia', short: 'AU' },
  { code: '+977', name: 'Nepal', short: 'NP' },
  { code: '+880', name: 'Bangladesh', short: 'BD' },
  { code: '+94', name: 'Sri Lanka', short: 'LK' },
];

const SORTED_CODES = [...COUNTRY_CALLING_CODES].sort((a, b) => b.code.length - a.code.length);

export function normalizeLocalTenDigits(raw: string): string {
  const digitsOnly = String(raw || '').replace(/\D/g, '');
  if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    return digitsOnly.slice(1);
  }
  return digitsOnly.slice(0, 10);
}

export function parsePhoneValue(
  raw?: string | null,
  defaultCode: string = DEFAULT_COUNTRY_CODE,
): { countryCode: string; digits: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { countryCode: defaultCode, digits: '' };
  }

  if (trimmed.startsWith('+')) {
    const matched = SORTED_CODES.find((entry) => trimmed.startsWith(entry.code));
    if (matched) {
      const rest = trimmed.slice(matched.code.length);
      return {
        countryCode: matched.code,
        digits: normalizeLocalTenDigits(rest),
      };
    }
    const generic = /^(\+\d{1,4})[\s-]*(.*)$/.exec(trimmed);
    if (generic) {
      const restDigits = normalizeLocalTenDigits(generic[2]);
      return {
        countryCode: generic[1],
        digits: restDigits,
      };
    }
  }

  const allDigits = trimmed.replace(/\D/g, '');
  if (allDigits.length === 12 && allDigits.startsWith('91')) {
    return { countryCode: '+91', digits: allDigits.slice(2) };
  }
  if (allDigits.length === 11 && allDigits.startsWith('0')) {
    return { countryCode: defaultCode, digits: allDigits.slice(1) };
  }
  return { countryCode: defaultCode, digits: allDigits.slice(0, 10) };
}

export function formatPhoneValue(countryCode: string, digits: string): string {
  const cleanDigits = normalizeLocalTenDigits(digits);
  if (!cleanDigits) return '';
  const cleanCode = countryCode.startsWith('+') ? countryCode : `+${countryCode.replace(/\D/g, '') || '91'}`;
  return `${cleanCode} ${cleanDigits}`;
}

export function isValidPhoneNumber(raw?: string | null, required = false): boolean {
  const { digits } = parsePhoneValue(raw);
  if (!digits) return !required;
  return digits.length === 10;
}
