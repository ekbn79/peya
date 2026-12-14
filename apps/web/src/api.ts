import {
  createDemoService,
  DEFAULT_LOCATION,
  type Block,
  type ChainTx,
  type CryptoAsset,
  type CryptoQuote,
  type FundingSource,
  type Merchant,
  type NearbyPlace,
  type OnlineShop,
  type PaymentKind,
  type PeyaService,
  type QrData,
  type Quote,
  type RateSheet,
  type Tariff,
  type Txn,
  type WalletView,
  type User,
  type DriverDashboard,
  type FareEstimate,
  type FleetAlert,
  type FleetOrg,
  type FleetOverview,
  type Geofence,
  type NearbyDriver,
  type OrderInput,
  type OrderQuote,
  type Order,
  type ParcelSize,
  type PayMethod,
  type RideClass,
  type RideClassInfo,
  type RideView,
  type ServiceQuote,
  type Stop,
  type TrackingView,
  type Trip,
  type VehicleLive,
} from '@peya/core';

export type MerchantSummary = ReturnType<PeyaService['merchantSummary']>;
export type Estimate = FareEstimate & { info: RideClassInfo; nearestEtaMin?: number };
export type RidePlace = Stop & { city: string };
export type Catalog = ReturnType<PeyaService['orders']['catalog']>;
export type RideRequest = { pickup: Stop; dropoff: Stop; rideClass: RideClass; method: PayMethod; parcel?: { size: ParcelSize; description: string; receiverName: string; receiverPhone: string } };
export type DriverAction = 'accept' | 'decline' | 'arrived' | 'start' | 'complete';
export type OrderWithRide = Order & { ride: RideView };
export type ReadQr = QrData & { quoteKind: PaymentKind };

/** Everything the screens need. Two implementations: the HTTP API, or the same logic in the browser. */
export interface PeyaClient {
  readonly mode: 'live' | 'demo';
  signIn(phone: string, pin: string): Promise<WalletView>;
  /** Open a new wallet for a Malawian number with the person's own PIN, and sign in. */
  register(name: string, phone: string, pin: string): Promise<WalletView>;
  signOut(): void;
  wallet(): Promise<WalletView>;
  transactions(): Promise<Txn[]>;
  rates(): Promise<RateSheet>;
  tariff(): Promise<Tariff>;
  shops(): Promise<OnlineShop[]>;
  places(lat: number, lng: number): Promise<NearbyPlace[]>;
  quote(input: { kind: PaymentKind; amount: number; source?: FundingSource; crossNetwork?: boolean }): Promise<Quote>;
  readQr(payload: string): Promise<ReadQr>;
  payQr(payload: string, amount: number | undefined, source: FundingSource, key: string): Promise<Txn>;
  send(phone: string, amount: number, source: FundingSource, key: string): Promise<Txn>;
  myQr(amount?: number): Promise<string>;
  cryptoQuote(side: 'buy' | 'sell', asset: CryptoAsset, amount: number): Promise<CryptoQuote>;
  buyCrypto(asset: CryptoAsset, amount: number, key: string): Promise<Txn>;
  sellCrypto(asset: CryptoAsset, amount: number, key: string): Promise<Txn>;
  sendCrypto(to: string, asset: CryptoAsset, amount: number, memo: string | undefined, key: string): Promise<Txn>;
  cryptoRequest(asset: CryptoAsset, amount?: number): Promise<string>;
  chainBlocks(): Promise<Block[]>;
  chainTx(hash: string): Promise<ChainTx>;
  merchantSignIn(merchantId: string, pin: string): Promise<Merchant>;
  merchantSummary(): Promise<MerchantSummary>;
  merchantQr(amount?: number, reference?: string): Promise<string>;
  settle(): Promise<Txn>;
  // rides, delivery and shop orders
  ridePlaces(): Promise<RidePlace[]>;
  nearbyDrivers(lat: number, lng: number): Promise<NearbyDriver[]>;
  estimates(pickup: Stop, dropoff: Stop, parcelSize?: ParcelSize): Promise<Estimate[]>;
  payQuote(amount: number, method: PayMethod): Promise<ServiceQuote>;
  requestRide(input: RideRequest, key: string): Promise<RideView>;
  currentRide(): Promise<RideView | null>;
  ride(id: string): Promise<RideView>;
  cancelRide(id: string): Promise<RideView>;
  track(trackingId: string): Promise<TrackingView>;
  catalog(): Promise<Catalog>;
  orderQuote(input: OrderInput): Promise<OrderQuote>;
  placeOrder(input: OrderInput, key: string): Promise<{ order: Order; ride: RideView }>;
  orders(): Promise<OrderWithRide[]>;
  driverMe(): Promise<DriverDashboard>;
  driverOnline(online: boolean): Promise<DriverDashboard>;
  driverAction(rideId: string, action: DriverAction, code?: string): Promise<DriverDashboard>;
  // fleet tracking
  fleetSignIn(orgId: string, pin: string): Promise<FleetOrg>;
  fleetOverview(): Promise<FleetOverview>;
  fleetTrips(vehicleId: string): Promise<Trip[]>;
  fleetAssign(vehicleId: string, driverId: string | null): Promise<VehicleLive>;
  fleetSpeedLimit(vehicleId: string, kph: number): Promise<VehicleLive>;
  fleetAck(alertId: string): Promise<FleetAlert>;
  fleetAckAll(): Promise<{ acknowledged: number }>;
  fleetAddGeofence(input: { name: string; center: { lat: number; lng: number }; radiusM: number; rule: Geofence['rule'] }): Promise<Geofence>;
  fleetRemoveGeofence(id: string): Promise<{ ok: true }>;
  fleetPay(key: string): Promise<Txn>;
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

class HttpClient implements PeyaClient {
  readonly mode = 'live' as const;
  private userToken = sessionStorage.getItem('peya.user') ?? '';
  private merchantToken = sessionStorage.getItem('peya.merchant') ?? '';
  private fleetToken = sessionStorage.getItem('peya.fleet') ?? '';
  constructor(private readonly base: string) {}

