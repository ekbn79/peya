import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoService } from '@peya/core';
import { createApp } from '../src/app';

let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  app = createApp({ service: await createDemoService(), deskKey: 'desk-secret' });
});

async function signIn(phone = '0991234567') {
  const res = await request(app).post('/api/session').send({ phone, pin: '1234' });
  return `Bearer ${res.body.token as string}`;
}

describe('Community spaces API', () => {
  it('needs a session, except for public announcements', async () => {
    expect((await request(app).get('/api/community')).status).toBe(401);
    expect((await request(app).get('/api/community/trackers')).status).toBe(401);
    const pub = await request(app).get('/api/community/public/announcements');
    expect(pub.status).toBe(200);
    expect(pub.body.length).toBeGreaterThan(1);
    const blantyre = await request(app).get('/api/community/public/announcements?district=Blantyre');
    expect(blantyre.body.every((a: { districts: string[] }) => a.districts.length === 0 || a.districts.includes('Blantyre'))).toBe(true);
  });

  it('shows my communities, the updates feed, and keeps other communities closed', async () => {
    const auth = await signIn();
    const home = await request(app).get('/api/community').set('Authorization', auth);
    expect(home.status).toBe(200);
    expect(home.body.mine.map((c: { id: string }) => c.id)).toEqual(['com_citycentre']);
    expect(home.body.emergency[0]).toMatchObject({ name: 'Police', phone: '997' });
    const feed = await request(app).get('/api/community/com_citycentre/updates').set('Authorization', auth);
    expect(feed.status).toBe(200);
    expect((await request(app).get('/api/community/com_ndirande/updates').set('Authorization', auth)).status).toBe(403);
    const fuel = await request(app).get('/api/community/com_citycentre/updates?category=fuel').set('Authorization', auth);
    expect(fuel.body.every((u: { category: string }) => u.category === 'fuel')).toBe(true);
  });

  it('takes a national update through the desk to a public announcement', async () => {
    const auth = await signIn();
    const posted = await request(app).post('/api/community/com_citycentre/updates').set('Authorization', auth)
      .send({ category: 'fuel', severity: 'important', title: 'Fuel at Kanengo', text: 'Petrol available since 6:00 this morning.', national: true });
    expect(posted.status).toBe(200);
    expect(posted.body.national).toBe('proposed');
    const id = posted.body.id as string;
    expect((await request(app).post(`/api/community/desk/updates/${id}/review`).send({ approve: true })).status).toBe(401);
    expect((await request(app).post(`/api/community/updates/${id}/check`).set('Authorization', auth)).status).toBe(403);
    const mod = await signIn('0997654321');
    expect((await request(app).post(`/api/community/updates/${id}/check`).set('Authorization', mod)).body.national).toBe('community_checked');
    const ok = await request(app).post(`/api/community/desk/updates/${id}/review`).set('X-Desk-Key', 'desk-secret').send({ approve: true });
    expect(ok.status).toBe(200);
    expect(ok.body.national).toBe('approved');
    const pub = await request(app).get('/api/community/public/announcements');
    expect(pub.body.some((a: { id: string }) => a.id === ok.body.announcementId)).toBe(true);
  });

  it('keeps trackers private to the person who registered them', async () => {
    const auth = await signIn();
    const mine = await request(app).get('/api/community/trackers').set('Authorization', auth);
    expect(mine.body).toHaveLength(3);
    expect(mine.body[0].position).toBeDefined();
    const other = await signIn('0881234567');
    expect((await request(app).get('/api/community/trackers').set('Authorization', other)).body).toEqual([]);
    expect((await request(app).get('/api/community/trackers/trk_s1').set('Authorization', other)).status).toBe(404);

    const noConsent = await request(app).post('/api/community/trackers/child').set('Authorization', auth).send({ name: 'Chikondi', age: 6, relation: 'parent', communityId: 'com_citycentre' });
    expect(noConsent.status).toBe(400);
    const child = await request(app).post('/api/community/trackers/child').set('Authorization', auth).send({ name: 'Chikondi', age: 6, relation: 'parent', guardianDeclaration: true, communityId: 'com_citycentre' });
    expect(child.body.status).toBe('awaiting_pairing');
    const paired = await request(app).post(`/api/community/trackers/${child.body.id}/pair`).set('Authorization', auth).send({ code: child.body.pairingCode });
    expect(paired.body.status).toBe('active');
  });

  it('registers an asset once per idempotency key', async () => {
    const auth = await signIn();
    const send = () => request(app).post('/api/community/trackers/asset').set('Authorization', auth).set('Idempotency-Key', 'asset-key-1').send({ label: 'Bicycle, green', assetType: 'bicycle', communityId: 'com_citycentre' });
    const a = await send();
    const b = await send();
    expect(a.status).toBe(200);
    expect(b.body.tracker.id).toBe(a.body.tracker.id);
    expect(a.body.txn.amount).toBe(200_000);
    const car = await request(app).post('/api/community/trackers/asset').set('Authorization', auth).send({ label: 'Blue Honda Fit', assetType: 'car', plate: 'bt7720', communityId: 'com_citycentre' });
    expect(car.body.tracker).toMatchObject({ assetType: 'car', plate: 'BT 7720' });
    expect((await request(app).post('/api/community/trackers/asset').set('Authorization', auth).send({ label: 'Old van', assetType: 'vehicle' })).status).toBe(400);
  });
});
