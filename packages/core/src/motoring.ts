import { hashHex } from './chain';
import { bps } from './money';
import { PeyaError, type BillQuote, type Party, type PayMethod, type PeyaService, type Txn } from './service';

/**
 * Motoring services: motor, ride and parcel insurance, and road traffic
 * payments (vehicle licence, certificate of fitness, driver's licence and
 * traffic fines). Concept only: insurers and the road traffic authority are
 * simulated with sample prices. A live service needs an insurance
 * intermediary licence, agreements with each insurer, and an integration
 * agreement with the road traffic authority.
 */

export type VehicleClass = 'motorcycle' | 'private_car' | 'light_goods' | 'minibus' | 'heavy_goods';

export const VEHICLE_CLASS_LABEL: Record<VehicleClass, string> = {
  motorcycle: 'Motorcycle',
  private_car: 'Private car',
  light_goods: 'Light goods vehicle',
  minibus: 'Minibus',
  heavy_goods: 'Heavy goods vehicle',
};

export interface Vehicle {
  id: string;
  ownerId: string;
  plate: string;
  make: string;
  model: string;
  year: number;
  vehicleClass: VehicleClass;
  /** Estimated value in home minor units, used for comprehensive cover. */
  value: number;
  /** Vehicle licence (road tax) valid until, YYYY-MM-DD. */
  roadTaxExpiry: string;
  /** Certificate of fitness valid until, YYYY-MM-DD. */
  cofExpiry: string;
}

export interface DriverLicence {
  ownerId: string;
  number: string;
  classes: string[];
  expiry: string;
}

export interface Insurer {
  id: string;
  name: string;
  claimsLine: string;
  /** Annual third-party premium by vehicle class, minor units. */
  thirdParty: Record<VehicleClass, number>;
  /** Annual comprehensive premium as basis points of vehicle value, with a floor. */
  comprehensiveBps: number;
  comprehensiveMin: number;
  /** Comprehensive excess: basis points of the claim, with a floor. */
  excessBps: number;
  excessMin: number;
  /** Monthly ride cover premium and sum insured. */
  rideMonthly: number;
  rideSumInsured: number;
  /** Parcel cover in basis points of declared value, with a floor. */
  parcelBps: number;
  parcelMin: number;
}

export type CoverType = 'third_party' | 'comprehensive' | 'ride' | 'parcel';

export const COVER_LABEL: Record<CoverType, string> = {
  third_party: 'Motor third party',
  comprehensive: 'Motor comprehensive',
  ride: 'Ride cover',
  parcel: 'Parcel cover',
};

export interface InsuranceQuote {
  id: string;
  ownerId: string;
  insurerId: string;
  insurerName: string;
  cover: CoverType;
  vehicleId?: string;
  plate?: string;
  termMonths: number;
  start: string;
  end: string;
  premium: number;
  sumInsured?: number;
  excess?: string;
  parcel?: string;
  points: string[];
  expiresAt: string;
}

export interface Policy {
  id: string;
  number: string;
  ownerId: string;
  holder: string;
  insurerId: string;
  insurerName: string;
  cover: CoverType;
  vehicleId?: string;
  plate?: string;
  start: string;
  end: string;
  premium: number;
  sumInsured?: number;
  parcel?: string;
  txnId: string;
  verifyCode: string;
}

export type ClaimStatus = 'submitted' | 'approved' | 'rejected' | 'paid';

export interface Claim {
  id: string;
  number: string;
  ownerId: string;
  policyId: string;
  policyNumber: string;
  insurerName: string;
  incidentDate: string;
  description: string;
  amountClaimed: number;
  photos: string[];
  status: ClaimStatus;
  approvedAmount?: number;
  excess?: number;
  payoutTxnId?: string;
  history: Array<{ at: string; status: ClaimStatus; note: string }>;
}

export interface TrafficFine {
  reference: string;
  plate: string;
  offence: string;
  location: string;
  issuedAt: string;
  dueDate: string;
  amount: number;
  status: 'unpaid' | 'paid';
  receiptId?: string;
}

export type RoadServiceKind = 'road_tax' | 'cof' | 'driver_licence' | 'fine';
export type ReceiptKind = RoadServiceKind | 'insurance';

