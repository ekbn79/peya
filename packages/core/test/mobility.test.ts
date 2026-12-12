import { describe, expect, it } from 'vitest';
import { createDemoService, estimateFare, simulatedPing, SAMPLE_FLEET_OPTIONS, type PeyaService } from '../src';

const CENTRE = { name: 'City Centre', lat: -13.9626, lng: 33.7741 };
const OLD_TOWN = { name: 'Old Town', lat: -13.987, lng: 33.7681 };
const AIRPORT = { name: 'Kamuzu International Airport', lat: -13.7894, lng: 33.781 };

function clock(start = '2026-12-12T10:00:00Z') {
  let t = Date.parse(start);
  const now = () => new Date(t);
  return { now, advance: (sec: number) => (t += sec * 1000) };
}

function ledgerTotal(svc: PeyaService, accounts: string[]) {
  return accounts.reduce((a, id) => a + svc.balance(id, 'MWK'), 0);
}

describe('fares', () => {
  it('prices a trip up front with every line and rounds up to MWK 100', () => {
    const e = estimateFare('go', CENTRE, OLD_TOWN);
    expect(e.fare % 10000).toBe(0);
    expect(e.lines.reduce((a, l) => a + l.amount, 0)).toBe(e.fare);
    expect(e.lines.map((l) => l.label)).toContain('Booking fee');
  });

  it('makes kabaza cheaper than a car and applies parcel surcharges', () => {
    expect(estimateFare('bicycle', CENTRE, OLD_TOWN).fare).toBeLessThan(estimateFare('kabaza', CENTRE, OLD_TOWN).fare);
    expect(estimateFare('kabaza', CENTRE, OLD_TOWN).fare).toBeLessThan(estimateFare('go', CENTRE, OLD_TOWN).fare);
    const parcel = estimateFare('kabaza', CENTRE, OLD_TOWN, 'medium');
    expect(parcel.fare).toBeGreaterThan(estimateFare('kabaza', CENTRE, OLD_TOWN).fare);
    expect(parcel.kind).toBe('delivery');
  });
});

