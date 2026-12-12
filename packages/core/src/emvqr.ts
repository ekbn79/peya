import { CURRENCIES, currencyByNumeric, toDecimal, toMinor, type CurrencyCode } from './money';

/**
 * EMVCo merchant-presented QR (EMV QRCPS). Each field is TLV: a 2-digit id,
 * a 2-digit length and the value. The payload ends with tag 63, a CRC16.
 * Tag 26 carries MobiPeya's own merchant account template:
 *   00 = globally unique id of the scheme, 01 = account id, 02 = account type.
 */
export const PEYA_GUID = 'mw.mobipeya';

export type QrAccountType = 'merchant' | 'person' | 'agent';

export interface QrData {
  /** true when the QR carries a fixed amount (one sale or one request). */
  dynamic: boolean;
  accountId: string;
  accountType: QrAccountType;
  name: string;
  city: string;
  currency: CurrencyCode;
  /** Amount in minor units, only for dynamic codes. */
  amount?: number;
  /** ISO 18245 merchant category code; 0000 for people. */
  mcc?: string;
  reference?: string;
}

export class QrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QrError';
  }
}

function tlv(id: string, value: string): string {
  if (value.length > 99) throw new QrError(`Field ${id} is longer than 99 characters`);
  return id + String(value.length).padStart(2, '0') + value;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as EMVCo specifies. */
export function crc16(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const TYPE_CODE: Record<QrAccountType, string> = { merchant: 'M', person: 'P', agent: 'A' };

export function encodeQr(data: QrData): string {
  if (data.dynamic && (data.amount === undefined || data.amount <= 0)) {
    throw new QrError('A dynamic QR needs a positive amount');
  }
  const cur = CURRENCIES[data.currency];
  const account = tlv('00', PEYA_GUID) + tlv('01', data.accountId) + tlv('02', TYPE_CODE[data.accountType]);
  let body =
    tlv('00', '01') +
    tlv('01', data.dynamic ? '12' : '11') +
    tlv('26', account) +
    tlv('52', data.mcc ?? (data.accountType === 'person' ? '0000' : '5411')) +
    tlv('53', cur.numeric);
  if (data.dynamic && data.amount !== undefined) body += tlv('54', toDecimal(data.amount));
  body += tlv('58', cur.country ?? 'MW') + tlv('59', sanitize(data.name, 25)) + tlv('60', sanitize(data.city, 15));
  if (data.reference) body += tlv('62', tlv('05', sanitize(data.reference, 25)));
  body += '6304';
  return body + crc16(body);
}

function readTlv(payload: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i < payload.length) {
    const id = payload.slice(i, i + 2);
    const len = Number(payload.slice(i + 2, i + 4));
    if (id.length < 2 || !Number.isInteger(len) || i + 4 + len > payload.length) {
      throw new QrError('Malformed QR payload');
    }
    out.set(id, payload.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return out;
}

export function decodeQr(payload: string): QrData {
  const text = payload.trim();
  if (text.length < 8 || text.slice(-8, -4) !== '6304') throw new QrError('QR has no checksum');
  if (crc16(text.slice(0, -4)) !== text.slice(-4).toUpperCase()) throw new QrError('QR checksum does not match');
  const f = readTlv(text.slice(0, -8));
  if (f.get('00') !== '01') throw new QrError('Unsupported QR format version');

  const accountField = f.get('26');
  if (!accountField) throw new QrError('QR has no MobiPeya account');
  const account = readTlv(accountField);
  if (account.get('00') !== PEYA_GUID) throw new QrError('QR belongs to another scheme');
  const accountId = account.get('01');
  if (!accountId) throw new QrError('QR has no account id');
  const typeCode = account.get('02') ?? 'M';
  const accountType = (Object.keys(TYPE_CODE) as QrAccountType[]).find((k) => TYPE_CODE[k] === typeCode);
  if (!accountType) throw new QrError('Unknown account type in QR');

  const currency = currencyByNumeric(f.get('53') ?? '');
  if (!currency) throw new QrError('Unknown currency in QR');
  const dynamic = f.get('01') === '12';
  const amountText = f.get('54');
  const extra = f.get('62');
  return {
    dynamic,
    accountId,
    accountType,
    name: f.get('59') ?? '',
    city: f.get('60') ?? '',
    currency: currency.code,
    amount: amountText ? toMinor(amountText) : undefined,
    mcc: f.get('52'),
    reference: extra ? readTlv(extra).get('05') : undefined,
  };
}

function sanitize(text: string, max: number): string {
  // QR alphanumeric fields: keep printable ASCII only.
  return text.replace(/[^\x20-\x7E]/g, '').slice(0, max);
}
