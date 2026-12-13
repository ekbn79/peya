import { PeyaError } from './errors';
import { along, headingDeg, noise, pathKm, roadPath, type LatLng } from './geo';
import { haversineKm } from './places';
import type { PayMethod, PeyaService, ServiceQuote, Txn } from './service';

/**
 * Ride-hailing for MobiPeya: fares shown before you book, nearby drivers on a
 * map, live driver tracking and payment from the wallet, a linked mobile money
 * account or a stablecoin. Driver GPS is simulated in the demo; in production
 * the driver app posts its location (see `updateDriverLocation`).
 */

export type RideClass = 'bicycle' | 'kabaza' | 'go' | 'comfort' | 'van';
export type ServiceKind = 'ride' | 'delivery';
export type ParcelSize = 'small' | 'medium' | 'large';

export interface RideClassInfo {
  id: RideClass;
  label: string;
  description: string;
  seats: number;
  /** All prices in home currency minor units. */
  base: number;
  perKm: number;
  perMin: number;
  minimum: number;
  /** Average city speed used for time estimates. */
  speedKph: number;
  /** Longest trip this class takes. */
  maxKm: number;
  /** Parcel sizes this class can carry for deliveries. */
  parcels: ParcelSize[];
}

/** Sample Malawi fares (MWK). Real fares are back-office configuration. */
export const RIDE_CLASSES: Record<RideClass, RideClassInfo> = {
  bicycle: { id: 'bicycle', label: 'Kabaza bicycle', description: 'Bicycle taxi for short hops, one passenger', seats: 1, base: 20000, perKm: 25000, perMin: 0, minimum: 50000, speedKph: 13, maxKm: 8, parcels: ['small'] },
  kabaza: { id: 'kabaza', label: 'Kabaza motorbike', description: 'Motorbike taxi, one passenger, helmet provided', seats: 1, base: 50000, perKm: 35000, perMin: 0, minimum: 100000, speedKph: 28, maxKm: 40, parcels: ['small', 'medium'] },
  go: { id: 'go', label: 'Go', description: 'Everyday car, up to 4', seats: 4, base: 150000, perKm: 80000, perMin: 4000, minimum: 300000, speedKph: 24, maxKm: 150, parcels: ['small', 'medium', 'large'] },
  comfort: { id: 'comfort', label: 'Comfort', description: 'Newer car, more legroom', seats: 4, base: 250000, perKm: 110000, perMin: 6000, minimum: 500000, speedKph: 24, maxKm: 150, parcels: [] },
  van: { id: 'van', label: 'Van', description: 'Up to 7 people or bulky goods', seats: 7, base: 350000, perKm: 140000, perMin: 8000, minimum: 700000, speedKph: 22, maxKm: 150, parcels: ['medium', 'large'] },
};
export const RIDE_CLASS_IDS = Object.keys(RIDE_CLASSES) as RideClass[];

export const BOOKING_FEE = 30000;
/** Extra charge for deliveries by parcel size (MWK minor units). */
export const PARCEL_SURCHARGE: Record<ParcelSize, number> = { small: 0, medium: 30000, large: 80000 };
export const PARCEL_LABEL: Record<ParcelSize, string> = { small: 'Small (fits in a bag)', medium: 'Medium (a box up to 10 kg)', large: 'Large (up to 50 kg)' };
/** Fares are rounded up to a whole MWK 100 so cash-like amounts stay simple. */
const ROUND_TO = 10000;
/** MobiPeya's commission from the driver, in basis points of the fare. */
export const RIDE_COMMISSION_BPS = 1500;
const ESCROW = 'sys:ride-escrow';
const ESCROW_PARTY = { id: ESCROW, name: 'MobiPeya Rides' };
/** How long a driver using the app has to accept before the ride goes to someone else (real seconds). */
const OFFER_TIMEOUT_MS = 45_000;
/** Simulated wait at pickup before an autopilot driver starts the trip (simulated seconds). */
const PICKUP_WAIT_SEC = 40;
const SEARCH_RADIUS_KM = 10;

export interface Stop extends LatLng {
  name: string;
}

