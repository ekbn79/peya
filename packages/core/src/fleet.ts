import { PeyaError } from './errors';
import { along, loopPath, noise, pathKm, type LatLng } from './geo';
import { haversineKm } from './places';
import type { PeyaService, Txn } from './service';

/**
 * Vehicle tracking for car hire companies and organisations. GPS trackers
 * (or the demo simulator) send position pings; each ping updates the live
 * map, builds trip history, and raises speed and geofence alerts. The plan is
 * billed per vehicle per month and paid from the organisation's MobiPeya
 * account.
 */

export interface FleetOrg {
  id: string;
  name: string;
  city: string;
  kind: 'car_hire' | 'organisation';
  plan: { name: string; perVehicleMonth: number };
}

export interface FleetDriver {
  id: string;
  orgId: string;
  name: string;
  phone: string;
  licence: string;
}

export type VehicleKind = 'saloon' | 'suv' | 'pickup' | 'minibus' | 'ambulance';

export interface FleetVehicle {
  id: string;
  orgId: string;
  plate: string;
  make: string;
  model: string;
  colour: string;
  kind: VehicleKind;
  /** Tracker id, e.g. the IMEI of the GPS unit. */
  deviceId: string;
  speedLimitKph: number;
  driverId?: string;
  /** Demo only: waypoints of the loop the simulated vehicle drives. */
  sim?: { waypoints: LatLng[]; cruiseKph: number; parkMin: number; speeder?: boolean };
}

export interface Geofence {
  id: string;
  orgId: string;
  name: string;
  center: LatLng;
  radiusM: number;
  /** stay_inside: alert when a vehicle leaves. keep_out: alert when one enters. */
  rule: 'stay_inside' | 'keep_out';
}

export interface Ping {
  deviceId: string;
  at: string;
  lat: number;
  lng: number;
  speedKph: number;
  heading: number;
  ignition?: boolean;
}

export type AlertKind = 'speeding' | 'geofence_exit' | 'geofence_enter';

export interface FleetAlert {
  id: string;
  orgId: string;
  vehicleId: string;
  plate: string;
  driverName?: string;
  kind: AlertKind;
  at: string;
  message: string;
  lat: number;
  lng: number;
  speedKph: number;
  acknowledged: boolean;
}

export interface Trip {
  id: string;
  vehicleId: string;
  driverId?: string;
  driverName?: string;
  startAt: string;
  endAt: string;
  distanceKm: number;
  maxSpeedKph: number;
  avgSpeedKph: number;
  speedingEvents: number;
  path: LatLng[];
  open: boolean;
}

export type VehicleStatus = 'moving' | 'idle' | 'parked' | 'offline';

export interface VehicleLive extends Omit<FleetVehicle, 'sim'> {
  simulated: boolean;
  driver?: FleetDriver;
  last?: Ping;
  status: VehicleStatus;
  todayKm: number;
  /** Fences the vehicle is inside now. */
  inside: string[];
}

export interface FleetInvoice {
  period: string;
  vehicles: number;
  perVehicle: number;
  amount: number;
  status: 'paid' | 'due';
  txnId?: string;
  balance: number;
}

export interface FleetOverview {
  org: FleetOrg;
  vehicles: VehicleLive[];
  drivers: FleetDriver[];
  geofences: Geofence[];
  alerts: FleetAlert[];
  unacknowledged: number;
  invoice: FleetInvoice;
  asOf: string;
}

export interface FleetOptions {
  orgs: FleetOrg[];
  drivers: FleetDriver[];
  vehicles: FleetVehicle[];
  geofences: Geofence[];
  /** Seconds between simulated pings. Default 30. */
  pingIntervalSec?: number;
  /** Hours of simulated history to create at start. Default 6. */
  backfillHours?: number;
}

interface VehicleState {
  last?: Ping;
  inside: Map<string, boolean>;
  speeding: boolean;
  trip?: Trip & { pings: number; stillSec: number };
  trips: Trip[];
  dayKm: { day: string; km: number };
}

