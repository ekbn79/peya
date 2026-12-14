import { CRYPTO, formatAsset, type Asset, type CryptoAsset } from './assets';
import { SimulatedTestnet, hashHex, isTestnetAddress, testnetAddress, type ChainAdapter, type ChainTx } from './chain';
import { PeyaError } from './errors';
import { FleetService, type FleetOptions } from './fleet';
import { OrderService, type OrderOptions } from './orders';
import { RideService, type RideOptions } from './rides';
import { decodeQr, encodeQr, type QrData } from './emvqr';
import type { RateSheet } from './forex';
import { bps, type CurrencyCode } from './money';
import { nearby, type NearbyPlace, type OnlineShop, type Place } from './places';
import { applyRule, fundingLabel, quote, type FeeLine, type FundingSource, type PaymentKind, type Quote, type Tariff } from './tariff';

export type Network = 'airtel' | 'tnm';

export interface User {
  id: string;
  name: string;
  phone: string;
  network: Network;
  linked: FundingSource[];
  pinHash: string;
}

export interface Merchant {
  id: string;
  name: string;
  city: string;
  mcc: string;
  settlementAccount: string;
}

export interface Agent {
  id: string;
  name: string;
  city: string;
}

export type TxnKind =
  | 'merchant_payment'
  | 'p2p'
  | 'cash_out'
  | 'cash_in'
  | 'crypto_send'
  | 'crypto_receive'
  | 'crypto_buy'
  | 'crypto_sell'
  | 'settlement'
  | 'ride_payment'
  | 'ride_payout'
  | 'ride_refund'
  | 'fleet_billing'
  | 'shop_order'
  | 'shop_refund'
  | 'bill_payment'
  | 'claim_payout'
  | 'social_bonus'
  | 'tracker_registration'
  | 'welcome_credit';

/** How a customer pays for a bill, ride or order: a fiat source, or test-network crypto converted at the desk. */
export type PayMethod = FundingSource | CryptoAsset;
/** Methods offered for rides, deliveries and shop orders (stablecoins only, no ETH). */
export const PAY_METHODS: PayMethod[] = ['wallet', 'airtel', 'tnm', 'mpesa', 'mtn', 'card', 'USDC', 'USDT'];

export interface ServiceQuote {
  method: PayMethod;
  /** Price in home currency minor units. */
  amount: number;
  lines: FeeLine[];
  senderFee: number;
  /** Home currency value that leaves the customer, fee included. */
  totalDebit: number;
  /** When paying in crypto: what leaves the customer's crypto balance. */
  crypto?: { asset: CryptoAsset; amount: number; price: number };
}

export interface BillQuote {
  amount: number;
  method: PayMethod;
  lines: FeeLine[];
  senderFee: number;
  /** Home-currency minor units the customer pays in total (for crypto, the value before rounding to crypto units). */
  totalDebit: number;
  /** For crypto: the crypto atomic units that leave the wallet. */
  crypto?: { asset: CryptoAsset; amount: number; price: number };
}

export interface Party {
  id: string;
  name: string;
}

export interface Entry {
  account: string;
  asset: Asset;
  delta: number;
}

export interface Txn {
  id: string;
  kind: TxnKind;
  status: 'completed';
  createdAt: string;
  asset: Asset;
  /** Principal in atomic units of `asset`. */
  amount: number;
  senderFee: number;
  receiverFee: number;
  lines: FeeLine[];
  from: Party;
  to: Party;
  source?: FundingSource;
  reference: string;
  /** For conversions: what was paid or received in the other asset. */
  counter?: { asset: Asset; amount: number; rate: number };
  chainTxHash?: string;
  entries: Entry[];
}

export interface Balance {
  asset: Asset;
  balance: number;
  display: string;
}

export interface WalletView {
  user: Omit<User, 'pinHash'>;
  balances: Balance[];
  homeCurrency: CurrencyCode;
  cryptoAddress: string;
  network: string;
}

export interface CryptoQuote {
  side: 'buy' | 'sell';
  asset: CryptoAsset;
  /** Crypto atomic units bought or sold. */
  cryptoAmount: number;
  /** Home currency minor units paid (buy) or received (sell), before fee. */
  fiatAmount: number;
  fee: number;
  /** What the customer pays in (buy) or gets (sell) in home currency after fee. */
  fiatTotal: number;
  /** Home currency per whole crypto unit. */
  price: number;
}

export { PeyaError };

export interface ServiceOptions {
  tariff: Tariff;
  rates: RateSheet;
  users: Array<Omit<User, 'pinHash'> & { pin: string }>;
  merchants: Merchant[];
  agents: Agent[];
  places: Place[];
  shops: OnlineShop[];
  /** Opening balances: [ownerId, asset, atomic amount]. */
  openingBalances: Array<[string, Asset, number]>;
  chain?: ChainAdapter;
  now?: () => Date;
  /** Fee for crypto buy and sell, in basis points of the fiat value. */
  cryptoFeeBps?: number;
  /** Taxi, kabaza and delivery: drivers and pickup places. */
  rides?: RideOptions;
  /** Vehicle tracking for car hire companies and organisations. */
  fleet?: FleetOptions;
  /** Shop catalogues for order-and-deliver. */
  orders?: OrderOptions;
}