export const ROAD_SERVICE_LABEL: Record<ReceiptKind, string> = {
  road_tax: 'Vehicle licence (road tax)',
  cof: 'Certificate of fitness inspection',
  driver_licence: "Driver's licence renewal",
  fine: 'Traffic fine',
  insurance: 'Insurance premium',
};

export interface ServiceReceipt {
  id: string;
  number: string;
  ownerId: string;
  holder: string;
  kind: ReceiptKind;
  title: string;
  details: string[];
  plate?: string;
  amount: number;
  issuedAt: string;
  validUntil?: string;
  payee: string;
  txnId: string;
  verifyCode: string;
}

export interface CofBooking {
  id: string;
  ownerId: string;
  vehicleId: string;
  plate: string;
  station: string;
  date: string;
  status: 'booked' | 'passed';
  receiptId: string;
}

export interface Reminder {
  id: string;
  kind: 'road_tax' | 'cof' | 'insurance' | 'driver_licence' | 'fine';
  title: string;
  detail: string;
  dueDate: string;
  daysLeft: number;
  severity: 'overdue' | 'due_soon';
  vehicleId?: string;
}

export interface RoadFeeSchedule {
  /** Annual vehicle licence fee by class. */
  roadTax: Record<VehicleClass, number>;
  /** Share of the annual fee charged for shorter terms, in basis points. */
  termBps: Record<3 | 6 | 12, number>;
  cofInspection: Record<VehicleClass, number>;
  /** Months a passed COF lasts, by class. */
  cofMonths: Record<VehicleClass, number>;
  driverLicence: number;
  driverLicenceYears: number;
  inspectionStations: string[];
}

export interface Compliance {
  plate: string;
  vehicle: string;
  ok: boolean;
  insurance: { valid: boolean; cover?: string; until?: string; insurer?: string };
  roadTax: { valid: boolean; until: string };
  cof: { valid: boolean; until: string };
  unpaidFines: number;
}

export interface Verification {
  valid: boolean;
  kind?: 'policy' | 'receipt';
  title?: string;
  holder?: string;
  plate?: string;
  number?: string;
  issuer?: string;
  validFrom?: string;
  validUntil?: string;
  status?: string;
  reason?: string;
  checkedAt: string;
}

export interface MotoringSeed {
  insurers: Insurer[];
  fees: RoadFeeSchedule;
  vehicles: Vehicle[];
  licences: DriverLicence[];
  policies: Array<Omit<Policy, 'id' | 'number' | 'txnId' | 'verifyCode' | 'holder'>>;
  fines: TrafficFine[];
  /** Secret used to sign verification codes. Set from the environment in production. */
  verifySecret?: string;
}

export interface MotoringOverview {
  vehicles: Array<Vehicle & { compliance: Compliance }>;
  licence?: DriverLicence;
  policies: Policy[];
  claims: Claim[];
  fines: TrafficFine[];
  receipts: ServiceReceipt[];
  bookings: CofBooking[];
  reminders: Reminder[];
  insurers: Array<Pick<Insurer, 'id' | 'name' | 'claimsLine'>>;
  fees: RoadFeeSchedule;
}

export interface PaidResult<T> {
  txn: Txn;
  receipt: ServiceReceipt;
  item: T;
}

export const ROAD_AUTHORITY: Party = { id: 'sys:biller:road-authority', name: 'Road Traffic Authority (simulated)' };

const DAY = 24 * 60 * 60 * 1000;
const QUOTE_TTL_MS = 30 * 60 * 1000;
const MAX_PHOTOS = 3;
const MAX_PHOTO_CHARS = 400_000;

export class MotoringService {
  private insurers = new Map<string, Insurer>();
  private vehicles = new Map<string, Vehicle>();
  private licences = new Map<string, DriverLicence>();
  private policies: Policy[] = [];
  private quotes = new Map<string, InsuranceQuote>();
  private claims: Claim[] = [];
  private fines = new Map<string, TrafficFine>();
  private receipts: ServiceReceipt[] = [];
  private bookings: CofBooking[] = [];
  private done = new Map<string, unknown>();
  private readonly fees: RoadFeeSchedule;
  private readonly secret: string;
  private seq = 0;