const TRIP_END_STILL_SEC = 120;
const MAX_TRIPS = 40;
const MAX_ALERTS = 300;
const MAX_PATH = 400;

export class FleetService {
  private orgs = new Map<string, FleetOrg>();
  private drivers = new Map<string, FleetDriver>();
  private vehicles = new Map<string, FleetVehicle>();
  private fences: Geofence[];
  private state = new Map<string, VehicleState>();
  private alerts: FleetAlert[] = [];
  private paid = new Map<string, string>();
  private simulatedUntil: number;
  private readonly interval: number;
  private seq = 0;

  constructor(
    private readonly peya: PeyaService,
    opts: FleetOptions,
    private readonly now: () => Date,
  ) {
    opts.orgs.forEach((o) => this.orgs.set(o.id, o));
    opts.drivers.forEach((d) => this.drivers.set(d.id, { ...d }));
    opts.vehicles.forEach((v) => {
      this.vehicles.set(v.id, { ...v });
      this.state.set(v.id, { inside: new Map(), speeding: false, trips: [], dayKm: { day: '', km: 0 } });
    });
    this.fences = opts.geofences.map((g) => ({ ...g }));
    this.interval = (opts.pingIntervalSec ?? 30) * 1000;
    const start = this.now().getTime() - (opts.backfillHours ?? 6) * 3600 * 1000;
    this.simulatedUntil = Math.floor(start / this.interval) * this.interval;
  }

  // ---------- sign-in and reads ----------

  getOrg(orgId: string): FleetOrg {
    const o = this.orgs.get(orgId);
    if (!o) throw new PeyaError('not_found', 'Organisation not found', 404);
    return o;
  }

  listOrgs(): FleetOrg[] {
    return [...this.orgs.values()];
  }

  overview(orgId: string): FleetOverview {
    const org = this.getOrg(orgId);
    this.tick();
    const alerts = this.alerts.filter((a) => a.orgId === orgId);
    return {
      org,
      vehicles: this.orgVehicles(orgId).map((v) => this.live(v)),
      drivers: [...this.drivers.values()].filter((d) => d.orgId === orgId),
      geofences: this.fences.filter((g) => g.orgId === orgId),
      alerts: [...alerts].sort((a, b) => a.at.localeCompare(b.at)).slice(-50).reverse(),
      unacknowledged: alerts.filter((a) => !a.acknowledged).length,
      invoice: this.invoice(orgId),
      asOf: this.now().toISOString(),
    };
  }

  trips(orgId: string, vehicleId: string, limit = 15): Trip[] {
    const v = this.vehicle(orgId, vehicleId);
    this.tick();
    const s = this.state.get(v.id)!;
    const out = [...s.trips];
    if (s.trip) out.push(publicTrip(s.trip));
    return out.slice(-limit).reverse();
  }

  // ---------- management ----------

  assignDriver(orgId: string, vehicleId: string, driverId: string | null): VehicleLive {
    const v = this.vehicle(orgId, vehicleId);
    if (driverId !== null) {
      const d = this.drivers.get(driverId);
      if (!d || d.orgId !== orgId) throw new PeyaError('not_found', 'Driver not found', 404);
      // One vehicle per driver at a time.
      for (const other of this.orgVehicles(orgId)) if (other.driverId === driverId) other.driverId = undefined;
    }
    v.driverId = driverId ?? undefined;
    return this.live(v);
  }

  setSpeedLimit(orgId: string, vehicleId: string, kph: number): VehicleLive {
    const v = this.vehicle(orgId, vehicleId);
    if (!Number.isInteger(kph) || kph < 20 || kph > 160) throw new PeyaError('bad_request', 'Speed limit must be 20 to 160 km/h');
    v.speedLimitKph = kph;
    return this.live(v);
  }

  acknowledge(orgId: string, alertId: string): FleetAlert {
    const a = this.alerts.find((x) => x.id === alertId && x.orgId === orgId);
    if (!a) throw new PeyaError('not_found', 'Alert not found', 404);
    a.acknowledged = true;
    return a;
  }

