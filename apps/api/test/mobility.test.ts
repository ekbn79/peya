import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoService } from '@peya/core';
import { createApp } from '../src/app';

let app: ReturnType<typeof createApp>;
const CENTRE = { name: 'City Centre', lat: -13.9626, lng: 33.7741 };
const OLD_TOWN = { name: 'Old Town', lat: -13.987, lng: 33.7681 };

beforeEach(async () => {
  app = createApp({ service: await createDemoService(), fleetPin: '5678', deviceKey: 'tracker-secret' });
});

async function signIn(phone = '0991234567') {
  return (await request(app).post('/api/session').send({ phone, pin: '1234' })).body.token as string;
}

describe('rides API', () => {
  it('estimates fares and lists nearby drivers without signing in', async () => {
    const est = await request(app).post('/api/rides/estimate').send({ pickup: CENTRE, dropoff: OLD_TOWN });
    expect(est.status).toBe(200);
    expect(est.body.map((e: { rideClass: string }) => e.rideClass)).toContain('kabaza');
    const drivers = await request(app).get('/api/rides/drivers').query({ lat: CENTRE.lat, lng: CENTRE.lng });
    expect(drivers.body.length).toBeGreaterThan(0);
    expect((await request(app).post('/api/rides/estimate').send({ pickup: { lat: 999, lng: 0 }, dropoff: OLD_TOWN })).status).toBe(400);
  });

  it('books, tracks and cancels a ride with a refund', async () => {
    const token = await signIn();
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).post('/api/rides').send({ pickup: CENTRE, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet' })).status).toBe(401);
    const before = (await request(app).get('/api/me/wallet').set(auth)).body.balances[0].balance;
    const ride = await request(app).post('/api/rides').set(auth).set('Idempotency-Key', 'ride-api-0001').send({ pickup: CENTRE, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet' });
    expect(ride.status).toBe(200);
    expect(ride.body.driver.name).toBeTruthy();
    const current = await request(app).get('/api/rides/current').set(auth);
    expect(current.body.ride.id).toBe(ride.body.id);
    expect((await request(app).post('/api/rides').set(auth).send({ pickup: CENTRE, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet' })).status).toBe(409);
    // Another rider cannot see it.
    const other = await signIn('0881234567');
    expect((await request(app).get(`/api/rides/${ride.body.id}`).set('Authorization', `Bearer ${other}`)).status).toBe(404);
    const cancelled = await request(app).post(`/api/rides/${ride.body.id}/cancel`).set(auth);
    expect(cancelled.body.status).toBe('cancelled');
    expect((await request(app).get('/api/me/wallet').set(auth)).body.balances[0].balance).toBe(before);
  });

  it('runs a delivery through the driver app with a public tracking link', async () => {
    const driver = await signIn('0999111222');
    const dauth = { Authorization: `Bearer ${driver}` };
    expect((await request(app).post('/api/driver/online').set(dauth).send({ online: true })).body.driver.online).toBe(true);
    const sender = await signIn('0881234567');
    const parcel = { size: 'small', description: 'Documents', receiverName: 'Alinafe', receiverPhone: '0999000111' };
    const ride = (await request(app).post('/api/rides').set('Authorization', `Bearer ${sender}`).send({ pickup: { name: 'Near driver', lat: -13.9586, lng: 33.7711 }, dropoff: OLD_TOWN, rideClass: 'go', method: 'wallet', parcel })).body;
    expect(ride.parcel.deliveryCode).toMatch(/^\d{4}$/);
    const dash = (await request(app).get('/api/driver/me').set(dauth)).body;
    expect(dash.offer.id).toBe(ride.id);
    expect(dash.offer.parcel.deliveryCode).toBe('');
    for (const a of ['accept', 'arrived', 'start']) expect((await request(app).post(`/api/driver/rides/${ride.id}/${a}`).set(dauth)).status).toBe(200);
    const track = await request(app).get(`/api/track/${ride.parcel.trackingId}`);
    expect(track.body.status).toBe('in_trip');
    expect(track.body.receiverPhone).toBeUndefined();
    expect((await request(app).post(`/api/driver/rides/${ride.id}/complete`).set(dauth).send({ code: '0000' })).status).toBe(400);
    expect((await request(app).post(`/api/driver/rides/${ride.id}/complete`).set(dauth).send({ code: ride.parcel.deliveryCode })).status).toBe(200);
    expect((await request(app).get(`/api/track/${ride.parcel.trackingId}`)).body.status).toBe('completed');
    // A rider who is not a driver cannot use the driver app.
    expect((await request(app).get('/api/driver/me').set('Authorization', `Bearer ${sender}`)).status).toBe(403);
  });

  it('orders from a shop with delivery to a pinned home', async () => {
    const auth = { Authorization: `Bearer ${await signIn()}` };
    const catalog = (await request(app).get('/api/shop/catalog')).body;
    expect(catalog.length).toBeGreaterThan(2);
    const order = { shopId: 'shop_farmfresh', items: [{ itemId: 'itm_tomatoes', qty: 2 }], home: { name: 'Home', lat: -13.975, lng: 33.78 }, rideClass: 'kabaza', method: 'airtel' };
    const quote = (await request(app).post('/api/shop/quote').send(order)).body;
    expect(quote.goodsTotal).toBe(500000);
    const placed = await request(app).post('/api/shop/orders').set(auth).set('Idempotency-Key', 'order-api-01').send(order);
    expect(placed.status).toBe(200);
    expect(placed.body.ride.kind).toBe('delivery');
    expect((await request(app).get('/api/me/orders').set(auth)).body).toHaveLength(1);
  });
});

describe('fleet API', () => {
  async function fleet(orgId = 'flt_kwacha') {
    const res = await request(app).post('/api/fleet/session').send({ orgId, pin: '5678' });
    expect(res.status).toBe(200);
    return { Authorization: `Bearer ${res.body.token}` };
  }

  it('keeps fleet sessions separate from wallet sessions', async () => {
    expect((await request(app).post('/api/fleet/session').send({ orgId: 'flt_kwacha', pin: '1234' })).status).toBe(401);
    const user = await signIn();
    expect((await request(app).get('/api/fleet/overview').set('Authorization', `Bearer ${user}`)).status).toBe(403);
  });

  it('shows live vehicles, trips and alerts, and manages the fleet', async () => {
    const auth = await fleet();
    const o = (await request(app).get('/api/fleet/overview').set(auth)).body;
    expect(o.vehicles).toHaveLength(5);
    expect(o.alerts.length).toBeGreaterThan(0);
    expect((await request(app).get('/api/fleet/vehicles/veh_bt01/trips').set(auth)).body.length).toBeGreaterThan(0);
    expect((await request(app).get('/api/fleet/vehicles/veh_ll01/trips').set(auth)).status).toBe(404);
    expect((await request(app).post('/api/fleet/vehicles/veh_bt04/assign').set(auth).send({ driverId: 'fdr_bt5' })).body.driver.id).toBe('fdr_bt5');
    expect((await request(app).post('/api/fleet/vehicles/veh_bt04/speed-limit').set(auth).send({ kph: 10 })).status).toBe(400);
    const fence = await request(app).post('/api/fleet/geofences').set(auth).send({ name: 'Depot', center: { lat: -15.78, lng: 35.0 }, radiusM: 400, rule: 'keep_out' });
    expect(fence.status).toBe(200);
    expect((await request(app).post(`/api/fleet/alerts/${o.alerts[0].id}/ack`).set(auth)).body.acknowledged).toBe(true);
    const pay = await request(app).post('/api/fleet/billing/pay').set(auth).set('Idempotency-Key', 'fleet-bill-01');
    expect(pay.body.kind).toBe('fleet_billing');
    expect((await request(app).post('/api/fleet/billing/pay').set(auth)).status).toBe(409);
  });

  it('accepts tracker pings only with the device key', async () => {
    const ping = { deviceId: '356938035640104', at: new Date().toISOString(), lat: -15.786, lng: 35.005, speedKph: 120 };
    expect((await request(app).post('/api/fleet/telemetry').send(ping)).status).toBe(401);
    const ok = await request(app).post('/api/fleet/telemetry').set('X-Device-Key', 'tracker-secret').send({ pings: [ping] });
    expect(ok.body).toEqual({ accepted: 1 });
    const o = (await request(app).get('/api/fleet/overview').set(await fleet())).body;
    expect(o.alerts.some((a: { vehicleId: string; kind: string }) => a.vehicleId === 'veh_bt04' && a.kind === 'speeding')).toBe(true);
    expect((await request(app).post('/api/fleet/telemetry').set('X-Device-Key', 'tracker-secret').send({ ...ping, deviceId: 'unknown' })).status).toBe(404);
  });
});