describe('rides', () => {
  it('lists only classes that can make the trip', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    const ids = svc.rides.estimates(CENTRE, AIRPORT).map((e) => e.rideClass);
    expect(ids).not.toContain('bicycle'); // over 8 km
    expect(ids).toContain('kabaza');
    expect(svc.rides.nearbyDrivers(CENTRE.lat, CENTRE.lng).length).toBeGreaterThan(3);
  });

  it('charges up front, tracks the driver and pays them out less commission', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    const before = svc.balance('usr_thandiwe', 'MWK');
    const ride = svc.rides.request('usr_thandiwe', { pickup: CENTRE, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet' }, 'ride-key-0001');
    expect(ride.status).toBe('arriving');
    expect(ride.driver?.name).toBe('Blessings K.');
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before - ride.estimate.fare);
    // Same key, same ride, no second charge.
    expect(svc.rides.request('usr_thandiwe', { pickup: CENTRE, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet' }, 'ride-key-0001').id).toBe(ride.id);
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before - ride.estimate.fare);

    c.advance(20);
    const moving = svc.rides.current('usr_thandiwe')!;
    expect(moving.driverPosition).toBeDefined();
    expect(moving.progress).toBeGreaterThan(0);

    c.advance(3600);
    const done = svc.rides.get('usr_thandiwe', ride.id);
    expect(done.status).toBe('completed');
    const earning = ride.estimate.fare - Math.round(ride.estimate.fare * 0.15);
    expect(svc.balance('drv_blessings', 'MWK')).toBe(earning);
    expect(svc.balance('sys:ride-escrow', 'MWK')).toBe(0);
  });

  it('refunds a cancelled ride in full', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    const before = svc.balance('usr_thandiwe', 'MWK');
    const ride = svc.rides.request('usr_thandiwe', { pickup: CENTRE, dropoff: OLD_TOWN, rideClass: 'kabaza', method: 'wallet' });
    const cancelled = svc.rides.cancel('usr_thandiwe', ride.id);
    expect(cancelled.status).toBe('cancelled');
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before);
  });

  it('pays with a stablecoin at a quoted price and fee', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    const usdc = svc.balance('usr_thandiwe', 'USDC');
    const q = svc.rides.quote(estimateFare('go', CENTRE, OLD_TOWN).fare, 'USDC');
    expect(q.senderFee).toBeGreaterThan(0);
    svc.rides.request('usr_thandiwe', { pickup: CENTRE, dropoff: OLD_TOWN, rideClass: 'go', method: 'USDC' });
    expect(svc.balance('usr_thandiwe', 'USDC')).toBe(usdc - q.crypto!.amount);
  });

  it('lets a driver in the app accept, pick up and finish a delivery with the receiver code', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    svc.rides.setOnline('usr_kondwani', true);
    // Kondwani is nearest for "go" once online? Ask for a go car right next to him.
    const pickup = { name: 'Near Kondwani', lat: -13.9586, lng: 33.7711 };
    const ride = svc.rides.request('usr_chisomo', { pickup, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet', parcel: { size: 'medium', description: 'Box of books', receiverName: 'Alinafe', receiverPhone: '0999000111' } });
    const dash = svc.rides.driverDashboard('usr_kondwani');
    expect(dash.offer?.id).toBe(ride.id);
    expect(dash.offer?.parcel?.deliveryCode).toBe(''); // hidden from the driver
    svc.rides.driverAction('usr_kondwani', ride.id, 'accept');
    svc.rides.driverAction('usr_kondwani', ride.id, 'arrived');
    svc.rides.driverAction('usr_kondwani', ride.id, 'start');
    expect(() => svc.rides.driverAction('usr_kondwani', ride.id, 'complete', '0000')).toThrow(/code/);
    const tracking = svc.rides.track(ride.parcel!.trackingId);
    expect(tracking.status).toBe('in_trip');
    expect(JSON.stringify(tracking)).not.toContain(ride.parcel!.deliveryCode);
    svc.rides.driverAction('usr_kondwani', ride.id, 'complete', ride.parcel!.deliveryCode);
    const after = svc.rides.get('usr_chisomo', ride.id);
    expect(after.status).toBe('completed');
    expect(after.parcel?.proof?.method).toBe('code');
    expect(svc.balance('usr_kondwani', 'MWK')).toBe(3500000 + after.driverEarning);
  });

  it('passes an unanswered offer to the next driver', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    svc.rides.setOnline('usr_kondwani', true);
    const pickup = { name: 'Near Kondwani', lat: -13.9586, lng: 33.7711 };
    const ride = svc.rides.request('usr_thandiwe', { pickup, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet' });
    expect(ride.driver?.id).toBe('drv_kondwani');
    c.advance(60);
    expect(svc.rides.current('usr_thandiwe')!.driver?.id).toBe('drv_blessings');
  });

  it('keeps the books balanced through rides and refunds', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    const accounts = ['usr_thandiwe', 'drv_blessings', 'sys:ride-escrow', 'sys:fees'];
    const start = ledgerTotal(svc, accounts);
    svc.rides.request('usr_thandiwe', { pickup: CENTRE, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet' });
    c.advance(3600);
    svc.rides.current('usr_thandiwe');
    expect(ledgerTotal(svc, accounts)).toBe(start);
  });
});

describe('fleet tracking', () => {
  it('backfills simulated GPS into live positions, trips and alerts', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    const o = svc.fleet.overview('flt_kwacha');
    expect(o.vehicles).toHaveLength(5);
    expect(o.vehicles.every((v) => v.last)).toBe(true);
    expect(o.alerts.some((a) => a.kind === 'speeding')).toBe(true);
    expect(o.alerts.some((a) => a.kind === 'geofence_exit' || a.kind === 'geofence_enter')).toBe(true);
    expect(svc.fleet.trips('flt_kwacha', 'veh_bt01').length).toBeGreaterThan(0);
    // Organisations only see their own vehicles.
    expect(() => svc.fleet.trips('flt_lakeshore', 'veh_bt01')).toThrow();
  });

  it('simulates deterministic positions', () => {
    const v = SAMPLE_FLEET_OPTIONS.vehicles[0]!;
    const t = Date.parse('2026-12-12T10:00:00Z');
    expect(simulatedPing(v, t)).toEqual(simulatedPing(v, t));
  });

  it('raises one speeding alert per episode from a real tracker ping', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    const before = svc.fleet.overview('flt_lakeshore').alerts.length;
    const at = (s: number) => new Date(Date.parse('2026-12-12T10:00:00Z') + s * 1000).toISOString();
    c.advance(120);
    svc.fleet.overview('flt_lakeshore');
    const dev = '356938035640203';
    const base = { deviceId: dev, lat: -13.9626, lng: 33.7741, heading: 0 };
    svc.fleet.ingest({ ...base, at: at(121), speedKph: 95 });
    svc.fleet.ingest({ ...base, at: at(122), speedKph: 97 });
    const after = svc.fleet.overview('flt_lakeshore').alerts.filter((a) => a.kind === 'speeding' && a.vehicleId === 'veh_ll03' && a.speedKph >= 95);
    expect(after).toHaveLength(1);
    expect(svc.fleet.overview('flt_lakeshore').alerts.length).toBeGreaterThan(before);
    expect(() => svc.fleet.ingest({ ...base, deviceId: 'nope', at: at(123), speedKph: 1 })).toThrow();
  });

  it('assigns drivers one vehicle at a time', async () => {
    const svc = await createDemoService(clock().now);
    svc.fleet.assignDriver('flt_kwacha', 'veh_bt04', 'fdr_bt1');
    const o = svc.fleet.overview('flt_kwacha');
    expect(o.vehicles.find((v) => v.id === 'veh_bt04')!.driver?.id).toBe('fdr_bt1');
    expect(o.vehicles.find((v) => v.id === 'veh_bt01')!.driverId).toBeUndefined();
    expect(() => svc.fleet.assignDriver('flt_kwacha', 'veh_bt04', 'fdr_ll1')).toThrow();
  });

  it('bills the plan per vehicle and only once a month', async () => {
    const svc = await createDemoService(clock().now);
    const inv = svc.fleet.invoice('flt_kwacha');
    expect(inv.amount).toBe(5 * 1500000);
    const txn = svc.fleet.payInvoice('flt_kwacha');
    expect(txn.kind).toBe('fleet_billing');
    expect(svc.balance('flt_kwacha', 'MWK')).toBe(50000000 - inv.amount);
    expect(svc.fleet.invoice('flt_kwacha').status).toBe('paid');
    expect(() => svc.fleet.payInvoice('flt_kwacha')).toThrow(/already paid/);
  });
});

