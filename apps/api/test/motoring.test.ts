import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoService } from '@peya/core';
import { createApp } from '../src/app';

let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  app = createApp({ service: await createDemoService() });
});

async function signIn(phone = '0991234567') {
  const res = await request(app).post('/api/session').send({ phone, pin: '1234' });
  return `Bearer ${res.body.token as string}`;
}

describe('motoring API', () => {
  it('needs a session except for verification', async () => {
    expect((await request(app).get('/api/motoring')).status).toBe(401);
    const v = await request(app).get('/api/verify/MPV1.P.pol_000001.0000000000000000');
    expect(v.status).toBe(200);
    expect(v.body.valid).toBe(false);
  });

  it('shows vehicles, reminders and policies', async () => {
    const auth = await signIn();
    const res = await request(app).get('/api/motoring').set('Authorization', auth);
    expect(res.status).toBe(200);
    expect(res.body.vehicles).toHaveLength(2);
    expect(res.body.reminders.length).toBeGreaterThan(0);
    expect(res.body.policies.length).toBe(2);
  });

  it('quotes, buys and verifies a policy, once per idempotency key', async () => {
    const auth = await signIn();
    const quotes = await request(app).post('/api/motoring/insurance/quotes').set('Authorization', auth).send({ cover: 'ride' });
    expect(quotes.status).toBe(200);
    const buy = () => request(app).post('/api/motoring/insurance/buy').set('Authorization', auth).set('Idempotency-Key', 'ride-cover-0001').send({ quoteId: quotes.body[0].id, method: 'wallet' });
    const a = await buy();
    const b = await buy();
    expect(a.status).toBe(200);
    expect(b.body.item.id).toBe(a.body.item.id);
    const v = await request(app).get(`/api/verify/${a.body.item.verifyCode}`);
    expect(v.body).toMatchObject({ valid: true, kind: 'policy', status: 'in force' });
  });

  it('accepts a claim with a photo larger than the normal body limit', async () => {
    const auth = await signIn();
    const overview = await request(app).get('/api/motoring').set('Authorization', auth);
    const comp = overview.body.policies.find((p: { cover: string }) => p.cover === 'comprehensive');
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(100_000);
    const today = new Date().toISOString().slice(0, 10);
    const res = await request(app).post('/api/motoring/claims').set('Authorization', auth).send({ policyId: comp.id, incidentDate: today, description: 'Side mirror broken in a car park', amountClaimed: 9000000, photos: [photo] });
    expect(res.status).toBe(200);
    const review = await request(app).post(`/api/motoring/claims/${res.body.id}/simulate-review`).set('Authorization', auth).send({});
    expect(review.body.claim.status).toBe('paid');
    expect((await request(app).post('/api/quote').send({ kind: 'merchant', amount: 1, pad: 'x'.repeat(20_000) })).status).toBe(413);
  });

  it('pays road tax and fines, and validates input', async () => {
    const auth = await signIn();
    const tax = await request(app).post('/api/motoring/road-tax').set('Authorization', auth).send({ vehicleId: 'veh_ll4821', termMonths: 6, method: 'airtel' });
    expect(tax.status).toBe(200);
    expect(tax.body.txn.senderFee).toBeGreaterThan(0);
    const fine = await request(app).get('/api/motoring/fines/TF-26-004512').set('Authorization', auth);
    expect(fine.body.amount).toBe(2000000);
    const paid = await request(app).post('/api/motoring/fines/pay').set('Authorization', auth).send({ reference: 'TF-26-004512' });
    expect(paid.body.item.status).toBe('paid');
    expect((await request(app).post('/api/motoring/fines/pay').set('Authorization', auth).send({ reference: 'TF-26-004512' })).status).toBe(400);
    expect((await request(app).post('/api/motoring/road-tax').set('Authorization', auth).send({ vehicleId: 'veh_ll4821', termMonths: 6, method: 'gold' })).status).toBe(400);
    expect((await request(app).post('/api/motoring/road-tax').set('Authorization', await signIn('0997654321')).send({ vehicleId: 'veh_ll4821', termMonths: 6 })).status).toBe(404);
    const c = await request(app).get('/api/motoring/compliance/LL4821').set('Authorization', auth);
    expect(c.body.cof.valid).toBe(false);
  });
});
