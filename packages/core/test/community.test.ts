import { describe, expect, it } from 'vitest';
import { COMMUNITY_RULES, createDemoCommunity, createDemoService, insideCommunity, normalizePlate, TRACKER_FEES } from '../src';

let clock = new Date('2026-12-14T08:00:00Z').getTime();
const now = () => new Date(clock);

async function setup() {
  clock = new Date('2026-12-14T08:00:00Z').getTime();
  const svc = await createDemoService(now);
  const com = createDemoCommunity(svc, now);
  return { svc, com };
}

const LILONGWE = { lat: -13.9626, lng: 33.7741 };

describe('registering and joining a community', () => {
  it('registers a community that waits for its check, with the registrant as leader', async () => {
    const { com } = await setup();
    const c = com.register('usr_james', { name: 'Chinsapo 2', kind: 'village', district: 'Lilongwe', area: 'TA Njewa', center: { lat: -14.01, lng: 33.72 }, radiusKm: 1.2, leaderName: 'Village head (sample)' });
    expect(c.status).toBe('pending');
    expect(c.my?.role).toBe('leader');
    expect(c.police.sample).toBe(true);
    // Others don't see it until it is checked.
    expect(com.home('usr_chisomo').communities.some((x) => x.id === c.id)).toBe(false);
    expect(() => com.join('usr_chisomo', c.id, { lat: -14.01, lng: 33.72 })).toThrow(/waiting/);
    expect(() => com.simulateApproval('usr_chisomo', c.id)).toThrow(/Only the person/);
    expect(com.simulateApproval('usr_james', c.id).status).toBe('registered');
    expect(com.home('usr_chisomo').communities.some((x) => x.id === c.id)).toBe(true);
  });

  it('checks the area, the district and duplicates', async () => {
    const { com } = await setup();
    const base = { name: 'Test area', kind: 'area' as const, district: 'Lilongwe', area: 'Ward 1', center: LILONGWE, radiusKm: 1, leaderName: 'Chair' };
    expect(() => com.register('usr_james', { ...base, district: 'Nairobi' })).toThrow(/district/);
    expect(() => com.register('usr_james', { ...base, center: { lat: -1.29, lng: 36.82 } })).toThrow(/inside Malawi/);
    expect(() => com.register('usr_james', { ...base, radiusKm: 30 })).toThrow(/between/);
    expect(() => com.register('usr_james', { ...base, name: 'Area 25 Sector 3' })).toThrow(/already registered/);
    expect(() => com.register('usr_james', { ...base, leaderName: ' ' })).toThrow(/village head/);
  });

  it('lets people who live inside the area in at once, and others after a leader approves', async () => {
    const { com } = await setup();
    const area25 = com.home('usr_james').communities.find((c) => c.id === 'com_area25')!;
    expect(insideCommunity(area25, LILONGWE)).toBe(false);
    const outside = com.join('usr_james', 'com_area25', LILONGWE);
    expect(outside.my?.status).toBe('pending');
    expect(() => com.feed('usr_james', 'com_area25')).toThrow(/Only members/);
    expect(com.pending('smp_grace', 'com_area25').map((m) => m.userId)).toContain('usr_james');
    expect(com.pending('smp_grace', 'com_area25')[0]).not.toHaveProperty('home');
    com.approveMember('smp_grace', 'com_area25', 'usr_james');
    expect(com.feed('usr_james', 'com_area25').length).toBeGreaterThan(0);

    const inside = com.join('usr_chisomo', 'com_area25', { lat: -13.906, lng: 33.787 });
    expect(inside.my?.status).toBe('active');
  });

  it('keeps updates for members only', async () => {
    const { com } = await setup();
    expect(com.feed('usr_thandiwe', 'com_citycentre').length).toBeGreaterThan(3);
    expect(() => com.feed('usr_thandiwe', 'com_ndirande')).toThrow(/Only members/);
    expect(() => com.postUpdate('usr_thandiwe', 'com_ndirande', { category: 'general', severity: 'info', title: 'Hello', text: 'Hello everyone here' })).toThrow(/Only members/);
  });
});

