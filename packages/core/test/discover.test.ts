import { describe, expect, it } from 'vitest';
import {
  createDemoService,
  createDemoSocial,
  decodeQr,
  detectEvent,
  isOpenAt,
  MALAWI_LANDMARKS,
  MOBIPEYA_LISTINGS,
  nearestDistrict,
  overpassQuery,
  parseOverpass,
  parseQuery,
  paymentRequest,
  rankPlaces,
  tichezeBuzz,
  upcomingEvents,
  type DiscoverPlace,
} from '../src';

// Wednesday 16 December 2026, 10:00 local time.
const NOW = new Date(2026, 11, 16, 10, 0);
const author: { id: string; handle: string; name: string; kind: 'person' | 'business' } = { id: 'biz_lakeshore', handle: 'lakeshorelodge.mw', name: 'Lakeshore Lodge', kind: 'business' };
const post = (text: string, hoursAgo = 2, a = author) => ({
  id: `p${Math.abs(text.length * 31 + hoursAgo)}`,
  text,
  createdAt: new Date(NOW.getTime() - hoursAgo * 3600_000).toISOString(),
  district: 'Salima' as const,
  category: 'tourism' as const,
  author: a,
});

describe('finding events in Ticheze posts', () => {
  it('reads day, time, place and ticket price from an English post', () => {
    const e = detectEvent(post('Beach music night at Senga Bay this Saturday from 6pm. Tickets MWK 10,000 at the gate or pay with MobiPeya.'), NOW)!;
    expect(e).toBeDefined();
    expect(e.start).toBe('2026-12-19T18:00');
    expect(e.venue).toBe('Senga Bay');
    expect(e.price).toBe(1_000_000);
    expect(e.payTo?.id).toBe('mch_lakeshore');
    expect(e.clues).toEqual(['Saturday', '6 pm', 'Senga Bay', 'MWK 10,000']);
    expect(e.confidence).toBeGreaterThan(0.8);
  });

  it('understands Chichewa: Loweruka, nthawi ya 9 m\'mawa, matikiti', () => {
    const e = detectEvent(post("Chikondwerero cha chikhalidwe ku Lilongwe Loweruka lino nthawi ya 9 m'mawa. Matikiti ndi K3,000, lipirani ndi MobiPeya."), NOW)!;
    expect(e.start).toBe('2026-12-19T09:00');
    expect(e.venue).toBe('Lilongwe');
    expect(e.price).toBe(300_000);
  });

  it('reads written dates and afternoon times', () => {
    const e = detectEvent(post('Gospel concert at Civo Stadium on 20 December at 2pm. Tickets K5,000.'), NOW)!;
    expect(e.start).toBe('2026-12-20T14:00');
    expect(e.venue).toBe('Civo Stadium');
    const late = detectEvent(post('Football match at Bingu Stadium tomorrow at 3, everyone welcome.'), NOW)!;
    expect(late.start).toBe('2026-12-17T15:00');
  });

  it('treats "on Thursdays" as weekly, from today', () => {
    const e = detectEvent(post('Reminder: under-five clinic at the health centre is on Thursdays from 8. Bring the health passport.', 200), NOW)!;
    expect(e.weekly).toBe(true);
    expect(e.start).toBe('2026-12-17T08:00');
  });

  it('ignores ordinary posts, past events and events already over', () => {
    expect(detectEvent(post('Maize at Area 2 market is MWK 900 a kg this morning.'), NOW)).toBeUndefined();
    expect(detectEvent(post('Great match at Civo stadium today! The crowd was loud from start to finish.'), NOW)).toBeUndefined();
    expect(detectEvent(post('Concert at Civo Stadium on Monday at 2pm, tickets K5,000.', 24 * 4), NOW)).toBeUndefined();
  });

  it('only offers to pay a business page that takes MobiPeya', () => {
    const person = { id: 'prf_yamikani', handle: 'yamikani.mw', name: 'Yamikani C.', kind: 'person' as const };
    const e = detectEvent(post('Football tournament at Area 25 grounds on Saturday at 9, entry K500. Come!', 1, person), NOW)!;
    expect(e.venue).toBe('Area 25 grounds');
    expect(e.price).toBe(50_000);
    expect(e.payTo).toBeUndefined();
  });

  it('finds the sample events in the demo feed', async () => {
    const now = () => NOW;
    const social = createDemoSocial(await createDemoService(now), now);
    const feed = social.publicFeed({ limit: 100 });
    expect(feed.every((p) => !p.mine && !p.likedByMe)).toBe(true);
    const events = upcomingEvents(feed, NOW);
    expect(events.length).toBeGreaterThanOrEqual(4);
    expect(events.filter((e) => e.payTo && e.price).length).toBeGreaterThanOrEqual(3);
    expect(events.map((e) => e.start)).toEqual([...events.map((e) => e.start)].sort());
  });
});

