import { along, loopPath, noise, pathKm, type LatLng } from './geo';
import { haversineKm } from './places';
import { PeyaError, type PayMethod, type PeyaService, type Txn } from './service';
import { DISTRICTS, type District } from './social';

/**
 * Community spaces: a demarcated area (a village, an area of a city, a
 * township or a trading centre) registers with MobiPeya, and people who live
 * there join as members.
 *
 * Members get:
 *  - an updates feed for their area (security, health, schools, events,
 *    market, fuel, outbreaks, water and power, lost and found);
 *  - their police office, community policing forum and the national
 *    emergency numbers;
 *  - registration of children and assets for tracking. Child tracking is
 *    consent based: only the guardian who registered the child sees where the
 *    child's phone is, and the child's phone shows that it is shared;
 *  - updates of national interest, once the community and the Ticheze Malawi
 *    desk have checked them, become announcements in MobiPeya and on the
 *    Ticheze Malawi website.
 *
 * Locations in this demo are simulated, like fleet tracking.
 */

export type CommunityKind = 'village' | 'area' | 'township' | 'trading_centre' | 'estate';
export const COMMUNITY_KINDS: CommunityKind[] = ['village', 'area', 'township', 'trading_centre', 'estate'];
export const COMMUNITY_KIND_LABEL: Record<CommunityKind, string> = {
  village: 'Village',
  area: 'City area',
  township: 'Township',
  trading_centre: 'Trading centre',
  estate: 'Estate',
};

export type CommunityStatus = 'pending' | 'registered';
export type MemberRole = 'leader' | 'moderator' | 'member';
export type MemberStatus = 'active' | 'pending';

export interface Contact {
  name: string;
  phone: string;
  /** Sample contacts are made up for the demo and must not be called. */
  sample: boolean;
  note?: string;
}

export interface Community {
  id: string;
  name: string;
  kind: CommunityKind;
  district: District;
  /** Traditional authority, ward or area name. */
  area: string;
  /** The demarcated area: a circle around this point. */
  center: LatLng;
  radiusKm: number;
  status: CommunityStatus;
  registeredBy: string;
  /** Village head, chief or residents' committee chair who backs the registration. */
  leaderName: string;
  police: Contact;
  communityPolicing: Contact;
  createdAt: string;
  approvedAt?: string;
}

export interface Member {
  communityId: string;
  userId: string;
  name: string;
  role: MemberRole;
  status: MemberStatus;
  /** Rounded to about 100 m, and only used to check the person lives inside the area. */
  home?: LatLng;
  joinedAt: string;
}

export type UpdateCategory = 'general' | 'security' | 'health' | 'education' | 'event' | 'market' | 'fuel' | 'outbreak' | 'utilities' | 'lost_found';
export const UPDATE_CATEGORIES: UpdateCategory[] = ['general', 'security', 'health', 'education', 'event', 'market', 'fuel', 'outbreak', 'utilities', 'lost_found'];
export const UPDATE_CATEGORY_LABEL: Record<UpdateCategory, string> = {
  general: 'General',
  security: 'Security',
  health: 'Health',
  education: 'Schools',
  event: 'Events',
  market: 'Market',
  fuel: 'Fuel',
  outbreak: 'Disease outbreak',
  utilities: 'Water and power',
  lost_found: 'Lost and found',
};
/** Topics that can be put forward as national-interest announcements. */
export const NATIONAL_CATEGORIES: UpdateCategory[] = ['security', 'health', 'fuel', 'outbreak', 'utilities', 'education'];

export type Severity = 'info' | 'important' | 'critical';
export const SEVERITIES: Severity[] = ['info', 'important', 'critical'];

/**
 * How an update becomes a national announcement:
 * proposed (by a member) → community_checked (a leader or moderator, or 3 members confirm) →
 * approved or declined (by the Ticheze Malawi desk).
 */
export type NationalStatus = 'none' | 'proposed' | 'community_checked' | 'approved' | 'declined';

export interface CommunityUpdate {
  id: string;
  communityId: string;
  authorId: string;
  authorName: string;
  category: UpdateCategory;
  severity: Severity;
  title: string;
  text: string;
  /** A place inside the area, such as "Kanengo filling station". */
  place?: string;
  createdAt: string;
  /** Members who say "I can confirm this". */
  confirmations: string[];
  national: NationalStatus;
  /** Who checked it at each step, and the desk's note. */
  checkedBy?: string;
  reviewNote?: string;
  announcementId?: string;
  /** Set when a tracker alert raised this update. */
  trackerId?: string;
}

export interface Announcement {
  id: string;
  title: string;
  text: string;
  category: UpdateCategory;
  severity: Severity;
  /** Districts it applies to; empty means the whole country. */
  districts: District[];
  /** Where it came from, for example "Area 25 community, Lilongwe" or "Ticheze Malawi desk". */
  source: string;
  /** Who the desk confirmed it with, for example "District Health Office". */
  confirmedWith?: string;
  publishedAt: string;
  expiresAt: string;
  updateId?: string;
  /** All announcements in this demo are sample content. */
  sample: boolean;
}