const FEES = 'sys:fees';
const CRYPTO_DESK = 'sys:crypto-desk';
const CHAIN_OUT = 'sys:chain-external';

/**
 * The gateway's business logic: one double-entry ledger for fiat and crypto,
 * fee quotes before every payment, QR in and out, and a test chain for
 * crypto transfers. Storage is in memory; the API and the browser demo both
 * run this same class.
 */
export class PeyaService {
  readonly tariff: Tariff;
  readonly chain: ChainAdapter;
  readonly rides: RideService;
  readonly fleet: FleetService;
  readonly orders: OrderService;
  private rates: RateSheet;
  private readonly now: () => Date;
  private readonly cryptoFeeBps: number;
  private users = new Map<string, User>();
  private merchants = new Map<string, Merchant>();
  private agents = new Map<string, Agent>();
  private places: Place[];
  private shops: OnlineShop[];
  private balances = new Map<string, number>();
  private txns: Txn[] = [];
  private idempotency = new Map<string, Txn>();
  private seq = 0;

  constructor(opts: ServiceOptions) {
    this.tariff = opts.tariff;
    this.rates = opts.rates;
    this.now = opts.now ?? (() => new Date());
    this.chain = opts.chain ?? new SimulatedTestnet(this.now);
    this.cryptoFeeBps = opts.cryptoFeeBps ?? 150;
    for (const u of opts.users) {
      const { pin, ...rest } = u;
      this.users.set(u.id, { ...rest, pinHash: pinHash(u.id, pin) });
    }
    opts.merchants.forEach((m) => this.merchants.set(m.id, m));
    opts.agents.forEach((a) => this.agents.set(a.id, a));
    this.places = opts.places;
    this.shops = opts.shops;
    for (const [owner, asset, amount] of opts.openingBalances) {
      this.balances.set(key(owner, asset), amount);
    }
    this.rides = new RideService(this, opts.rides ?? { drivers: [], places: [] }, this.now);
    this.orders = new OrderService(this, this.rides, opts.orders ?? { outlets: [], items: [] }, this.now);
    this.fleet = new FleetService(this, opts.fleet ?? { orgs: [], drivers: [], vehicles: [], geofences: [] }, this.now);
  }

  get home(): CurrencyCode {
    return this.tariff.currency;
  }

  // ---------- identity ----------

  authenticate(phone: string, pin: string): User {
    const user = [...this.users.values()].find((u) => u.phone === normalizePhone(phone));
    if (!user || user.pinHash !== pinHash(user.id, pin)) {
      throw new PeyaError('invalid_credentials', 'Phone number or PIN is wrong', 401);
    }
    return user;
  }

