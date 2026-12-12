import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoService, testnetAddress } from '@peya/core';
import { createApp } from '../src/app';

let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  app = createApp({ service: await createDemoService(), merchantPin: '4321' });
});

async function signIn(phone = '0991234567', pin = '1234') {
  const res = await request(app).post('/api/session').send({ phone, pin });
  expect(res.status).toBe(200);
  return res.body.token as string;
}

describe('public endpoints', () => {
  it('reports health and a valid chain', async () => {
    const res = await request(app).get('/health');
    expect(res.body).toEqual({ ok: true, chainValid: true });
  });

  it('serves rates, quotes and nearby places', async () => {
    expect((await request(app).get('/api/rates')).body.base).toBe('MWK');
    const q = await request(app).post('/api/quote').send({ kind: 'merchant', amount: 1250000, source: 'airtel' });
    expect(q.body.senderFee).toBe(12500);
    const places = await request(app).get('/api/places').query({ lat: -13.9626, lng: 33.7741 });
    expect(places.body.length).toBeGreaterThan(0);
  });

  it('validates input', async () => {
    expect((await request(app).post('/api/quote').send({ kind: 'merchant', amount: -5 })).status).toBe(400);
    expect((await request(app).post('/api/quote').send({ kind: 'steal', amount: 5 })).status).toBe(400);
    expect((await request(app).get('/api/places').query({ lat: 200, lng: 0 })).status).toBe(400);
  });
});

describe('consumer flows', () => {
  it('requires a session', async () => {
    expect((await request(app).get('/api/me/wallet')).status).toBe(401);
    expect((await request(app).get('/api/me/wallet').set('Authorization', 'Bearer nope')).status).toBe(401);
  });

  it('rejects a wrong PIN and locks out after repeated failures', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await request(app).post('/api/session').send({ phone: '0991234567', pin: '0000' })).status).toBe(401);
    }
    expect((await request(app).post('/api/session').send({ phone: '0991234567', pin: '1234' })).status).toBe(429);
  });

  it('pays a merchant QR once per idempotency key', async () => {
    const token = await signIn();
    const merchantToken = (await request(app).post('/api/merchant/session').send({ merchantId: 'mch_techhub', pin: '4321' })).body.token;
    const { payload } = (await request(app).post('/api/merchant/qr').set('Authorization', `Bearer ${merchantToken}`).send({ amount: 500000 })).body;

    const pay = () => request(app).post('/api/payments/qr').set('Authorization', `Bearer ${token}`).set('Idempotency-Key', 'order-000001').send({ payload });
    const first = await pay();
    const second = await pay();
    expect(first.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);

    const summary = await request(app).get('/api/merchant/summary').set('Authorization', `Bearer ${merchantToken}`);
    expect(summary.body.count).toBe(1);
    expect(summary.body.net).toBe(500000 - 4000);
  });

  it('does not let a user session act as a merchant', async () => {
    const token = await signIn();
    expect((await request(app).get('/api/merchant/summary').set('Authorization', `Bearer ${token}`)).status).toBe(403);
  });

  it('returns a clear error for insufficient funds', async () => {
    const token = await signIn('0881234567');
    const res = await request(app).post('/api/payments/send').set('Authorization', `Bearer ${token}`).send({ phone: '0991234567', amount: 999999999 });
    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('insufficient_funds');
  });
});

describe('crypto on the test network', () => {
  it('buys USDC, sends it on chain and shows the transaction in the explorer', async () => {
    const token = await signIn('0881234567');
    const auth = { Authorization: `Bearer ${token}` };
    const buy = await request(app).post('/api/crypto/buy').set(auth).send({ asset: 'USDC', amount: 2000000 });
    expect(buy.status).toBe(200);
    const bought = buy.body.amount as number;

    const send = await request(app).post('/api/crypto/send').set(auth).send({ to: testnetAddress('usr_james'), asset: 'USDC', amount: bought - 100000 });
    expect(send.status).toBe(200);
    const tx = await request(app).get(`/api/chain/tx/${send.body.chainTxHash}`);
    expect(tx.body.amount).toBe(bought - 100000);
    expect((await request(app).get('/api/chain/verify')).body.valid).toBe(true);
  });

  it('rejects unknown assets and bad addresses', async () => {
    const token = await signIn();
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).post('/api/crypto/buy').set(auth).send({ asset: 'DOGE', amount: 100 })).status).toBe(400);
    expect((await request(app).post('/api/crypto/send').set(auth).send({ to: '0x123', asset: 'USDC', amount: 100 })).body.error.code).toBe('invalid_address');
  });
});