  /** Also used by the motoring screens (motoringApi.ts). */
  async call<T>(path: string, init: { method?: string; body?: unknown; auth?: 'user' | 'merchant' | 'fleet'; key?: string } = {}): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = init.auth === 'user' ? this.userToken : init.auth === 'merchant' ? this.merchantToken : init.auth === 'fleet' ? this.fleetToken : '';
    if (token) headers.Authorization = `Bearer ${token}`;
    if (init.key) headers['Idempotency-Key'] = init.key;
    const res = await fetch(this.base + path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      headers,
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(data?.error?.code ?? 'http_error', data?.error?.message ?? `Request failed (${res.status})`);
    return data as T;
  }

  async signIn(phone: string, pin: string) {
    const r = await this.call<{ token: string; wallet: WalletView }>('/api/session', { body: { phone, pin } });
    this.userToken = r.token;
    sessionStorage.setItem('peya.user', r.token);
    return r.wallet;
  }
  async register(name: string, phone: string, pin: string) {
    const r = await this.call<{ token: string; wallet: WalletView }>('/api/register', { body: { name, phone, pin } });
    this.userToken = r.token;
    sessionStorage.setItem('peya.user', r.token);
    return r.wallet;
  }
  signOut() {
    this.userToken = '';
    sessionStorage.removeItem('peya.user');
  }
  wallet() { return this.call<WalletView>('/api/me/wallet', { auth: 'user' }); }
  transactions() { return this.call<Txn[]>('/api/me/transactions', { auth: 'user' }); }
  rates() { return this.call<RateSheet>('/api/rates'); }
  tariff() { return this.call<Tariff>('/api/tariff'); }
  shops() { return this.call<OnlineShop[]>('/api/shops'); }
  places(lat: number, lng: number) { return this.call<NearbyPlace[]>(`/api/places?lat=${lat}&lng=${lng}`); }
  quote(input: Parameters<PeyaClient['quote']>[0]) { return this.call<Quote>('/api/quote', { body: input }); }
  readQr(payload: string) { return this.call<ReadQr>('/api/qr/read', { body: { payload }, auth: 'user' }); }
  payQr(payload: string, amount: number | undefined, source: FundingSource, key: string) {
    return this.call<Txn>('/api/payments/qr', { body: { payload, amount, source }, auth: 'user', key });
  }
  send(phone: string, amount: number, source: FundingSource, key: string) {
    return this.call<Txn>('/api/payments/send', { body: { phone, amount, source }, auth: 'user', key });
  }
  async myQr(amount?: number) {
    const q = amount ? `?amount=${amount}` : '';
    return (await this.call<{ payload: string }>(`/api/me/qr${q}`, { auth: 'user' })).payload;
  }
  cryptoQuote(side: 'buy' | 'sell', asset: CryptoAsset, amount: number) { return this.call<CryptoQuote>('/api/crypto/quote', { body: { side, asset, amount } }); }
  buyCrypto(asset: CryptoAsset, amount: number, key: string) { return this.call<Txn>('/api/crypto/buy', { body: { asset, amount }, auth: 'user', key }); }
  sellCrypto(asset: CryptoAsset, amount: number, key: string) { return this.call<Txn>('/api/crypto/sell', { body: { asset, amount }, auth: 'user', key }); }
  sendCrypto(to: string, asset: CryptoAsset, amount: number, memo: string | undefined, key: string) {
    return this.call<Txn>('/api/crypto/send', { body: { to, asset, amount, memo }, auth: 'user', key });
  }
  async cryptoRequest(asset: CryptoAsset, amount?: number) {
    const q = new URLSearchParams({ asset });
    if (amount) q.set('amount', String(amount));
    return (await this.call<{ uri: string }>(`/api/me/crypto/request?${q}`, { auth: 'user' })).uri;
  }
  chainBlocks() { return this.call<Block[]>('/api/chain/blocks'); }
  chainTx(hash: string) { return this.call<ChainTx>(`/api/chain/tx/${encodeURIComponent(hash)}`); }
  async merchantSignIn(merchantId: string, pin: string) {
    const r = await this.call<{ token: string; merchant: Merchant }>('/api/merchant/session', { body: { merchantId, pin } });
    this.merchantToken = r.token;
    sessionStorage.setItem('peya.merchant', r.token);
    return r.merchant;
  }
  merchantSummary() { return this.call<MerchantSummary>('/api/merchant/summary', { auth: 'merchant' }); }
  async merchantQr(amount?: number, reference?: string) {
    return (await this.call<{ payload: string }>('/api/merchant/qr', { body: { amount, reference }, auth: 'merchant' })).payload;
  }
  settle() { return this.call<Txn>('/api/merchant/settle', { body: {}, auth: 'merchant' }); }
  ridePlaces() { return this.call<RidePlace[]>('/api/rides/places'); }
  nearbyDrivers(lat: number, lng: number) { return this.call<NearbyDriver[]>(`/api/rides/drivers?lat=${lat}&lng=${lng}`); }
  estimates(pickup: Stop, dropoff: Stop, parcelSize?: ParcelSize) { return this.call<Estimate[]>('/api/rides/estimate', { body: { pickup, dropoff, parcelSize } }); }
  payQuote(amount: number, method: PayMethod) { return this.call<ServiceQuote>('/api/rides/pay-quote', { body: { amount, method } }); }
  requestRide(input: RideRequest, key: string) { return this.call<RideView>('/api/rides', { body: input, auth: 'user', key }); }
  async currentRide() { return (await this.call<{ ride: RideView | null }>('/api/rides/current', { auth: 'user' })).ride; }
  ride(id: string) { return this.call<RideView>(`/api/rides/${encodeURIComponent(id)}`, { auth: 'user' }); }
  cancelRide(id: string) { return this.call<RideView>(`/api/rides/${encodeURIComponent(id)}/cancel`, { body: {}, auth: 'user' }); }
  track(trackingId: string) { return this.call<TrackingView>(`/api/track/${encodeURIComponent(trackingId)}`); }
  catalog() { return this.call<Catalog>('/api/shop/catalog'); }
  orderQuote(input: OrderInput) { return this.call<OrderQuote>('/api/shop/quote', { body: input }); }
  placeOrder(input: OrderInput, key: string) { return this.call<{ order: Order; ride: RideView }>('/api/shop/orders', { body: input, auth: 'user', key }); }
  orders() { return this.call<OrderWithRide[]>('/api/me/orders', { auth: 'user' }); }
  driverMe() { return this.call<DriverDashboard>('/api/driver/me', { auth: 'user' }); }
  driverOnline(online: boolean) { return this.call<DriverDashboard>('/api/driver/online', { body: { online }, auth: 'user' }); }
  driverAction(rideId: string, action: DriverAction, code?: string) {
    return this.call<DriverDashboard>(`/api/driver/rides/${encodeURIComponent(rideId)}/${action}`, { body: { code }, auth: 'user' });
  }
  async fleetSignIn(orgId: string, pin: string) {
    const r = await this.call<{ token: string; org: FleetOrg }>('/api/fleet/session', { body: { orgId, pin } });
    this.fleetToken = r.token;
    sessionStorage.setItem('peya.fleet', r.token);
    return r.org;
  }
  fleetOverview() { return this.call<FleetOverview>('/api/fleet/overview', { auth: 'fleet' }); }
  fleetTrips(vehicleId: string) { return this.call<Trip[]>(`/api/fleet/vehicles/${encodeURIComponent(vehicleId)}/trips`, { auth: 'fleet' }); }
  fleetAssign(vehicleId: string, driverId: string | null) { return this.call<VehicleLive>(`/api/fleet/vehicles/${encodeURIComponent(vehicleId)}/assign`, { body: { driverId }, auth: 'fleet' }); }
  fleetSpeedLimit(vehicleId: string, kph: number) { return this.call<VehicleLive>(`/api/fleet/vehicles/${encodeURIComponent(vehicleId)}/speed-limit`, { body: { kph }, auth: 'fleet' }); }
  fleetAck(alertId: string) { return this.call<FleetAlert>(`/api/fleet/alerts/${encodeURIComponent(alertId)}/ack`, { body: {}, auth: 'fleet' }); }
  fleetAckAll() { return this.call<{ acknowledged: number }>('/api/fleet/alerts/ack-all', { body: {}, auth: 'fleet' }); }
  fleetAddGeofence(input: Parameters<PeyaClient['fleetAddGeofence']>[0]) { return this.call<Geofence>('/api/fleet/geofences', { body: input, auth: 'fleet' }); }
  fleetRemoveGeofence(id: string) { return this.call<{ ok: true }>(`/api/fleet/geofences/${encodeURIComponent(id)}/delete`, { body: {}, auth: 'fleet' }); }
  fleetPay(key: string) { return this.call<Txn>('/api/fleet/billing/pay', { body: {}, auth: 'fleet', key }); }
}

/** Sample money each new demo account starts with: MWK 50,000. */
const WELCOME_CREDIT = 5_000_000;
const ACCOUNTS_KEY = 'peya.accounts';

/** Demo accounts live only on this device: name, number, network and a hash of the PIN, never the PIN itself. */
function savedAccounts(): User[] {
  try {
    const list = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((u) => u && typeof u.id === 'string' && typeof u.phone === 'string' && typeof u.pinHash === 'string') : [];
  } catch {
    return [];
  }
}

function saveAccount(u: User): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...savedAccounts().filter((x) => x.id !== u.id), u]));
  } catch {
    // Private browsing or storage full: the account still works until the page closes.
  }
}