  /**
   * Open a wallet for a Malawian mobile number (+265, Airtel 09x or TNM 08x)
   * with the person's own PIN. A sample welcome credit can be added so new
   * accounts can try the app; set it to 0 for real money.
   */
  register(input: { name: string; phone: string; pin: string }, opts: { welcomeCredit?: number } = {}): User {
    const phone = normalizePhone(input.phone);
    if (!/^0[89]\d{8}$/.test(phone)) throw new PeyaError('bad_phone', 'Use a Malawian mobile number, such as 0991 234 567 or +265 881 234 567');
    if ([...this.users.values()].some((u) => u.phone === phone)) throw new PeyaError('phone_taken', 'That number already has an account. Sign in instead.', 409);
    if (!/^\d{4,6}$/.test(input.pin)) throw new PeyaError('bad_pin', 'Your PIN must be 4 to 6 digits');
    if (/^(\d)\1+$/.test(input.pin) || '0123456789'.includes(input.pin) || '9876543210'.includes(input.pin)) {
      throw new PeyaError('weak_pin', 'Pick a PIN that is harder to guess than repeated or running digits');
    }
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 40) throw new PeyaError('bad_name', 'Enter your name (2 to 40 letters)');
    const id = `usr_${hashHex(`phone:${phone}`).slice(0, 12)}`;
    const network: Network = phone.startsWith('08') ? 'tnm' : 'airtel';
    const user: User = { id, name, phone, network, linked: [network], pinHash: pinHash(id, input.pin) };
    this.restoreUser(user, opts);
    return user;
  }

  /** Put back an account saved earlier (for example on the device in demo mode). */
  restoreUser(user: User, opts: { welcomeCredit?: number } = {}): void {
    if (this.users.has(user.id) || [...this.users.values()].some((u) => u.phone === user.phone)) return;
    this.users.set(user.id, { ...user });
    const credit = opts.welcomeCredit ?? 0;
    if (credit > 0) {
      this.transfer({
        kind: 'welcome_credit',
        fromAccount: 'sys:welcome-credit',
        from: { id: 'sys:welcome-credit', name: 'MobiPeya demo credit' },
        toAccount: user.id,
        to: { id: user.id, name: user.name },
        amount: credit,
        reference: 'Sample money to try the app',
      });
    }
  }

  getUser(id: string): User {
    const u = this.users.get(id);
    if (!u) throw new PeyaError('not_found', 'User not found', 404);
    return u;
  }

  getMerchant(id: string): Merchant {
    const m = this.merchants.get(id);
    if (!m) throw new PeyaError('not_found', 'Merchant not found', 404);
    return m;
  }

  listMerchants(): Merchant[] {
    return [...this.merchants.values()];
  }

  // ---------- reads ----------

  wallet(userId: string): WalletView {
    const { pinHash: _omit, ...user } = this.getUser(userId);
    const assets: Asset[] = [this.home, 'USDC', 'USDT', 'ETH'];
    return {
      user,
      homeCurrency: this.home,
      cryptoAddress: testnetAddress(userId),
      network: this.chain.network,
      balances: assets.map((asset) => {
        const balance = this.balance(userId, asset);
        return { asset, balance, display: formatAsset(balance, asset) };
      }),
    };
  }

  balance(ownerId: string, asset: Asset): number {
    return this.balances.get(key(ownerId, asset)) ?? 0;
  }

  history(ownerId: string, limit = 50): Txn[] {
    return this.txns.filter((t) => t.from.id === ownerId || t.to.id === ownerId).slice(-limit).reverse();
  }

  getRates(): RateSheet {
    return this.rates;
  }

  setRates(sheet: RateSheet): void {
    this.rates = sheet;
  }

  nearby(lat: number, lng: number, kind?: Place['kind']): NearbyPlace[] {
    return nearby(this.places, lat, lng, { kind });
  }

  onlineShops(): OnlineShop[] {
    return this.shops;
  }

  // ---------- quotes ----------

  quote(input: { kind: PaymentKind; amount: number; source?: FundingSource; crossNetwork?: boolean }): Quote {
    try {
      return quote(this.tariff, input);
    } catch (e) {
      throw new PeyaError('invalid_amount', (e as Error).message);
    }
  }

  // ---------- QR ----------

  merchantQr(merchantId: string, amount?: number, reference?: string): string {
    const m = this.getMerchant(merchantId);
    return encodeQr({
      dynamic: amount !== undefined,
      amount,
      accountId: m.id,
      accountType: 'merchant',
      name: m.name,
      city: m.city,
      currency: this.home,
      mcc: m.mcc,
      reference,
    });
  }

  personQr(userId: string, amount?: number): string {
    const u = this.getUser(userId);
    return encodeQr({ dynamic: amount !== undefined, amount, accountId: u.id, accountType: 'person', name: u.name, city: 'Lilongwe', currency: this.home });
  }

  agentQr(agentId: string): string {
    const a = this.agents.get(agentId);
    if (!a) throw new PeyaError('not_found', 'Agent not found', 404);
    return encodeQr({ dynamic: false, accountId: a.id, accountType: 'agent', name: a.name, city: a.city, currency: this.home, mcc: '6011' });
  }

  readQr(payload: string): QrData & { quoteKind: PaymentKind } {
    let data: QrData;
    try {
      data = decodeQr(payload);
    } catch (e) {
      throw new PeyaError('invalid_qr', (e as Error).message);
    }
    const kind: PaymentKind = data.accountType === 'merchant' ? 'merchant' : data.accountType === 'agent' ? 'cash_out' : 'p2p';
    return { ...data, quoteKind: kind };
  }

  // ---------- fiat payments ----------

  /** Pay whatever a scanned QR points at: a merchant, a person, or an agent (cash out). */
  payQr(userId: string, payload: string, opts: { amount?: number; source?: FundingSource; idempotencyKey?: string }): Txn {
    return this.once(userId, opts.idempotencyKey, () => {
      const qr = this.readQr(payload);
      if (qr.currency !== this.home) throw new PeyaError('currency_mismatch', `This QR is in ${qr.currency}`);
      const amount = qr.dynamic ? qr.amount! : opts.amount;
      if (qr.dynamic && opts.amount !== undefined && opts.amount !== qr.amount) {
        throw new PeyaError('amount_mismatch', 'The amount is fixed by this QR');
      }
      if (!amount) throw new PeyaError('amount_required', 'Enter an amount for this QR');
      const payer = this.getUser(userId);
      const source = opts.source ?? 'wallet';
      this.assertLinked(payer, source);

      if (qr.accountType === 'merchant') {
        const m = this.getMerchant(qr.accountId);
        return this.movePayment('merchant_payment', payer, { id: m.id, name: m.name }, amount, source, qr.reference);
      }
      if (qr.accountType === 'agent') {
        const a = this.agents.get(qr.accountId);
        if (!a) throw new PeyaError('not_found', 'Agent not found', 404);
        return this.movePayment('cash_out', payer, { id: a.id, name: a.name }, amount, source, qr.reference);
      }
      if (qr.accountId === userId) throw new PeyaError('self_payment', 'You cannot pay yourself');
      const to = this.getUser(qr.accountId);
      return this.movePayment('p2p', payer, { id: to.id, name: to.name }, amount, source, qr.reference, to.network !== payer.network);
    });
  }

  sendToPhone(userId: string, phone: string, amount: number, opts: { source?: FundingSource; idempotencyKey?: string } = {}): Txn {
    return this.once(userId, opts.idempotencyKey, () => {
      const payer = this.getUser(userId);
      const to = [...this.users.values()].find((u) => u.phone === normalizePhone(phone));
      if (!to) throw new PeyaError('not_found', 'No MobiPeya wallet for that number', 404);
      if (to.id === userId) throw new PeyaError('self_payment', 'You cannot pay yourself');
      const source = opts.source ?? 'wallet';
      this.assertLinked(payer, source);
      return this.movePayment('p2p', payer, { id: to.id, name: to.name }, amount, source, undefined, to.network !== payer.network);
    });
  }

  /** An agent deposits cash into a customer's wallet from the agent's float. */
  cashIn(agentId: string, phone: string, amount: number, idempotencyKey?: string): Txn {
    return this.once(agentId, idempotencyKey, () => {
      const agent = this.agents.get(agentId);
      if (!agent) throw new PeyaError('not_found', 'Agent not found', 404);
      const to = [...this.users.values()].find((u) => u.phone === normalizePhone(phone));
      if (!to) throw new PeyaError('not_found', 'No MobiPeya wallet for that number', 404);
      const q = this.quote({ kind: 'cash_in', amount });
      return this.post({
        kind: 'cash_in',
        asset: this.home,
        amount,
        quote: q,
        from: { id: agent.id, name: agent.name },
        to: { id: to.id, name: to.name },
        entries: [
          { account: agent.id, asset: this.home, delta: -amount },
          { account: to.id, asset: this.home, delta: amount },
        ],
      });
    });
  }

  /** Pay out a merchant's balance to their bank or wallet. */
  settle(merchantId: string): Txn {
    const m = this.getMerchant(merchantId);
    const amount = this.balance(m.id, this.home);
    if (amount <= 0) throw new PeyaError('nothing_to_settle', 'There is nothing to settle');
    return this.post({
      kind: 'settlement',
      asset: this.home,
      amount,
      from: { id: m.id, name: m.name },
      to: { id: 'bank', name: m.settlementAccount },
      entries: [
        { account: m.id, asset: this.home, delta: -amount },
        { account: 'sys:bank-payouts', asset: this.home, delta: amount },
      ],
    });
  }

  private movePayment(kind: TxnKind, payer: User, to: Party, amount: number, source: FundingSource, reference?: string, crossNetwork = false): Txn {
    const pk: PaymentKind = kind === 'merchant_payment' || kind === 'bill_payment' ? 'merchant' : kind === 'cash_out' ? 'cash_out' : 'p2p';
    const q = this.quote({ kind: pk, amount, source, crossNetwork });
    const entries: Entry[] = [];
    const home = this.home;
    // Money in: from the payer's wallet, or pulled from a linked operator or card.
    if (source === 'wallet') {
      if (this.balance(payer.id, home) < q.totalDebit) {
        throw new PeyaError('insufficient_funds', 'Not enough balance for this payment and its fee', 402);
      }
      entries.push({ account: payer.id, asset: home, delta: -q.totalDebit });
    } else {
      entries.push({ account: `sys:source:${source}`, asset: home, delta: -q.totalDebit });
    }
    // Money out: receiver gets the amount less any receiver fee.
    entries.push({ account: to.id, asset: home, delta: q.netCredit });
    const fees = q.senderFee + q.receiverFee;
    if (kind === 'cash_out') {
      const commission = bps(fees, this.tariff.agentCommissionBps);
      entries.push({ account: to.id, asset: home, delta: commission });
      entries.push({ account: FEES, asset: home, delta: fees - commission });
    } else if (fees > 0) {
      entries.push({ account: FEES, asset: home, delta: fees });
    }
    return this.post({ kind, asset: home, amount, quote: q, from: { id: payer.id, name: payer.name }, to, source, reference, entries });
  }

  // ---------- crypto ----------

  /** Home currency per whole unit of a crypto asset, on the customer's side. */
  cryptoPrice(asset: CryptoAsset, side: 'buy' | 'sell'): number {
    const usd = this.rates.rates.find((r) => r.code === 'USD');
    if (!usd) throw new PeyaError('no_rate', 'No USD rate available', 503);
    return CRYPTO[asset].usdPrice * (side === 'buy' ? usd.sell : usd.buy);
  }

  /** Quote buying crypto for a home-currency amount, or selling a crypto amount. */
  cryptoQuote(side: 'buy' | 'sell', asset: CryptoAsset, amount: number): CryptoQuote {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new PeyaError('invalid_amount', 'Amount must be positive');
    const price = this.cryptoPrice(asset, side);
    const unit = 10 ** CRYPTO[asset].decimals;
    if (side === 'buy') {
      // amount = home minor units the customer spends, fee included.
      const fee = bps(amount, this.cryptoFeeBps);
      const fiatAmount = amount - fee;
      const cryptoAmount = Math.floor(((fiatAmount / 100) / price) * unit);
      return { side, asset, cryptoAmount, fiatAmount, fee, fiatTotal: amount, price };
    }
    // amount = crypto atomic units the customer sells.
    const fiatAmount = Math.floor((amount / unit) * price * 100);
    const fee = bps(fiatAmount, this.cryptoFeeBps);
    return { side, asset, cryptoAmount: amount, fiatAmount, fee, fiatTotal: fiatAmount - fee, price };
  }

  buyCrypto(userId: string, asset: CryptoAsset, homeAmount: number, idempotencyKey?: string): Txn {
    return this.once(userId, idempotencyKey, () => {
      const u = this.getUser(userId);
      const q = this.cryptoQuote('buy', asset, homeAmount);
      if (q.cryptoAmount <= 0) throw new PeyaError('invalid_amount', 'Amount is too small to buy any crypto');
      if (this.balance(u.id, this.home) < homeAmount) throw new PeyaError('insufficient_funds', 'Not enough balance', 402);
      if (this.balance(CRYPTO_DESK, asset) < q.cryptoAmount) throw new PeyaError('desk_liquidity', `Not enough ${asset} available right now`, 503);
      return this.post({
        kind: 'crypto_buy',
        asset,
        amount: q.cryptoAmount,
        lines: [{ label: 'Conversion fee', amount: q.fee, payer: 'sender' }],
        senderFee: q.fee,
        from: { id: CRYPTO_DESK, name: 'MobiPeya crypto desk' },
        to: { id: u.id, name: u.name },
        counter: { asset: this.home, amount: homeAmount, rate: q.price },
        entries: [
          { account: u.id, asset: this.home, delta: -homeAmount },
          { account: CRYPTO_DESK, asset: this.home, delta: q.fiatAmount },
          { account: FEES, asset: this.home, delta: q.fee },
          { account: CRYPTO_DESK, asset, delta: -q.cryptoAmount },
          { account: u.id, asset, delta: q.cryptoAmount },
        ],
      });
    });
  }

  sellCrypto(userId: string, asset: CryptoAsset, cryptoAmount: number, idempotencyKey?: string): Txn {
    return this.once(userId, idempotencyKey, () => {
      const u = this.getUser(userId);
      const q = this.cryptoQuote('sell', asset, cryptoAmount);
      if (this.balance(u.id, asset) < cryptoAmount) throw new PeyaError('insufficient_funds', `Not enough ${asset}`, 402);
      if (this.balance(CRYPTO_DESK, this.home) < q.fiatAmount) throw new PeyaError('desk_liquidity', 'The desk cannot pay out right now', 503);
      return this.post({
        kind: 'crypto_sell',
        asset,
        amount: cryptoAmount,
        lines: [{ label: 'Conversion fee', amount: q.fee, payer: 'sender' }],
        senderFee: q.fee,
        from: { id: u.id, name: u.name },
        to: { id: CRYPTO_DESK, name: 'MobiPeya crypto desk' },
        counter: { asset: this.home, amount: q.fiatTotal, rate: q.price },
        entries: [
          { account: u.id, asset, delta: -cryptoAmount },
          { account: CRYPTO_DESK, asset, delta: cryptoAmount },
          { account: CRYPTO_DESK, asset: this.home, delta: -q.fiatAmount },
          { account: FEES, asset: this.home, delta: q.fee },
          { account: u.id, asset: this.home, delta: q.fiatTotal },
        ],
      });
    });
  }

  /** Send crypto to any test-chain address. A MobiPeya address is credited at once. */
  sendCrypto(userId: string, toAddress: string, asset: CryptoAsset, amount: number, opts: { memo?: string; idempotencyKey?: string } = {}): Txn {
    return this.once(userId, opts.idempotencyKey, () => {
      const address = toAddress.trim().toLowerCase();
      if (!isTestnetAddress(address)) throw new PeyaError('invalid_address', 'That is not a valid test network address');
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new PeyaError('invalid_amount', 'Amount must be positive');
      const u = this.getUser(userId);
      const from = testnetAddress(u.id);
      if (address === from) throw new PeyaError('self_payment', 'You cannot send to your own address');
      const fee = cryptoNetworkFee(asset);
      if (this.balance(u.id, asset) < amount + fee) throw new PeyaError('insufficient_funds', `Not enough ${asset} for this send and its network fee`, 402);

      const recipient = [...this.users.values()].find((x) => testnetAddress(x.id) === address);
      const chainTx: ChainTx = this.chain.submit({ from, to: address, asset, amount, memo: opts.memo });
      const toParty: Party = recipient ? { id: recipient.id, name: recipient.name } : { id: CHAIN_OUT, name: shortAddress(address) };
      return this.post({
        kind: 'crypto_send',
        asset,
        amount,
        lines: [{ label: 'Network fee', amount: fee, payer: 'sender' }],
        senderFee: fee,
        from: { id: u.id, name: u.name },
        to: toParty,
        reference: opts.memo,
        chainTxHash: chainTx.hash,
        entries: [
          { account: u.id, asset, delta: -(amount + fee) },
          { account: toParty.id, asset, delta: amount },
          { account: FEES, asset, delta: fee },
        ],
      });
    });
  }

  /** A crypto payment request as a URI for a QR code. */
  cryptoRequestUri(userId: string, asset: CryptoAsset, amount?: number): string {
    this.getUser(userId);
    const params = new URLSearchParams({ asset });
    if (amount) params.set('amount', String(amount));
    return `peya-testnet:${testnetAddress(userId)}?${params.toString()}`;
  }

  // ---------- paying for services (rides, fleet plans) ----------

  /** Price paying `amount` of home currency for a service with a given method, with every fee shown. */
  serviceQuote(amount: number, method: PayMethod): ServiceQuote {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new PeyaError('invalid_amount', 'Amount must be positive');
    if (isCryptoAsset(method)) {
      const fee = bps(amount, this.cryptoFeeBps);
      const price = this.cryptoPrice(method, 'buy');
      const unit = 10 ** CRYPTO[method].decimals;
      const cryptoAmount = Math.ceil((((amount + fee) / 100) / price) * unit);
      return { method, amount, lines: [{ label: `${method} conversion fee`, amount: fee, payer: 'sender' }], senderFee: fee, totalDebit: amount + fee, crypto: { asset: method, amount: cryptoAmount, price } };
    }
    const fee = method === 'wallet' ? 0 : applyRule(this.tariff.funding[method], amount);
    const lines: FeeLine[] = fee > 0 ? [{ label: `${fundingLabel(method)} charge`, amount: fee, payer: 'sender' }] : [];
    return { method, amount, lines, senderFee: fee, totalDebit: amount + fee };
  }

  /**
   * Collect a service payment from a customer into a holding account (for
   * example ride escrow). Fees go to MobiPeya; crypto is converted at the desk.
   */
  collect(p: { kind: TxnKind; userId: string; account: string; to: Party; amount: number; method: PayMethod; reference?: string; idempotencyKey?: string }): Txn {
    return this.once(p.userId, p.idempotencyKey, () => {
      const u = this.getUser(p.userId);
      const q = this.serviceQuote(p.amount, p.method);
      const home = this.home;
      const entries: Entry[] = [{ account: p.account, asset: home, delta: q.amount }];
      if (q.senderFee > 0) entries.push({ account: FEES, asset: home, delta: q.senderFee });
      if (q.crypto) {
        const { asset, amount } = q.crypto;
        if (this.balance(u.id, asset) < amount) throw new PeyaError('insufficient_funds', `Not enough ${asset} for this payment and its fee`, 402);
        if (this.balance(CRYPTO_DESK, home) < q.totalDebit) throw new PeyaError('desk_liquidity', 'The crypto desk cannot convert right now', 503);
        entries.push({ account: u.id, asset, delta: -amount }, { account: CRYPTO_DESK, asset, delta: amount }, { account: CRYPTO_DESK, asset: home, delta: -q.totalDebit });
      } else if (p.method === 'wallet') {
        if (this.balance(u.id, home) < q.totalDebit) throw new PeyaError('insufficient_funds', 'Not enough balance for this payment and its fee', 402);
        entries.push({ account: u.id, asset: home, delta: -q.totalDebit });
      } else {
        this.assertLinked(u, p.method as FundingSource);
        entries.push({ account: `sys:source:${p.method}`, asset: home, delta: -q.totalDebit });
      }
      return this.post({
        kind: p.kind,
        asset: home,
        amount: q.amount,
        lines: q.lines,
        senderFee: q.senderFee,
        from: { id: u.id, name: u.name },
        to: p.to,
        source: q.crypto || p.method === 'wallet' ? undefined : (p.method as FundingSource),
        reference: p.reference,
        counter: q.crypto ? { asset: q.crypto.asset, amount: q.crypto.amount, rate: q.crypto.price } : undefined,
        entries,
      });
    });
  }

  // ---------- bills (insurance, road traffic) ----------

  /**
   * Price a bill payment. Billers pay the merchant discount rate, like any QR
   * merchant, so a wallet payment is free to the customer. Linked sources add
   * their pull charge; crypto adds the desk's conversion fee.
   */
  billQuote(userId: string, amount: number, method: PayMethod = 'wallet'): BillQuote {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new PeyaError('invalid_amount', 'Amount must be positive');
    if (isCryptoAsset(method)) {
      const price = this.cryptoPrice(method, 'sell');
      const fee = bps(amount, this.cryptoFeeBps);
      const unit = 10 ** CRYPTO[method].decimals;
      const cryptoAmount = Math.ceil((((amount + fee) / 100) / price) * unit);
      return {
        amount,
        method,
        lines: [{ label: `Conversion fee (${method} to ${this.home})`, amount: fee, payer: 'sender' }],
        senderFee: fee,
        totalDebit: amount + fee,
        crypto: { asset: method, amount: cryptoAmount, price },
      };
    }
    this.assertLinked(this.getUser(userId), method);
    const q = this.quote({ kind: 'merchant', amount, source: method });
    return { amount, method, lines: q.lines.filter((l) => l.payer === 'sender'), senderFee: q.senderFee, totalDebit: q.totalDebit };
  }

  /** Pay a biller such as an insurer or the road traffic authority. Biller accounts are external (sys:biller:*). */
  payBiller(userId: string, biller: Party, amount: number, opts: { method?: PayMethod; reference?: string; idempotencyKey?: string } = {}): Txn {
    if (!biller.id.startsWith('sys:biller:')) throw new Error('Biller accounts must start with sys:biller:');
    return this.once(userId, opts.idempotencyKey, () => {
      const payer = this.getUser(userId);
      const method = opts.method ?? 'wallet';
      if (!isCryptoAsset(method)) {
        this.assertLinked(payer, method);
        return this.movePayment('bill_payment', payer, biller, amount, method, opts.reference);
      }
      const bq = this.billQuote(userId, amount, method);
      const c = bq.crypto!;
      if (this.balance(payer.id, c.asset) < c.amount) throw new PeyaError('insufficient_funds', `Not enough ${c.asset} for this payment and its conversion fee`, 402);
      if (this.balance(CRYPTO_DESK, this.home) < bq.totalDebit) throw new PeyaError('desk_liquidity', 'The crypto desk cannot convert right now', 503);
      const mdr = this.quote({ kind: 'merchant', amount }).receiverFee;
      return this.post({
        kind: 'bill_payment',
        asset: this.home,
        amount,
        lines: [...bq.lines, ...(mdr > 0 ? [{ label: 'Merchant discount rate', amount: mdr, payer: 'receiver' as const }] : [])],
        senderFee: bq.senderFee,
        receiverFee: mdr,
        from: { id: payer.id, name: payer.name },
        to: biller,
        reference: opts.reference,
        counter: { asset: c.asset, amount: c.amount, rate: c.price },
        entries: [
          { account: payer.id, asset: c.asset, delta: -c.amount },
          { account: CRYPTO_DESK, asset: c.asset, delta: c.amount },
          { account: CRYPTO_DESK, asset: this.home, delta: -bq.totalDebit },
          { account: biller.id, asset: this.home, delta: amount - mdr },
          { account: FEES, asset: this.home, delta: bq.senderFee + mdr },
        ],
      });
    });
  }

  /**
   * Move home currency between ledger accounts, optionally keeping a
   * commission for MobiPeya out of what the receiver gets. Used for ride
   * payouts and refunds, and for organisations paying their fleet plan.
   */
  transfer(p: { kind: TxnKind; fromAccount: string; from: Party; toAccount: string; to: Party; amount: number; commission?: { bps: number; label: string }; reference?: string; idempotencyKey?: string }): Txn {
    return this.once(p.fromAccount, p.idempotencyKey, () => {
      if (!Number.isSafeInteger(p.amount) || p.amount <= 0) throw new PeyaError('invalid_amount', 'Amount must be positive');
      if (!p.fromAccount.startsWith('sys:') && this.balance(p.fromAccount, this.home) < p.amount) {
        throw new PeyaError('insufficient_funds', 'Not enough balance', 402);
      }
      const home = this.home;
      const commission = p.commission ? bps(p.amount, p.commission.bps) : 0;
      const entries: Entry[] = [
        { account: p.fromAccount, asset: home, delta: -p.amount },
        { account: p.toAccount, asset: home, delta: p.amount - commission },
      ];
      if (commission > 0) entries.push({ account: FEES, asset: home, delta: commission });
      const lines: FeeLine[] = commission > 0 ? [{ label: p.commission!.label, amount: commission, payer: 'receiver' }] : [];
      const txn = this.post({ kind: p.kind, asset: home, amount: p.amount, lines, from: p.from, to: p.to, reference: p.reference, entries });
      txn.receiverFee = commission;
      return txn;
    });
  }

  findTxn(id: string): Txn | undefined {
    return this.txns.find((t) => t.id === id);
  }

  /** A biller pays money into a customer's wallet, such as an approved insurance claim. */
  billerPayout(biller: Party, userId: string, amount: number, reference: string): Txn {
    if (!biller.id.startsWith('sys:biller:')) throw new Error('Biller accounts must start with sys:biller:');
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new PeyaError('invalid_amount', 'Amount must be positive');
    const u = this.getUser(userId);
    return this.post({
      kind: 'claim_payout',
      asset: this.home,
      amount,
      from: biller,
      to: { id: u.id, name: u.name },
      reference,
      entries: [
        { account: biller.id, asset: this.home, delta: -amount },
        { account: u.id, asset: this.home, delta: amount },
      ],
    });
  }

  // ---------- merchant reporting ----------

  merchantSummary(merchantId: string) {
    const m = this.getMerchant(merchantId);
    const today = this.now().toISOString().slice(0, 10);
    const sales = this.txns.filter((t) => t.to.id === m.id && t.kind === 'merchant_payment' && t.createdAt.startsWith(today));
    const gross = sales.reduce((a, t) => a + t.amount, 0);
    const fees = sales.reduce((a, t) => a + t.receiverFee, 0);
    const byHour = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      amount: sales.filter((t) => new Date(t.createdAt).getUTCHours() === h).reduce((a, t) => a + t.amount, 0),
    }));
    return {
      merchant: m,
      date: today,
      count: sales.length,
      gross,
      fees,
      net: gross - fees,
      toSettle: this.balance(m.id, this.home),
      byHour,
      recent: this.history(m.id, 20),
      staticQr: this.merchantQr(m.id),
    };
  }

  // ---------- internals ----------

  private assertLinked(user: User, source: FundingSource): void {
    if (source !== 'wallet' && !user.linked.includes(source)) {
      throw new PeyaError('source_not_linked', 'That account is not linked to your wallet');
    }
  }

  private once(actor: string, idempotencyKey: string | undefined, run: () => Txn): Txn {
    if (!idempotencyKey) return run();
    const k = `${actor}:${idempotencyKey}`;
    const prior = this.idempotency.get(k);
    if (prior) return prior;
    const txn = run();
    this.idempotency.set(k, txn);
    return txn;
  }

  private post(p: {
    kind: TxnKind;
    asset: Asset;
    amount: number;
    quote?: Quote;
    lines?: FeeLine[];
    senderFee?: number;
    receiverFee?: number;
    from: Party;
    to: Party;
    source?: FundingSource;
    reference?: string;
    counter?: Txn['counter'];
    chainTxHash?: string;
    entries: Entry[];
  }): Txn {
    // Every asset must balance to zero: money is moved, never created.
    const totals = new Map<Asset, number>();
    for (const e of p.entries) totals.set(e.asset, (totals.get(e.asset) ?? 0) + e.delta);
    for (const [asset, total] of totals) {
      if (total !== 0) throw new Error(`Unbalanced ledger entries for ${asset}: ${total}`);
    }
    for (const e of p.entries) {
      const next = (this.balances.get(key(e.account, e.asset)) ?? 0) + e.delta;
      if (next < 0 && !e.account.startsWith('sys:')) {
        throw new PeyaError('insufficient_funds', 'Not enough balance', 402);
      }
    }
    for (const e of p.entries) {
      const k = key(e.account, e.asset);
      this.balances.set(k, (this.balances.get(k) ?? 0) + e.delta);
    }
    const txn: Txn = {
      id: `txn_${String(++this.seq).padStart(6, '0')}`,
      kind: p.kind,
      status: 'completed',
      createdAt: this.now().toISOString(),
      asset: p.asset,
      amount: p.amount,
      senderFee: p.quote?.senderFee ?? p.senderFee ?? 0,
      receiverFee: p.quote?.receiverFee ?? p.receiverFee ?? 0,
      lines: p.quote?.lines ?? p.lines ?? [],
      from: p.from,
      to: p.to,
      source: p.source,
      reference: p.reference ?? `MP-${String(this.seq).padStart(6, '0')}`,
      counter: p.counter,
      chainTxHash: p.chainTxHash,
      entries: p.entries,
    };
    this.txns.push(txn);
    return txn;
  }
}

/** Flat network fee for a test-chain send, in atomic units: 0.0002 ETH, or 0.10 USDC/USDT. */
export function cryptoNetworkFee(asset: CryptoAsset): number {
  return asset === 'ETH' ? 20000 : 100000;
}

function isCryptoAsset(m: PayMethod): m is CryptoAsset {
  return m in CRYPTO;
}

function key(owner: string, asset: Asset): string {
  return `${owner}|${asset}`;
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('265')) return '0' + digits.slice(3);
  return digits;
}

function pinHash(userId: string, pin: string): string {
  // Demo only. Production uses a slow KDF (argon2id) and an HSM-held pepper.
  return hashHex(`peya-pin:${userId}:${pin}`);
}

function shortAddress(a: string): string {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

