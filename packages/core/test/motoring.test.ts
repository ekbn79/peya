import { describe, expect, it } from 'vitest';
import { addDays, addMonths, createDemoMotoring, createDemoService, daysBetween } from '../src';

const fixedNow = () => new Date('2026-12-12T10:00:00Z');
const TODAY = '2026-12-12';
const PHOTO = 'data:image/jpeg;base64,' + 'A'.repeat(200);

async function setup() {
  const svc = await createDemoService(fixedNow);
  const moto = createDemoMotoring(svc, fixedNow);
  return { svc, moto };
}

describe('date helpers', () => {
  it('adds days and months, clamping to month end', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-12', '2026-12-24')).toBe(12);
  });
});

describe('reminders and compliance', () => {
  it('lists what is overdue or due soon, most urgent first', async () => {
    const { moto } = await setup();
    const r = moto.reminders('usr_thandiwe');
    const kinds = r.map((x) => `${x.kind}:${x.daysLeft}`);
    expect(kinds).toContain('cof:-5');
    expect(kinds).toContain('road_tax:12');
    expect(kinds).toContain('insurance:6');
    expect(kinds.some((k) => k.startsWith('driver_licence'))).toBe(false); // 45 days out is outside the 30-day window
    expect(r[0]!.severity).toBe('overdue');
    expect(r.filter((x) => x.kind === 'fine')).toHaveLength(2);
  });

  it('reports a vehicle as not compliant when its COF has lapsed', async () => {
    const { moto } = await setup();
    const c = moto.compliance('ll4821');
    expect(c.insurance.valid).toBe(true);
    expect(c.roadTax.valid).toBe(true);
    expect(c.cof.valid).toBe(false);
    expect(c.ok).toBe(false);
    expect(c.unpaidFines).toBe(2);
  });
});

describe('insurance', () => {
  it('quotes every insurer, cheapest first, and renews from the day after current cover', async () => {
    const { moto } = await setup();
    const quotes = moto.quoteInsurance('usr_thandiwe', { cover: 'comprehensive', vehicleId: 'veh_ll4821', termMonths: 12 });
    expect(quotes).toHaveLength(3);
    expect(quotes[0]!.premium).toBeLessThanOrEqual(quotes[2]!.premium);
    expect(quotes[0]!.start).toBe(addDays(TODAY, 21));
    expect(quotes[0]!.sumInsured).toBe(1200000000);
  });

  it('buys a policy from the wallet free of charge, once per idempotency key, with a verifiable certificate', async () => {
    const { svc, moto } = await setup();
    const before = svc.balance('usr_thandiwe', 'MWK');
    const [q] = moto.quoteInsurance('usr_thandiwe', { cover: 'third_party', vehicleId: 'veh_bt7720', termMonths: 6 });
    const a = moto.buyPolicy('usr_thandiwe', q!.id, 'wallet', 'buy-key-0001');
    const b = moto.buyPolicy('usr_thandiwe', q!.id, 'wallet', 'buy-key-0001');
    expect(b.item.id).toBe(a.item.id);
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before - q!.premium);
    expect(a.txn.senderFee).toBe(0);
    expect(a.txn.receiverFee).toBeGreaterThan(0);
    const v = moto.verify(a.item.verifyCode);
    expect(v.valid).toBe(false); // renewal has not started yet
    expect(v.status).toBe('not yet started');
    expect(moto.verify(a.receipt.verifyCode).valid).toBe(true);
    expect(moto.verify(a.receipt.verifyCode.replace('rct_', 'rct_9')).valid).toBe(false);
    expect(moto.verify('MPV1.P.pol_000999.0000000000000000').valid).toBe(false);
  });

  it('pays a premium with test-network USDC through the crypto desk', async () => {
    const { svc, moto } = await setup();
    const mwk = svc.balance('usr_thandiwe', 'MWK');
    const usdc = svc.balance('usr_thandiwe', 'USDC');
    const [q] = moto.quoteInsurance('usr_thandiwe', { cover: 'ride' });
    const fee = moto.quoteFees('usr_thandiwe', q!.premium, 'USDC');
    expect(fee.crypto!.amount).toBeGreaterThan(0);
    const r = moto.buyPolicy('usr_thandiwe', q!.id, 'USDC');
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(mwk);
    expect(svc.balance('usr_thandiwe', 'USDC')).toBe(usdc - fee.crypto!.amount);
    expect(r.txn.counter?.asset).toBe('USDC');
    expect(moto.verify(r.item.verifyCode).valid).toBe(true);
  });

  it('prices parcel cover on the declared value', async () => {
    const { moto } = await setup();
    const qs = moto.quoteInsurance('usr_chisomo', { cover: 'parcel', declaredValue: 10000000, parcel: 'Phone' });
    expect(qs.find((q) => q.insurerId === 'ins_mulanje')!.premium).toBe(200000);
    expect(() => moto.quoteInsurance('usr_chisomo', { cover: 'parcel', declaredValue: 10000000 })).toThrow(/Describe/);
  });

  it('refuses claims on third party cover and pays comprehensive claims less the excess', async () => {
    const { svc, moto } = await setup();
    const pols = moto.overview('usr_thandiwe').policies;
    const tp = pols.find((p) => p.cover === 'third_party')!;
    const comp = pols.find((p) => p.cover === 'comprehensive')!;
    expect(() => moto.fileClaim('usr_thandiwe', { policyId: tp.id, incidentDate: TODAY, description: 'Rear bumper dented', amountClaimed: 100000 })).toThrow(/other party/);
    expect(() => moto.fileClaim('usr_thandiwe', { policyId: comp.id, incidentDate: '2027-01-01', description: 'Rear bumper dented', amountClaimed: 100000 })).toThrow(/future/);
    expect(() => moto.fileClaim('usr_thandiwe', { policyId: comp.id, incidentDate: TODAY, description: 'Rear bumper dented', amountClaimed: 100000, photos: ['data:text/html;base64,AAAA'] })).toThrow(/Photos/);
    const claim = moto.fileClaim('usr_thandiwe', { policyId: comp.id, incidentDate: addDays(TODAY, -2), description: 'Hit from behind at a robot on Kamuzu Procession Road', amountClaimed: 40000000, photos: [PHOTO] });
    expect(claim.status).toBe('submitted');
    const before = svc.balance('usr_thandiwe', 'MWK');
    const { claim: done, txn } = moto.simulateClaimReview('usr_thandiwe', claim.id);
    expect(done.status).toBe('paid');
    expect(done.excess).toBe(5000000);
    expect(txn!.amount).toBe(35000000);
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before + 35000000);
    expect(() => moto.simulateClaimReview('usr_thandiwe', claim.id)).toThrow(/already/);
    expect(() => moto.simulateClaimReview('usr_james', claim.id)).toThrow(/not found/);
  });
});

