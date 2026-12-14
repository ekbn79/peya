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

describe('Ticheze Malawi API', () => {
  it('needs a session', async () => {
    expect((await request(app).get('/api/social/feed')).status).toBe(401);
    expect((await request(app).get('/api/social/pulse')).status).toBe(401);
  });

  it('shows the public feed and events to the website without a session', async () => {
    const feed = await request(app).get('/api/social/public/feed?limit=5');
    expect(feed.status).toBe(200);
    expect(feed.body).toHaveLength(5);
    expect(feed.body.every((p: { mine: boolean }) => !p.mine)).toBe(true);
    const events = await request(app).get('/api/social/public/events');
    expect(events.status).toBe(200);
    expect(events.body.some((e: { payTo?: { id: string } }) => e.payTo?.id === 'mch_lilongwelive')).toBe(true);
  });

  it('joins with a .mw handle and shows the feed and stories', async () => {
    const auth = await signIn('0997654321');
    const me = await request(app).get('/api/social/me').set('Authorization', auth);
    expect(me.body).toMatchObject({ eligible: true, suggestedHandle: 'james.mw' });
    expect(me.body.profile).toBeUndefined();
    expect((await request(app).post('/api/social/posts').set('Authorization', auth).send({ text: 'hi there', district: 'Lilongwe', category: 'everyday' })).status).toBe(403);
    const joined = await request(app).post('/api/social/join').set('Authorization', auth).send({ handle: 'james', district: 'Lilongwe' });
    expect(joined.status).toBe(200);
    expect(joined.body.handle).toBe('james.mw');
    const feed = await request(app).get('/api/social/feed?tab=district').set('Authorization', auth);
    expect(feed.body.length).toBeGreaterThan(0);
    expect(feed.body.every((p: { district: string }) => p.district === 'Lilongwe')).toBe(true);
    const stories = await request(app).get('/api/social/stories').set('Authorization', auth);
    expect(stories.body.length).toBe(4);
  });

  it('posts with a photo, earns from community engagement and pays the bonus once per key', async () => {
    const auth = await signIn();
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(100_000);
    const post = await request(app).post('/api/social/posts').set('Authorization', auth).set('Idempotency-Key', 'post-00000001')
      .send({ text: 'Mangoes are in season at Lizulu market, MWK 200 each.', photos: [photo], district: 'Ntcheu', category: 'prices', price: { item: 'mango', unit: 'each', amount: 20000 } });
    expect(post.status).toBe(200);
    const again = await request(app).post('/api/social/posts').set('Authorization', auth).set('Idempotency-Key', 'post-00000001').send({ text: 'x', district: 'Ntcheu', category: 'everyday' });
    expect(again.body.id).toBe(post.body.id);
    const sim = await request(app).post(`/api/social/posts/${post.body.id}/simulate-engagement`).set('Authorization', auth).send({});
    expect(sim.body.earning.points).toBeGreaterThan(30);

    const me = await request(app).get('/api/social/me').set('Authorization', auth);
    const acct = me.body.bonus[0];
    const claim = () => request(app).post('/api/social/bonus/claim').set('Authorization', auth).set('Idempotency-Key', 'claim-00000001').send({ accountId: acct.accountId });
    const a = await claim();
    const b = await claim();
    expect(a.status).toBe(200);
    expect(a.body.txn.kind).toBe('social_bonus');
    expect(b.body.txn.id).toBe(a.body.txn.id);
    const tx = await request(app).get('/api/me/transactions').set('Authorization', auth);
    expect(tx.body.filter((t: { kind: string }) => t.kind === 'social_bonus')).toHaveLength(1);
  });

  it('only lets .mw email businesses make pages, and validates input', async () => {
    const auth = await signIn();
    const bad = await request(app).post('/api/social/pages').set('Authorization', auth).send({ name: 'Shop', handle: 'shop', district: 'Lilongwe', category: 'Retail', email: 'a@gmail.com' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('not_mw_email');
    const ok = await request(app).post('/api/social/pages').set('Authorization', auth).send({ name: 'Shop', handle: 'shopmw', district: 'Lilongwe', category: 'Retail', email: 'a@shop.co.mw' });
    const conf = await request(app).post(`/api/social/pages/${ok.body.page.id}/confirm`).set('Authorization', auth).send({ code: ok.body.demoCode });
    expect(conf.body.verified).toBe(true);
    expect((await request(app).post('/api/social/posts').set('Authorization', auth).send({ text: 'ok', district: 'Atlantis', category: 'everyday' })).status).toBe(400);
    expect((await request(app).post('/api/social/posts').set('Authorization', auth).send({ text: 'ok', district: 'Lilongwe', category: 'everyday', photos: ['https://example.com/a.jpg'] })).status).toBe(400);
  });

  it('serves the anonymised pulse', async () => {
    const auth = await signIn();
    const res = await request(app).get('/api/social/pulse').set('Authorization', auth);
    expect(res.status).toBe(200);
    expect(res.body.prices.length).toBeGreaterThan(0);
    expect(res.body.languages.regions.map((r: { region: string }) => r.region)).toContain('Northern');
  });

  it('detects the language of a piece of text', async () => {
    const auth = await signIn();
    const res = await request(app).post('/api/social/language').set('Authorization', auth).send({ text: 'Muli makora? Ise tili makora chomene ku Mzuzu' });
    expect(res.status).toBe(200);
    expect(res.body.lang).toBe('tum');
    expect((await request(app).post('/api/social/language').send({ text: 'hi' })).status).toBe(401);
  });
});

describe('sign-up API', () => {
  it('registers a Malawian number, signs in with the new PIN, and limits repeats', async () => {
    const app2 = createApp({ service: await createDemoService(), signupCredit: 5_000_000 });
    const r = await request(app2).post('/api/register').send({ name: 'Grace Banda', phone: '0995550001', pin: '4826' });
    expect(r.status).toBe(200);
    expect(r.body.wallet.balances[0].balance).toBe(5_000_000);
    const s = await request(app2).post('/api/session').send({ phone: '0995550001', pin: '4826' });
    expect(s.status).toBe(200);
    expect((await request(app2).post('/api/register').send({ name: 'Grace', phone: '0995550001', pin: '4826' })).status).toBe(409);
    expect((await request(app2).post('/api/register').send({ name: 'Visitor', phone: '+44 7700 900123', pin: '4826' })).status).toBe(400);
    for (let i = 0; i < 3; i++) await request(app2).post('/api/register').send({ name: 'X', phone: `099555100${i}`, pin: '4826' });
    expect((await request(app2).post('/api/register').send({ name: 'Grace', phone: '0995552000', pin: '4826' })).status).toBe(429);
  });
});
