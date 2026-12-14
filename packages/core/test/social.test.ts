import { describe, expect, it } from 'vitest';
import { BONUS_RULES, createDemoService, createDemoSocial, isMalawiMobile, isMwEmail, PeyaService, sampleOptions, SocialService, sampleSocial, toHandle } from '../src';

let clock = new Date('2026-12-12T08:00:00Z').getTime();
const now = () => new Date(clock);

async function setup() {
  clock = new Date('2026-12-12T08:00:00Z').getTime();
  const svc = await createDemoService(now);
  const social = createDemoSocial(svc, now);
  return { svc, social };
}

function bonusOf(social: SocialService, userId: string) {
  return social.me(userId).bonus[0]!;
}

describe('who can join', () => {
  it('recognises Malawian numbers and .mw emails', () => {
    expect(isMalawiMobile('0991234567')).toBe(true);
    expect(isMalawiMobile('+265 881 234 567')).toBe(true);
    expect(isMalawiMobile('+27 82 123 4567')).toBe(false);
    expect(isMalawiMobile('0712345678')).toBe(false);
    expect(isMwEmail('info@shop.co.mw')).toBe(true);
    expect(isMwEmail('info@shop.com')).toBe(false);
    expect(isMwEmail('info@mw.com')).toBe(false);
    expect(toHandle('Chisomo B.')).toBe('chisomo_b.mw');
  });

  it('lets a Malawian wallet join with a .mw handle, once', async () => {
    const { social } = await setup();
    const p = social.join('usr_chisomo', { handle: 'chisomo', district: 'Blantyre' });
    expect(p.handle).toBe('chisomo.mw');
    expect(p.verified).toBe(true);
    expect(social.join('usr_chisomo', { handle: 'other', district: 'Zomba' }).id).toBe(p.id);
    expect(() => social.join('usr_james', { handle: 'chisomo', district: 'Lilongwe' })).toThrow(/taken/);
    expect(() => social.join('usr_james', { handle: 'james', district: 'Nairobi' })).toThrow(/district/);
  });

  it('turns away a wallet without a +265 number', async () => {
    const opts = await sampleOptions(now);
    opts.users.push({ id: 'usr_visitor', name: 'Visitor', phone: '0712345678', network: 'airtel', linked: [], pin: '1234' });
    const svc = new PeyaService(opts);
    const social = new SocialService(svc, sampleSocial(now), now);
    expect(social.me('usr_visitor').eligible).toBe(false);
    expect(() => social.join('usr_visitor', { handle: 'visitor', district: 'Lilongwe' })).toThrow(/Malawian/);
  });

  it('needs a .mw email code before a business page can post', async () => {
    const { social } = await setup();
    expect(() => social.createPage('usr_thandiwe', { name: 'Thandi Bakes', handle: 'thandibakes', district: 'Lilongwe', category: 'Food', email: 'me@gmail.com' })).toThrow(/\.mw/);
    const { page, demoCode } = social.createPage('usr_thandiwe', { name: 'Thandi Bakes', handle: 'thandibakes', district: 'Lilongwe', category: 'Food', email: 'orders@thandibakes.co.mw' });
    expect(page.verified).toBe(false);
    expect(() => social.createPost('usr_thandiwe', { text: 'Fresh bread today', district: 'Lilongwe', category: 'business', asPageId: page.id })).toThrow(/Confirm/);
    expect(() => social.confirmPage('usr_thandiwe', page.id, '000000x')).toThrow(/code/);
    social.confirmPage('usr_thandiwe', page.id, demoCode!);
    const post = social.createPost('usr_thandiwe', { text: 'Fresh bread and buns from 6 every morning in Area 25.', district: 'Lilongwe', category: 'business', asPageId: page.id });
    expect(post.author.handle).toBe('thandibakes.mw');
    expect(() => social.confirmPage('usr_james', page.id, demoCode!)).toThrow(/not found/);
  });
});