export type TrackerKind = 'child' | 'asset';
export type AssetType = 'car' | 'minibus' | 'truck' | 'tractor' | 'motorbike' | 'bicycle' | 'livestock' | 'phone' | 'other';
export const ASSET_TYPES: AssetType[] = ['car', 'minibus', 'truck', 'tractor', 'motorbike', 'bicycle', 'livestock', 'phone', 'other'];
export const ASSET_TYPE_LABEL: Record<AssetType, string> = {
  car: 'Car',
  minibus: 'Minibus',
  truck: 'Truck or pickup',
  tractor: 'Tractor',
  motorbike: 'Motorbike',
  bicycle: 'Bicycle',
  livestock: 'Livestock',
  phone: 'Phone',
  other: 'Other',
};
/** Vehicles that carry a number plate, so they can be linked to Car and road (insurance, road tax, COF). */
export const PLATED_TYPES: AssetType[] = ['car', 'minibus', 'truck', 'tractor', 'motorbike'];
/** Typical speed of each kind of asset on its simulated path, km/h. */
const ASSET_KPH: Record<AssetType, number> = { car: 32, minibus: 30, truck: 26, tractor: 10, motorbike: 28, bicycle: 12, livestock: 1.5, phone: 4, other: 4 };
const MOVES: AssetType[] = ['car', 'minibus', 'truck', 'tractor', 'motorbike', 'bicycle'];

/** Number plates such as "LL 4821", "BT 7720", "MZ 1234 A" or "KA 552". */
export function normalizePlate(raw: string): string | undefined {
  const p = raw.trim().toUpperCase().replace(/\s+/g, ' ');
  return /^[A-Z]{1,3} ?\d{1,5}( ?[A-Z]{1,2})?$/.test(p) ? p.replace(/^([A-Z]{1,3}) ?(\d)/, '$1 $2') : undefined;
}

export type TrackerStatus = 'awaiting_pairing' | 'active' | 'missing' | 'stolen' | 'paused';

export interface SafeZone {
  name: string;
  center: LatLng;
  radiusM: number;
}

export interface Tracker {
  id: string;
  /** MobiPeya registration number, printed on asset tags. */
  regNumber: string;
  ownerId: string;
  kind: TrackerKind;
  /** A child's first name or nickname, or a description of the asset. */
  label: string;
  assetType?: AssetType;
  /** Number plate for road vehicles, which links it to Car and road. */
  plate?: string;
  childAge?: number;
  /** For children: what the guardian declared, and when the child's phone was paired. */
  consent?: { relation: 'parent' | 'guardian'; declaredAt: string; pairedAt?: string; childNoticeShown: boolean };
  communityId?: string;
  status: TrackerStatus;
  /** Code the guardian types on the child's phone (or the tag's code for an asset). */
  pairingCode: string;
  safeZones: SafeZone[];
  registeredAt: string;
  feeTxnId?: string;
  alertUpdateId?: string;
  /** Simulated movement for the demo. */
  sim: { waypoints: LatLng[]; kph: number; restMin: number };
}

export interface TrackerLive extends Omit<Tracker, 'sim' | 'pairingCode'> {
  pairingCode?: string;
  position?: LatLng & { at: string; speedKph: number; battery: number };
  /** Name of the safe zone it is in, if any. */
  inZone?: string;
  trail: LatLng[];
}

export interface CommunityView extends Community {
  members: number;
  my?: Member;
}

export interface CommunityHome {
  communities: CommunityView[];
  mine: CommunityView[];
  announcements: Announcement[];
  emergency: typeof EMERGENCY_NUMBERS;
  trackerFees: typeof TRACKER_FEES;
}

/**
 * National numbers, checked against UK travel advice and the Malawi Police
 * Service's "call us toll-free on 997" (December 2026). Lines can be busy or
 * unreliable, so the app also shows the local police office.
 */
export const EMERGENCY_NUMBERS: Array<{ name: string; phone: string; note?: string }> = [
  { name: 'Police', phone: '997', note: 'Also 990. Toll-free.' },
  { name: 'Ambulance', phone: '998' },
  { name: 'Fire', phone: '999' },
  { name: 'Child helpline (Tithandizane)', phone: '116', note: 'Toll-free on all networks.' },
];

export const TRACKER_FEES = {
  /** Child safety registration is free. */
  child: 0,
  /** Asset registration with a MobiPeya tag number, per year (tambala). MWK 2,000. */
  asset: 200_000,
};

