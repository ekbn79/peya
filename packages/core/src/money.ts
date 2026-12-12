/**
 * Money is always held as an integer number of minor units (tambala, cents)
 * so sums never drift. Display formatting is the only place decimals appear.
 */
export type CurrencyCode = 'MWK' | 'ZAR' | 'KES' | 'ZMW' | 'USD' | 'GBP' | 'EUR';

export interface CurrencyInfo {
  code: CurrencyCode;
  name: string;
  /** ISO 4217 numeric code, used in EMVCo QR tag 53. */
  numeric: string;
  /** ISO 3166-1 alpha-2 country used in QR tag 58 for a home currency. */
  country?: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  MWK: { code: 'MWK', name: 'Malawian kwacha', numeric: '454', country: 'MW' },
  ZAR: { code: 'ZAR', name: 'South African rand', numeric: '710', country: 'ZA' },
  KES: { code: 'KES', name: 'Kenyan shilling', numeric: '404', country: 'KE' },
  ZMW: { code: 'ZMW', name: 'Zambian kwacha', numeric: '967', country: 'ZM' },
  USD: { code: 'USD', name: 'US dollar', numeric: '840' },
  GBP: { code: 'GBP', name: 'British pound', numeric: '826' },
  EUR: { code: 'EUR', name: 'Euro', numeric: '978' },
};

export function isCurrency(code: string): code is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, code);
}

export function currencyByNumeric(numeric: string): CurrencyInfo | undefined {
  return Object.values(CURRENCIES).find((c) => c.numeric === numeric);
}

/** Parse "12,500.50" or 12500.5 into minor units. Rejects more than 2 decimals. */
export function toMinor(value: string | number): number {
  const text = typeof value === 'number' ? value.toFixed(2) : value.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new MoneyError(`Invalid amount: ${value}`);
  const [whole, frac = ''] = text.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** Minor units to a plain decimal string, e.g. 1250050 -> "12500.50". */
export function toDecimal(minor: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Minor units to a display string with thousands separators. */
export function formatMoney(minor: number, currency?: CurrencyCode): string {
  const [whole = '0', frac = '00'] = toDecimal(Math.abs(minor)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const body = `${minor < 0 ? '-' : ''}${grouped}.${frac}`;
  return currency ? `${currency} ${body}` : body;
}

/** Percentage of an amount in basis points, rounded half up to a whole minor unit. */
export function bps(amount: number, basisPoints: number): number {
  return Math.floor((amount * basisPoints + 5000) / 10000);
}

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}