  constructor(
    private readonly svc: PeyaService,
    seed: MotoringSeed,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.fees = seed.fees;
    this.secret = seed.verifySecret ?? 'peya-demo-verify-secret';
    seed.insurers.forEach((i) => this.insurers.set(i.id, i));
    seed.vehicles.forEach((v) => this.vehicles.set(v.id, { ...v }));
    seed.licences.forEach((l) => this.licences.set(l.ownerId, { ...l }));
    seed.fines.forEach((f) => this.fines.set(f.reference, { ...f }));
    for (const p of seed.policies) {
      const id = this.id('pol');
      this.policies.push({ ...p, id, number: policyNumber(p.insurerId, this.seq), holder: this.svc.getUser(p.ownerId).name, txnId: 'opening', verifyCode: this.sign('P', id) });
    }
  }

  // ---------- reads ----------

  overview(userId: string): MotoringOverview {
    const vehicles = this.myVehicles(userId);
    const plates = new Set(vehicles.map((v) => v.plate));
    return {
      vehicles: vehicles.map((v) => ({ ...v, compliance: this.compliance(v.plate) })),
      licence: this.licences.get(userId),
      policies: this.policies.filter((p) => p.ownerId === userId).slice().reverse(),
      claims: this.claims.filter((c) => c.ownerId === userId).slice().reverse(),
      fines: [...this.fines.values()].filter((f) => plates.has(f.plate)),
      receipts: this.receipts.filter((r) => r.ownerId === userId).slice().reverse(),
      bookings: this.bookings.filter((b) => b.ownerId === userId).slice().reverse(),
      reminders: this.reminders(userId),
      insurers: [...this.insurers.values()].map(({ id, name, claimsLine }) => ({ id, name, claimsLine })),
      fees: this.fees,
    };
  }

  /** What is due in the next 30 days, or already overdue. */
  reminders(userId: string): Reminder[] {
    const out: Reminder[] = [];
    const add = (r: Omit<Reminder, 'daysLeft' | 'severity' | 'id'>) => {
      const daysLeft = daysBetween(this.today(), r.dueDate);
      if (daysLeft <= 30) out.push({ ...r, id: `${r.kind}:${r.vehicleId ?? userId}:${r.dueDate}`, daysLeft, severity: daysLeft < 0 ? 'overdue' : 'due_soon' });
    };
    for (const v of this.myVehicles(userId)) {
      add({ kind: 'road_tax', title: `Road tax for ${v.plate}`, detail: `${v.make} ${v.model}`, dueDate: v.roadTaxExpiry, vehicleId: v.id });
      add({ kind: 'cof', title: `Certificate of fitness for ${v.plate}`, detail: `${v.make} ${v.model}`, dueDate: v.cofExpiry, vehicleId: v.id });
      const p = this.motorPolicy(v.id);
      if (p) add({ kind: 'insurance', title: `Insurance for ${v.plate}`, detail: `${COVER_LABEL[p.cover]} with ${p.insurerName}`, dueDate: p.end, vehicleId: v.id });
      else out.push({ id: `insurance:${v.id}:none`, kind: 'insurance', title: `${v.plate} has no insurance`, detail: 'Driving uninsured is an offence. Get a quote now.', dueDate: this.today(), daysLeft: 0, severity: 'overdue', vehicleId: v.id });
      for (const f of this.fines.values()) {
        if (f.plate === v.plate && f.status === 'unpaid') add({ kind: 'fine', title: `Unpaid fine ${f.reference}`, detail: f.offence, dueDate: f.dueDate, vehicleId: v.id });
      }
    }
    const l = this.licences.get(userId);
    if (l) add({ kind: 'driver_licence', title: "Driver's licence", detail: `Licence ${l.number}`, dueDate: l.expiry });
    return out.sort((a, b) => a.daysLeft - b.daysLeft);
  }

  /** Is a vehicle insured, licensed and fit? For the fleet view, roadside checks and car hire. */
  compliance(plate: string): Compliance {
    const v = this.vehicleByPlate(plate);
    const today = this.today();
    const p = this.motorPolicy(v.id, today);
    const insurance = p ? { valid: true, cover: COVER_LABEL[p.cover], until: p.end, insurer: p.insurerName } : { valid: false };
    const roadTax = { valid: v.roadTaxExpiry >= today, until: v.roadTaxExpiry };
    const cof = { valid: v.cofExpiry >= today, until: v.cofExpiry };
    const unpaidFines = [...this.fines.values()].filter((f) => f.plate === v.plate && f.status === 'unpaid').length;
    return { plate: v.plate, vehicle: `${v.make} ${v.model}`, ok: insurance.valid && roadTax.valid && cof.valid, insurance, roadTax, cof, unpaidFines };
  }