export const COMMUNITY_RULES = {
  minRadiusKm: 0.3,
  maxRadiusKm: 8,
  maxCommunitiesLed: 3,
  maxMemberships: 3,
  /** Different members who confirm an update to count as checked by the community. */
  confirmationsToCheck: 3,
  /** Days a national announcement stays up, by severity. */
  announcementDays: { info: 3, important: 7, critical: 14 } as Record<Severity, number>,
  maxChildAge: 17,
};

const DESK = 'Ticheze Malawi desk';

export class CommunityService {
  private communities = new Map<string, Community>();
  private members: Member[] = [];
  private updates: CommunityUpdate[] = [];
  private announcements: Announcement[] = [];
  private trackers = new Map<string, Tracker>();
  private seq = 0;
  private regSeq = 0;

  constructor(
    private svc: PeyaService,
    seed: { communities: Community[]; members: Member[]; updates: CommunityUpdate[]; announcements: Announcement[]; trackers: Tracker[] },
    private now: () => Date = () => new Date(),
  ) {
    for (const c of seed.communities) this.communities.set(c.id, c);
    this.members = [...seed.members];
    this.updates = [...seed.updates];
    this.announcements = [...seed.announcements];
    for (const t of seed.trackers) this.trackers.set(t.id, t);
    this.regSeq = seed.trackers.length;
  }

  private id(prefix: string): string {
    this.seq++;
    return `${prefix}_${this.now().getTime().toString(36)}${this.seq.toString(36)}`;
  }
  private iso(): string {
    return this.now().toISOString();
  }

  // ---------- communities ----------

  private view(c: Community, userId?: string): CommunityView {
    return {
      ...c,
      members: this.members.filter((m) => m.communityId === c.id && m.status === 'active').length,
      my: userId ? this.members.find((m) => m.communityId === c.id && m.userId === userId) : undefined,
    };
  }

  get(id: string): Community {
    const c = this.communities.get(id);
    if (!c) throw new PeyaError('not_found', 'Community not found', 404);
    return c;
  }

  home(userId: string): CommunityHome {
    const all = [...this.communities.values()];
    const visible = all.filter((c) => c.status === 'registered' || c.registeredBy === userId).map((c) => this.view(c, userId));
    return {
      communities: visible,
      mine: visible.filter((c) => c.my || c.registeredBy === userId),
      announcements: this.activeAnnouncements(),
      emergency: EMERGENCY_NUMBERS,
      trackerFees: TRACKER_FEES,
    };
  }

  register(
    userId: string,
    input: { name: string; kind: CommunityKind; district: string; area: string; center: LatLng; radiusKm: number; leaderName: string },
  ): CommunityView {
    const user = this.svc.getUser(userId);
    const name = input.name.trim();
    if (name.length < 3) throw new PeyaError('bad_request', 'Give the community a name');
    if (!COMMUNITY_KINDS.includes(input.kind)) throw new PeyaError('bad_request', 'Choose what kind of place it is');
    const district = asDistrict(input.district);
    if (!input.area.trim()) throw new PeyaError('bad_request', 'Add the traditional authority, ward or area');
    if (!input.leaderName.trim()) throw new PeyaError('bad_request', 'Add the village head, chief or committee chair who backs this');
    checkPoint(input.center);
    if (!(input.radiusKm >= COMMUNITY_RULES.minRadiusKm && input.radiusKm <= COMMUNITY_RULES.maxRadiusKm)) {
      throw new PeyaError('bad_request', `The area must be between ${COMMUNITY_RULES.minRadiusKm} and ${COMMUNITY_RULES.maxRadiusKm} km across from its centre`);
    }
    const all = [...this.communities.values()];
    if (all.some((c) => c.name.toLowerCase() === name.toLowerCase() && c.district === district)) {
      throw new PeyaError('name_taken', 'A community with that name is already registered in this district', 409);
    }
    if (all.filter((c) => c.registeredBy === userId).length >= COMMUNITY_RULES.maxCommunitiesLed) {
      throw new PeyaError('limit', `One person can register up to ${COMMUNITY_RULES.maxCommunitiesLed} communities`);
    }
    const c: Community = {
      id: this.id('com'),
      name,
      kind: input.kind,
      district,
      area: input.area.trim().slice(0, 60),
      center: round4(input.center),
      radiusKm: Math.round(input.radiusKm * 10) / 10,
      status: 'pending',
      registeredBy: userId,
      leaderName: input.leaderName.trim().slice(0, 60),
      police: samplePolice(district),
      communityPolicing: sampleForum(name),
      createdAt: this.iso(),
    };
    this.communities.set(c.id, c);
    this.members.push({ communityId: c.id, userId, name: user.name, role: 'leader', status: 'active', home: round3(input.center), joinedAt: this.iso() });
    return this.view(c, userId);
  }