  acknowledgeAll(orgId: string): number {
    let n = 0;
    for (const a of this.alerts) if (a.orgId === orgId && !a.acknowledged) (a.acknowledged = true), n++;
    return n;
  }

  addGeofence(orgId: string, input: { name: string; center: LatLng; radiusM: number; rule: Geofence['rule'] }): Geofence {
    this.getOrg(orgId);
    if (this.fences.filter((g) => g.orgId === orgId).length >= 20) throw new PeyaError('limit', 'Up to 20 geofences per organisation');
    if (!Number.isInteger(input.radiusM) || input.radiusM < 100 || input.radiusM > 50000) throw new PeyaError('bad_request', 'Radius must be 100 m to 50 km');
    const g: Geofence = { id: `geo_${orgId.slice(4)}_${++this.seq}`, orgId, name: input.name.slice(0, 60), center: { lat: input.center.lat, lng: input.center.lng }, radiusM: input.radiusM, rule: input.rule };
    this.fences.push(g);
    return g;
  }

  removeGeofence(orgId: string, id: string): void {
    const i = this.fences.findIndex((g) => g.id === id && g.orgId === orgId);
    if (i < 0) throw new PeyaError('not_found', 'Geofence not found', 404);
    this.fences.splice(i, 1);
    for (const s of this.state.values()) s.inside.delete(id);
  }

  // ---------- billing ----------

  invoice(orgId: string): FleetInvoice {
    const org = this.getOrg(orgId);
    const period = this.now().toISOString().slice(0, 7);
    const vehicles = this.orgVehicles(orgId).length;
    const txnId = this.paid.get(`${orgId}:${period}`);
    return {
      period,
      vehicles,
      perVehicle: org.plan.perVehicleMonth,
      amount: vehicles * org.plan.perVehicleMonth,
      status: txnId ? 'paid' : 'due',
      txnId,
      balance: this.peya.balance(orgId, this.peya.home),
    };
  }

  /** Pay this month's plan from the organisation's MobiPeya account. */
  payInvoice(orgId: string, idempotencyKey?: string): Txn {
    const org = this.getOrg(orgId);
    const inv = this.invoice(orgId);
    if (inv.status === 'paid') throw new PeyaError('already_paid', `${inv.period} is already paid`, 409);
    const txn = this.peya.transfer({
      kind: 'fleet_billing',
      fromAccount: org.id,
      from: { id: org.id, name: org.name },
      toAccount: 'sys:fees',
      to: { id: 'sys:fleet-plans', name: `MobiPeya Fleet, ${org.plan.name}` },
      amount: inv.amount,
      reference: `FLEET-${inv.period}`,
      idempotencyKey,
    });
    this.paid.set(`${orgId}:${inv.period}`, txn.id);
    return txn;
  }

  // ---------- telemetry ----------

  /** A real tracker's report: catch the simulation up first so times stay in order. */
  report(ping: Ping): void {
    this.tick();
    this.ingest(ping);
  }