  // ---------- insurance ----------

  quoteInsurance(userId: string, input: { cover: CoverType; vehicleId?: string; termMonths?: number; declaredValue?: number; parcel?: string }): InsuranceQuote[] {
    this.svc.getUser(userId);
    const cover = input.cover;
    if (!(cover in COVER_LABEL)) throw new PeyaError('bad_request', 'Unknown cover type');
    const motor = cover === 'third_party' || cover === 'comprehensive';
    let vehicle: Vehicle | undefined;
    let start = this.today();
    let termMonths = 1;
    if (motor) {
      vehicle = this.myVehicle(userId, input.vehicleId);
      termMonths = input.termMonths ?? 12;
      if (![1, 3, 6, 12].includes(termMonths)) throw new PeyaError('bad_request', 'Term must be 1, 3, 6 or 12 months');
      // A renewal starts the day after the current cover ends.
      const current = this.motorPolicy(vehicle.id);
      if (current) start = addDays(current.end, 1);
    } else if (cover === 'ride') {
      termMonths = 1;
    } else {
      const v = input.declaredValue;
      if (!v || !Number.isSafeInteger(v) || v <= 0 || v > 200_000_000) throw new PeyaError('bad_request', 'Declared value must be between 0.01 and 2,000,000.00');
      if (!input.parcel?.trim()) throw new PeyaError('bad_request', 'Describe the parcel');
    }
    const end = cover === 'parcel' ? addDays(start, 7) : addDays(addMonths(start, termMonths), -1);
    const share = { 1: 1200, 3: 3000, 6: 5500, 12: 10000 }[termMonths as 1 | 3 | 6 | 12];
    const expiresAt = new Date(this.now().getTime() + QUOTE_TTL_MS).toISOString();
    const out: InsuranceQuote[] = [];
    for (const ins of this.insurers.values()) {
      let premium: number;
      let sumInsured: number | undefined;
      let excess: string | undefined;
      const points: string[] = [];
      if (cover === 'third_party') {
        premium = bps(ins.thirdParty[vehicle!.vehicleClass], share);
        points.push('Covers injury and damage you cause to other people and their property', 'Meets the legal minimum to drive');
      } else if (cover === 'comprehensive') {
        premium = bps(Math.max(bps(vehicle!.value, ins.comprehensiveBps), ins.comprehensiveMin), share);
        sumInsured = vehicle!.value;
        excess = `${ins.excessBps / 100}% of each claim, at least ${money(ins.excessMin)}`;
        points.push('Third party cover, plus your own vehicle', 'Accident, fire and theft', `Excess: ${excess}`);
      } else if (cover === 'ride') {
        premium = ins.rideMonthly;
        sumInsured = ins.rideSumInsured;
        points.push('Personal accident cover on every taxi, kabaza and delivery trip you pay with MobiPeya', `Pays up to ${money(ins.rideSumInsured)} for injury`);
      } else {
        premium = Math.max(bps(input.declaredValue!, ins.parcelBps), ins.parcelMin);
        sumInsured = input.declaredValue;
        points.push('Loss or damage in transit for 7 days', `Pays up to the declared value of ${money(input.declaredValue!)}`);
      }
      const q: InsuranceQuote = {
        id: this.id('quo'),
        ownerId: userId,
        insurerId: ins.id,
        insurerName: ins.name,
        cover,
        vehicleId: vehicle?.id,
        plate: vehicle?.plate,
        termMonths,
        start,
        end,
        premium,
        sumInsured,
        excess,
        parcel: cover === 'parcel' ? input.parcel!.trim().slice(0, 80) : undefined,
        points,
        expiresAt,
      };
      this.quotes.set(q.id, q);
      out.push(q);
    }
    return out.sort((a, b) => a.premium - b.premium);
  }

  quoteFees(userId: string, amount: number, method: PayMethod): BillQuote {
    return this.svc.billQuote(userId, amount, method);
  }