  /** Demo stand-in for the district council and the Ticheze desk checking a new community. */
  simulateApproval(userId: string, communityId: string): CommunityView {
    const c = this.get(communityId);
    if (c.registeredBy !== userId) throw new PeyaError('forbidden', 'Only the person who registered this community can ask for its check', 403);
    if (c.status === 'pending') {
      c.status = 'registered';
      c.approvedAt = this.iso();
    }
    return this.view(c, userId);
  }

  join(userId: string, communityId: string, home: LatLng): CommunityView {
    const user = this.svc.getUser(userId);
    const c = this.get(communityId);
    if (c.status !== 'registered') throw new PeyaError('not_registered', 'This community is still waiting for its check');
    checkPoint(home);
    const existing = this.members.find((m) => m.communityId === c.id && m.userId === userId);
    if (existing) return this.view(c, userId);
    if (this.members.filter((m) => m.userId === userId).length >= COMMUNITY_RULES.maxMemberships) {
      throw new PeyaError('limit', `You can be a member of up to ${COMMUNITY_RULES.maxMemberships} communities`);
    }
    const inside = haversineKm(home.lat, home.lng, c.center.lat, c.center.lng) <= c.radiusKm;
    this.members.push({ communityId: c.id, userId, name: user.name, role: 'member', status: inside ? 'active' : 'pending', home: round3(home), joinedAt: this.iso() });
    return this.view(c, userId);
  }

  leave(userId: string, communityId: string): { ok: true } {
    const m = this.members.find((x) => x.communityId === communityId && x.userId === userId);
    if (!m) return { ok: true };
    if (m.role === 'leader') throw new PeyaError('bad_request', 'A leader must hand over to someone else before leaving');
    this.members = this.members.filter((x) => x !== m);
    return { ok: true };
  }

  /** People waiting to join, for leaders and moderators. */
  pending(userId: string, communityId: string): Member[] {
    this.requireRole(userId, communityId, ['leader', 'moderator']);
    return this.members.filter((m) => m.communityId === communityId && m.status === 'pending').map(({ home: _h, ...m }) => m);
  }

  approveMember(userId: string, communityId: string, memberUserId: string): Member {
    this.requireRole(userId, communityId, ['leader', 'moderator']);
    const m = this.members.find((x) => x.communityId === communityId && x.userId === memberUserId);
    if (!m) throw new PeyaError('not_found', 'No request from that person', 404);
    m.status = 'active';
    return m;
  }

  /** Demo stand-in for a leader approving a person whose home is outside the marked area. */
  simulateMemberApproval(userId: string, communityId: string): CommunityView {
    const m = this.members.find((x) => x.communityId === communityId && x.userId === userId);
    if (!m) throw new PeyaError('not_found', 'Ask to join first', 404);
    m.status = 'active';
    return this.view(this.get(communityId), userId);
  }

  setRole(userId: string, communityId: string, memberUserId: string, role: 'moderator' | 'member'): Member {
    this.requireRole(userId, communityId, ['leader']);
    const m = this.members.find((x) => x.communityId === communityId && x.userId === memberUserId && x.status === 'active');
    if (!m) throw new PeyaError('not_found', 'That person is not an active member', 404);
    if (m.role === 'leader') throw new PeyaError('bad_request', 'The leader keeps the leader role');
    m.role = role;
    return m;
  }

  private member(userId: string, communityId: string): Member {
    const m = this.members.find((x) => x.communityId === communityId && x.userId === userId);
    if (!m || m.status !== 'active') throw new PeyaError('forbidden', 'Only members of this community can see and post its updates', 403);
    return m;
  }

  private requireRole(userId: string, communityId: string, roles: MemberRole[]): Member {
    const m = this.member(userId, communityId);
    if (!roles.includes(m.role)) throw new PeyaError('forbidden', 'Only the community leader or a moderator can do this', 403);
    return m;
  }

  // ---------- updates ----------

  feed(userId: string, communityId: string, category?: UpdateCategory): CommunityUpdate[] {
    this.member(userId, communityId);
    return this.updates
      .filter((u) => u.communityId === communityId && (!category || u.category === category))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
  }

  postUpdate(
    userId: string,
    communityId: string,
    input: { category: UpdateCategory; severity: Severity; title: string; text: string; place?: string; national?: boolean },
  ): CommunityUpdate {
    const m = this.member(userId, communityId);
    if (!UPDATE_CATEGORIES.includes(input.category)) throw new PeyaError('bad_request', 'Choose a topic');
    if (!SEVERITIES.includes(input.severity)) throw new PeyaError('bad_request', 'Choose how urgent it is');
    const title = input.title.trim();
    const text = input.text.trim();
    if (title.length < 4) throw new PeyaError('bad_request', 'Add a short title');
    if (text.length < 10) throw new PeyaError('bad_request', 'Say a little more about what is happening');
    if (input.national && !NATIONAL_CATEGORIES.includes(input.category)) {
      throw new PeyaError('bad_request', 'Only security, health, outbreak, fuel, water and power, or school updates can go to the whole country');
    }
    const u: CommunityUpdate = {
      id: this.id('upd'),
      communityId,
      authorId: userId,
      authorName: m.name,
      category: input.category,
      severity: input.severity,
      title: title.slice(0, 80),
      text: text.slice(0, 1000),
      place: input.place?.trim().slice(0, 60) || undefined,
      createdAt: this.iso(),
      confirmations: [],
      national: input.national ? 'proposed' : 'none',
    };
    // A leader or moderator who proposes it has already checked it for the community.
    if (u.national === 'proposed' && m.role !== 'member') {
      u.national = 'community_checked';
      u.checkedBy = m.name;
    }
    this.updates.push(u);
    return u;
  }