  /**
   * Take a position report from a GPS tracker. Real devices reach this through
   * POST /api/fleet/telemetry; the simulator calls it the same way.
   */
  ingest(ping: Ping): void {
    const v = [...this.vehicles.values()].find((x) => x.deviceId === ping.deviceId);
    if (!v) throw new PeyaError('unknown_device', 'This tracker is not registered', 404);
    if (!Number.isFinite(ping.lat) || !Number.isFinite(ping.lng) || Math.abs(ping.lat) > 90 || Math.abs(ping.lng) > 180) throw new PeyaError('bad_request', 'Invalid position');
    if (!Number.isFinite(ping.speedKph) || ping.speedKph < 0 || ping.speedKph > 300) throw new PeyaError('bad_request', 'Invalid speed');
    const at = Date.parse(ping.at);
    if (!Number.isFinite(at)) throw new PeyaError('bad_request', 'Invalid time');
    if (at > this.now().getTime() + 5 * 60 * 1000) throw new PeyaError('bad_request', 'Time is in the future');
    const s = this.state.get(v.id)!;
    if (s.last && at <= Date.parse(s.last.at)) return; // late or duplicate ping
    const prev = s.last;
    s.last = { ...ping, lat: round6(ping.lat), lng: round6(ping.lng) };
    const driver = v.driverId ? this.drivers.get(v.driverId) : undefined;
    const p = { lat: ping.lat, lng: ping.lng };

    // Distance today.
    const day = ping.at.slice(0, 10);
    if (s.dayKm.day !== day) s.dayKm = { day, km: 0 };
    const stepKm = prev ? haversineKm(prev.lat, prev.lng, ping.lat, ping.lng) : 0;
    s.dayKm.km += stepKm;

    // Speeding: one alert per episode, cleared 5 km/h under the limit.
    if (ping.speedKph > v.speedLimitKph && !s.speeding) {
      s.speeding = true;
      if (s.trip) s.trip.speedingEvents++;
      this.alert(v, driver, 'speeding', ping, `${Math.round(ping.speedKph)} km/h in a ${v.speedLimitKph} km/h limit`);
    } else if (ping.speedKph <= v.speedLimitKph - 5) {
      s.speeding = false;
    }

    // Geofences: alert on the transition only.
    for (const g of this.fences.filter((x) => x.orgId === v.orgId)) {
      const inside = haversineKm(g.center.lat, g.center.lng, p.lat, p.lng) * 1000 <= g.radiusM;
      const was = s.inside.get(g.id);
      s.inside.set(g.id, inside);
      if (was === undefined || was === inside) continue;
      if (g.rule === 'stay_inside' && !inside) this.alert(v, driver, 'geofence_exit', ping, `Left ${g.name}`);
      if (g.rule === 'keep_out' && inside) this.alert(v, driver, 'geofence_enter', ping, `Entered ${g.name}`);
    }

    // Trips: start when moving, end after two minutes standing still.
    const moving = ping.speedKph > 3;
    if (moving && !s.trip) {
      s.trip = { id: `trp_${v.id.slice(4)}_${++this.seq}`, vehicleId: v.id, driverId: driver?.id, driverName: driver?.name, startAt: prev?.at ?? ping.at, endAt: ping.at, distanceKm: 0, maxSpeedKph: 0, avgSpeedKph: 0, speedingEvents: s.speeding ? 1 : 0, path: prev ? [{ lat: prev.lat, lng: prev.lng }] : [], open: true, pings: 0, stillSec: 0 };
    }
    if (s.trip) {
      const t = s.trip;
      t.endAt = ping.at;
      t.distanceKm += stepKm;
      t.maxSpeedKph = Math.max(t.maxSpeedKph, ping.speedKph);
      t.path.push({ lat: s.last.lat, lng: s.last.lng });
      if (t.path.length > MAX_PATH) t.path = t.path.filter((_, i) => i % 2 === 0 || i === t.path.length - 1);
      t.stillSec = moving ? 0 : t.stillSec + (prev ? (at - Date.parse(prev.at)) / 1000 : 0);
      if (t.stillSec >= TRIP_END_STILL_SEC) {
        s.trips.push(publicTrip({ ...t, open: false }));
        if (s.trips.length > MAX_TRIPS) s.trips.shift();
        s.trip = undefined;
      }
    }
  }

  /** Generate simulated pings up to now for every simulated vehicle. */
  tick(): void {
    const now = this.now().getTime();
    for (let t = this.simulatedUntil + this.interval; t <= now; t += this.interval) {
      for (const v of this.vehicles.values()) {
        if (v.sim) this.ingest(simulatedPing(v, t));
      }
      this.simulatedUntil = t;
    }
  }

  // ---------- internals ----------

  private vehicle(orgId: string, vehicleId: string): FleetVehicle {
    const v = this.vehicles.get(vehicleId);
    if (!v || v.orgId !== orgId) throw new PeyaError('not_found', 'Vehicle not found', 404);
    return v;
  }

  private orgVehicles(orgId: string): FleetVehicle[] {
    return [...this.vehicles.values()].filter((v) => v.orgId === orgId);
  }

