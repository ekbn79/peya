import {
  createDemoCommunity,
  type Announcement,
  type AssetType,
  type CommunityHome,
  type CommunityKind,
  type CommunityService,
  type CommunityUpdate,
  type CommunityView,
  type LatLng,
  type Member,
  type PeyaService,
  type Severity,
  type TrackerLive,
  type Txn,
  type UpdateCategory,
} from '@peya/core';
import { client } from './api';

export type NewCommunity = { name: string; kind: CommunityKind; district: string; area: string; center: LatLng; radiusKm: number; leaderName: string };
export type NewUpdate = { category: UpdateCategory; severity: Severity; title: string; text: string; place?: string; national?: boolean };
export type NewChild = { name: string; age: number; relation: 'parent' | 'guardian'; guardianDeclaration: boolean; communityId?: string };
export type NewAsset = { label: string; assetType: AssetType; plate?: string; communityId?: string };

/** Community space calls: over HTTP, or against the in-browser demo service. */
export interface CommunityClient {
  home(): Promise<CommunityHome>;
  register(input: NewCommunity): Promise<CommunityView>;
  simulateApproval(id: string): Promise<CommunityView>;
  join(id: string, home: LatLng): Promise<CommunityView>;
  simulateMemberApproval(id: string): Promise<CommunityView>;
  leave(id: string): Promise<{ ok: true }>;
  pending(id: string): Promise<Member[]>;
  approve(id: string, userId: string): Promise<Member>;
  updates(id: string, category?: UpdateCategory): Promise<CommunityUpdate[]>;
  post(id: string, input: NewUpdate): Promise<CommunityUpdate>;
  confirm(updateId: string): Promise<CommunityUpdate>;
  propose(updateId: string): Promise<CommunityUpdate>;
  check(updateId: string): Promise<CommunityUpdate>;
  simulateReview(updateId: string): Promise<CommunityUpdate>;
  trackers(): Promise<TrackerLive[]>;
  tracker(id: string): Promise<TrackerLive>;
  addChild(input: NewChild): Promise<TrackerLive>;
  pair(id: string, code: string): Promise<TrackerLive>;
  addAsset(input: NewAsset, key: string): Promise<{ tracker: TrackerLive; txn: Txn }>;
  alert(id: string, details: string): Promise<{ tracker: TrackerLive; update?: CommunityUpdate }>;
  clear(id: string): Promise<TrackerLive>;
  remove(id: string): Promise<{ ok: true }>;
}

type Call = <T>(path: string, init?: { method?: string; body?: unknown; auth?: 'user' | 'merchant'; key?: string }) => Promise<T>;
type Local = {
  withUser<T>(fn: (s: PeyaService, userId: string) => T): Promise<T>;
  withService<T>(fn: (s: PeyaService) => T): Promise<T>;
};