  /** "I can confirm this": members back what they saw. Enough confirmations count as the community's check. */
  confirm(userId: string, updateId: string): CommunityUpdate {
    const u = this.update(updateId);
    this.member(userId, u.communityId);
    if (u.authorId === userId) throw new PeyaError('bad_request', 'Others in the community confirm your update, not you');
    if (!u.confirmations.includes(userId)) u.confirmations.push(userId);
    if (u.national === 'proposed' && u.confirmations.length >= COMMUNITY_RULES.confirmationsToCheck) {
      u.national = 'community_checked';
      u.checkedBy = `${u.confirmations.length} members`;
    }
    return u;
  }

  /** Put an existing update forward for the whole country. */
  propose(userId: string, updateId: string): CommunityUpdate {
    const u = this.update(updateId);
    const m = this.member(userId, u.communityId);
    if (!NATIONAL_CATEGORIES.includes(u.category)) throw new PeyaError('bad_request', 'Only security, health, outbreak, fuel, water and power, or school updates can go to the whole country');
    if (u.national !== 'none') return u;
    u.national = m.role === 'member' ? 'proposed' : 'community_checked';
    if (m.role !== 'member') u.checkedBy = m.name;
    return u;
  }

  /** A leader or moderator checks a proposed update for the community. */
  check(userId: string, updateId: string): CommunityUpdate {
    const u = this.update(updateId);
    const m = this.requireRole(userId, u.communityId, ['leader', 'moderator']);
    if (u.national === 'proposed') {
      u.national = 'community_checked';
      u.checkedBy = m.name;
    }
    return u;
  }

  /**
   * The Ticheze Malawi desk's decision. On approval the update becomes an
   * announcement on the MobiPeya home screen and the Ticheze Malawi website.
   * Outbreak and health notices need the office the desk confirmed it with.
   */
  deskReview(updateId: string, decision: { approve: boolean; note?: string; confirmedWith?: string; districts?: District[] }): CommunityUpdate {
    const u = this.update(updateId);
    if (u.national !== 'community_checked') throw new PeyaError('bad_request', 'The community must check this update before the desk reviews it');
    if (!decision.approve) {
      u.national = 'declined';
      u.reviewNote = decision.note?.slice(0, 200) || 'Not of national interest';
      return u;
    }
    if ((u.category === 'outbreak' || u.category === 'health') && !decision.confirmedWith?.trim()) {
      throw new PeyaError('bad_request', 'Health and outbreak notices need the health office the desk confirmed them with');
    }
    const c = this.get(u.communityId);
    const a: Announcement = {
      id: this.id('ann'),
      title: u.title,
      text: u.text,
      category: u.category,
      severity: u.severity,
      districts: decision.districts ?? [c.district],
      source: `${c.name} community, ${c.district}`,
      confirmedWith: decision.confirmedWith?.trim() || undefined,
      publishedAt: this.iso(),
      expiresAt: new Date(this.now().getTime() + COMMUNITY_RULES.announcementDays[u.severity] * 86_400_000).toISOString(),
      updateId: u.id,
      sample: true,
    };
    this.announcements.push(a);
    u.national = 'approved';
    u.announcementId = a.id;
    u.reviewNote = decision.note?.slice(0, 200);
    return u;
  }

  /**
   * Demo only: move a proposed update one step on, as the community
   * moderator and then the desk would.
   */
  simulateReview(userId: string, updateId: string): CommunityUpdate {
    const u = this.update(updateId);
    this.member(userId, u.communityId);
    if (u.national === 'proposed') {
      u.national = 'community_checked';
      u.checkedBy = 'Community moderator (sample)';
      return u;
    }
    if (u.national === 'community_checked') {
      const health = u.category === 'outbreak' || u.category === 'health';
      return this.deskReview(u.id, { approve: true, confirmedWith: health ? 'District Health Office (sample)' : undefined, note: `Checked by the ${DESK} (sample)` });
    }
    return u;
  }

  private update(id: string): CommunityUpdate {
    const u = this.updates.find((x) => x.id === id);
    if (!u) throw new PeyaError('not_found', 'Update not found', 404);
    return u;
  }