export interface FareEstimate {
  rideClass: RideClass;
  kind: ServiceKind;
  parcelSize?: ParcelSize;
  distanceKm: number;
  durationMin: number;
  lines: Array<{ label: string; amount: number }>;
  /** Total fare in home currency minor units. Fixed once booked. */
  fare: number;
}

export function estimateFare(rideClass: RideClass, pickup: LatLng, dropoff: LatLng, parcelSize?: ParcelSize): FareEstimate {
  const c = RIDE_CLASSES[rideClass];
  const distanceKm = Math.round(pathKm(roadPath(pickup, dropoff)) * 10) / 10;
  const durationMin = Math.max(2, Math.round((distanceKm / c.speedKph) * 60));
  const lines: FareEstimate['lines'] = [
    { label: 'Base fare', amount: c.base },
    { label: `Distance, ${distanceKm} km`, amount: Math.round(distanceKm * c.perKm) },
  ];
  if (c.perMin > 0) lines.push({ label: `Time, about ${durationMin} min`, amount: durationMin * c.perMin });
  const ride = lines.reduce((a, l) => a + l.amount, 0);
  if (ride < c.minimum) lines.push({ label: 'Minimum fare top-up', amount: c.minimum - ride });
  if (parcelSize && PARCEL_SURCHARGE[parcelSize] > 0) lines.push({ label: `Parcel, ${parcelSize}`, amount: PARCEL_SURCHARGE[parcelSize] });
  lines.push({ label: 'Booking fee', amount: BOOKING_FEE });
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  const fare = Math.ceil(subtotal / ROUND_TO) * ROUND_TO;
  if (fare > subtotal) lines.push({ label: 'Rounded up to MWK 100', amount: fare - subtotal });
  return { rideClass, kind: parcelSize ? 'delivery' : 'ride', parcelSize, distanceKm, durationMin, lines, fare };
}

export interface RideVehicle {
  make: string;
  model: string;
  colour: string;
  plate: string;
}

export interface Driver {
  id: string;
  /** Ledger account that receives payouts (a MobiPeya wallet). */
  accountId: string;
  name: string;
  phone: string;
  city: string;
  rideClass: RideClass;
  vehicle: RideVehicle;
  rating: number;
  trips: number;
  /** Where the driver waits between rides. */
  home: LatLng;
  /** true: the demo drives this car. false: a person accepts and drives in the driver app. */
  autopilot: boolean;
  online: boolean;
}

export type RideStatus = 'offered' | 'arriving' | 'arrived' | 'in_trip' | 'completed' | 'cancelled' | 'no_driver';
export const ACTIVE_STATUSES: RideStatus[] = ['offered', 'arriving', 'arrived', 'in_trip'];

export interface Parcel {
  size: ParcelSize;
  description: string;
  receiverName: string;
  receiverPhone: string;
  /** Code the receiver gives the driver at hand-over: the proof of delivery. */
  deliveryCode: string;
  /** Public tracking id the sender can share with the receiver. */
  trackingId: string;
  proof?: { method: 'code' | 'simulated'; at: string; receivedBy: string };
}

export interface Ride {
  id: string;
  kind: ServiceKind;
  parcel?: Parcel;
  riderId: string;
  riderName: string;
  city: string;
  rideClass: RideClass;
  pickup: Stop;
  dropoff: Stop;
  estimate: FareEstimate;
  payment: ServiceQuote;
  paymentTxnId: string;
  payoutTxnId?: string;
  refundTxnId?: string;
  status: RideStatus;
  driverId?: string;
  /** Where the driver was when they took the ride. */
  driverStart?: LatLng;
  pickupEtaMin?: number;
  declined: string[];
  /** Four digits the rider tells the driver, so they get in the right car. */
  tripCode: string;
  requestedAt: string;
  offeredAt?: string;
  acceptedAt?: string;
  arrivedAt?: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancelledBy?: 'rider' | 'system';
}

export interface DriverPublic {
  id: string;
  name: string;
  phone: string;
  rideClass: RideClass;
  vehicle: RideVehicle;
  rating: number;
  trips: number;
}