describe('national-interest updates', () => {
  it('goes from a member, through the community, to the desk, and becomes an announcement', async () => {
    const { com } = await setup();
    const before = com.activeAnnouncements().length;
    const u = com.postUpdate('usr_thandiwe', 'com_citycentre', { category: 'fuel', severity: 'important', title: 'Fuel at Kanengo', text: 'Petrol available at the Kanengo station since 6:00.', national: true });
    expect(u.national).toBe('proposed');
    expect(() => com.deskReview(u.id, { approve: true })).toThrow(/community must check/);
    expect(() => com.check('usr_thandiwe', u.id)).toThrow(/leader or a moderator/);
    expect(com.check('usr_james', u.id).national).toBe('community_checked');
    const approved = com.deskReview(u.id, { approve: true });
    expect(approved.national).toBe('approved');
    const list = com.activeAnnouncements();
    expect(list.length).toBe(before + 1);
    const a = list.find((x) => x.id === approved.announcementId)!;
    expect(a.source).toBe('City Centre and Area 3 community, Lilongwe');
    expect(a.districts).toEqual(['Lilongwe']);
    expect(com.activeAnnouncements('Blantyre').some((x) => x.id === a.id)).toBe(false);
    // Important notices stay up a week.
    clock += (COMMUNITY_RULES.announcementDays.important + 1) * 86_400_000;
    expect(com.activeAnnouncements().some((x) => x.id === a.id)).toBe(false);
  });

  it('counts three members confirming as the community check', async () => {
    const { com } = await setup();
    const cholera = com.feed('usr_thandiwe', 'com_citycentre').find((x) => x.category === 'outbreak')!;
    expect(cholera.national).toBe('proposed');
    expect(cholera.confirmations).toHaveLength(2);
    expect(com.confirm('usr_thandiwe', cholera.id).national).toBe('community_checked');
    // Health notices need the office the desk checked with.
    expect(() => com.deskReview(cholera.id, { approve: true })).toThrow(/health office/);
    expect(com.deskReview(cholera.id, { approve: true, confirmedWith: 'District Health Office' }).national).toBe('approved');
  });

  it("won't send everyday topics to the whole country, and authors can't confirm themselves", async () => {
    const { com } = await setup();
    expect(() => com.postUpdate('usr_thandiwe', 'com_citycentre', { category: 'market', severity: 'info', title: 'Tomatoes', text: 'Tomatoes are cheap today.', national: true })).toThrow(/whole country/);
    const u = com.postUpdate('usr_thandiwe', 'com_citycentre', { category: 'market', severity: 'info', title: 'Tomatoes', text: 'Tomatoes are cheap today.' });
    expect(() => com.confirm('usr_thandiwe', u.id)).toThrow(/Others/);
  });

  it('can be declined by the desk', async () => {
    const { com } = await setup();
    const u = com.postUpdate('usr_james', 'com_citycentre', { category: 'security', severity: 'info', title: 'Gate', text: 'The gate by the market is closed tonight.', national: true });
    expect(u.national).toBe('community_checked');
    expect(com.deskReview(u.id, { approve: false, note: 'Local only' })).toMatchObject({ national: 'declined', reviewNote: 'Local only' });
  });
});