  /** Live national announcements, newest and most urgent first. Public: the website and the app home show these. */
  activeAnnouncements(district?: string): Announcement[] {
    const now = this.iso();
    const rank: Record<Severity, number> = { critical: 0, important: 1, info: 2 };
    return this.announcements
      .filter((a) => a.expiresAt > now && (!district || a.districts.length === 0 || a.districts.includes(district as District)))
      .sort((a, b) => rank[a.severity] - rank[b.severity] || b.publishedAt.localeCompare(a.publishedAt));
  }

  // ---------- trackers ----------

  myTrackers(userId: string): TrackerLive[] {
    return [...this.trackers.values()].filter((t) => t.ownerId === userId).map((t) => this.live(t));
  }

  tracker(userId: string, id: string): TrackerLive {
    return this.live(this.own(userId, id));
  }

  private own(userId: string, id: string): Tracker {
    const t = this.trackers.get(id);
    // Same answer whether it does not exist or belongs to someone else.
    if (!t || t.ownerId !== userId) throw new PeyaError('not_found', 'Tracker not found', 404);
    return t;
  }

  registerChild(
    userId: string,
    input: { name: string; age: number; relation: 'parent' | 'guardian'; guardianDeclaration: boolean; communityId?: string; home?: LatLng; school?: { name: string; at: LatLng } },
  ): TrackerLive {
    this.svc.getUser(userId);
    if (!input.guardianDeclaration) throw new PeyaError('consent_needed', 'Confirm that you are the parent or legal guardian of this child');
    if (input.relation !== 'parent' && input.relation !== 'guardian') throw new PeyaError('bad_request', 'Say whether you are the parent or guardian');
    if (!Number.isInteger(input.age) || input.age < 1 || input.age > COMMUNITY_RULES.maxChildAge) {
      throw new PeyaError('bad_request', `Child tracking is for children up to ${COMMUNITY_RULES.maxChildAge}. Adults share their own location themselves`);
    }
    const name = input.name.trim();
    if (name.length < 2) throw new PeyaError('bad_request', "Add the child's first name or a nickname");
    const c = input.communityId ? this.get(input.communityId) : undefined;
    if (c) this.member(userId, c.id);
    const home = input.home ?? c?.center;
    if (!home) throw new PeyaError('bad_request', 'Choose a community or mark home on the map');
    checkPoint(home);
    const school = input.school ?? { name: 'School', at: offset(home, 0.9, 0.6) };
    const t: Tracker = {
      id: this.id('trk'),
      regNumber: regNumber(++this.regSeq),
      ownerId: userId,
      kind: 'child',
      label: name.slice(0, 30),
      childAge: input.age,
      consent: { relation: input.relation, declaredAt: this.iso(), childNoticeShown: false },
      communityId: c?.id,
      status: 'awaiting_pairing',
      pairingCode: pairingCode(),
      safeZones: [
        { name: 'Home', center: round4(home), radiusM: 250 },
        { name: school.name.slice(0, 40) || 'School', center: round4(school.at), radiusM: 300 },
      ],
      registeredAt: this.iso(),
      sim: { waypoints: [home, offset(home, 0.45, 0.2), school.at, offset(school.at, -0.2, 0.4), offset(home, 0.2, -0.15)], kph: 4, restMin: 25 },
    };
    this.trackers.set(t.id, t);
    return this.live(t);
  }

  /**
   * The child's phone enters the code. From here the guardian can see it,
   * and the child's phone shows a notice that its location is shared.
   */
  pairChildDevice(userId: string, trackerId: string, code: string): TrackerLive {
    const t = this.own(userId, trackerId);
    if (t.kind !== 'child') throw new PeyaError('bad_request', 'Only child trackers pair with a phone');
    if (t.status !== 'awaiting_pairing') return this.live(t);
    if (code.trim() !== t.pairingCode) throw new PeyaError('bad_code', 'That code does not match. Check the code on the guardian phone');
    t.status = 'active';
    t.consent = { ...t.consent!, pairedAt: this.iso(), childNoticeShown: true };
    return this.live(t);
  }