export interface RideView extends Ride {
  driver?: DriverPublic;
  driverPosition?: LatLng & { heading: number };
  /** Minutes until pickup (arriving) or drop-off (in trip). */
  etaMin?: number;
  /** 0..1 along the current leg. */
  progress: number;
  /** What the driver gets after commission (shown in the driver app). */
  driverEarning: number;
}

export interface NearbyDriver {
  id: string;
  name: string;
  rideClass: RideClass;
  vehicle: RideVehicle;
  rating: number;
  position: LatLng & { heading: number };
  distanceKm: number;
  etaMin: number;
}

export interface RideOptions {
  drivers: Driver[];
  places: Array<Stop & { city: string }>;
  /** How much faster than real time simulated cars move. Default 10. */
  simSpeed?: number;
}

export interface DriverDashboard {
  driver: DriverPublic & { online: boolean; city: string; autopilot: boolean };
  offer?: RideView;
  active?: RideView;
  earningsToday: number;
  tripsToday: number;
  recent: RideView[];
  position: LatLng & { heading: number };
}

export class RideService {
  private drivers = new Map<string, Driver>();
  private rides: Ride[] = [];
  /** Where each idle driver's wandering loop restarts, and when. */
  private anchors = new Map<string, { at: number; home: LatLng }>();
  private seq = 0;
  readonly simSpeed: number;
  readonly places: Array<Stop & { city: string }>;

  constructor(
    private readonly peya: PeyaService,
    opts: RideOptions,
    private readonly now: () => Date,
  ) {
    this.simSpeed = opts.simSpeed ?? 10;
    this.places = opts.places;
    for (const d of opts.drivers) {
      this.drivers.set(d.id, { ...d });
      this.anchors.set(d.id, { at: 0, home: d.home });
    }
  }

  // ---------- rider ----------

  estimates(pickup: LatLng, dropoff: LatLng, parcelSize?: ParcelSize): Array<FareEstimate & { info: RideClassInfo; nearestEtaMin?: number }> {
    checkPoint(pickup);
    checkPoint(dropoff);
    if (haversineKm(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng) < 0.2) throw new PeyaError('too_short', 'Pick a drop-off further from the pickup');
    if (haversineKm(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng) > 150) throw new PeyaError('too_far', 'Trips are limited to 150 km');
    this.tick();
    const near = this.available(pickup.lat, pickup.lng);
    const km = pathKm(roadPath(pickup, dropoff));
    return RIDE_CLASS_IDS.filter((id) => RIDE_CLASSES[id].maxKm >= km && (!parcelSize || RIDE_CLASSES[id].parcels.includes(parcelSize))).map((id) => ({
      ...estimateFare(id, pickup, dropoff, parcelSize),
      info: RIDE_CLASSES[id],
      nearestEtaMin: near.find((d) => d.rideClass === id)?.etaMin,
    }));
  }

  quote(fare: number, method: PayMethod): ServiceQuote {
    return this.peya.serviceQuote(fare, method);
  }

  nearbyDrivers(lat: number, lng: number, rideClass?: RideClass): NearbyDriver[] {
    this.tick();
    return this.available(lat, lng, rideClass);
  }