  buyPolicy(userId: string, quoteId: string, method: PayMethod = 'wallet', idempotencyKey?: string): PaidResult<Policy> {
    return this.once(userId, idempotencyKey, () => {
      const q = this.quotes.get(quoteId);
      if (!q || q.ownerId !== userId) throw new PeyaError('not_found', 'Quote not found. Get a new quote', 404);
      if (q.expiresAt < this.now().toISOString()) throw new PeyaError('quote_expired', 'This quote has expired. Get a new quote');
      const ins = this.insurer(q.insurerId);
      const id = this.id('pol');
      const number = policyNumber(ins.id, this.seq);
      const txn = this.svc.payBiller(userId, billerOf(ins), q.premium, { method, reference: number });
      const policy: Policy = {
        id,
        number,
        ownerId: userId,
        holder: this.svc.getUser(userId).name,
        insurerId: ins.id,
        insurerName: ins.name,
        cover: q.cover,
        vehicleId: q.vehicleId,
        plate: q.plate,
        start: q.start,
        end: q.end,
        premium: q.premium,
        sumInsured: q.sumInsured,
        parcel: q.parcel,
        txnId: txn.id,
        verifyCode: this.sign('P', id),
      };
      this.policies.push(policy);
      this.quotes.delete(quoteId);
      const receipt = this.receipt(userId, 'insurance', txn, {
        title: `${COVER_LABEL[q.cover]} · ${ins.name}`,
        details: [`Policy ${number}`, q.plate ? `Vehicle ${q.plate}` : q.parcel ? `Parcel: ${q.parcel}` : 'Personal accident on trips', `Cover ${q.start} to ${q.end}`],
        plate: q.plate,
        validUntil: q.end,
        payee: ins.name,
      });
      return { txn, receipt, item: policy };
    });
  }