describe('child and asset tracking', () => {
  it('needs the guardian declaration and a pairing on the child phone', async () => {
    const { com } = await setup();
    expect(() => com.registerChild('usr_thandiwe', { name: 'Chikondi', age: 7, relation: 'parent', guardianDeclaration: false, communityId: 'com_citycentre' })).toThrow(/guardian/);
    expect(() => com.registerChild('usr_thandiwe', { name: 'Chikondi', age: 19, relation: 'parent', guardianDeclaration: true, communityId: 'com_citycentre' })).toThrow(/up to 17/);
    const t = com.registerChild('usr_thandiwe', { name: 'Chikondi', age: 7, relation: 'parent', guardianDeclaration: true, communityId: 'com_citycentre' });
    expect(t.status).toBe('awaiting_pairing');
    expect(t.position).toBeUndefined();
    expect(t.pairingCode).toMatch(/^\d{6}$/);
    expect(() => com.pairChildDevice('usr_thandiwe', t.id, '000000x')).toThrow(/does not match/);
    const paired = com.pairChildDevice('usr_thandiwe', t.id, t.pairingCode!);
    expect(paired.status).toBe('active');
    expect(paired.consent?.childNoticeShown).toBe(true);
    expect(paired.position).toBeDefined();
    expect(paired.pairingCode).toBeUndefined();
  });

  it('shows a tracker only to the person who registered it', async () => {
    const { com } = await setup();
    expect(com.myTrackers('usr_thandiwe').map((t) => t.id)).toEqual(['trk_s1', 'trk_s2', 'trk_s3']);
    expect(com.myTrackers('usr_james')).toEqual([]);
    expect(() => com.tracker('usr_james', 'trk_s1')).toThrow(/not found/);
    expect(() => com.raiseAlert('usr_james', 'trk_s1', '')).toThrow(/not found/);
    expect(com.myTrackers('usr_thandiwe')[0]).not.toHaveProperty('sim');
  });

  it('moves along a simulated path and knows its safe zones', async () => {
    const { com } = await setup();
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      clock += 7 * 60_000;
      const t = com.tracker('usr_thandiwe', 'trk_s1');
      seen.add(`${t.position!.lat},${t.position!.lng}`);
      expect(t.trail).toHaveLength(5);
    }
    expect(seen.size).toBeGreaterThan(3);
  });

  it('charges the asset registration fee once, shown up front', async () => {
    const { svc, com } = await setup();
    const before = svc.wallet('usr_thandiwe').balances.find((b) => b.asset === 'MWK')!.balance;
    const r = com.registerAsset('usr_thandiwe', { label: 'Goats, 6, ear tag 22', assetType: 'livestock', communityId: 'com_citycentre', idempotencyKey: 'k1' });
    const again = com.registerAsset('usr_thandiwe', { label: 'Goats, 6, ear tag 22', assetType: 'livestock', communityId: 'com_citycentre', idempotencyKey: 'k1' });
    expect(again.tracker.id).toBe(r.tracker.id);
    expect(r.txn.kind).toBe('tracker_registration');
    expect(r.tracker.regNumber).toMatch(/^MPT-/);
    expect(svc.wallet('usr_thandiwe').balances.find((b) => b.asset === 'MWK')!.balance).toBe(before - TRACKER_FEES.asset);
  });

  it('registers cars and other vehicles with a number plate', async () => {
    const { com } = await setup();
    expect(normalizePlate('ll4821')).toBe('LL 4821');
    expect(normalizePlate('mz 1234 a')).toBe('MZ 1234 A');
    expect(normalizePlate('hello')).toBeUndefined();
    const truck = com.registerAsset('usr_james', { label: 'White Isuzu truck', assetType: 'truck', plate: 'bt 9001', communityId: undefined, home: { lat: -15.78, lng: 35.0 } });
    expect(truck.tracker.plate).toBe('BT 9001');
    expect(() => com.registerAsset('usr_james', { label: 'Goats', assetType: 'livestock', plate: 'BT 1', home: { lat: -15.78, lng: 35.0 } })).toThrow(/number plates/);
    expect(() => com.registerAsset('usr_james', { label: 'Car', assetType: 'car', plate: '12-ab', home: { lat: -15.78, lng: 35.0 } })).toThrow(/like LL 4821/);
    // Someone else's plate can't be claimed.
    expect(() => com.registerAsset('usr_james', { label: 'Corolla', assetType: 'car', plate: 'LL 4821', home: { lat: -15.78, lng: 35.0 } })).toThrow(/already registered/);
    const car = com.tracker('usr_thandiwe', 'trk_s3');
    expect(car).toMatchObject({ assetType: 'car', plate: 'LL 4821' });
    const { update } = com.raiseAlert('usr_thandiwe', 'trk_s3', 'Taken from outside the house at night.');
    expect(update?.title).toBe('Stolen: Silver Toyota Corolla (LL 4821, MPT-04103)');
  });

  it('raises a missing-child alert to the community and sends it to the desk, then clears it', async () => {
    const { com } = await setup();
    const { tracker, update } = com.raiseAlert('usr_thandiwe', 'trk_s1', 'Wearing a blue school uniform.');
    expect(tracker.status).toBe('missing');
    expect(update?.severity).toBe('critical');
    expect(update?.title).toContain('Missing child: Tiwonge');
    expect(update?.text).toContain('Lilongwe Police Station (sample)');
    expect(update?.national).toBe('community_checked');
    // Members see it, but not the live location.
    const seen = com.feed('usr_chisomo', 'com_citycentre').find((u) => u.id === update!.id)!;
    expect(JSON.stringify(seen)).not.toContain('trail');
    const ok = com.clearAlert('usr_thandiwe', 'trk_s1');
    expect(ok.status).toBe('active');
    expect(com.feed('usr_chisomo', 'com_citycentre').find((u) => u.id === update!.id)!.title).toMatch(/^Found/);
  });
});
