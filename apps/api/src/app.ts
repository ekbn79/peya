import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { registerMobility } from './mobility';
import {
  CRYPTO,
  PeyaError,
  isCrypto,
  type CryptoAsset,
  type FundingSource,
  type PaymentKind,
  type MotoringService,
  type PeyaService,
} from '@peya/core';
import { createDemoCommunity, createDemoMotoring, createDemoSocial, type CommunityService, type SocialService } from '@peya/core';
import { registerCommunityRoutes } from './community';
import { registerMotoringRoutes } from './motoring';
import { registerSocialRoutes } from './social';

export interface AppOptions {
  service: PeyaService;
  /** Comma-separated allowed browser origins, or "*" for the demo. */
  corsOrigin?: string;
  /** PIN for merchant dashboard sign-in in the demo. */
  merchantPin?: string;
  /** PIN for fleet dashboard sign-in in the demo. */
  fleetPin?: string;
  /** Shared secret GPS trackers send in the X-Device-Key header. */
  deviceKey?: string;
  sessionTtlMs?: number;
  /** Insurance and road traffic services. Defaults to sample data on the same service. */
  motoring?: MotoringService;
  /** Ticheze Malawi social space. Defaults to sample data on the same service. */
  social?: SocialService;
  /** Community spaces. Defaults to sample data on the same service. */
  community?: CommunityService;
  /** Key the Ticheze Malawi desk sends in X-Desk-Key to approve national announcements. */
  deskKey?: string;
  /** Let members move national updates on with "simulate review" buttons (demo). Default true. */
  demoReview?: boolean;
  /** Sample money (tambala) given to each new sign-up so they can try the app. 0 for real money. */
  signupCredit?: number;
}

export type Principal = { kind: 'user' | 'merchant' | 'fleet'; id: string; expires: number };

const FUNDING: FundingSource[] = ['wallet', 'airtel', 'tnm', 'mpesa', 'mtn', 'card'];
const KINDS: PaymentKind[] = ['merchant', 'p2p', 'cash_out', 'cash_in'];