describe('road traffic', () => {
  it('renews road tax from the old expiry and issues a receipt', async () => {
    const { svc, moto } = await setup();
    const before = svc.balance('usr_thandiwe', 'MWK');
    const r = moto.payRoadTax('usr_thandiwe', 'veh_ll4821', 12);
    expect(r.txn.amount).toBe(6500000);
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before - 6500000);
    expect(r.item.roadTaxExpiry).toBe(addDays(addMonths(addDays(TODAY, 13), 12), -1));
    expect(moto.verify(r.receipt.verifyCode)).toMatchObject({ valid: true, plate: 'LL 4821', kind: 'receipt' });
    expect(moto.roadTaxFee('private_car', 3)).toBe(1950000);
    expect(() => moto.payRoadTax('usr_james', 'veh_ll4821', 12)).toThrow(/not found/);
  });

  it('books a COF inspection and records a pass, which makes the vehicle compliant', async () => {
    const { moto } = await setup();
    const station = 'Lilongwe, Kanengo testing station';
    expect(() => moto.bookCof('usr_thandiwe', 'veh_ll4821', 'Nowhere', addDays(TODAY, 3))).toThrow(/station/);
    const b = moto.bookCof('usr_thandiwe', 'veh_ll4821', station, addDays(TODAY, 3));
    expect(b.txn.amount).toBe(3500000);
    const { vehicle } = moto.simulateCofPass('usr_thandiwe', b.item.id);
    expect(vehicle.cofExpiry).toBe(addDays(addMonths(TODAY, 12), -1));
    expect(moto.compliance('LL 4821').ok).toBe(true);
  });

  it('finds and pays a fine by reference, only once', async () => {
    const { moto } = await setup();
    expect(moto.findFine(' tf-26-004512 ').amount).toBe(2000000);
    const r = moto.payFine('usr_thandiwe', 'TF-26-004512');
    expect(r.item.status).toBe('paid');
    expect(() => moto.payFine('usr_thandiwe', 'TF-26-004512')).toThrow(/already paid/);
    expect(() => moto.findFine('TF-00-000000')).toThrow(/No fine/);
    expect(moto.compliance('LL 4821').unpaidFines).toBe(1);
  });

  it('renews a driver licence only within 90 days of expiry', async () => {
    const { moto } = await setup();
    const r = moto.renewDriverLicence('usr_thandiwe');
    expect(r.item.expiry).toBe(addMonths(addDays(TODAY, 45), 60));
    expect(() => moto.renewDriverLicence('usr_james')).toThrow(/90 days/);
  });

  it('refuses a payment the wallet cannot cover', async () => {
    const { moto } = await setup();
    // Chisomo has MWK 50,000 plus 20,000 received; a minibus comprehensive premium is far more.
    const [q] = moto.quoteInsurance('usr_chisomo', { cover: 'comprehensive', vehicleId: 'veh_ka552', termMonths: 12 });
    expect(() => moto.buyPolicy('usr_chisomo', q!.id)).toThrow(/Not enough/);
    expect(moto.overview('usr_chisomo').policies).toHaveLength(0);
  });
});