  private live(v: FleetVehicle): VehicleLive {
    const { sim, ...rest } = v;
    const s = this.state.get(v.id)!;
    const age = s.last ? this.now().getTime() - Date.parse(s.last.at) : Infinity;
    const status: VehicleStatus = age > 10 * 60 * 1000 ? 'offline' : s.last!.speedKph > 3 ? 'moving' : s.last!.ignition === false ? 'parked' : 'idle';
    const today = this.now().toISOString().slice(0, 10);
    return {
      ...rest,
      simulated: !!sim,
      driver: v.driverId ? this.drivers.get(v.driverId) : undefined,
      last: s.last,
      status,
      todayKm: s.dayKm.day === today ? Math.round(s.dayKm.km * 10) / 10 : 0,
      inside: [...s.inside].filter(([, inside]) => inside).map(([id]) => id),
    };
  }

  private alert(v: FleetVehicle, driver: FleetDriver | undefined, kind: AlertKind, ping: Ping, message: string): void {
    this.alerts.push({
      id: `alr_${String(++this.seq).padStart(6, '0')}`,
      orgId: v.orgId,
      vehicleId: v.id,
      plate: v.plate,
      driverName: driver?.name,
      kind,
      at: ping.at,
      message,
      lat: round6(ping.lat),
      lng: round6(ping.lng),
      speedKph: Math.round(ping.speedKph),
      acknowledged: false,
    });
    if (this.alerts.length > MAX_ALERTS) this.alerts.shift();
  }
}

/**
 * Where a simulated vehicle is at time t. Each cycle it drives its loop once
 * (speed varies minute to minute, faster on open road for "speeder" cars) and
 * then parks at the start for a while. Pure, so any time can be recomputed.
 */
export function simulatedPing(v: FleetVehicle, t: number): Ping {
  const sim = v.sim!;
  const path = loopPath(sim.waypoints);
  const loopKm = pathKm(path);
  const driveMin = Math.max(4, Math.ceil((loopKm / sim.cruiseKph) * 60));
  const cycleMin = driveMin + sim.parkMin;
  const phase = noise(`${v.id}:phase`) * cycleMin;
  const mins = t / 60000 + phase;
  const cycle = Math.floor(mins / cycleMin);
  const within = mins - cycle * cycleMin;
  const base = { deviceId: v.deviceId, at: new Date(t).toISOString() };
  if (within >= driveMin) {
    const p = along(path, 0);
    return { ...base, lat: p.lat, lng: p.lng, speedKph: 0, heading: p.heading, ignition: false };
  }
  // Speed factor per minute of this cycle, scaled so the loop takes exactly driveMin.
  const factors = Array.from({ length: driveMin }, (_, m) => {
    const n = noise(`${v.id}:${cycle}:${m}`);
    const burst = sim.speeder && n > 0.82 ? 1.45 : 1;
    const jam = n < 0.08 ? 0.15 : 1;
    return (0.7 + n * 0.55) * burst * jam;
  });
  const total = factors.reduce((a, b) => a + b, 0);
  const kmPerUnit = loopKm / total;
  const m = Math.floor(within);
  let km = 0;
  for (let i = 0; i < m; i++) km += factors[i]! * kmPerUnit;
  km += factors[m]! * kmPerUnit * (within - m);
  const p = along(path, km);
  const speedKph = factors[m]! * kmPerUnit * 60;
  return { ...base, lat: p.lat, lng: p.lng, speedKph: Math.round(speedKph * 10) / 10, heading: p.heading, ignition: true };
}

function publicTrip(t: Trip & { pings?: number; stillSec?: number }): Trip {
  const { pings: _p, stillSec: _s, ...trip } = t;
  const hours = (Date.parse(trip.endAt) - Date.parse(trip.startAt)) / 3600000;
  return {
    ...trip,
    path: [...trip.path],
    distanceKm: Math.round(trip.distanceKm * 10) / 10,
    maxSpeedKph: Math.round(trip.maxSpeedKph),
    avgSpeedKph: hours > 0 ? Math.round(trip.distanceKm / hours) : 0,
  };
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