export function createApp(opts: AppOptions) {
  const svc = opts.service;
  const app = express();
  const sessions = new Map<string, Principal>();
  const ttl = opts.sessionTtlMs ?? 30 * 60 * 1000;
  const allowed = (opts.corsOrigin ?? '*').split(',').map((s) => s.trim());
  const attempts = new Map<string, { count: number; until: number }>();

  app.disable('x-powered-by');
  // One reverse proxy in front (Render, Fly and similar), so req.ip is the caller's address.
  app.set('trust proxy', 1);
  // Small bodies everywhere, except insurance claims and social posts and stories, which carry compressed photos.
  const smallJson = express.json({ limit: '16kb' });
  const photoJson = express.json({ limit: '2mb' });
  const withPhotos = new Set(['/api/motoring/claims', '/api/social/posts', '/api/social/stories']);
  app.use((req, res, next) => (withPhotos.has(req.path) ? photoJson : smallJson)(req, res, next));
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (allowed.includes('*')) res.setHeader('Access-Control-Allow-Origin', '*');
    else if (origin && allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key, X-Device-Key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'OPTIONS') return void res.sendStatus(204);
    next();
  });

  // ---------- helpers ----------

  const issue = (kind: Principal['kind'], id: string) => {
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { kind, id, expires: Date.now() + ttl });
    return token;
  };

  const principal = (req: Request, kind: Principal['kind']): string => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const p = sessions.get(token);
    if (!p || p.expires < Date.now()) {
      if (p) sessions.delete(token);
      throw new PeyaError('unauthorized', 'Sign in again', 401);
    }
    if (p.kind !== kind) throw new PeyaError('forbidden', 'This session cannot do that', 403);
    p.expires = Date.now() + ttl;
    return p.id;
  };

  const throttle = (key: string) => {
    const a = attempts.get(key);
    if (a && a.until > Date.now() && a.count >= 5) {
      throw new PeyaError('too_many_attempts', 'Too many attempts. Try again in a few minutes', 429);
    }
  };
  const failed = (key: string) => {
    const a = attempts.get(key);
    const fresh = !a || a.until < Date.now();
    attempts.set(key, { count: fresh ? 1 : a!.count + 1, until: Date.now() + 5 * 60 * 1000 });
  };

  const idem = (req: Request) => {
    const k = req.header('Idempotency-Key');
    if (k !== undefined && !/^[A-Za-z0-9_-]{8,64}$/.test(k)) throw new PeyaError('bad_request', 'Idempotency-Key must be 8 to 64 letters, digits, _ or -');
    return k;
  };

  const route = (fn: (req: Request, res: Response) => unknown) => (req: Request, res: Response, next: NextFunction) => {
    try {
      const out = fn(req, res);
      if (out !== undefined) res.json(out);
    } catch (e) {
      next(e);
    }
  };

  // ---------- public ----------

  app.get('/health', (_req, res) => void res.json({ ok: true, chainValid: svc.chain.verify() }));
  app.get('/api/rates', route(() => svc.getRates()));
  app.get('/api/tariff', route(() => svc.tariff));
  app.get('/api/shops', route(() => svc.onlineShops()));
  app.get('/api/places', route((req) => {
    const lat = num(req.query.lat, 'lat', -90, 90);
    const lng = num(req.query.lng, 'lng', -180, 180);
    const kind = req.query.kind;
    if (kind !== undefined && !['shopping_centre', 'merchant', 'agent'].includes(String(kind))) throw new PeyaError('bad_request', 'Unknown place kind');
    return svc.nearby(lat, lng, kind as never);
  }));
  app.get('/api/crypto/assets', route(() => Object.values(CRYPTO)));
  app.get('/api/chain/blocks', route(() => svc.chain.blocks(20)));
  app.get('/api/chain/verify', route(() => ({ network: svc.chain.network, valid: svc.chain.verify() })));
  app.get('/api/chain/tx/:hash', route((req) => {
    const tx = svc.chain.getTx(String(req.params.hash).toLowerCase());
    if (!tx) throw new PeyaError('not_found', 'No such transaction on the test network', 404);
    return tx;
  }));
  app.post('/api/quote', route((req) => {
    const b = body(req);
    const kind = oneOf(b.kind, KINDS, 'kind');
    return svc.quote({ kind, amount: int(b.amount, 'amount'), source: optSource(b.source), crossNetwork: b.crossNetwork === true });
  }));

  // ---------- consumer ----------

  app.post('/api/session', route((req) => {
    const b = body(req);
    const phone = str(b.phone, 'phone', 20);
    const throttleKey = `u:${phone}`;
    throttle(throttleKey);
    try {
      const user = svc.authenticate(phone, str(b.pin, 'pin', 12));
      attempts.delete(throttleKey);
      return { token: issue('user', user.id), wallet: svc.wallet(user.id) };
    } catch (e) {
      failed(throttleKey);
      throw e;
    }
  }));
  app.post('/api/register', route((req) => {
    const b = body(req);
    // At most 5 sign-ups per address every 5 minutes.
    const throttleKey = `r:${req.ip}`;
    throttle(throttleKey);
    failed(throttleKey);
    const user = svc.register({ name: str(b.name, 'name', 40), phone: str(b.phone, 'phone', 20), pin: str(b.pin, 'pin', 12) }, { welcomeCredit: opts.signupCredit ?? 0 });
    return { token: issue('user', user.id), wallet: svc.wallet(user.id) };
  }));
  app.get('/api/me/wallet', route((req) => svc.wallet(principal(req, 'user'))));
  app.get('/api/me/transactions', route((req) => svc.history(principal(req, 'user'))));
  app.get('/api/me/qr', route((req) => {
    const id = principal(req, 'user');
    const amount = req.query.amount === undefined ? undefined : int(req.query.amount, 'amount');
    return { payload: svc.personQr(id, amount) };
  }));
  app.post('/api/qr/read', route((req) => {
    principal(req, 'user');
    return svc.readQr(str(body(req).payload, 'payload', 512));
  }));
  app.post('/api/payments/qr', route((req) => {
    const id = principal(req, 'user');
    const b = body(req);
    return svc.payQr(id, str(b.payload, 'payload', 512), {
      amount: b.amount === undefined ? undefined : int(b.amount, 'amount'),
      source: optSource(b.source),
      idempotencyKey: idem(req),
    });
  }));
  app.post('/api/payments/send', route((req) => {
    const id = principal(req, 'user');
    const b = body(req);
    return svc.sendToPhone(id, str(b.phone, 'phone', 20), int(b.amount, 'amount'), { source: optSource(b.source), idempotencyKey: idem(req) });
  }));

  // ---------- crypto (test network only) ----------

  app.post('/api/crypto/quote', route((req) => {
    const b = body(req);
    return svc.cryptoQuote(oneOf(b.side, ['buy', 'sell'] as const, 'side'), asset(b.asset), int(b.amount, 'amount'));
  }));
  app.post('/api/crypto/buy', route((req) => {
    const id = principal(req, 'user');
    const b = body(req);
    return svc.buyCrypto(id, asset(b.asset), int(b.amount, 'amount'), idem(req));
  }));
  app.post('/api/crypto/sell', route((req) => {
    const id = principal(req, 'user');
    const b = body(req);
    return svc.sellCrypto(id, asset(b.asset), int(b.amount, 'amount'), idem(req));
  }));
  app.post('/api/crypto/send', route((req) => {
    const id = principal(req, 'user');
    const b = body(req);
    const memo = b.memo === undefined ? undefined : str(b.memo, 'memo', 80);
    return svc.sendCrypto(id, str(b.to, 'to', 64), asset(b.asset), int(b.amount, 'amount'), { memo, idempotencyKey: idem(req) });
  }));
  app.get('/api/me/crypto/request', route((req) => {
    const id = principal(req, 'user');
    const amount = req.query.amount === undefined ? undefined : int(req.query.amount, 'amount');
    return { uri: svc.cryptoRequestUri(id, asset(req.query.asset), amount) };
  }));

  // ---------- merchant dashboard ----------

  const merchantPinHash = sha(opts.merchantPin ?? '1234');
  app.post('/api/merchant/session', route((req) => {
    const b = body(req);
    const merchantId = str(b.merchantId, 'merchantId', 40);
    const throttleKey = `m:${merchantId}`;
    throttle(throttleKey);
    const m = svc.listMerchants().find((x) => x.id === merchantId);
    const pinOk = timingSafeEqual(Buffer.from(sha(str(b.pin, 'pin', 12)), 'hex'), Buffer.from(merchantPinHash, 'hex'));
    if (!m || !pinOk) {
      failed(throttleKey);
      throw new PeyaError('invalid_credentials', 'Merchant id or PIN is wrong', 401);
    }
    attempts.delete(throttleKey);
    return { token: issue('merchant', m.id), merchant: m };
  }));
  app.get('/api/merchant/summary', route((req) => svc.merchantSummary(principal(req, 'merchant'))));
  app.post('/api/merchant/qr', route((req) => {
    const id = principal(req, 'merchant');
    const b = body(req);
    const amount = b.amount === undefined ? undefined : int(b.amount, 'amount');
    const ref = b.reference === undefined ? undefined : str(b.reference, 'reference', 25);
    return { payload: svc.merchantQr(id, amount, ref) };
  }));
  app.post('/api/merchant/settle', route((req) => svc.settle(principal(req, 'merchant'))));

  // ---------- rides, delivery, shop orders and fleet tracking ----------

  registerMobility(app, { svc, principal, route, idem, issue, throttle, failed, fleetPinHash: sha(opts.fleetPin ?? '1234'), deviceKeyHash: sha(opts.deviceKey ?? 'demo-device-key') });
  // ---------- insurance and road traffic ----------

  registerMotoringRoutes(app, { motoring: opts.motoring ?? createDemoMotoring(svc), principal: (req) => principal(req, 'user'), route, idem });

  // ---------- Ticheze Malawi social space ----------

  registerSocialRoutes(app, { social: opts.social ?? createDemoSocial(svc), principal: (req) => principal(req, 'user'), route, idem });

  // ---------- community spaces ----------

  registerCommunityRoutes(app, {
    community: opts.community ?? createDemoCommunity(svc),
    principal: (req) => principal(req, 'user'),
    route,
    idem,
    deskKeyHash: sha(opts.deskKey ?? randomBytes(32).toString('hex')),
    demoReview: opts.demoReview ?? true,
  });

  // ---------- errors ----------

  app.use((_req, res) => void res.status(404).json({ error: { code: 'not_found', message: 'No such route' } }));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof PeyaError) return void res.status(err.status).json({ error: { code: err.code, message: err.message } });
    if ((err as { type?: string }).type === 'entity.too.large') return void res.status(413).json({ error: { code: 'too_large', message: 'Request body is too large' } });
    if (err instanceof SyntaxError) return void res.status(400).json({ error: { code: 'bad_json', message: 'Body is not valid JSON' } });
    console.error(JSON.stringify({ level: 'error', msg: 'unhandled', error: err instanceof Error ? err.stack : String(err) }));
    res.status(500).json({ error: { code: 'internal', message: 'Something went wrong' } });
  });

  return app;
}

