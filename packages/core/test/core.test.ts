import { describe, expect, it } from 'vitest';
import {
  SAMPLE_TARIFF_MWK,
  SimulatedTestnet,
  convert,
  createDemoService,
  crc16,
  decodeQr,
  encodeQr,
  formatAsset,
  formatMoney,
  haversineKm,
  quote,
  SampleRateProvider,
  testnetAddress,
  toAtomic,
  toMinor,
} from '../src';

const fixedNow = () => new Date('2026-12-12T10:00:00Z');

describe('money', () => {
  it('parses and formats minor units without float drift', () => {
    expect(toMinor('12,500.50')).toBe(1250050);
    expect(toMinor('0.1')).toBe(10);
    expect(formatMoney(1250050, 'MWK')).toBe('MWK 12,500.50');
    expect(() => toMinor('1.234')).toThrow();
    expect(() => toMinor('-5')).toThrow();
  });

  it('handles crypto decimals', () => {
    expect(toAtomic('1.5', 'USDC')).toBe(1500000);
    expect(toAtomic('0.0002', 'ETH')).toBe(20000);
    expect(formatAsset(1500000, 'USDC')).toBe('1.50 USDC');
  });
});

describe('tariff', () => {
  it('charges nothing for a merchant QR from the wallet but takes MDR from the merchant', () => {
    const q = quote(SAMPLE_TARIFF_MWK, { kind: 'merchant', amount: 1250000 });
    expect(q.senderFee).toBe(0);
    expect(q.totalDebit).toBe(1250000);
    expect(q.receiverFee).toBe(10000); // 0.8% of 12,500
    expect(q.netCredit).toBe(1240000);
  });

  it('adds the linked-wallet charge when paying from Airtel Money', () => {
    const q = quote(SAMPLE_TARIFF_MWK, { kind: 'merchant', amount: 1250000, source: 'airtel' });
    expect(q.senderFee).toBe(12500); // 1% = MWK 125
    expect(q.totalDebit).toBe(1262500);
  });

  it('applies the cash-out minimum and the MDR cap', () => {
    expect(quote(SAMPLE_TARIFF_MWK, { kind: 'cash_out', amount: 100000 }).senderFee).toBe(10000);
    expect(quote(SAMPLE_TARIFF_MWK, { kind: 'merchant', amount: 100_000_000 }).receiverFee).toBe(150000);
  });

  it('charges cross-network sends a flat fee', () => {
    expect(quote(SAMPLE_TARIFF_MWK, { kind: 'p2p', amount: 500000, crossNetwork: true }).senderFee).toBe(15000);
    expect(quote(SAMPLE_TARIFF_MWK, { kind: 'p2p', amount: 500000 }).senderFee).toBe(0);
  });

  it('rejects non-positive and fractional amounts', () => {
    expect(() => quote(SAMPLE_TARIFF_MWK, { kind: 'p2p', amount: 0 })).toThrow();
    expect(() => quote(SAMPLE_TARIFF_MWK, { kind: 'p2p', amount: 1.5 })).toThrow();
  });
});