  fileClaim(userId: string, input: { policyId: string; incidentDate: string; description: string; amountClaimed: number; photos?: string[] }): Claim {
    const p = this.policies.find((x) => x.id === input.policyId && x.ownerId === userId);
    if (!p) throw new PeyaError('not_found', 'Policy not found', 404);
    if (p.cover === 'third_party') {
      throw new PeyaError('third_party_only', 'Third party cover pays the other party, not you. Share your certificate so they can claim on your policy');
    }
    if (!isDate(input.incidentDate)) throw new PeyaError('bad_request', 'Incident date must be YYYY-MM-DD');
    if (input.incidentDate > this.today()) throw new PeyaError('bad_request', 'The incident date cannot be in the future');
    if (input.incidentDate < p.start || input.incidentDate > p.end) throw new PeyaError('not_covered', `The policy did not cover ${input.incidentDate}`);
    const description = input.description.trim();
    if (description.length < 10 || description.length > 1000) throw new PeyaError('bad_request', 'Describe what happened in 10 to 1000 characters');
    if (!Number.isSafeInteger(input.amountClaimed) || input.amountClaimed <= 0) throw new PeyaError('bad_request', 'Enter the amount you are claiming');
    if (p.sumInsured && input.amountClaimed > p.sumInsured) throw new PeyaError('bad_request', `You can claim at most ${money(p.sumInsured)}`);
    const photos = input.photos ?? [];
    if (photos.length > MAX_PHOTOS) throw new PeyaError('bad_request', `Attach at most ${MAX_PHOTOS} photos`);
    for (const ph of photos) {
      if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(ph) || ph.length > MAX_PHOTO_CHARS) {
        throw new PeyaError('bad_request', 'Photos must be JPEG, PNG or WebP images under 300 KB');
      }
    }
    const id = this.id('clm');
    const at = this.now().toISOString();
    const claim: Claim = {
      id,
      number: `CLM-${String(this.seq).padStart(6, '0')}`,
      ownerId: userId,
      policyId: p.id,
      policyNumber: p.number,
      insurerName: p.insurerName,
      incidentDate: input.incidentDate,
      description,
      amountClaimed: input.amountClaimed,
      photos,
      status: 'submitted',
      history: [{ at, status: 'submitted', note: `Sent to ${p.insurerName} with ${photos.length} photo${photos.length === 1 ? '' : 's'}` }],
    };
    this.claims.push(claim);
    return claim;
  }

  /**
   * Demo stand-in for the insurer's assessor: approves the claim less the
   * excess and pays it into the wallet. A live insurer decides through its
   * own claims system and calls back.
   */
  simulateClaimReview(userId: string, claimId: string): { claim: Claim; txn?: Txn } {
    const c = this.claims.find((x) => x.id === claimId && x.ownerId === userId);
    if (!c) throw new PeyaError('not_found', 'Claim not found', 404);
    if (c.status !== 'submitted') throw new PeyaError('already_decided', 'This claim has already been decided');
    const p = this.policies.find((x) => x.id === c.policyId)!;
    const ins = this.insurer(p.insurerId);
    const at = this.now().toISOString();
    const excess = p.cover === 'comprehensive' ? Math.max(bps(c.amountClaimed, ins.excessBps), ins.excessMin) : 0;
    const approved = c.amountClaimed - excess;
    c.excess = excess;
    if (approved <= 0) {
      c.status = 'rejected';
      c.history.push({ at, status: 'rejected', note: `The claim is below the excess of ${money(excess)}` });
      return { claim: c };
    }
    c.status = 'approved';
    c.approvedAmount = approved;
    c.history.push({ at, status: 'approved', note: `Approved ${money(approved)}${excess ? ` after an excess of ${money(excess)}` : ''}` });
    const txn = this.svc.billerPayout(billerOf(ins), userId, approved, c.number);
    c.status = 'paid';
    c.payoutTxnId = txn.id;
    c.history.push({ at, status: 'paid', note: 'Paid into your MobiPeya wallet' });
    return { claim: c, txn };
  }

  // ---------- road traffic ----------

  roadTaxFee(vehicleClass: VehicleClass, termMonths: 3 | 6 | 12): number {
    return bps(this.fees.roadTax[vehicleClass], this.fees.termBps[termMonths]);
  }

  payRoadTax(userId: string, vehicleId: string, termMonths: number, method: PayMethod = 'wallet', idempotencyKey?: string): PaidResult<Vehicle> {
    return this.once(userId, idempotencyKey, () => {
      const v = this.myVehicle(userId, vehicleId);
      if (termMonths !== 3 && termMonths !== 6 && termMonths !== 12) throw new PeyaError('bad_request', 'Term must be 3, 6 or 12 months');
      const amount = this.roadTaxFee(v.vehicleClass, termMonths);
      const from = v.roadTaxExpiry >= this.today() ? addDays(v.roadTaxExpiry, 1) : this.today();
      const until = addDays(addMonths(from, termMonths), -1);
      const txn = this.svc.payBiller(userId, ROAD_AUTHORITY, amount, { method, reference: `RT ${v.plate}` });
      v.roadTaxExpiry = until;
      const receipt = this.receipt(userId, 'road_tax', txn, {
        title: `Vehicle licence for ${v.plate}`,
        details: [`${v.make} ${v.model}, ${VEHICLE_CLASS_LABEL[v.vehicleClass]}`, `${termMonths} months, ${from} to ${until}`, 'Keep this receipt as your licence disc until the printed disc arrives'],
        plate: v.plate,
        validUntil: until,
        payee: ROAD_AUTHORITY.name,
      });
      return { txn, receipt, item: { ...v } };
    });
  }

  bookCof(userId: string, vehicleId: string, station: string, date: string, method: PayMethod = 'wallet', idempotencyKey?: string): PaidResult<CofBooking> {
    return this.once(userId, idempotencyKey, () => {
      const v = this.myVehicle(userId, vehicleId);
      if (!this.fees.inspectionStations.includes(station)) throw new PeyaError('bad_request', 'Choose an inspection station from the list');
      if (!isDate(date) || date < this.today() || daysBetween(this.today(), date) > 60) throw new PeyaError('bad_request', 'Choose a date in the next 60 days');
      const amount = this.fees.cofInspection[v.vehicleClass];
      const txn = this.svc.payBiller(userId, ROAD_AUTHORITY, amount, { method, reference: `COF ${v.plate}` });
      const receipt = this.receipt(userId, 'cof', txn, {
        title: `Fitness inspection for ${v.plate}`,
        details: [`${v.make} ${v.model}`, `${station}, ${date}`, 'Bring the vehicle, its registration book and this receipt. The certificate is issued when the vehicle passes'],
        plate: v.plate,
        payee: ROAD_AUTHORITY.name,
      });
      const booking: CofBooking = { id: this.id('cof'), ownerId: userId, vehicleId: v.id, plate: v.plate, station, date, status: 'booked', receiptId: receipt.id };
      this.bookings.push(booking);
      return { txn, receipt, item: booking };
    });
  }

  /** Demo stand-in for the examiner recording a pass. */
  simulateCofPass(userId: string, bookingId: string): { booking: CofBooking; vehicle: Vehicle } {
    const b = this.bookings.find((x) => x.id === bookingId && x.ownerId === userId);
    if (!b) throw new PeyaError('not_found', 'Booking not found', 404);
    if (b.status === 'passed') throw new PeyaError('already_decided', 'This inspection is already recorded');
    const v = this.myVehicle(userId, b.vehicleId);
    b.status = 'passed';
    v.cofExpiry = addDays(addMonths(this.today(), this.fees.cofMonths[v.vehicleClass]), -1);
    const r = this.receipts.find((x) => x.id === b.receiptId);
    if (r) {
      r.validUntil = v.cofExpiry;
      r.details = [...r.details, `Passed on ${this.today()}. Certificate valid until ${v.cofExpiry}`];
    }
    return { booking: b, vehicle: { ...v } };
  }

  renewDriverLicence(userId: string, method: PayMethod = 'wallet', idempotencyKey?: string): PaidResult<DriverLicence> {
    return this.once(userId, idempotencyKey, () => {
      const l = this.licences.get(userId);
      if (!l) throw new PeyaError('not_found', "No driver's licence on file", 404);
      if (daysBetween(this.today(), l.expiry) > 90) throw new PeyaError('too_early', 'You can renew from 90 days before the expiry date');
      const txn = this.svc.payBiller(userId, ROAD_AUTHORITY, this.fees.driverLicence, { method, reference: `DL ${l.number}` });
      const from = l.expiry >= this.today() ? l.expiry : this.today();
      l.expiry = addMonths(from, this.fees.driverLicenceYears * 12);
      const receipt = this.receipt(userId, 'driver_licence', txn, {
        title: "Driver's licence renewal",
        details: [`Licence ${l.number}, classes ${l.classes.join(', ')}`, `Valid until ${l.expiry}`, 'Collect the new card at your chosen office. Bring your ID; an eye test may be needed'],
        validUntil: l.expiry,
        payee: ROAD_AUTHORITY.name,
      });
      return { txn, receipt, item: { ...l } };
    });
  }

  findFine(reference: string): TrafficFine {
    const f = this.fines.get(reference.trim().toUpperCase());
    if (!f) throw new PeyaError('not_found', 'No fine with that reference. Check the ticket', 404);
    return { ...f };
  }

  payFine(userId: string, reference: string, method: PayMethod = 'wallet', idempotencyKey?: string): PaidResult<TrafficFine> {
    return this.once(userId, idempotencyKey, () => {
      const f = this.fines.get(reference.trim().toUpperCase());
      if (!f) throw new PeyaError('not_found', 'No fine with that reference. Check the ticket', 404);
      if (f.status === 'paid') throw new PeyaError('already_paid', 'This fine is already paid');
      const txn = this.svc.payBiller(userId, ROAD_AUTHORITY, f.amount, { method, reference: f.reference });
      const receipt = this.receipt(userId, 'fine', txn, {
        title: `Fine ${f.reference} paid`,
        details: [f.offence, `${f.location}, ${f.issuedAt.slice(0, 10)}`, `Vehicle ${f.plate}`],
        plate: f.plate,
        payee: ROAD_AUTHORITY.name,
      });
      f.status = 'paid';
      f.receiptId = receipt.id;
      return { txn, receipt, item: { ...f } };
    });
  }

  // ---------- verification ----------

  /** Check a policy certificate or receipt code from its QR. Safe to expose publicly: it shows no more than a printed certificate. */
  verify(code: string): Verification {
    const checkedAt = this.now().toISOString();
    const m = /^MPV1\.([PR])\.([a-z]+_[0-9]+)\.([0-9a-f]{16})$/.exec(code.trim());
    if (!m || this.sign(m[1] as 'P' | 'R', m[2]!) !== code.trim()) return { valid: false, reason: 'This code is not a genuine MobiPeya certificate', checkedAt };
    const today = this.today();
    if (m[1] === 'P') {
      const p = this.policies.find((x) => x.id === m[2]);
      if (!p) return { valid: false, reason: 'Policy not found', checkedAt };
      const status = p.end < today ? 'expired' : p.start > today ? 'not yet started' : 'in force';
      return { valid: status === 'in force', kind: 'policy', title: COVER_LABEL[p.cover], holder: p.holder, plate: p.plate, number: p.number, issuer: p.insurerName, validFrom: p.start, validUntil: p.end, status, checkedAt };
    }
    const r = this.receipts.find((x) => x.id === m[2]);
    if (!r) return { valid: false, reason: 'Receipt not found', checkedAt };
    const status = r.validUntil && r.validUntil < today ? 'expired' : 'paid';
    return { valid: status === 'paid', kind: 'receipt', title: r.title, holder: r.holder, plate: r.plate, number: r.number, issuer: r.payee, validFrom: r.issuedAt.slice(0, 10), validUntil: r.validUntil, status, checkedAt };
  }

  // ---------- internals ----------

  private today(): string {
    return this.now().toISOString().slice(0, 10);
  }

  private myVehicles(userId: string): Vehicle[] {
    return [...this.vehicles.values()].filter((v) => v.ownerId === userId);
  }

  private myVehicle(userId: string, vehicleId: string | undefined): Vehicle {
    const v = vehicleId ? this.vehicles.get(vehicleId) : undefined;
    if (!v || v.ownerId !== userId) throw new PeyaError('not_found', 'Vehicle not found', 404);
    return v;
  }

  private vehicleByPlate(plate: string): Vehicle {
    const norm = normPlate(plate);
    const v = [...this.vehicles.values()].find((x) => normPlate(x.plate) === norm);
    if (!v) throw new PeyaError('not_found', 'No vehicle with that plate', 404);
    return v;
  }

  /** The motor policy in force on a date, or (without a date) the one that ends last. */
  private motorPolicy(vehicleId: string, on?: string): Policy | undefined {
    const today = this.today();
    return this.policies
      .filter((p) => p.vehicleId === vehicleId && (p.cover === 'third_party' || p.cover === 'comprehensive') && p.end >= today && (!on || p.start <= on))
      .sort((a, b) => b.end.localeCompare(a.end))[0];
  }

  private insurer(id: string): Insurer {
    const i = this.insurers.get(id);
    if (!i) throw new PeyaError('not_found', 'Insurer not found', 404);
    return i;
  }

  private receipt(userId: string, kind: ReceiptKind, txn: Txn, r: Pick<ServiceReceipt, 'title' | 'details' | 'plate' | 'validUntil' | 'payee'>): ServiceReceipt {
    const id = this.id('rct');
    const receipt: ServiceReceipt = {
      id,
      number: `${kind === 'insurance' ? 'INS' : 'RTA'}-${this.today().replace(/-/g, '')}-${String(this.seq).padStart(5, '0')}`,
      ownerId: userId,
      holder: this.svc.getUser(userId).name,
      kind,
      amount: txn.amount,
      issuedAt: txn.createdAt,
      txnId: txn.id,
      verifyCode: this.sign('R', id),
      ...r,
    };
    this.receipts.push(receipt);
    return receipt;
  }

  private once<T>(userId: string, key: string | undefined, run: () => T): T {
    if (!key) return run();
    const k = `${userId}:${key}`;
    if (this.done.has(k)) return this.done.get(k) as T;
    const out = run();
    this.done.set(k, out);
    return out;
  }

  private id(prefix: string): string {
    return `${prefix}_${String(++this.seq).padStart(6, '0')}`;
  }

  private sign(type: 'P' | 'R', id: string): string {
    return `MPV1.${type}.${id}.${hashHex(`${this.secret}|${type}|${id}`).slice(0, 16)}`;
  }
}

function billerOf(ins: Insurer): Party {
  return { id: `sys:biller:${ins.id}`, name: ins.name };
}

function policyNumber(insurerId: string, n: number): string {
  return `${insurerId.replace(/^ins_/, '').slice(0, 3).toUpperCase()}/MTR/${String(n).padStart(6, '0')}`;
}

function normPlate(p: string): string {
  return p.replace(/\s+/g, '').toUpperCase();
}

function isDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function addMonths(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

function money(minor: number): string {
  return `MWK ${(minor / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
