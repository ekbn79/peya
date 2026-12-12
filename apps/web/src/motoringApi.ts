import {
  createDemoMotoring,
  type BillQuote,
  type Claim,
  type CofBooking,
  type Compliance,
  type CoverType,
  type DriverLicence,
  type InsuranceQuote,
  type MotoringOverview,
  type MotoringService,
  type PaidResult,
  type PayMethod,
  type PeyaService,
  type Policy,
  type TrafficFine,
  type Txn,
  type Vehicle,
  type Verification,
} from '@peya/core';
import { client } from './api';

/** Insurance and road traffic calls: over HTTP, or against the in-browser demo service. */
export interface MotoringClient {
  overview(): Promise<MotoringOverview>;
  fees(amount: number, method: PayMethod): Promise<BillQuote>;
  quotes(input: { cover: CoverType; vehicleId?: string; termMonths?: number; declaredValue?: number; parcel?: string }): Promise<InsuranceQuote[]>;
  buy(quoteId: string, method: PayMethod, key: string): Promise<PaidResult<Policy>>;
  fileClaim(input: { policyId: string; incidentDate: string; description: string; amountClaimed: number; photos: string[] }): Promise<Claim>;
  reviewClaim(claimId: string): Promise<{ claim: Claim; txn?: Txn }>;
  roadTax(vehicleId: string, termMonths: number, method: PayMethod, key: string): Promise<PaidResult<Vehicle>>;
  bookCof(vehicleId: string, station: string, date: string, method: PayMethod, key: string): Promise<PaidResult<CofBooking>>;
  passCof(bookingId: string): Promise<{ booking: CofBooking; vehicle: Vehicle }>;
  renewLicence(method: PayMethod, key: string): Promise<PaidResult<DriverLicence>>;
  findFine(reference: string): Promise<TrafficFine>;
  payFine(reference: string, method: PayMethod, key: string): Promise<PaidResult<TrafficFine>>;
  compliance(plate: string): Promise<Compliance>;
  verify(code: string): Promise<Verification>;
}

type Call = <T>(path: string, init?: { method?: string; body?: unknown; auth?: 'user' | 'merchant'; key?: string }) => Promise<T>;
type Local = {
  withUser<T>(fn: (s: PeyaService, userId: string) => T): Promise<T>;
  withService<T>(fn: (s: PeyaService) => T): Promise<T>;
};

function http(call: Call): MotoringClient {
  const u = { auth: 'user' as const };
  return {
    overview: () => call('/api/motoring', u),
    fees: (amount, method) => call('/api/motoring/fees', { ...u, body: { amount, method } }),
    quotes: (input) => call('/api/motoring/insurance/quotes', { ...u, body: input }),
    buy: (quoteId, method, key) => call('/api/motoring/insurance/buy', { ...u, body: { quoteId, method }, key }),
    fileClaim: (input) => call('/api/motoring/claims', { ...u, body: input }),
    reviewClaim: (id) => call(`/api/motoring/claims/${encodeURIComponent(id)}/simulate-review`, { ...u, body: {} }),
    roadTax: (vehicleId, termMonths, method, key) => call('/api/motoring/road-tax', { ...u, body: { vehicleId, termMonths, method }, key }),
    bookCof: (vehicleId, station, date, method, key) => call('/api/motoring/cof', { ...u, body: { vehicleId, station, date, method }, key }),
    passCof: (id) => call(`/api/motoring/cof/${encodeURIComponent(id)}/simulate-pass`, { ...u, body: {} }),
    renewLicence: (method, key) => call('/api/motoring/driver-licence', { ...u, body: { method }, key }),
    findFine: (ref) => call(`/api/motoring/fines/${encodeURIComponent(ref.trim())}`, u),
    payFine: (reference, method, key) => call('/api/motoring/fines/pay', { ...u, body: { reference, method }, key }),
    compliance: (plate) => call(`/api/motoring/compliance/${encodeURIComponent(plate)}`, u),
    verify: (code) => call(`/api/verify/${encodeURIComponent(code)}`),
  };
}

const services = new WeakMap<PeyaService, MotoringService>();
function moto(s: PeyaService): MotoringService {
  let m = services.get(s);
  if (!m) services.set(s, (m = createDemoMotoring(s)));
  return m;
}

function local(c: Local): MotoringClient {
  const u = <T>(fn: (m: MotoringService, id: string) => T) => c.withUser((s, id) => fn(moto(s), id));
  return {
    overview: () => u((m, id) => m.overview(id)),
    fees: (amount, method) => u((m, id) => m.quoteFees(id, amount, method)),
    quotes: (input) => u((m, id) => m.quoteInsurance(id, input)),
    buy: (quoteId, method, key) => u((m, id) => m.buyPolicy(id, quoteId, method, key)),
    fileClaim: (input) => u((m, id) => m.fileClaim(id, input)),
    reviewClaim: (claimId) => u((m, id) => m.simulateClaimReview(id, claimId)),
    roadTax: (vehicleId, term, method, key) => u((m, id) => m.payRoadTax(id, vehicleId, term, method, key)),
    bookCof: (vehicleId, station, date, method, key) => u((m, id) => m.bookCof(id, vehicleId, station, date, method, key)),
    passCof: (bookingId) => u((m, id) => m.simulateCofPass(id, bookingId)),
    renewLicence: (method, key) => u((m, id) => m.renewDriverLicence(id, method, key)),
    findFine: (ref) => u((m) => m.findFine(ref)),
    payFine: (ref, method, key) => u((m, id) => m.payFine(id, ref, method, key)),
    compliance: (plate) => u((m) => m.compliance(plate)),
    verify: (code) => c.withService((s) => moto(s).verify(code)),
  };
}

export const motoring: MotoringClient =
  client.mode === 'live' ? http((client as unknown as { call: Call }).call.bind(client)) : local(client as unknown as Local);

/** Where a certificate QR points: the public web app's verify page. */
export function verifyUrl(code: string): string {
  const configured = import.meta.env.VITE_PUBLIC_URL as string | undefined;
  const fromPage = /^https?:$/.test(location.protocol) && location.hostname !== 'localhost' ? location.origin + import.meta.env.BASE_URL : undefined;
  const base = (configured || fromPage || 'https://ekbn79.github.io/peya/').replace(/\/?$/, '/');
  return `${base}#/verify/${code}`;
}

/** Pull a verification code out of a scanned URL or pasted text. */
export function codeFrom(text: string): string {
  const m = /MPV1\.[PR]\.[a-z]+_[0-9]+\.[0-9a-f]{16}/.exec(text);
  return m ? m[0] : text.trim();
}