describe('EMVCo QR', () => {
  it('matches the reference CRC-16/CCITT-FALSE check value', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('round-trips a dynamic merchant QR', () => {
    const payload = encodeQr({ dynamic: true, amount: 1250000, accountId: 'mch_freshmart', accountType: 'merchant', name: 'Capital Fresh Mart', city: 'Lilongwe', currency: 'MWK', reference: 'TILL0042' });
    expect(payload.startsWith('000201010212')).toBe(true);
    const data = decodeQr(payload);
    expect(data).toMatchObject({ dynamic: true, amount: 1250000, accountId: 'mch_freshmart', currency: 'MWK', reference: 'TILL0042' });
  });

  it('rejects a tampered payload', () => {
    const payload = encodeQr({ dynamic: true, amount: 1000, accountId: 'mch_x', accountType: 'merchant', name: 'X', city: 'Y', currency: 'MWK' });
    const tampered = payload.replace('10.00', '99.00');
    expect(() => decodeQr(tampered)).toThrow(/checksum/);
  });
});

describe('forex', () => {
  it('converts with the customer-facing side of the spread', async () => {
    const sheet = await new SampleRateProvider(100, fixedNow).getRates();
    const usd = sheet.rates.find((r) => r.code === 'USD')!;
    expect(usd.sell).toBeGreaterThan(usd.mid);
    expect(usd.buy).toBeLessThan(usd.mid);
    const mwkFor100 = convert(sheet, 10000, 'USD', 'MWK');
    expect(mwkFor100).toBe(Math.floor(10000 * usd.buy));
  });
});

describe('places', () => {
  it('measures distance', () => {
    expect(haversineKm(-13.9626, 33.7741, -13.9626, 33.7741)).toBe(0);
    const km = haversineKm(-13.9626, 33.7741, -15.7861, 35.0058); // Lilongwe to Blantyre, about 240 km straight line
    expect(km).toBeGreaterThan(230);
    expect(km).toBeLessThan(255);
  });
});

describe('test chain', () => {
  it('links blocks by hash and detects tampering', () => {
    const chain = new SimulatedTestnet(fixedNow);
    const a = testnetAddress('a');
    const b = testnetAddress('b');
    const tx = chain.submit({ from: a, to: b, asset: 'USDC', amount: 1_000_000 });
    chain.submit({ from: b, to: a, asset: 'USDC', amount: 500_000 });
    expect(chain.getTx(tx.hash)?.blockHeight).toBe(1);
    expect(chain.verify()).toBe(true);
    chain._tamper(1, ['0xforged']);
    expect(chain.verify()).toBe(false);
  });
});

describe('PeyaService', () => {
  it('pays a merchant by QR, charges the merchant MDR and keeps the ledger balanced', async () => {
    const svc = await createDemoService(fixedNow);
    const before = svc.balance('usr_thandiwe', 'MWK');
    const qr = svc.merchantQr('mch_techhub', 1250000);
    const txn = svc.payQr('usr_thandiwe', qr, {});
    expect(txn.kind).toBe('merchant_payment');
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before - 1250000);
    expect(svc.balance('mch_techhub', 'MWK')).toBe(1240000);
    for (const asset of ['MWK', 'USDC', 'USDT', 'ETH'] as const) {
      expect(sumAll(svc, asset)).toBe(0);
    }
  });

  it('does not charge twice for the same idempotency key', async () => {
    const svc = await createDemoService(fixedNow);
    const qr = svc.merchantQr('mch_techhub', 100000);
    const a = svc.payQr('usr_thandiwe', qr, { idempotencyKey: 'k1' });
    const b = svc.payQr('usr_thandiwe', qr, { idempotencyKey: 'k1' });
    expect(a.id).toBe(b.id);
    expect(svc.balance('mch_techhub', 'MWK')).toBe(100000 - 800);
  });

  it('refuses to overdraw and to use a source that is not linked', async () => {
    const svc = await createDemoService(fixedNow);
    const qr = svc.merchantQr('mch_techhub', 999_999_999);
    expect(() => svc.payQr('usr_chisomo', qr, {})).toThrow(/Not enough/);
    expect(() => svc.payQr('usr_chisomo', svc.merchantQr('mch_techhub', 1000), { source: 'airtel' })).toThrow(/not linked/);
  });

  it('enforces the amount on a dynamic QR', async () => {
    const svc = await createDemoService(fixedNow);
    const qr = svc.merchantQr('mch_techhub', 100000);
    expect(() => svc.payQr('usr_thandiwe', qr, { amount: 1 })).toThrow(/fixed/);
  });

  it('cashes out at an agent and pays the agent commission', async () => {
    const svc = await createDemoService(fixedNow);
    const agentBefore = svc.balance('agt_1187', 'MWK');
    const txn = svc.payQr('usr_thandiwe', svc.agentQr('agt_1187'), { amount: 1500000 });
    expect(txn.senderFee).toBe(22500); // 1.5%
    expect(svc.balance('agt_1187', 'MWK')).toBe(agentBefore + 1500000 + 9000); // 40% commission
  });

  it('charges cross-network sends to another operator', async () => {
    const svc = await createDemoService(fixedNow);
    const txn = svc.sendToPhone('usr_thandiwe', '0881234567', 500000);
    expect(txn.senderFee).toBe(15000);
  });

  it('buys and sells crypto against MWK with a visible fee', async () => {
    const svc = await createDemoService(fixedNow);
    const q = svc.cryptoQuote('buy', 'USDC', 1_000_000); // MWK 10,000
    expect(q.fee).toBe(15000);
    const buy = svc.buyCrypto('usr_chisomo', 'USDC', 1_000_000);
    expect(svc.balance('usr_chisomo', 'USDC')).toBe(q.cryptoAmount);
    expect(buy.counter?.amount).toBe(1_000_000);
    svc.sellCrypto('usr_chisomo', 'USDC', q.cryptoAmount);
    expect(svc.balance('usr_chisomo', 'USDC')).toBe(0);
    for (const asset of ['MWK', 'USDC'] as const) expect(sumAll(svc, asset)).toBe(0);
  });

  it('sends crypto on the test chain to another MobiPeya user', async () => {
    const svc = await createDemoService(fixedNow);
    const to = testnetAddress('usr_james');
    const txn = svc.sendCrypto('usr_thandiwe', to, 'USDC', 5_000_000, { memo: 'lunch' });
    expect(svc.balance('usr_james', 'USDC')).toBe(5_000_000);
    expect(svc.chain.getTx(txn.chainTxHash!)?.to).toBe(to);
    expect(svc.chain.verify()).toBe(true);
    expect(() => svc.sendCrypto('usr_thandiwe', 'not-an-address', 'USDC', 1)).toThrow(/valid/);
  });

  it('sorts nearby places by distance', async () => {
    const svc = await createDemoService(fixedNow);
    const list = svc.nearby(-13.9626, 33.7741);
    expect(list.length).toBeGreaterThan(2);
    expect(list[0]!.distanceKm).toBeLessThanOrEqual(list[1]!.distanceKm);
  });

  it('summarises merchant sales for the dashboard', async () => {
    const svc = await createDemoService(fixedNow);
    const s = svc.merchantSummary('mch_freshmart');
    expect(s.count).toBe(3);
    expect(s.gross).toBe(420000 + 315000 + 845000);
    expect(s.net).toBe(s.gross - s.fees);
  });
});

function sumAll(svc: Awaited<ReturnType<typeof createDemoService>>, asset: 'MWK' | 'USDC' | 'USDT' | 'ETH'): number {
  // Reach into the ledger to prove nothing was created or destroyed.
  const balances = (svc as unknown as { balances: Map<string, number> }).balances;
  let total = 0;
  for (const [k, v] of balances) if (k.endsWith(`|${asset}`)) total += v;
  return total;
}