describe('understanding a search', () => {
  it('English and Chichewa', () => {
    const a = parseQuery('hospital near me open now');
    expect(a.categories).toContain('hospital');
    expect(a.openNow).toBe(true);
    const b = parseQuery('chipatala ku Zomba');
    expect(b.categories).toContain('hospital');
    expect(b.district).toBe('Zomba');
    const c = parseQuery('malo okacheza pafupi ndi Mzuzu');
    expect(c.categories).toContain('nature');
    expect(c.district).toBe('Mzimba');
    expect(parseQuery('zochitika sabata ino').events).toBe(true);
    expect(parseQuery('sukulu').categories).toEqual(['school']);
  });
});

describe('places', () => {
  it('reads OpenStreetMap answers', () => {
    expect(overpassQuery(-13.96, 33.77)).toContain('around:15000,-13.96000,33.77000');
    const places = parseOverpass({
      elements: [
        { type: 'node', id: 1, lat: -13.98, lon: 33.78, tags: { amenity: 'hospital', name: 'Kamuzu Central Hospital', opening_hours: '24/7' } },
        { type: 'way', id: 2, center: { lat: -13.97, lon: 33.77 }, tags: { amenity: 'school', name: 'Area 3 Primary' } },
        { type: 'node', id: 3, lat: -13.9, lon: 33.7, tags: { amenity: 'school' } },
        { type: 'node', id: 4, lat: -13.9, lon: 33.7, tags: { shop: 'bakery', name: 'Bread' } },
      ],
    });
    expect(places.map((p) => [p.name, p.category])).toEqual([['Kamuzu Central Hospital', 'hospital'], ['Area 3 Primary', 'school']]);
  });

  it('reads simple opening hours', () => {
    const wed10 = new Date(2026, 11, 16, 10, 0);
    const sun10 = new Date(2026, 11, 20, 10, 0);
    expect(isOpenAt('24/7', wed10)).toBe(true);
    expect(isOpenAt('Mo-Fr 08:00-17:00; Sa 08:00-12:00', wed10)).toBe(true);
    expect(isOpenAt('Mo-Fr 08:00-17:00; Sa 08:00-12:00', sun10)).toBe(false);
    expect(isOpenAt('Mo-Fr 12:00-17:00', wed10)).toBe(false);
    expect(isOpenAt('sunrise-sunset', wed10)).toBeUndefined();
  });

  it('ranks by what was asked, distance and Ticheze talk, and says why', () => {
    const all: DiscoverPlace[] = [...MALAWI_LANDMARKS, ...MOBIPEYA_LISTINGS];
    const zombaTown = { lat: -15.386, lng: 35.318 };
    const ranked = rankPlaces(all, { ...zombaTown, now: NOW, intent: parseQuery('places to visit') });
    expect(ranked[0]!.district).toBe('Zomba');
    expect(ranked.every((p) => ['attraction', 'nature', 'museum', 'lodge'].includes(p.category))).toBe(true);
    expect(ranked[0]!.why[0]).toMatchObject({ kind: 'distance' });
    const health = rankPlaces(all, { lat: -13.97, lng: 33.77, now: NOW, intent: parseQuery('hospital') });
    expect(health[0]!.category).toMatch(/hospital|clinic/);
    expect(health[0]!.district).toBe('Lilongwe');
    const buzz = tichezeBuzz([{ text: 'Took my family up to Nyika plateau' }, { text: 'Nyika is lovely' }], all);
    expect(buzz.lm_nyika).toBe(2);
    const zomba = tichezeBuzz([{ text: 'Exam tips from Zomba' }, { text: 'Guided walk on Zomba Plateau this Sunday' }], all);
    expect(zomba.lm_zch).toBeUndefined();
    expect(zomba.lm_zplat).toBe(1);
    expect(nearestDistrict(-15.38, 35.33)).toBe('Zomba');
  });
});

describe('paying with MobiPeya', () => {
  it('builds a QR the wallet pays, with the amount fixed', async () => {
    const svc = await createDemoService(() => NOW);
    const offer = MOBIPEYA_LISTINGS[0]!.offers![0]!;
    const payload = paymentRequest({ id: offer.merchantId, name: offer.merchantName, city: offer.city, mcc: offer.mcc }, offer.amount, 'Room for one night!');
    const qr = decodeQr(payload);
    expect(qr).toMatchObject({ dynamic: true, accountId: 'mch_lakeshore', amount: 4_500_000, reference: 'Room for one night' });
    const txn = svc.payQr('usr_thandiwe', payload, {});
    expect(txn.amount).toBe(4_500_000);
  });
});

describe('help writing a post', () => {
  it('suggests captions in English and Chichewa about a place', async () => {
    const { suggestCaptions } = await import('../src');
    const en = suggestCaptions({ category: 'tourism', district: 'Zomba', about: 'Zomba Plateau', lang: 'en' });
    expect(en.length).toBeGreaterThan(0);
    expect(en[0]).toContain('Zomba Plateau');
    const ny = suggestCaptions({ category: 'tourism', district: 'Zomba', about: 'Malawi Trails Tours (sample)', lang: 'ny' });
    expect(ny[0]).toContain('Malawi Trails Tours');
    expect(ny[0]).not.toContain('sample');
    const plain = suggestCaptions({ category: 'everyday', district: 'Nkhata Bay', lang: 'en' });
    expect(plain.every((s) => !s.includes('{'))).toBe(true);
    expect(plain[0]).toContain('#nkhatabay');
  });
});