describe('order and deliver', () => {
  it('pays the shop and books a courier to the pinned home', async () => {
    const c = clock();
    const svc = await createDemoService(c.now);
    const home = { name: 'Home, Area 47', lat: -13.942, lng: 33.752 };
    const input = { shopId: 'shop_kwacha', items: [{ itemId: 'itm_oil2', qty: 1 }, { itemId: 'itm_bread', qty: 2 }], home, rideClass: 'kabaza' as const, method: 'wallet' as const };
    const q = svc.orders.quote(input);
    expect(q.outlet.city).toBe('Lilongwe');
    expect(q.goodsTotal).toBe(980000 + 2 * 180000);
    const before = svc.balance('usr_thandiwe', 'MWK');
    const { order, ride } = svc.orders.place('usr_thandiwe', input, 'order-key-01');
    expect(ride.kind).toBe('delivery');
    expect(ride.parcel?.receiverName).toBe('Thandiwe M.');
    expect(svc.balance('shop_kwacha', 'MWK')).toBe(q.goodsTotal);
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before - q.total);
    expect(svc.orders.place('usr_thandiwe', input, 'order-key-01').order.id).toBe(order.id);
    expect(() => svc.orders.quote({ ...input, items: [{ itemId: 'itm_tv32', qty: 1 }], shopId: 'shop_techhub' })).toThrow(/car or van/);
  });

  it('refunds the goods too when the delivery is cancelled', async () => {
    const svc = await createDemoService(clock().now);
    const before = svc.balance('usr_thandiwe', 'MWK');
    const { ride } = svc.orders.place('usr_thandiwe', { shopId: 'shop_farmfresh', items: [{ itemId: 'itm_tomatoes', qty: 1 }], home: { name: 'Home', lat: -13.975, lng: 33.78 }, rideClass: 'kabaza', method: 'wallet' });
    svc.rides.cancel('usr_thandiwe', ride.id);
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(before);
    expect(svc.balance('shop_farmfresh', 'MWK')).toBe(0);
  });
});