  private available(lat: number, lng: number, rideClass?: RideClass): NearbyDriver[] {
    const busy = new Set(this.rides.filter((r) => ACTIVE_STATUSES.includes(r.status)).map((r) => r.driverId));
    const t = this.now().getTime();
    return [...this.drivers.values()]
      .filter((d) => d.online && !busy.has(d.id) && (!rideClass || d.rideClass === rideClass))
      .map((d) => {
        const position = this.idlePosition(d, t);
        const distanceKm = Math.round(haversineKm(lat, lng, position.lat, position.lng) * 10) / 10;
        return {
          id: d.id,
          name: firstName(d.name),
          rideClass: d.rideClass,
          vehicle: d.vehicle,
          rating: d.rating,
          position,
          distanceKm,
          etaMin: etaMin(position, { lat, lng }, d.rideClass),
        };
      })
      .filter((d) => d.distanceKm <= SEARCH_RADIUS_KM)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  request(
    userId: string,
    input: { pickup: Stop; dropoff: Stop; rideClass: RideClass; method: PayMethod; parcel?: { size: ParcelSize; description: string; receiverName: string; receiverPhone: string } },
    idempotencyKey?: string,
  ): RideView {
    this.tick();
    if (idempotencyKey) {
      const prior = this.rides.find((r) => r.riderId === userId && r.id === this.idem.get(`${userId}:${idempotencyKey}`));
      if (prior) return this.view(prior);
    }
    if (this.rides.some((r) => r.riderId === userId && ACTIVE_STATUSES.includes(r.status))) {
      throw new PeyaError('ride_in_progress', 'You already have a ride in progress', 409);
    }
    checkPoint(input.pickup);
    checkPoint(input.dropoff);
    const info = RIDE_CLASSES[input.rideClass];
    if (!info) throw new PeyaError('bad_request', 'Unknown ride type');
    const parcel = input.parcel;
    if (parcel && !info.parcels.includes(parcel.size)) throw new PeyaError('parcel_too_big', `${info.label} cannot carry a ${parcel.size} parcel`);
    const estimate = estimateFare(input.rideClass, input.pickup, input.dropoff, parcel?.size);
    if (estimate.distanceKm < 0.2) throw new PeyaError('too_short', 'Pick a drop-off further from the pickup');
    if (estimate.distanceKm > info.maxKm) throw new PeyaError('too_far', `${info.label} trips are limited to ${info.maxKm} km`);
    const user = this.peya.getUser(userId);
    const id = `ride_${String(++this.seq).padStart(5, '0')}`;
    // Charge up front into escrow: the fare is fixed, and the driver is paid on drop-off.
    const payment = this.peya.collect({
      kind: 'ride_payment',
      userId,
      account: ESCROW,
      to: ESCROW_PARTY,
      amount: estimate.fare,
      method: input.method,
      reference: `${parcel ? 'DLV' : 'RIDE'}-${id.slice(5)}`,
      idempotencyKey: idempotencyKey ? `ride:${idempotencyKey}` : undefined,
    });
    const seed = `${id}:${payment.id}:${this.now().toISOString()}`;
    const ride: Ride = {
      id,
      kind: parcel ? 'delivery' : 'ride',
      parcel: parcel && {
        size: parcel.size,
        description: parcel.description.slice(0, 120),
        receiverName: parcel.receiverName.slice(0, 60),
        receiverPhone: parcel.receiverPhone.slice(0, 20),
        deliveryCode: String(Math.floor(noise(`${seed}:pod`) * 9000) + 1000),
        trackingId: `trk_${Math.floor(noise(`${seed}:trk`) * 36 ** 6).toString(36).padStart(6, '0')}${String(this.seq).padStart(3, '0')}`,
      },
      riderId: userId,
      riderName: user.name,
      city: cityOf(input.pickup, this.places),
      rideClass: input.rideClass,
      pickup: { name: input.pickup.name.slice(0, 80), lat: input.pickup.lat, lng: input.pickup.lng },
      dropoff: { name: input.dropoff.name.slice(0, 80), lat: input.dropoff.lat, lng: input.dropoff.lng },
      estimate,
      payment: this.peya.serviceQuote(estimate.fare, input.method),
      paymentTxnId: payment.id,
      status: 'offered',
      declined: [],
      tripCode: String(Math.floor(noise(seed) * 9000) + 1000),
      requestedAt: this.now().toISOString(),
    };
    this.rides.push(ride);
    if (idempotencyKey) this.idem.set(`${userId}:${idempotencyKey}`, id);
    this.dispatch(ride);
    return this.view(ride);
  }
  private idem = new Map<string, string>();

  current(userId: string): RideView | null {
    this.tick();
    const r = [...this.rides].reverse().find((x) => x.riderId === userId && (ACTIVE_STATUSES.includes(x.status) || recent(x, this.now())));
    return r ? this.view(r) : null;
  }

  get(userId: string, rideId: string): RideView {
    this.tick();
    const r = this.rides.find((x) => x.id === rideId);
    const driver = r?.driverId ? this.drivers.get(r.driverId) : undefined;
    if (!r || (r.riderId !== userId && driver?.accountId !== userId)) throw new PeyaError('not_found', 'Ride not found', 404);
    return r.riderId === userId ? this.view(r) : this.forDriver(this.view(r));
  }

  history(userId: string): RideView[] {
    this.tick();
    return this.rides.filter((r) => r.riderId === userId).slice(-30).reverse().map((r) => this.view(r));
  }

  cancel(userId: string, rideId: string): RideView {
    this.tick();
    const r = this.rides.find((x) => x.id === rideId && x.riderId === userId);
    if (!r) throw new PeyaError('not_found', 'Ride not found', 404);
    if (!['offered', 'arriving', 'arrived'].includes(r.status)) throw new PeyaError('cannot_cancel', 'This ride can no longer be cancelled', 409);
    this.refund(r, 'rider');
    return this.view(r);
  }

  // ---------- driver ----------

  driverFor(userId: string): Driver {
    const d = [...this.drivers.values()].find((x) => x.accountId === userId);
    if (!d) throw new PeyaError('not_a_driver', 'This account is not registered as a driver', 403);
    return d;
  }

  isDriver(userId: string): boolean {
    return [...this.drivers.values()].some((x) => x.accountId === userId);
  }

  driverDashboard(userId: string): DriverDashboard {
    this.tick();
    const d = this.driverFor(userId);
    const mine = this.rides.filter((r) => r.driverId === d.id);
    const today = this.now().toISOString().slice(0, 10);
    const doneToday = mine.filter((r) => r.status === 'completed' && r.completedAt?.startsWith(today));
    const offer = mine.find((r) => r.status === 'offered');
    const active = mine.find((r) => ['arriving', 'arrived', 'in_trip'].includes(r.status));
    return {
      driver: { ...publicDriver(d), online: d.online, city: d.city, autopilot: d.autopilot },
      offer: offer && this.forDriver(this.view(offer)),
      active: active && this.forDriver(this.view(active)),
      earningsToday: doneToday.reduce((a, r) => a + this.driverEarning(r), 0),
      tripsToday: doneToday.length,
      recent: mine.filter((r) => r.status === 'completed').slice(-10).reverse().map((r) => this.forDriver(this.view(r))),
      position: active ? this.view(active).driverPosition! : this.idlePosition(d, this.now().getTime()),
    };
  }

  /** Going online from the driver app hands the car to a person: the demo stops driving it. */
  setOnline(userId: string, online: boolean): DriverDashboard {
    const d = this.driverFor(userId);
    if (!online && this.rides.some((r) => r.driverId === d.id && ['arriving', 'arrived', 'in_trip'].includes(r.status))) {
      throw new PeyaError('ride_in_progress', 'Finish your current ride first', 409);
    }
    this.tick();
    d.online = online;
    d.autopilot = false;
    if (!online) {
      for (const r of this.rides.filter((x) => x.driverId === d.id && x.status === 'offered')) this.decline(r);
    }
    return this.driverDashboard(userId);
  }

  driverAction(userId: string, rideId: string, action: 'accept' | 'decline' | 'arrived' | 'start' | 'complete', deliveryCode?: string): DriverDashboard {
    this.tick();
    const d = this.driverFor(userId);
    const r = this.rides.find((x) => x.id === rideId && x.driverId === d.id);
    if (!r) throw new PeyaError('not_found', 'Ride not found', 404);
    const nowIso = this.now().toISOString();
    const need = (s: RideStatus) => {
      if (r.status !== s) throw new PeyaError('wrong_state', `The ride is ${r.status.replace('_', ' ')}`, 409);
    };
    if (action === 'accept') {
      need('offered');
      this.accept(r, d, this.now().getTime());
    } else if (action === 'decline') {
      need('offered');
      this.decline(r);
    } else if (action === 'arrived') {
      need('arriving');
      r.arrivedAt = nowIso;
      r.status = 'arrived';
    } else if (action === 'start') {
      need('arrived');
      r.startedAt = nowIso;
      r.status = 'in_trip';
    } else {
      need('in_trip');
      if (r.parcel) {
        if (deliveryCode !== r.parcel.deliveryCode) throw new PeyaError('wrong_code', 'That delivery code is not right. Ask the receiver for the 4-digit code.');
        r.parcel.proof = { method: 'code', at: nowIso, receivedBy: r.parcel.receiverName };
      }
      this.complete(r, this.now().getTime());
    }
    return this.driverDashboard(userId);
  }

  // ---------- simulation and state ----------

  /** Advance every active ride to where it should be now. Safe to call often. */
  tick(): void {
    const t = this.now().getTime();
    for (const r of this.rides) {
      for (let guard = 0; guard < 6; guard++) {
        const before = r.status;
        this.step(r, t);
        if (r.status === before) break;
      }
    }
  }

  private step(r: Ride, t: number): void {
    const d = r.driverId ? this.drivers.get(r.driverId) : undefined;
    if (!d) return;
    const S = this.simSpeed;
    if (r.status === 'offered') {
      if (d.autopilot) this.accept(r, d, Date.parse(r.offeredAt!));
      else if (t - Date.parse(r.offeredAt!) > OFFER_TIMEOUT_MS || !d.online) this.decline(r);
      return;
    }
    if (!d.autopilot) return;
    if (r.status === 'arriving') {
      const arrive = Date.parse(r.acceptedAt!) + (this.legKm(r.driverStart!, r.pickup) / speedKmPerSec(r.rideClass) / S) * 1000;
      if (t >= arrive) {
        r.status = 'arrived';
        r.arrivedAt = new Date(arrive).toISOString();
      }
    } else if (r.status === 'arrived') {
      const start = Date.parse(r.arrivedAt!) + (PICKUP_WAIT_SEC / S) * 1000;
      if (t >= start) {
        r.status = 'in_trip';
        r.startedAt = new Date(start).toISOString();
      }
    } else if (r.status === 'in_trip') {
      const end = Date.parse(r.startedAt!) + ((r.estimate.durationMin * 60) / S) * 1000;
      if (t >= end) {
        if (r.parcel) r.parcel.proof = { method: 'simulated', at: new Date(end).toISOString(), receivedBy: r.parcel.receiverName };
        this.complete(r, end);
      }
    }
  }

  private dispatch(r: Ride): void {
    const at = this.now().getTime();
    const candidates = this.available(r.pickup.lat, r.pickup.lng, r.rideClass).filter((d) => !r.declined.includes(d.id));
    const pick = candidates[0];
    if (!pick) {
      r.status = 'no_driver';
      this.refund(r, 'system');
      return;
    }
    r.driverId = pick.id;
    r.status = 'offered';
    r.offeredAt = new Date(at).toISOString();
    const d = this.drivers.get(pick.id)!;
    if (d.autopilot) this.accept(r, d, at);
  }

  private accept(r: Ride, d: Driver, at: number): void {
    r.status = 'arriving';
    r.acceptedAt = new Date(at).toISOString();
    r.driverStart = stripHeading(this.idlePosition(d, at));
    r.pickupEtaMin = etaMin(r.driverStart, r.pickup, r.rideClass);
  }

  private decline(r: Ride): void {
    if (r.driverId) r.declined.push(r.driverId);
    r.driverId = undefined;
    r.offeredAt = undefined;
    this.dispatch(r);
  }

  private complete(r: Ride, at: number): void {
    const d = this.drivers.get(r.driverId!)!;
    r.status = 'completed';
    r.completedAt = new Date(at).toISOString();
    const payout = this.peya.transfer({
      kind: 'ride_payout',
      fromAccount: ESCROW,
      from: ESCROW_PARTY,
      toAccount: d.accountId,
      to: { id: d.accountId, name: d.name },
      amount: r.estimate.fare,
      commission: { bps: RIDE_COMMISSION_BPS, label: `MobiPeya commission (${RIDE_COMMISSION_BPS / 100}%)` },
      reference: ref(r),
      idempotencyKey: `payout-${r.id}`,
    });
    r.payoutTxnId = payout.id;
    d.trips += 1;
    // The car now waits where it dropped the rider off.
    this.anchors.set(d.id, { at, home: { lat: r.dropoff.lat, lng: r.dropoff.lng } });
  }

  private refund(r: Ride, by: 'rider' | 'system'): void {
    if (by === 'rider' || r.status !== 'no_driver') r.status = 'cancelled';
    r.cancelledAt = this.now().toISOString();
    r.cancelledBy = by;
    const refund = this.peya.transfer({
      kind: 'ride_refund',
      fromAccount: ESCROW,
      from: ESCROW_PARTY,
      toAccount: r.riderId,
      to: { id: r.riderId, name: r.riderName },
      amount: r.estimate.fare,
      reference: ref(r),
      idempotencyKey: `refund-${r.id}`,
    });
    r.refundTxnId = refund.id;
    for (const fn of this.refundListeners) fn(r);
  }

  private refundListeners: Array<(r: Ride) => void> = [];
  /** Called when a ride or delivery is cancelled and its fare refunded. */
  onRefund(fn: (r: Ride) => void): void {
    this.refundListeners.push(fn);
  }

  private driverEarning(r: Ride): number {
    return r.estimate.fare - Math.floor((r.estimate.fare * RIDE_COMMISSION_BPS + 5000) / 10000);
  }

  private legKm(a: LatLng, b: LatLng): number {
    return pathKm(roadPath(a, b));
  }

  /** Simulated GPS for a free car: a slow loop of about 400 m around where it last stopped. */
  private idlePosition(d: Driver, t: number): LatLng & { heading: number } {
    const anchor = this.anchors.get(d.id)!;
    const simSec = ((t - anchor.at) / 1000) * this.simSpeed;
    const period = 900 + noise(d.id) * 600;
    const theta = (2 * Math.PI * simSec) / period + (anchor.at === 0 ? noise(`${d.id}:phase`) * 2 * Math.PI : 0);
    const r = 0.0035;
    const p = { lat: anchor.home.lat + r * Math.sin(theta), lng: anchor.home.lng + r * (1 - Math.cos(theta)) };
    const next = { lat: anchor.home.lat + r * Math.sin(theta + 0.05), lng: anchor.home.lng + r * (1 - Math.cos(theta + 0.05)) };
    return { lat: round6(p.lat), lng: round6(p.lng), heading: headingDeg(p, next) };
  }

  private view(r: Ride): RideView {
    const d = r.driverId ? this.drivers.get(r.driverId) : undefined;
    const t = this.now().getTime();
    const out: RideView = { ...r, parcel: r.parcel && { ...r.parcel }, declined: [...r.declined], progress: 0, driverEarning: this.driverEarning(r), driver: d ? publicDriver(d) : undefined };
    if (!d) return out;
    const kmPerSec = speedKmPerSec(r.rideClass) * this.simSpeed;
    if (r.status === 'offered') {
      out.driverPosition = this.idlePosition(d, t);
      out.etaMin = etaMin(out.driverPosition, r.pickup, r.rideClass);
    } else if (r.status === 'arriving') {
      const path = roadPath(r.driverStart!, r.pickup);
      const total = pathKm(path);
      const done = Math.min(total * 0.98, ((t - Date.parse(r.acceptedAt!)) / 1000) * kmPerSec);
      out.driverPosition = along(path, done);
      out.progress = total > 0 ? done / total : 1;
      out.etaMin = Math.max(1, Math.round(((total - done) / speedKmPerSec(r.rideClass)) / 60));
    } else if (r.status === 'arrived') {
      out.driverPosition = { ...stripHeading(r.pickup), heading: 0 };
      out.progress = 1;
      out.etaMin = 0;
    } else if (r.status === 'in_trip') {
      const path = roadPath(r.pickup, r.dropoff);
      const total = pathKm(path);
      const done = Math.min(total * 0.99, ((t - Date.parse(r.startedAt!)) / 1000) * kmPerSec);
      out.driverPosition = along(path, done);
      out.progress = total > 0 ? done / total : 1;
      out.etaMin = Math.max(1, Math.round(((total - done) / speedKmPerSec(r.rideClass)) / 60));
    } else if (r.status === 'completed') {
      out.driverPosition = { ...stripHeading(r.dropoff), heading: 0 };
      out.progress = 1;
    }
    return out;
  }

  /** What anyone with the tracking link sees for a delivery: no codes, no phone numbers, no payment. */
  track(trackingId: string): TrackingView {
    this.tick();
    const r = this.rides.find((x) => x.parcel?.trackingId === trackingId);
    if (!r || !r.parcel) throw new PeyaError('not_found', 'No delivery with that tracking id', 404);
    const v = this.view(r);
    return {
      trackingId,
      status: r.status,
      size: r.parcel.size,
      from: r.pickup.name,
      to: r.dropoff.name,
      dropoff: { lat: r.dropoff.lat, lng: r.dropoff.lng },
      courier: v.driver ? { name: firstName(v.driver.name), vehicle: `${v.driver.vehicle.colour} ${v.driver.vehicle.make}`, rideClass: v.driver.rideClass } : undefined,
      position: ['arriving', 'arrived', 'in_trip'].includes(r.status) ? v.driverPosition : undefined,
      etaMin: r.status === 'in_trip' ? v.etaMin : undefined,
      deliveredAt: r.parcel.proof?.at,
      receivedBy: r.parcel.proof?.receivedBy,
    };
  }

  /** Strip what the driver must not see before hand-over (the delivery code). */
  forDriver(v: RideView): RideView {
    return v.parcel ? { ...v, parcel: { ...v.parcel, deliveryCode: '' } } : v;
  }

  /** Lets a real driver app report GPS for its car. The demo simulates this. */
  updateDriverLocation(userId: string, at: LatLng): void {
    checkPoint(at);
    const d = this.driverFor(userId);
    this.anchors.set(d.id, { at: this.now().getTime(), home: { lat: at.lat, lng: at.lng } });
  }

  receipts(r: RideView): { payment?: Txn; payout?: Txn; refund?: Txn } {
    return { payment: this.peya.findTxn(r.paymentTxnId), payout: r.payoutTxnId ? this.peya.findTxn(r.payoutTxnId) : undefined, refund: r.refundTxnId ? this.peya.findTxn(r.refundTxnId) : undefined };
  }
}

export interface TrackingView {
  trackingId: string;
  status: RideStatus;
  size: ParcelSize;
  from: string;
  to: string;
  dropoff: LatLng;
  courier?: { name: string; vehicle: string; rideClass: RideClass };
  position?: LatLng & { heading: number };
  etaMin?: number;
  deliveredAt?: string;
  receivedBy?: string;
}

function ref(r: Ride): string {
  return `${r.kind === 'delivery' ? 'DLV' : 'RIDE'}-${r.id.slice(5)}`;
}

function speedKmPerSec(c: RideClass): number {
  return RIDE_CLASSES[c].speedKph / 3600;
}

function etaMin(from: LatLng, to: LatLng, c: RideClass): number {
  return Math.max(1, Math.round((pathKm(roadPath(from, to)) / RIDE_CLASSES[c].speedKph) * 60));
}

function publicDriver(d: Driver): DriverPublic {
  return { id: d.id, name: d.name, phone: d.phone, rideClass: d.rideClass, vehicle: d.vehicle, rating: d.rating, trips: d.trips };
}

function firstName(n: string): string {
  return n.split(/\s+/)[0] ?? n;
}

function stripHeading(p: LatLng): LatLng {
  return { lat: p.lat, lng: p.lng };
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

function recent(r: Ride, now: Date): boolean {
  const end = r.completedAt ?? r.cancelledAt;
  return !!end && now.getTime() - Date.parse(end) < 2 * 60 * 1000;
}

function cityOf(p: LatLng, places: Array<LatLng & { city: string }>): string {
  let best = places[0]?.city ?? '';
  let km = Infinity;
  for (const x of places) {
    const d = haversineKm(p.lat, p.lng, x.lat, x.lng);
    if (d < km) {
      km = d;
      best = x.city;
    }
  }
  return best;
}

export function checkPoint(p: unknown): asserts p is LatLng {
  const x = p as LatLng | undefined;
  if (!x || typeof x.lat !== 'number' || typeof x.lng !== 'number' || !Number.isFinite(x.lat) || !Number.isFinite(x.lng) || Math.abs(x.lat) > 90 || Math.abs(x.lng) > 180) {
    throw new PeyaError('bad_request', 'A location needs a valid lat and lng');
  }
}