function http(call: Call): CommunityClient {
  const u = { auth: 'user' as const };
  const c = (id: string) => `/api/community/${encodeURIComponent(id)}`;
  const up = (id: string) => `/api/community/updates/${encodeURIComponent(id)}`;
  const tr = (id: string) => `/api/community/trackers/${encodeURIComponent(id)}`;
  return {
    home: () => call('/api/community', u),
    register: (input) => call('/api/community/register', { ...u, body: input }),
    simulateApproval: (id) => call(`${c(id)}/simulate-approval`, { ...u, body: {} }),
    join: (id, home) => call(`${c(id)}/join`, { ...u, body: { home } }),
    simulateMemberApproval: (id) => call(`${c(id)}/simulate-member-approval`, { ...u, body: {} }),
    leave: (id) => call(`${c(id)}/leave`, { ...u, body: {} }),
    pending: (id) => call(`${c(id)}/pending`, u),
    approve: (id, userId) => call(`${c(id)}/members/${encodeURIComponent(userId)}/approve`, { ...u, body: {} }),
    updates: (id, category) => call(`${c(id)}/updates${category ? `?category=${category}` : ''}`, u),
    post: (id, input) => call(`${c(id)}/updates`, { ...u, body: input }),
    confirm: (id) => call(`${up(id)}/confirm`, { ...u, body: {} }),
    propose: (id) => call(`${up(id)}/propose`, { ...u, body: {} }),
    check: (id) => call(`${up(id)}/check`, { ...u, body: {} }),
    simulateReview: (id) => call(`${up(id)}/simulate-review`, { ...u, body: {} }),
    trackers: () => call('/api/community/trackers', u),
    tracker: (id) => call(tr(id), u),
    addChild: (input) => call('/api/community/trackers/child', { ...u, body: input }),
    pair: (id, code) => call(`${tr(id)}/pair`, { ...u, body: { code } }),
    addAsset: (input, key) => call('/api/community/trackers/asset', { ...u, body: input, key }),
    alert: (id, details) => call(`${tr(id)}/alert`, { ...u, body: { details } }),
    clear: (id) => call(`${tr(id)}/clear`, { ...u, body: {} }),
    remove: (id) => call(tr(id), { ...u, method: 'DELETE' }),
  };
}

const services = new WeakMap<PeyaService, CommunityService>();
function com(s: PeyaService): CommunityService {
  let m = services.get(s);
  if (!m) services.set(s, (m = createDemoCommunity(s)));
  return m;
}

function local(c: Local): CommunityClient {
  const u = <T>(fn: (m: CommunityService, id: string) => T) => c.withUser((s, id) => fn(com(s), id));
  return {
    home: () => u((m, id) => m.home(id)),
    register: (input) => u((m, id) => m.register(id, input)),
    simulateApproval: (cid) => u((m, id) => m.simulateApproval(id, cid)),
    join: (cid, home) => u((m, id) => m.join(id, cid, home)),
    simulateMemberApproval: (cid) => u((m, id) => m.simulateMemberApproval(id, cid)),
    leave: (cid) => u((m, id) => m.leave(id, cid)),
    pending: (cid) => u((m, id) => m.pending(id, cid)),
    approve: (cid, userId) => u((m, id) => m.approveMember(id, cid, userId)),
    updates: (cid, category) => u((m, id) => m.feed(id, cid, category)),
    post: (cid, input) => u((m, id) => m.postUpdate(id, cid, input)),
    confirm: (uid) => u((m, id) => m.confirm(id, uid)),
    propose: (uid) => u((m, id) => m.propose(id, uid)),
    check: (uid) => u((m, id) => m.check(id, uid)),
    simulateReview: (uid) => u((m, id) => m.simulateReview(id, uid)),
    trackers: () => u((m, id) => m.myTrackers(id)),
    tracker: (tid) => u((m, id) => m.tracker(id, tid)),
    addChild: (input) => u((m, id) => m.registerChild(id, input)),
    pair: (tid, code) => u((m, id) => m.pairChildDevice(id, tid, code)),
    addAsset: (input, key) => u((m, id) => m.registerAsset(id, { ...input, idempotencyKey: key })),
    alert: (tid, details) => u((m, id) => m.raiseAlert(id, tid, details)),
    clear: (tid) => u((m, id) => m.clearAlert(id, tid)),
    remove: (tid) => u((m, id) => m.remove(id, tid)),
  };
}

export const community: CommunityClient =
  client.mode === 'live' ? http((client as unknown as { call: Call }).call.bind(client)) : local(client as unknown as Local);

/** National announcements: public, for the app home and the Ticheze Malawi website. */
export function announcements(district?: string): Promise<Announcement[]> {
  if (client.mode === 'live') return (client as unknown as { call: Call }).call(`/api/community/public/announcements${district ? `?district=${encodeURIComponent(district)}` : ''}`);
  return (client as unknown as Local).withService((s) => com(s).activeAnnouncements(district));
}
