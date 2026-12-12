import { timingSafeEqual } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { PARCEL_LABEL, PAY_METHODS, PeyaError, RIDE_CLASS_IDS, RIDE_CLASSES, type ParcelSize, type PeyaService, type Ping, type Stop } from '@peya/core';
import { body, int, num, oneOf, sha, str, type Principal } from './app';

/**
 * Routes for rides (taxi and kabaza), parcel delivery, shop orders with home
 * delivery, the driver app and fleet tracking. Kept apart from app.ts so other
 * features can grow the API without touching these.
 */
export interface MobilityContext {
  svc: PeyaService;
  principal: (req: Request, kind: Principal['kind']) => string;
  route: (fn: (req: Request, res: Response) => unknown) => (req: Request, res: Response, next: (e?: unknown) => void) => void;
  idem: (req: Request) => string | undefined;
  issue: (kind: Principal['kind'], id: string) => string;
  throttle: (key: string) => void;
  failed: (key: string) => void;
  fleetPinHash: string;
  deviceKeyHash: string;
}

const SIZES: ParcelSize[] = ['small', 'medium', 'large'];
const ACTIONS = ['accept', 'decline', 'arrived', 'start', 'complete'] as const;

export function registerMobility(app: Express, c: MobilityContext): void {
  const { svc, principal, route, idem } = c;

  // ---------- rides and delivery: public ----------

  app.get('/api/rides/places', route(() => svc.rides.places));
  app.get('/api/rides/classes', route(() => ({ classes: RIDE_CLASS_IDS.map((id) => RIDE_CLASSES[id]), parcelSizes: PARCEL_LABEL })));
  app.get('/api/rides/drivers', route((req) => {
    const rideClass = req.query.class === undefined ? undefined : oneOf(req.query.class, RIDE_CLASS_IDS, 'class');
    return svc.rides.nearbyDrivers(num(req.query.lat, 'lat', -90, 90), num(req.query.lng, 'lng', -180, 180), rideClass);
  }));
  app.post('/api/rides/estimate', route((req) => {
    const b = body(req);
    return svc.rides.estimates(point(b.pickup, 'pickup'), point(b.dropoff, 'dropoff'), b.parcelSize === undefined ? undefined : oneOf(b.parcelSize, SIZES, 'parcelSize'));
  }));
  app.post('/api/rides/pay-quote', route((req) => {
    const b = body(req);
    return svc.serviceQuote(int(b.amount, 'amount'), oneOf(b.method, PAY_METHODS, 'method'));
  }));
  app.get('/api/track/:trackingId', route((req) => svc.rides.track(str(req.params.trackingId, 'trackingId', 40))));

  // ---------- rides and delivery: customer ----------

  app.post('/api/rides', route((req) => {
    const id = principal(req, 'user');
    const b = body(req);
    let parcel;
    if (b.parcel !== undefined) {
      const p = obj(b.parcel, 'parcel');
      parcel = { size: oneOf(p.size, SIZES, 'parcel.size'), description: str(p.description, 'parcel.description', 120), receiverName: str(p.receiverName, 'parcel.receiverName', 60), receiverPhone: str(p.receiverPhone, 'parcel.receiverPhone', 20) };
    }
    return svc.rides.request(id, { pickup: stop(b.pickup, 'pickup'), dropoff: stop(b.dropoff, 'dropoff'), rideClass: oneOf(b.rideClass, RIDE_CLASS_IDS, 'rideClass'), method: oneOf(b.method, PAY_METHODS, 'method'), parcel }, idem(req));
  }));
  app.get('/api/rides/current', route((req) => ({ ride: svc.rides.current(principal(req, 'user')) })));
  app.get('/api/me/rides', route((req) => svc.rides.history(principal(req, 'user'))));
  app.get('/api/rides/:id', route((req) => svc.rides.get(principal(req, 'user'), str(req.params.id, 'id', 40))));
  app.post('/api/rides/:id/cancel', route((req) => svc.rides.cancel(principal(req, 'user'), str(req.params.id, 'id', 40))));

  // ---------- shop orders with home delivery ----------

  app.get('/api/shop/catalog', route(() => svc.orders.catalog()));
  app.post('/api/shop/quote', route((req) => svc.orders.quote(orderInput(body(req)))));
  app.post('/api/shop/orders', route((req) => svc.orders.place(principal(req, 'user'), orderInput(body(req)), idem(req))));
  app.get('/api/me/orders', route((req) => svc.orders.list(principal(req, 'user'))));

  // ---------- driver app ----------

  app.get('/api/driver/me', route((req) => svc.rides.driverDashboard(principal(req, 'user'))));
  app.post('/api/driver/online', route((req) => {
    const b = body(req);
    if (typeof b.online !== 'boolean') throw new PeyaError('bad_request', 'online must be true or false');
    return svc.rides.setOnline(principal(req, 'user'), b.online);
  }));
  app.post('/api/driver/location', route((req) => {
    svc.rides.updateDriverLocation(principal(req, 'user'), point(body(req), 'location'));
    return { ok: true };
  }));
  app.post('/api/driver/rides/:id/:action', route((req) => {
    const id = principal(req, 'user');
    const b = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const code = b.code === undefined ? undefined : str(b.code, 'code', 8);
    return svc.rides.driverAction(id, str(req.params.id, 'id', 40), oneOf(req.params.action, ACTIONS, 'action'), code);
  }));

  // ---------- fleet tracking ----------

  app.post('/api/fleet/session', route((req) => {
    const b = body(req);
    const orgId = str(b.orgId, 'orgId', 40);
    const key = `f:${orgId}`;
    c.throttle(key);
    const org = svc.fleet.listOrgs().find((o) => o.id === orgId);
    const pinOk = timingSafeEqual(Buffer.from(sha(str(b.pin, 'pin', 12)), 'hex'), Buffer.from(c.fleetPinHash, 'hex'));
    if (!org || !pinOk) {
      c.failed(key);
      throw new PeyaError('invalid_credentials', 'Organisation id or PIN is wrong', 401);
    }
    return { token: c.issue('fleet', org.id), org };
  }));
  app.get('/api/fleet/overview', route((req) => svc.fleet.overview(principal(req, 'fleet'))));
  app.get('/api/fleet/vehicles/:id/trips', route((req) => svc.fleet.trips(principal(req, 'fleet'), str(req.params.id, 'id', 40))));
  app.post('/api/fleet/vehicles/:id/assign', route((req) => {
    const b = body(req);
    const driverId = b.driverId === null ? null : str(b.driverId, 'driverId', 40);
    return svc.fleet.assignDriver(principal(req, 'fleet'), str(req.params.id, 'id', 40), driverId);
  }));
  app.post('/api/fleet/vehicles/:id/speed-limit', route((req) => svc.fleet.setSpeedLimit(principal(req, 'fleet'), str(req.params.id, 'id', 40), int(body(req).kph, 'kph'))));
  app.post('/api/fleet/alerts/ack-all', route((req) => ({ acknowledged: svc.fleet.acknowledgeAll(principal(req, 'fleet')) })));
  app.post('/api/fleet/alerts/:id/ack', route((req) => svc.fleet.acknowledge(principal(req, 'fleet'), str(req.params.id, 'id', 40))));
  app.post('/api/fleet/geofences', route((req) => {
    const org = principal(req, 'fleet');
    const b = body(req);
    return svc.fleet.addGeofence(org, { name: str(b.name, 'name', 60), center: point(b.center, 'center'), radiusM: int(b.radiusM, 'radiusM'), rule: oneOf(b.rule, ['stay_inside', 'keep_out'] as const, 'rule') });
  }));
  app.post('/api/fleet/geofences/:id/delete', route((req) => {
    svc.fleet.removeGeofence(principal(req, 'fleet'), str(req.params.id, 'id', 40));
    return { ok: true };
  }));
  app.post('/api/fleet/billing/pay', route((req) => svc.fleet.payInvoice(principal(req, 'fleet'), idem(req))));

  /** GPS trackers post here: one ping, or {pings: [...]} up to 100. */
  app.post('/api/fleet/telemetry', route((req) => {
    const key = req.header('X-Device-Key') ?? '';
    if (!timingSafeEqual(Buffer.from(sha(key), 'hex'), Buffer.from(c.deviceKeyHash, 'hex'))) throw new PeyaError('unauthorized', 'Unknown device key', 401);
    const b = body(req);
    const list = Array.isArray(b.pings) ? b.pings : [b];
    if (list.length === 0 || list.length > 100) throw new PeyaError('bad_request', 'Send 1 to 100 pings');
    let accepted = 0;
    for (const raw of list) {
      const p = obj(raw, 'ping');
      const ping: Ping = {
        deviceId: str(p.deviceId, 'deviceId', 32),
        at: str(p.at, 'at', 40),
        lat: num(p.lat, 'lat', -90, 90),
        lng: num(p.lng, 'lng', -180, 180),
        speedKph: num(p.speedKph, 'speedKph', 0, 300),
        heading: p.heading === undefined ? 0 : num(p.heading, 'heading', 0, 360),
        ignition: typeof p.ignition === 'boolean' ? p.ignition : undefined,
      };
      svc.fleet.report(ping);
      accepted++;
    }
    return { accepted };
  }));

  function orderInput(b: Record<string, unknown>) {
    if (!Array.isArray(b.items)) throw new PeyaError('bad_request', 'items must be a list');
    return {
      shopId: str(b.shopId, 'shopId', 40),
      items: b.items.slice(0, 31).map((x) => {
        const i = obj(x, 'item');
        return { itemId: str(i.itemId, 'itemId', 40), qty: int(i.qty, 'qty') };
      }),
      home: stop(b.home, 'home'),
      rideClass: oneOf(b.rideClass, RIDE_CLASS_IDS, 'rideClass'),
      method: oneOf(b.method, PAY_METHODS, 'method'),
    };
  }
}

function obj(v: unknown, name: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new PeyaError('bad_request', `${name} must be an object`);
  return v as Record<string, unknown>;
}

function point(v: unknown, name: string) {
  const o = obj(v, name);
  return { lat: num(o.lat, `${name}.lat`, -90, 90), lng: num(o.lng, `${name}.lng`, -180, 180) };
}

function stop(v: unknown, name: string): Stop {
  const o = obj(v, name);
  return { name: str(o.name, `${name}.name`, 80), ...point(o, name) };
}