// ---------- input validation ----------

export function body(req: Request): Record<string, unknown> {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new PeyaError('bad_request', 'Expected a JSON object');
  return req.body as Record<string, unknown>;
}

export function str(v: unknown, name: string, max: number): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > max) throw new PeyaError('bad_request', `${name} must be text up to ${max} characters`);
  return v;
}

export function int(v: unknown, name: string): number {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0) throw new PeyaError('bad_request', `${name} must be a positive whole number of minor units`);
  return n;
}

export function num(v: unknown, name: string, min: number, max: number): number {
  const n = Number(v);
  if (v === undefined || !Number.isFinite(n) || n < min || n > max) throw new PeyaError('bad_request', `${name} is out of range`);
  return n;
}

export function oneOf<T extends string>(v: unknown, options: readonly T[], name: string): T {
  if (typeof v !== 'string' || !options.includes(v as T)) throw new PeyaError('bad_request', `${name} must be one of ${options.join(', ')}`);
  return v as T;
}

export function optSource(v: unknown): FundingSource | undefined {
  return v === undefined ? undefined : oneOf(v, FUNDING, 'source');
}

export function asset(v: unknown): CryptoAsset {
  if (typeof v !== 'string' || !isCrypto(v)) throw new PeyaError('bad_request', 'asset must be USDC, USDT or ETH');
  return v;
}

export function sha(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}