  registerAsset(
    userId: string,
    input: { label: string; assetType: AssetType; plate?: string; communityId?: string; home?: LatLng; method?: PayMethod; idempotencyKey?: string },
  ): { tracker: TrackerLive; txn: Txn } {
    this.svc.getUser(userId);
    if (!ASSET_TYPES.includes(input.assetType)) throw new PeyaError('bad_request', 'Choose what kind of asset it is');
    const label = input.label.trim();
    if (label.length < 3) throw new PeyaError('bad_request', 'Describe the asset, for example "Blue Toyota Corolla"');
    let plate: string | undefined;
    if (input.plate?.trim()) {
      if (!PLATED_TYPES.includes(input.assetType)) throw new PeyaError('bad_request', 'Only cars, minibuses, trucks, tractors and motorbikes have number plates');
      plate = normalizePlate(input.plate);
      if (!plate) throw new PeyaError('bad_request', 'Write the number plate like LL 4821 or MZ 1234');
      if ([...this.trackers.values()].some((t) => t.plate === plate && t.ownerId !== userId)) {
        throw new PeyaError('plate_taken', 'That number plate is already registered by someone else. Report it at a police station if it is yours', 409);
      }
    }
    const c = input.communityId ? this.get(input.communityId) : undefined;
    if (c) this.member(userId, c.id);
    const home = input.home ?? c?.center;
    if (!home) throw new PeyaError('bad_request', 'Choose a community or mark where it is kept');
    checkPoint(home);
    const reg = regNumber(this.regSeq + 1);
    const txn = this.svc.collect({
      kind: 'tracker_registration',
      userId,
      account: 'sys:community:registrations',
      to: { id: 'mobipeya_community', name: 'MobiPeya asset registration' },
      amount: TRACKER_FEES.asset,
      method: input.method ?? 'wallet',
      reference: reg,
      idempotencyKey: input.idempotencyKey,
    });
    const existing = [...this.trackers.values()].find((t) => t.feeTxnId === txn.id);
    if (existing) return { tracker: this.live(existing), txn };
    const moves = MOVES.includes(input.assetType);
    const kph = ASSET_KPH[input.assetType];
    const span = moves ? 2.2 : 0.35;
    this.regSeq++;
    const t: Tracker = {
      id: this.id('trk'),
      regNumber: reg,
      ownerId: userId,
      kind: 'asset',
      label: label.slice(0, 60),
      assetType: input.assetType,
      plate,
      communityId: c?.id,
      status: 'active',
      pairingCode: pairingCode(),
      safeZones: [{ name: 'Home', center: round4(home), radiusM: input.assetType === 'livestock' ? 600 : 150 }],
      registeredAt: this.iso(),
      feeTxnId: txn.id,
      sim: { waypoints: [home, offset(home, span, span * 0.3), offset(home, span * 0.6, -span), offset(home, -span * 0.4, -span * 0.5)], kph, restMin: moves ? 120 : 10 },
    };
    this.trackers.set(t.id, t);
    return { tracker: this.live(t), txn };
  }

  /**
   * Report a child missing or an asset stolen. This posts a critical security
   * update to the community (and to its police office, simulated) with where
   * it was last seen. A missing child also goes to the Ticheze desk at once.
   */
  raiseAlert(userId: string, trackerId: string, details: string): { tracker: TrackerLive; update?: CommunityUpdate } {
    const t = this.own(userId, trackerId);
    if (t.status === 'awaiting_pairing') throw new PeyaError('bad_request', "Pair the child's phone first. Call the police on 997 straight away if a child is missing");
    if (t.status === 'missing' || t.status === 'stolen') return { tracker: this.live(t), update: this.updates.find((u) => u.id === t.alertUpdateId) };
    t.status = t.kind === 'child' ? 'missing' : 'stolen';
    const live = this.live(t);
    if (!t.communityId) return { tracker: live };
    const c = this.get(t.communityId);
    const owner = this.svc.getUser(userId);
    const where = live.position ? `Last seen near ${live.inZone ?? `${live.position.lat.toFixed(3)}, ${live.position.lng.toFixed(3)}`}` : 'Last place not known';
    const u: CommunityUpdate = {
      id: this.id('upd'),
      communityId: c.id,
      authorId: userId,
      authorName: owner.name,
      category: t.kind === 'child' ? 'security' : 'lost_found',
      severity: 'critical',
      title: t.kind === 'child' ? `Missing child: ${t.label}, age ${t.childAge}` : `Stolen: ${t.label} (${t.plate ? `${t.plate}, ` : ''}${t.regNumber})`,
      text: `${details.trim().slice(0, 500) || 'Please look out and call the police if you see anything.'} ${where}. Shared with ${c.police.name}.`,
      createdAt: this.iso(),
      confirmations: [],
      national: t.kind === 'child' ? 'community_checked' : 'none',
      checkedBy: t.kind === 'child' ? 'Missing-child alert' : undefined,
      trackerId: t.id,
    };
    this.updates.push(u);
    t.alertUpdateId = u.id;
    return { tracker: this.live(t), update: u };
  }

  /** Found the child or recovered the asset. */
  clearAlert(userId: string, trackerId: string): TrackerLive {
    const t = this.own(userId, trackerId);
    if (t.status === 'missing' || t.status === 'stolen') {
      t.status = 'active';
      const u = this.updates.find((x) => x.id === t.alertUpdateId);
      if (u) {
        u.title = `${t.kind === 'child' ? 'Found' : 'Recovered'}: ${u.title.replace(/^(Missing child|Stolen): /, '')}`;
        u.severity = 'info';
        u.text = `${t.kind === 'child' ? 'Found safe' : 'Recovered'}. Thank you, everyone. ${u.text}`;
        if (u.national === 'community_checked' || u.national === 'proposed') u.national = 'none';
        if (u.announcementId) this.announcements = this.announcements.filter((a) => a.id !== u.announcementId);
      }
      t.alertUpdateId = undefined;
    }
    return this.live(t);
  }