/** Demo mode: the real business logic, running in the tab on sample data. Nothing leaves the browser. */
class LocalClient implements PeyaClient {
  readonly mode = 'demo' as const;
  private svc: Promise<PeyaService> = createDemoService().then((s) => {
    // Accounts made on this device come back after a reload, with fresh sample money.
    for (const u of savedAccounts()) s.restoreUser(u, { welcomeCredit: WELCOME_CREDIT });
    return s;
  });
  private userId = '';
  private merchantId = '';

  private async run<T>(fn: (s: PeyaService) => T): Promise<T> {
    const s = await this.svc;
    try {
      return structuredClone(fn(s));
    } catch (e) {
      const err = e as { code?: string; message: string };
      throw new ApiError(err.code ?? 'error', err.message);
    }
  }
  private me() {
    if (!this.userId) throw new ApiError('unauthorized', 'Sign in again');
    return this.userId;
  }
  /** Run with the in-browser service and the signed-in user. Used by the motoring screens (motoringApi.ts). */
  withUser<T>(fn: (s: PeyaService, userId: string) => T): Promise<T> {
    return this.run((s) => fn(s, this.me()));
  }
  withService<T>(fn: (s: PeyaService) => T): Promise<T> {
    return this.run(fn);
  }

  async signIn(phone: string, pin: string) {
    return this.run((s) => {
      this.userId = s.authenticate(phone, pin).id;
      return s.wallet(this.userId);
    });
  }
  async register(name: string, phone: string, pin: string) {
    return this.run((s) => {
      const user = s.register({ name, phone, pin }, { welcomeCredit: WELCOME_CREDIT });
      saveAccount(user);
      this.userId = user.id;
      return s.wallet(this.userId);
    });
  }
  signOut() { this.userId = ''; }
  wallet() { return this.run((s) => s.wallet(this.me())); }
  transactions() { return this.run((s) => s.history(this.me())); }
  rates() { return this.run((s) => s.getRates()); }
  tariff() { return this.run((s) => s.tariff); }
  shops() { return this.run((s) => s.onlineShops()); }
  places(lat: number, lng: number) { return this.run((s) => s.nearby(lat, lng)); }
  quote(input: Parameters<PeyaClient['quote']>[0]) { return this.run((s) => s.quote(input)); }
  readQr(payload: string) { return this.run((s) => s.readQr(payload)); }
  payQr(payload: string, amount: number | undefined, source: FundingSource, key: string) {
    return this.run((s) => s.payQr(this.me(), payload, { amount, source, idempotencyKey: key }));
  }
  send(phone: string, amount: number, source: FundingSource, key: string) {
    return this.run((s) => s.sendToPhone(this.me(), phone, amount, { source, idempotencyKey: key }));
  }
  myQr(amount?: number) { return this.run((s) => s.personQr(this.me(), amount)); }
  cryptoQuote(side: 'buy' | 'sell', asset: CryptoAsset, amount: number) { return this.run((s) => s.cryptoQuote(side, asset, amount)); }
  buyCrypto(asset: CryptoAsset, amount: number, key: string) { return this.run((s) => s.buyCrypto(this.me(), asset, amount, key)); }
  sellCrypto(asset: CryptoAsset, amount: number, key: string) { return this.run((s) => s.sellCrypto(this.me(), asset, amount, key)); }
  sendCrypto(to: string, asset: CryptoAsset, amount: number, memo: string | undefined, key: string) {
    return this.run((s) => s.sendCrypto(this.me(), to, asset, amount, { memo, idempotencyKey: key }));
  }
  cryptoRequest(asset: CryptoAsset, amount?: number) { return this.run((s) => s.cryptoRequestUri(this.me(), asset, amount)); }
  chainBlocks() { return this.run((s) => s.chain.blocks(20)); }
  chainTx(hash: string) {
    return this.run((s) => {
      const tx = s.chain.getTx(hash.toLowerCase());
      if (!tx) throw new ApiError('not_found', 'No such transaction on the test network');
      return tx;
    });
  }
  merchantSignIn(merchantId: string, pin: string) {
    return this.run((s) => {
      if (pin !== '1234') throw new ApiError('invalid_credentials', 'Merchant id or PIN is wrong');
      const m = s.getMerchant(merchantId);
      this.merchantId = m.id;
      return m;
    });
  }
  merchantSummary() { return this.run((s) => s.merchantSummary(this.merchantId)); }
  merchantQr(amount?: number, reference?: string) { return this.run((s) => s.merchantQr(this.merchantId, amount, reference)); }
  settle() { return this.run((s) => s.settle(this.merchantId)); }
  ridePlaces() { return this.run((s) => s.rides.places); }
  nearbyDrivers(lat: number, lng: number) { return this.run((s) => s.rides.nearbyDrivers(lat, lng)); }
  estimates(pickup: Stop, dropoff: Stop, parcelSize?: ParcelSize) { return this.run((s) => s.rides.estimates(pickup, dropoff, parcelSize)); }
  payQuote(amount: number, method: PayMethod) { return this.run((s) => s.serviceQuote(amount, method)); }
  requestRide(input: RideRequest, key: string) { return this.run((s) => s.rides.request(this.me(), input, key)); }
  currentRide() { return this.run((s) => s.rides.current(this.me())); }
  ride(id: string) { return this.run((s) => s.rides.get(this.me(), id)); }
  cancelRide(id: string) { return this.run((s) => s.rides.cancel(this.me(), id)); }
  track(trackingId: string) { return this.run((s) => s.rides.track(trackingId)); }
  catalog() { return this.run((s) => s.orders.catalog()); }
  orderQuote(input: OrderInput) { return this.run((s) => s.orders.quote(input)); }
  placeOrder(input: OrderInput, key: string) { return this.run((s) => s.orders.place(this.me(), input, key)); }
  orders() { return this.run((s) => s.orders.list(this.me())); }
  driverMe() { return this.run((s) => s.rides.driverDashboard(this.me())); }
  driverOnline(online: boolean) { return this.run((s) => s.rides.setOnline(this.me(), online)); }
  driverAction(rideId: string, action: DriverAction, code?: string) { return this.run((s) => s.rides.driverAction(this.me(), rideId, action, code)); }
  fleetSignIn(orgId: string, pin: string) {
    return this.run((s) => {
      if (pin !== '1234') throw new ApiError('invalid_credentials', 'Organisation id or PIN is wrong');
      const org = s.fleet.getOrg(orgId);
      this.fleetId = org.id;
      return org;
    });
  }
  private fleetId = '';
  fleetOverview() { return this.run((s) => s.fleet.overview(this.fleetId)); }
  fleetTrips(vehicleId: string) { return this.run((s) => s.fleet.trips(this.fleetId, vehicleId)); }
  fleetAssign(vehicleId: string, driverId: string | null) { return this.run((s) => s.fleet.assignDriver(this.fleetId, vehicleId, driverId)); }
  fleetSpeedLimit(vehicleId: string, kph: number) { return this.run((s) => s.fleet.setSpeedLimit(this.fleetId, vehicleId, kph)); }
  fleetAck(alertId: string) { return this.run((s) => s.fleet.acknowledge(this.fleetId, alertId)); }
  fleetAckAll() { return this.run((s) => ({ acknowledged: s.fleet.acknowledgeAll(this.fleetId) })); }
  fleetAddGeofence(input: Parameters<PeyaClient['fleetAddGeofence']>[0]) { return this.run((s) => s.fleet.addGeofence(this.fleetId, input)); }
  fleetRemoveGeofence(id: string) { return this.run((s) => (s.fleet.removeGeofence(this.fleetId, id), { ok: true as const })); }
  fleetPay(key: string) { return this.run((s) => s.fleet.payInvoice(this.fleetId, key)); }
}

const apiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '');
export const client: PeyaClient = apiUrl ? new HttpClient(apiUrl) : new LocalClient();
export { DEFAULT_LOCATION };

export function newKey(): string {
  return crypto.randomUUID();
}
