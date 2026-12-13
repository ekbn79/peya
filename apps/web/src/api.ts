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
} from '@peya/core';

export type MerchantSummary = ReturnType<PeyaService['merchantSummary']>;
export type ReadQr = QrData & { quoteKind: PaymentKind };

/** Everything the screens need. Two implementations: the HTTP API, or the same logic in the browser. */
export interface PeyaClient {
  readonly mode: 'live' | 'demo';
  signIn(phone: string, pin: string): Promise<WalletView>;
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
  constructor(private readonly base: string) {}

  /** Also used by the motoring screens (motoringApi.ts). */
  async call<T>(path: string, init: { method?: string; body?: unknown; auth?: 'user' | 'merchant'; key?: string } = {}): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = init.auth === 'user' ? this.userToken : init.auth === 'merchant' ? this.merchantToken : '';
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
}

/** Demo mode: the real business logic, running in the tab on sample data. Nothing leaves the browser. */
class LocalClient implements PeyaClient {
  readonly mode = 'demo' as const;
  private svc: Promise<PeyaService> = createDemoService();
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
}

const apiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '');
export const client: PeyaClient = apiUrl ? new HttpClient(apiUrl) : new LocalClient();
export { DEFAULT_LOCATION };

export function newKey(): string {
  return crypto.randomUUID();
}
