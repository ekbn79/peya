import type { CurrencyCode } from './money';

/** Crypto assets the demo supports. All live on a test network only. */
export type CryptoAsset = 'USDC' | 'USDT' | 'ETH';
export type Asset = CurrencyCode | CryptoAsset;

export interface CryptoInfo {
  code: CryptoAsset;
  name: string;
  /** Decimal places held by the ledger (atomic units). */
  decimals: number;
  /** Sample USD price per whole unit. Stablecoins are pegged to 1. */
  usdPrice: number;
  stable: boolean;
}

export const CRYPTO: Record<CryptoAsset, CryptoInfo> = {
  USDC: { code: 'USDC', name: 'USD Coin (testnet)', decimals: 6, usdPrice: 1, stable: true },
  USDT: { code: 'USDT', name: 'Tether USD (testnet)', decimals: 6, usdPrice: 1, stable: true },
  // 8 decimals keeps ETH amounts inside JavaScript's safe integer range.
  ETH: { code: 'ETH', name: 'Ether (testnet)', decimals: 8, usdPrice: 3412.5, stable: false },
};

export function isCrypto(code: string): code is CryptoAsset {
  return Object.prototype.hasOwnProperty.call(CRYPTO, code);
}

export function assetDecimals(asset: Asset): number {
  return isCrypto(asset) ? CRYPTO[asset].decimals : 2;
}

/** "12.5" -> atomic units for any asset. */
export function toAtomic(value: string | number, asset: Asset): number {
  const d = assetDecimals(asset);
  const text = typeof value === 'number' ? value.toFixed(d) : value.replace(/,/g, '').trim();
  const re = new RegExp(`^\\d+(\\.\\d{1,${d}})?$`);
  if (!re.test(text)) throw new RangeError(`Invalid ${asset} amount: ${value}`);
  const [whole, frac = ''] = text.split('.');
  const out = Number(whole) * 10 ** d + Number(frac.padEnd(d, '0'));
  if (!Number.isSafeInteger(out)) throw new RangeError(`${asset} amount too large`);
  return out;
}

export function formatAsset(atomic: number, asset: Asset): string {
  const d = assetDecimals(asset);
  const sign = atomic < 0 ? '-' : '';
  const abs = Math.abs(atomic);
  const whole = Math.floor(abs / 10 ** d).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let frac = String(abs % 10 ** d).padStart(d, '0');
  if (isCrypto(asset)) frac = frac.replace(/0+$/, '').padEnd(2, '0');
  return `${sign}${whole}.${frac} ${asset}`;
}