describe('feed and stories', () => {
  it('shows live posts newest first, by district and for followers', async () => {
    const { social } = await setup();
    const all = social.feed('usr_thandiwe');
    expect(all.length).toBeGreaterThan(8);
    expect(all[0]!.createdAt >= all[1]!.createdAt).toBe(true);
    expect(social.feed('usr_thandiwe', { tab: 'district' }).every((p) => p.district === 'Lilongwe')).toBe(true);
    expect(social.feed('usr_thandiwe', { tag: '#prices' }).every((p) => p.tags.includes('prices'))).toBe(true);
  });

  it('only shows stories from the last 24 hours', async () => {
    const { social } = await setup();
    const groups = social.storyGroups('usr_thandiwe');
    expect(groups.some((g) => g.author.handle === 'mphatso.mw')).toBe(false);
    expect(groups.length).toBe(4);
    social.addStory('usr_thandiwe', { photo: 'scene:city', caption: 'Area 3 today' });
    expect(social.storyGroups('usr_thandiwe')[0]!.author.handle).toBe('thandiwe.mw');
  });
});

describe('local content bonus', () => {
  const text = 'Tomatoes at Area 2 market are MWK 4,000 a pail this morning.';

  it('pays a post only after two established members engage, then pays it out to the wallet', async () => {
    const { svc, social } = await setup();
    const before = bonusOf(social, 'usr_thandiwe').available;
    const post = social.createPost('usr_thandiwe', { text, photos: ['scene:market'], district: 'Lilongwe', category: 'prices', price: { item: 'Tomatoes', unit: 'pail', amount: 400000 } });
    expect(post.earning).toMatchObject({ points: 0, confirmed: 0, needed: 2 });
    social.like('usr_thandiwe', post.id); // own like: never counts
    expect(bonusOf(social, 'usr_thandiwe').available).toBe(before);

    const after = social.simulateEngagement('usr_thandiwe', post.id);
    const expected = BONUS_RULES.post + BONUS_RULES.photo + BONUS_RULES.dataPost + 4 * BONUS_RULES.like + 2 * BONUS_RULES.comment;
    expect(after.earning!.points).toBe(expected);
    const b = bonusOf(social, 'usr_thandiwe');
    expect(b.available).toBe(before + expected);

    const wallet = svc.balance('usr_thandiwe', 'MWK');
    const { txn, claim } = social.claimBonus('usr_thandiwe', b.accountId, 'claim-0001');
    expect(txn.kind).toBe('social_bonus');
    expect(claim.amount).toBe(b.available * BONUS_RULES.tambalaPerPoint);
    expect(svc.balance('usr_thandiwe', 'MWK')).toBe(wallet + claim.amount);
    expect(social.claimBonus('usr_thandiwe', b.accountId, 'claim-0001').txn.id).toBe(txn.id);
    expect(bonusOf(social, 'usr_thandiwe').available).toBe(0);
    expect(() => social.claimBonus('usr_thandiwe', b.accountId)).toThrow(/claim from/);
  });

  it('ignores likes from brand-new accounts and limits one person to 3 counted engagements a day per author', async () => {
    const { social } = await setup();
    social.join('usr_james', { handle: 'james', district: 'Lilongwe' });
    const p1 = social.createPost('usr_thandiwe', { text: 'Long queues at the Area 18 filling station this morning, go early.', district: 'Lilongwe', category: 'news' });
    const before = bonusOf(social, 'usr_thandiwe').available;
    social.like('usr_james', p1.id);
    expect(bonusOf(social, 'usr_thandiwe').available).toBe(before); // James joined today

    clock += 25 * 3600_000; // a day later James counts, up to the pair limit
    const posts = [1, 2, 3, 4, 5].map((i) => social.createPost('usr_thandiwe', { text: `Lilongwe update number ${i}: water supply back in Area 47 sector ${i}.`, district: 'Lilongwe', category: 'news' }));
    const start = bonusOf(social, 'usr_thandiwe').available;
    posts.forEach((p) => social.like('usr_james', p.id));
    expect(bonusOf(social, 'usr_thandiwe').available - start).toBe(BONUS_RULES.pairDailyLimit * BONUS_RULES.like);
  });

  it('gives no bonus for copies, short text without a photo, or held posts', async () => {
    const { social } = await setup();
    const copy = social.createPost('usr_thandiwe', { text: 'Calm water and clear skies at Senga Bay this weekend! Boat trips leave at 8 and 3, pay by QR at the jetty. #LakeMalawi #VisitMalawi', district: 'Salima', category: 'tourism' });
    expect(copy.earning!.note).toMatch(/same as an earlier post/);
    expect(social.simulateEngagement('usr_thandiwe', copy.id).earning!.points).toBe(0);
    const short = social.createPost('usr_thandiwe', { text: 'Hello!', district: 'Lilongwe', category: 'everyday' });
    expect(short.earning!.note).toMatch(/photo or at least/);

    social.join('usr_chisomo', { handle: 'chisomo', district: 'Blantyre' });
    social.join('usr_james', { handle: 'james', district: 'Lilongwe' });
    social.join('usr_kondwani', { handle: 'driver', district: 'Lilongwe' });
    const good = social.createPost('usr_thandiwe', { text: 'New mobile clinic visiting Area 36 on Saturday from 9 to 1.', district: 'Lilongwe', category: 'health' });
    expect(social.simulateEngagement('usr_thandiwe', good.id).earning!.points).toBeGreaterThan(0);
    ['usr_chisomo', 'usr_james', 'usr_kondwani'].forEach((u) => social.report(u, good.id));
    const held = social.feed('usr_thandiwe').find((p) => p.id === good.id)!;
    expect(held.status).toBe('held');
    expect(held.earning!.points).toBe(0);
    expect(social.feed('usr_james').some((p) => p.id === good.id)).toBe(false);
  });

  it('caps a person at the daily limit', async () => {
    const { social } = await setup();
    let total = 0;
    for (let i = 0; i < 40; i++) {
      const p = social.createPost('usr_thandiwe', { text: `Market report ${i}: beans are selling well at Lilongwe market stall ${i}.`, photos: ['scene:market'], district: 'Lilongwe', category: 'farming' });
      total += social.simulateEngagement('usr_thandiwe', p.id).earning!.points;
    }
    expect(bonusOf(social, 'usr_thandiwe').earnedToday).toBeLessThanOrEqual(BONUS_RULES.dailyCap.person);
    expect(total).toBeLessThanOrEqual(BONUS_RULES.dailyCap.person);
  });
});