  /** Stop sharing (a child tracker can be paused or removed at any time by the guardian). */
  remove(userId: string, trackerId: string): { ok: true } {
    this.own(userId, trackerId);
    this.trackers.delete(trackerId);
    return { ok: true };
  }

  private live(t: Tracker): TrackerLive {
    const { sim: _s, pairingCode, ...rest } = t;
    const view: TrackerLive = { ...rest, trail: [], pairingCode: t.status === 'awaiting_pairing' ? pairingCode : undefined };
    if (t.status === 'awaiting_pairing' || t.status === 'paused') return view;
    const now = this.now().getTime();
    const p = simulatedPosition(t, now);
    view.position = { ...p, at: new Date(now).toISOString(), battery: 40 + Math.round(noise(`${t.id}:${Math.floor(now / 3_600_000)}`) * 55) };
    view.trail = [10, 8, 6, 4, 2].map((m) => {
      const q = simulatedPosition(t, now - m * 60_000);
      return { lat: q.lat, lng: q.lng };
    });
    view.inZone = t.safeZones.find((z) => haversineKm(p.lat, p.lng, z.center.lat, z.center.lng) * 1000 <= z.radiusM)?.name;
    return view;
  }
}

/** Where a tracker is at time t: it moves around its loop, then rests at the start. */
export function simulatedPosition(t: Pick<Tracker, 'id' | 'sim'>, at: number): LatLng & { speedKph: number } {
  const path = loopPath(t.sim.waypoints);
  const km = pathKm(path);
  const moveMin = Math.max(3, (km / t.sim.kph) * 60);
  const cycle = moveMin + t.sim.restMin;
  const mins = at / 60_000 + noise(`${t.id}:phase`) * cycle;
  const within = mins % cycle;
  if (within >= moveMin) {
    const p = along(path, 0);
    return { lat: p.lat, lng: p.lng, speedKph: 0 };
  }
  const p = along(path, (within / moveMin) * km);
  return { lat: p.lat, lng: p.lng, speedKph: Math.round(t.sim.kph * (0.8 + noise(`${t.id}:${Math.floor(mins)}`) * 0.4) * 10) / 10 };
}

export function insideCommunity(c: Pick<Community, 'center' | 'radiusKm'>, p: LatLng): boolean {
  return haversineKm(p.lat, p.lng, c.center.lat, c.center.lng) <= c.radiusKm;
}

// ---------- helpers ----------

function asDistrict(d: string): District {
  if (!(DISTRICTS as readonly string[]).includes(d)) throw new PeyaError('bad_request', 'Choose a district');
  return d as District;
}

/** Malawi lies roughly between 9.3°S and 17.2°S, 32.6°E and 36°E. */
function checkPoint(p: LatLng | undefined): void {
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || p.lat > -9 || p.lat < -17.5 || p.lng < 32.5 || p.lng > 36.1) {
    throw new PeyaError('bad_request', 'Mark a place inside Malawi');
  }
}

function round4(p: LatLng): LatLng {
  return { lat: Math.round(p.lat * 1e4) / 1e4, lng: Math.round(p.lng * 1e4) / 1e4 };
}
function round3(p: LatLng): LatLng {
  return { lat: Math.round(p.lat * 1e3) / 1e3, lng: Math.round(p.lng * 1e3) / 1e3 };
}

/** Move a point by roughly dxKm east and dyKm north. */
export function offset(p: LatLng, dxKm: number, dyKm: number): LatLng {
  const lat = p.lat + dyKm / 111;
  const lng = p.lng + dxKm / (111 * Math.cos((p.lat * Math.PI) / 180));
  return round4({ lat, lng });
}

function pairingCode(): string {
  const bytes = new Uint32Array(1);
  globalThis.crypto.getRandomValues(bytes);
  return String(100000 + (bytes[0]! % 900000));
}

function regNumber(n: number): string {
  return `MPT-${String(4100 + n).padStart(5, '0')}`;
}

/** Sample police office for a district. Names follow the usual pattern; the number is made up and marked so. */
export function samplePolice(district: District): Contact {
  return { name: `${district} Police Station (sample)`, phone: '0999 000 000', sample: true, note: 'Sample contact. In an emergency call 997.' };
}
function sampleForum(name: string): Contact {
  return { name: `${name} Community Policing Forum (sample)`, phone: '0888 000 000', sample: true, note: 'Sample contact for the demo.' };
}
