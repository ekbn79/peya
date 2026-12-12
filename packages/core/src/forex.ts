import type { CurrencyCode } from './money';

export interface Rate {
  /** Foreign currency. */
  code: CurrencyCode;
  /** Home currency minor units per 1 unit of the foreign currency, mid-market. */
  mid: number;
  /** Bureau buys foreign currency from the customer at this rate. */
  buy: number;
  /** Bureau sells foreign currency to the customer at this rate. */
  sell: number;
  /** Percent change against yesterday's mid. */
  changePct: number;
  /** Last 7 daily mids, oldest first, for sparklines. */
  history: number[];
}

export interface RateSheet {
  base: CurrencyCode;
  asOf: string;
  source: string;
  indicative: boolean;
  rates: Rate[];
}

/** Anything that can supply today's rates: a central bank feed, a dealer API, a fixture. */
export interface RateProvider {
  getRates(): Promise<RateSheet>;
}

/**
 * Sample MWK rates for the demo. Mid values are in MWK per unit (not minor
 * units) because rates are prices, not balances. A spread is applied for
 * buy and sell.
 */
export class SampleRateProvider implements RateProvider {
  constructor(
    private readonly spreadBps = 100,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getRates(): Promise<RateSheet> {
    const table: Array<[CurrencyCode, number[]]> = [
      ['USD', [1748.1, 1749.0, 1748.6, 1749.9, 1750.6, 1749.1, 1751.2]],
      ['ZAR', [97.6, 97.4, 97.45, 97.2, 96.9, 97.25, 96.85]],
      ['KES', [13.52, 13.52, 13.54, 13.52, 13.53, 13.54, 13.55]],
      ['ZMW', [66.6, 66.8, 66.4, 66.4, 66.3, 66.28, 66.1]],
      ['GBP', [2205.0, 2208.1, 2209.0, 2211.5, 2214.2, 2210.6, 2218.4]],
      ['EUR', [1890.2, 1891.0, 1893.4, 1894.1, 1894.6, 1894.7, 1898.7]],
    ];
    const half = this.spreadBps / 20000;
    return {
      base: 'MWK',
      asOf: this.now().toISOString(),
      source: 'Sample data (not live). Replace with central bank and dealer feeds.',
      indicative: true,
      rates: table.map(([code, history]) => {
        const mid = history[history.length - 1] ?? 0;
        const prev = history[history.length - 2] ?? mid;
        return {
          code,
          mid,
          buy: round4(mid * (1 - half)),
          sell: round4(mid * (1 + half)),
          changePct: round4(((mid - prev) / prev) * 100),
          history,
        };
      }),
    };
  }
}

/**
 * Convert an amount between the base currency and a foreign one using the
 * customer-facing side of the sheet. Amounts are minor units in and out.
 */
export function convert(sheet: RateSheet, amountMinor: number, from: CurrencyCode, to: CurrencyCode): number {
  if (from === to) return amountMinor;
  if (from === sheet.base) {
    const r = findRate(sheet, to);
    return Math.floor(amountMinor / r.sell);
  }
  if (to === sheet.base) {
    const r = findRate(sheet, from);
    return Math.floor(amountMinor * r.buy);
  }
  return convert(sheet, convert(sheet, amountMinor, from, sheet.base), sheet.base, to);
}

function findRate(sheet: RateSheet, code: CurrencyCode): Rate {
  const r = sheet.rates.find((x) => x.code === code);
  if (!r) throw new RangeError(`No rate for ${code}`);
  return r;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