describe('Malawi pulse', () => {
  it('shows only groups with enough different authors, and median prices', async () => {
    const { social } = await setup();
    const p = social.pulse();
    expect(p.categories.find((c) => c.category === 'prices')!.posts).toBe(4);
    expect(p.districts.map((d) => d.district)).toEqual(expect.arrayContaining(['Lilongwe', 'Blantyre']));
    expect(p.districts.some((d) => d.district === 'Mzimba')).toBe(false); // one author only
    expect(p.prices).toContainEqual({ item: 'maize', unit: 'kg', district: 'Lilongwe', median: 92500, reports: 2 });
    expect(p.tags.map((t) => t.tag)).toContain('prices');
    expect(JSON.stringify(p)).not.toMatch(/\.mw|prf_/);
  });
});

describe('quick updates', () => {
  it('posts a text-only update with a place and shows it under Happening now', async () => {
    const { social } = await setup();
    const post = social.createPost('usr_thandiwe', { text: 'Long queue at the Area 25 filling station, fuel just arrived.', district: 'Lilongwe', category: 'happening', place: '  Area 25   filling station ' });
    expect(post.place).toBe('Area 25 filling station');
    expect(post.category).toBe('happening');
    const now = social.feed('usr_thandiwe', { tab: 'now' });
    expect(now[0]!.id).toBe(post.id);
    const day = Date.parse('2026-12-12T08:00:00Z') - 24 * 3600_000;
    expect(now.every((p) => Date.parse(p.createdAt) >= day)).toBe(true);
    expect(social.feed('usr_thandiwe', { tab: 'now', district: 'Blantyre' }).every((p) => p.district === 'Blantyre')).toBe(true);
    expect(social.feed('usr_thandiwe', { tab: 'now' }).length).toBeLessThan(social.feed('usr_thandiwe', {}).length);
  });

  it('takes opinions as their own topic', async () => {
    const { social } = await setup();
    const p = social.createPost('usr_thandiwe', { text: 'I think Lilongwe needs more bus shelters before the rains.', district: 'Lilongwe', category: 'opinion' });
    expect(p.category).toBe('opinion');
    expect(social.feed('usr_thandiwe', { category: 'opinion' }).map((x) => x.id)).toContain(p.id);
  });
});
