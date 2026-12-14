import { hashHex } from './chain';
import { detectLanguage, type DetectedLang, type LangCode } from './language';
import { normalizePhone, PeyaError, type PeyaService, type Txn } from './service';

/**
 * Ticheze Malawi: a social space inside MobiPeya with a news feed, photo
 * posts, 24-hour stories and business pages.
 *
 * Only Malawian accounts can join:
 *  - people join with the Malawian mobile number on their MobiPeya wallet
 *    (+265, Airtel or TNM), and every handle ends in ".mw";
 *  - business pages prove a ".mw" email domain (such as name@shop.co.mw)
 *    with a code before they can post.
 *
 * Local content earns a bonus paid into the MobiPeya wallet. Points come only
 * from real engagement by other established Malawian accounts, with daily and
 * monthly caps, duplicate checks and community reports, so the bonus can't be
 * farmed. What people post also feeds "Malawi pulse": anonymised counts by
 * district and topic, and market prices people report, for the country and
 * companies to use. Only groups with several different authors are shown.
 */

export const DISTRICTS = [
  // Northern
  'Chitipa', 'Karonga', 'Likoma', 'Mzimba', 'Nkhata Bay', 'Rumphi',
  // Central
  'Dedza', 'Dowa', 'Kasungu', 'Lilongwe', 'Mchinji', 'Nkhotakota', 'Ntcheu', 'Ntchisi', 'Salima',
  // Southern
  'Balaka', 'Blantyre', 'Chikwawa', 'Chiradzulu', 'Machinga', 'Mangochi', 'Mulanje', 'Mwanza', 'Neno', 'Nsanje', 'Phalombe', 'Thyolo', 'Zomba',
] as const;
export type District = (typeof DISTRICTS)[number];

export type Region = 'Northern' | 'Central' | 'Southern';
export const REGIONS: Region[] = ['Northern', 'Central', 'Southern'];
export function regionOf(d: District): Region {
  const i = DISTRICTS.indexOf(d);
  return i < 6 ? 'Northern' : i < 15 ? 'Central' : 'Southern';
}

export type PostCategory = 'happening' | 'opinion' | 'everyday' | 'news' | 'farming' | 'prices' | 'jobs' | 'business' | 'tourism' | 'culture' | 'sport' | 'health' | 'education';

export const CATEGORY_LABEL: Record<PostCategory, string> = {
  happening: 'Happening now',
  opinion: 'My opinion',
  everyday: 'Everyday life',
  news: 'Local news',
  farming: 'Farming',
  prices: 'Market prices',
  jobs: 'Jobs',
  business: 'Business',
  tourism: 'Tourism',
  culture: 'Culture',
  sport: 'Sport',
  health: 'Health',
  education: 'Education',
};

/** Topics that add useful local data, so they earn extra once the community confirms them. */
export const DATA_CATEGORIES: PostCategory[] = ['farming', 'prices', 'jobs'];

export const BONUS_RULES = {
  /** One point is worth this many tambala (MWK 5). */
  tambalaPerPoint: 500,
  post: 10,
  photo: 5,
  dataPost: 10,
  like: 1,
  comment: 2,
  /** A post starts earning once this many different eligible people have liked or commented on it. */
  confirmations: 2,
  minTextLength: 30,
  minCommentLength: 10,
  maxRewardedPostsPerDay: 5,
  /** How many of one person's likes and comments can count towards the same author in a day. */
  pairDailyLimit: 3,
  /** An account must be this old before its likes and comments count for anyone's bonus. */
  engagerMinAgeHours: 24,
  dailyCap: { person: 300, business: 1000 },
  monthlyCap: { person: 4000, business: 15000 },
  /** Posts with this many reports from different people are held and stop earning. */
  holdAfterReports: 3,
  minClaimPoints: 100,
  /** Pulse only shows a district, topic, tag or price when at least this many different people posted it. */
  minGroupAuthors: 3,
  minPriceReporters: 2,
};

export type ProfileKind = 'person' | 'business';

export interface SocialProfile {
  id: string;
  kind: ProfileKind;
  handle: string;
  name: string;
  district: District;
  bio: string;
  /** Wallet that receives this account's bonus. Sample accounts may have none. */
  userId?: string;
  /** For business pages: the person who runs it. */
  ownerUserId?: string;
  businessCategory?: string;
  /** How the account proved it is Malawian. */
  verifiedBy: string;
  verified: boolean;
  joinedAt: string;
  hue: number;
}

export interface PriceReport {
  item: string;
  unit: string;
  /** Home minor units (tambala). */
  amount: number;
}

export interface SocialComment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
  /** Language the text is written in, detected on the device or server ('und' = not sure). */
  lang: DetectedLang;
  mixedWith?: LangCode;
}

export type PostStatus = 'live' | 'held';

export interface SocialPost {
  id: string;
  authorId: string;
  text: string;
  /** Photo data URLs, or "scene:<name>" for the built-in sample pictures. */
  photos: string[];
  district: District;
  category: PostCategory;
  tags: string[];
  price?: PriceReport;
  /** Where it is happening, in the writer's words ("Area 25 market", "M1 near Kanengo"). */
  place?: string;
  createdAt: string;
  /** Language the text is written in, detected automatically ('und' = not sure or no text). */
  lang: DetectedLang;
  mixedWith?: LangCode;
  likes: string[];
  comments: SocialComment[];
  reports: string[];
  status: PostStatus;
  /** Why the post earns nothing, if it doesn't. */
  noBonus?: string;
  contentHash: string;
  confirmedBy: string[];
  rewarded: boolean;
  counted: string[];
}

export interface SocialStory {
  id: string;
  authorId: string;
  photo: string;
  caption: string;
  createdAt: string;
  expiresAt: string;
  views: string[];
}

export interface BonusEvent {
  id: string;
  accountId: string;
  at: string;
  points: number;
  reason: string;
  postId?: string;
  void?: boolean;
}

export interface BonusClaim {
  id: string;
  accountId: string;
  points: number;
  amount: number;
  txnId: string;
  at: string;
}

export interface AuthorView {
  id: string;
  kind: ProfileKind;
  handle: string;
  name: string;
  district: District;
  verified: boolean;
  hue: number;
  businessCategory?: string;
}

export interface PostView {
  id: string;
  author: AuthorView;
  text: string;
  photos: string[];
  district: District;
  category: PostCategory;
  tags: string[];
  price?: PriceReport;
  place?: string;
  createdAt: string;
  lang: DetectedLang;
  mixedWith?: LangCode;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  comments: Array<SocialComment & { author: AuthorView }>;
  status: PostStatus;
  mine: boolean;
  reportedByMe: boolean;
  /** Only for your own posts: what it has earned and why it may not. */
  earning?: { points: number; confirmed: number; needed: number; note?: string };
}

export interface StoryGroup {
  author: AuthorView;
  stories: Array<Omit<SocialStory, 'views'> & { seen: boolean }>;
}

export interface BonusSummary {
  accountId: string;
  handle: string;
  name: string;
  kind: ProfileKind;
  available: number;
  availableAmount: number;
  earnedToday: number;
  dailyCap: number;
  earnedThisMonth: number;
  monthlyCap: number;
  rewardedPostsToday: number;
  canClaim: boolean;
  events: BonusEvent[];
  claims: BonusClaim[];
}

export interface SocialMe {
  eligible: boolean;
  reason?: string;
  suggestedHandle: string;
  profile?: SocialProfile;
  pages: SocialProfile[];
  following: string[];
  followers: number;
  bonus: BonusSummary[];
  rules: typeof BONUS_RULES;
  pool: { remaining: number; sponsor: string };
  /** The language most of your own recent posts and comments are in, once there are a few. */
  writesIn?: LangCode;
}

export interface ProfileView {
  profile: AuthorView & { bio: string; joinedAt: string; verifiedBy: string };
  followers: number;
  following: number;
  followedByMe: boolean;
  posts: PostView[];
}

export interface Pulse {
  since: string;
  posts: number;
  creators: number;
  districts: Array<{ district: string; posts: number }>;
  categories: Array<{ category: PostCategory; posts: number }>;
  tags: Array<{ tag: string; posts: number }>;
  prices: Array<{ item: string; unit: string; district: string; median: number; reports: number }>;
  note: string;
  languages: LanguagePulse;
}

/** Which languages people write in, by region and district. Counts only. */
export interface LanguagePulse {
  /** Posts and comments with text in the period. */
  items: number;
  /** Shares across Malawi, largest first. 'und' = the model was not sure. */
  national: Array<{ lang: DetectedLang; items: number; share: number }>;
  regions: Array<{ region: Region; items: number; langs: Array<{ lang: DetectedLang; items: number; share: number }> }>;
  districts: Array<{ district: District; region: Region; items: number; langs: Array<{ lang: DetectedLang; share: number }> }>;
  /** Share of posts and comments that mix English with a Malawian language. */
  mixedShare: number;
  /** Posts and comments left out of the region and district rows because fewer than the minimum people wrote them. */
  hidden: number;
  note: string;
}

export interface SocialSeed {
  profiles: SocialProfile[];
  posts: Array<Pick<SocialPost, 'authorId' | 'text' | 'photos' | 'district' | 'category'> & { price?: PriceReport; place?: string; hoursAgo: number; likes?: string[]; comments?: Array<{ authorId: string; text: string }> }>;
  stories: Array<{ authorId: string; photo: string; caption: string; hoursAgo: number }>;
  /** Points earned before today, for accounts that have history. */
  history: Array<{ accountId: string; points: number; reason: string; daysAgo: number }>;
  /** Total bonus budget in tambala, funded by sponsors. */
  poolBudget: number;
  poolSponsor: string;
  /** Show business email codes in responses. Demo only. */
  revealCodes?: boolean;
}

const POOL = 'sys:ticheze-bonus-pool';
const HOUR = 3600_000;

export function isMalawiMobile(phone: string): boolean {
  // +265 numbers on Airtel (09x) or TNM (08x), ten digits with the leading 0.
  return /^0[89]\d{8}$/.test(normalizePhone(phone));
}

export function isMwEmail(email: string): boolean {
  return /^[a-z0-9._%+-]+@([a-z0-9-]+\.)+mw$/i.test(email.trim());
}

/** "Thandiwe M." → "thandiwe.mw" */
export function toHandle(raw: string): string {
  const base = raw.trim().toLowerCase().replace(/\.mw$/, '').replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  return `${base}.mw`;
}

/** Not a real user id: the website reads the public feed as nobody in particular. */
const PUBLIC_VIEWER = '__public__';

export class SocialService {
  private profiles = new Map<string, SocialProfile>();
  private posts: SocialPost[] = [];
  private stories: SocialStory[] = [];
  private follows = new Map<string, Set<string>>();
  private events: BonusEvent[] = [];
  private claims: BonusClaim[] = [];
  private pairs = new Map<string, number>();
  private pendingCodes = new Map<string, string>();
  private done = new Map<string, unknown>();
  private poolSpent = 0;
  private seq = 0;
  private readonly poolBudget: number;
  private readonly poolSponsor: string;
  private readonly revealCodes: boolean;

  constructor(
    private readonly svc: PeyaService,
    seed: SocialSeed,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.poolBudget = seed.poolBudget;
    this.poolSponsor = seed.poolSponsor;
    this.revealCodes = seed.revealCodes ?? false;
    seed.profiles.forEach((p) => this.profiles.set(p.id, { ...p }));
    const t = this.now().getTime();
    for (const s of [...seed.posts].sort((a, b) => b.hoursAgo - a.hoursAgo)) {
      const post = this.makePost(s.authorId, { text: s.text, photos: s.photos, district: s.district, category: s.category, price: s.price, place: s.place }, new Date(t - s.hoursAgo * HOUR).toISOString());
      post.likes = [...(s.likes ?? [])];
      post.comments = (s.comments ?? []).map((c) => ({ id: this.id('cmt'), authorId: c.authorId, text: c.text, createdAt: post.createdAt, ...langOf(c.text) }));
      post.confirmedBy = [...new Set([...post.likes, ...post.comments.map((c) => c.authorId)])].filter((id) => id !== post.authorId);
      post.rewarded = post.confirmedBy.length >= BONUS_RULES.confirmations;
      this.posts.push(post);
    }
    for (const s of seed.stories) {
      const at = t - s.hoursAgo * HOUR;
      this.stories.push({ id: this.id('sty'), authorId: s.authorId, photo: s.photo, caption: s.caption, createdAt: new Date(at).toISOString(), expiresAt: new Date(at + 24 * HOUR).toISOString(), views: [] });
    }
    for (const h of seed.history) {
      this.events.push({ id: this.id('bon'), accountId: h.accountId, at: new Date(t - h.daysAgo * 24 * HOUR).toISOString(), points: h.points, reason: h.reason });
    }
    // Sample accounts follow each other a little, so "Following" has something in it.
    const people = [...this.profiles.values()];
    for (const p of people) {
      this.follows.set(p.id, new Set(people.filter((q) => q.id !== p.id && (q.kind === 'business' || q.district === p.district)).map((q) => q.id)));
    }
  }

  // ---------- accounts ----------

  me(userId: string): SocialMe {
    const user = this.svc.getUser(userId);
    const eligible = isMalawiMobile(user.phone);
    const profile = this.personOf(userId);
    const pages = [...this.profiles.values()].filter((p) => p.kind === 'business' && p.ownerUserId === userId);
    const accounts = [profile, ...pages].filter((p): p is SocialProfile => !!p);
    return {
      eligible,
      reason: eligible ? undefined : 'Ticheze Malawi is for Malawian accounts. Your wallet needs a +265 Airtel or TNM number.',
      suggestedHandle: toHandle(user.name.split(' ')[0] ?? 'me'),
      profile,
      pages,
      following: profile ? [...(this.follows.get(profile.id) ?? [])] : [],
      followers: profile ? this.followerCount(profile.id) : 0,
      bonus: accounts.map((a) => this.bonusSummary(a)),
      rules: BONUS_RULES,
      pool: { remaining: this.poolBudget - this.poolSpent, sponsor: this.poolSponsor },
      writesIn: profile ? this.writesIn(profile.id) : undefined,
    };
  }

  /** The language someone mostly writes in, from their last 20 posts and comments (needs at least 2 sure ones). */
  writesIn(profileId: string): LangCode | undefined {
    const mine: Array<{ at: string; lang: DetectedLang }> = [];
    for (const p of this.posts) {
      if (p.authorId === profileId) mine.push({ at: p.createdAt, lang: p.lang });
      for (const c of p.comments) if (c.authorId === profileId) mine.push({ at: c.createdAt, lang: c.lang });
    }
    const recent = mine.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 20).filter((x) => x.lang !== 'und');
    if (recent.length < 2) return undefined;
    const n = new Map<LangCode, number>();
    for (const x of recent) n.set(x.lang as LangCode, (n.get(x.lang as LangCode) ?? 0) + 1);
    const [lang, count] = [...n.entries()].sort((a, b) => b[1] - a[1])[0]!;
    return count / recent.length >= 0.5 ? lang : undefined;
  }

  join(userId: string, input: { handle: string; district: string; bio?: string }): SocialProfile {
    const user = this.svc.getUser(userId);
    if (!isMalawiMobile(user.phone)) throw new PeyaError('not_malawian', 'Ticheze Malawi is for Malawian accounts. Your wallet needs a +265 Airtel or TNM number.', 403);
    const existing = this.personOf(userId);
    if (existing) return existing;
    const handle = this.checkHandle(input.handle);
    const profile: SocialProfile = {
      id: this.id('prf'),
      kind: 'person',
      handle,
      name: user.name,
      district: district(input.district),
      bio: (input.bio ?? '').trim().slice(0, 160),
      userId,
      verifiedBy: `Malawian mobile number ${maskPhone(user.phone)}`,
      verified: true,
      joinedAt: this.iso(),
      hue: hueOf(handle),
    };
    this.profiles.set(profile.id, profile);
    this.follows.set(profile.id, new Set());
    return profile;
  }

  /** Start a business page. It can post once its .mw email is confirmed. */
  createPage(userId: string, input: { name: string; handle: string; district: string; category: string; email: string; bio?: string }): { page: SocialProfile; demoCode?: string } {
    this.requirePerson(userId);
    if (!isMwEmail(input.email)) throw new PeyaError('not_mw_email', 'Business pages need an email on a .mw domain, such as info@yourshop.co.mw');
    const mine = [...this.profiles.values()].filter((p) => p.ownerUserId === userId);
    if (mine.length >= 3) throw new PeyaError('too_many_pages', 'You can run up to 3 business pages');
    const handle = this.checkHandle(input.handle);
    const page: SocialProfile = {
      id: this.id('biz'),
      kind: 'business',
      handle,
      name: input.name.trim().slice(0, 60),
      district: district(input.district),
      bio: (input.bio ?? '').trim().slice(0, 160),
      ownerUserId: userId,
      userId,
      businessCategory: input.category.trim().slice(0, 40),
      verifiedBy: `Email at ${input.email.trim().toLowerCase().split('@')[1]}`,
      verified: false,
      joinedAt: this.iso(),
      hue: hueOf(handle),
    };
    if (!page.name) throw new PeyaError('bad_request', 'Give the business a name');
    const code = String(parseInt(hashHex(`ticheze:${page.id}:${input.email}:${this.now().getTime()}`).slice(0, 8), 16) % 1_000_000).padStart(6, '0');
    this.pendingCodes.set(page.id, code);
    this.profiles.set(page.id, page);
    this.follows.set(page.id, new Set());
    // In production the code goes by email only.
    return { page, demoCode: this.revealCodes ? code : undefined };
  }

  confirmPage(userId: string, pageId: string, code: string): SocialProfile {
    const page = this.myAccount(userId, pageId);
    if (page.verified) return page;
    if (this.pendingCodes.get(page.id) !== code.trim()) throw new PeyaError('wrong_code', 'That code is not right. Check the email we sent.');
    page.verified = true;
    this.pendingCodes.delete(page.id);
    return page;
  }

  follow(userId: string, targetId: string): { following: boolean; followers: number } {
    const me = this.requirePerson(userId);
    const target = this.getProfile(targetId);
    if (target.id === me.id) throw new PeyaError('bad_request', 'You cannot follow yourself');
    const set = this.follows.get(me.id) ?? new Set<string>();
    this.follows.set(me.id, set);
    const following = !set.has(target.id);
    if (following) set.add(target.id);
    else set.delete(target.id);
    return { following, followers: this.followerCount(target.id) };
  }

  profile(userId: string, handleOrId: string): ProfileView {
    const viewer = this.personOf(userId);
    const p = [...this.profiles.values()].find((x) => x.id === handleOrId || x.handle === handleOrId.toLowerCase());
    if (!p) throw new PeyaError('not_found', 'No such Ticheze account', 404);
    return {
      profile: { ...author(p), bio: p.bio, joinedAt: p.joinedAt, verifiedBy: p.verifiedBy },
      followers: this.followerCount(p.id),
      following: this.follows.get(p.id)?.size ?? 0,
      followedByMe: !!viewer && !!this.follows.get(viewer.id)?.has(p.id),
      posts: this.posts.filter((x) => x.authorId === p.id && (x.status === 'live' || this.owns(userId, x.authorId))).slice().reverse().map((x) => this.view(x, userId)),
    };
  }

  // ---------- feed and stories ----------

  feed(userId: string, opts: { tab?: 'for_you' | 'following' | 'district' | 'now'; district?: string; category?: string; tag?: string; limit?: number } = {}): PostView[] {
    const me = this.personOf(userId);
    const following = me ? this.follows.get(me.id) ?? new Set<string>() : new Set<string>();
    const d = opts.district ?? me?.district;
    const since = new Date(this.now().getTime() - 24 * HOUR).toISOString();
    return this.posts
      // "Happening now": the last 24 hours, newest first, in a district when one is given.
      .filter((p) => (opts.tab === 'now' ? p.createdAt >= since && (!opts.district || p.district === opts.district) : true))
      .filter((p) => p.status === 'live' || this.owns(userId, p.authorId))
      .filter((p) => (opts.tab === 'following' ? following.has(p.authorId) || this.owns(userId, p.authorId) : true))
      .filter((p) => (opts.tab === 'district' ? p.district === d : true))
      .filter((p) => (opts.category ? p.category === opts.category : true))
      .filter((p) => (opts.tag ? p.tags.includes(opts.tag.toLowerCase().replace(/^#/, '')) : true))
      .slice()
      .reverse()
      .slice(0, Math.min(opts.limit ?? 50, 100))
      .map((p) => this.view(p, userId));
  }

  /** Live posts for people who are not signed in (the Ticheze Malawi website). Read-only. */
  publicFeed(opts: { district?: string; category?: string; tag?: string; limit?: number } = {}): PostView[] {
    return this.feed(PUBLIC_VIEWER, { ...opts, district: opts.district, tab: opts.district ? 'district' : undefined });
  }

  storyGroups(userId: string): StoryGroup[] {
    const me = this.personOf(userId);
    const now = this.iso();
    const groups = new Map<string, StoryGroup>();
    for (const s of this.stories) {
      if (s.expiresAt <= now) continue;
      const a = this.getProfile(s.authorId);
      const g = groups.get(a.id) ?? { author: author(a), stories: [] };
      const { views, ...rest } = s;
      g.stories.push({ ...rest, seen: !!me && views.includes(me.id) });
      groups.set(a.id, g);
    }
    // Your own first, then unseen, then newest.
    return [...groups.values()].sort((x, y) => {
      const mine = Number(this.owns(userId, y.author.id)) - Number(this.owns(userId, x.author.id));
      if (mine) return mine;
      const unseen = Number(y.stories.some((s) => !s.seen)) - Number(x.stories.some((s) => !s.seen));
      if (unseen) return unseen;
      return (y.stories.at(-1)?.createdAt ?? '').localeCompare(x.stories.at(-1)?.createdAt ?? '');
    });
  }

  viewStory(userId: string, storyId: string): { ok: true } {
    const me = this.requirePerson(userId);
    const s = this.stories.find((x) => x.id === storyId);
    if (!s) throw new PeyaError('not_found', 'That story has gone', 404);
    if (!s.views.includes(me.id)) s.views.push(me.id);
    return { ok: true };
  }

  // ---------- posting ----------

  createPost(
    userId: string,
    input: { text: string; photos?: string[]; district: string; category: string; asPageId?: string; price?: { item: string; unit: string; amount: number }; place?: string },
    idempotencyKey?: string,
  ): PostView {
    return this.once(userId, idempotencyKey, () => {
      const authorId = this.actingAs(userId, input.asPageId);
      const text = input.text.trim();
      const photos = input.photos ?? [];
      if (!text && photos.length === 0) throw new PeyaError('bad_request', 'Write something or add a photo');
      if (text.length > 2000) throw new PeyaError('bad_request', 'Posts can be up to 2,000 characters');
      if (photos.length > 4) throw new PeyaError('bad_request', 'Up to 4 photos a post');
      photos.forEach(checkPhoto);
      const category = categoryOf(input.category);
      let price: PriceReport | undefined;
      if (category === 'prices') {
        if (!input.price) throw new PeyaError('bad_request', 'A market price post needs the item, unit and price');
        const item = input.price.item.trim().toLowerCase().slice(0, 40);
        const unit = input.price.unit.trim().toLowerCase().slice(0, 20);
        if (!item || !unit || !Number.isSafeInteger(input.price.amount) || input.price.amount <= 0) throw new PeyaError('bad_request', 'Give the item, unit and a price above zero');
        price = { item, unit, amount: input.price.amount };
      }
      const place = input.place?.trim().replace(/\s+/g, ' ').slice(0, 60) || undefined;
      const post = this.makePost(authorId, { text, photos, district: input.district, category, price, place }, this.iso());
      this.posts.push(post);
      return this.view(post, userId);
    });
  }

  addStory(userId: string, input: { photo: string; caption?: string; asPageId?: string }): StoryGroup[] {
    const authorId = this.actingAs(userId, input.asPageId);
    checkPhoto(input.photo);
    const today = this.stories.filter((s) => s.authorId === authorId && s.createdAt > new Date(this.now().getTime() - 24 * HOUR).toISOString());
    if (today.length >= 10) throw new PeyaError('too_many_stories', 'Up to 10 stories a day');
    const at = this.now().getTime();
    this.stories.push({ id: this.id('sty'), authorId, photo: input.photo, caption: (input.caption ?? '').trim().slice(0, 140), createdAt: new Date(at).toISOString(), expiresAt: new Date(at + 24 * HOUR).toISOString(), views: [] });
    return this.storyGroups(userId);
  }

  like(userId: string, postId: string): PostView {
    const me = this.requirePerson(userId);
    const post = this.getPost(postId);
    const i = post.likes.indexOf(me.id);
    if (i >= 0) post.likes.splice(i, 1);
    else {
      post.likes.push(me.id);
      this.engage(post, me, 'like');
    }
    return this.view(post, userId);
  }

  comment(userId: string, postId: string, text: string): PostView {
    const me = this.requirePerson(userId);
    const post = this.getPost(postId);
    const t = text.trim();
    if (!t) throw new PeyaError('bad_request', 'Write a comment');
    if (t.length > 500) throw new PeyaError('bad_request', 'Comments can be up to 500 characters');
    post.comments.push({ id: this.id('cmt'), authorId: me.id, text: t, createdAt: this.iso(), ...langOf(t) });
    if (t.length >= BONUS_RULES.minCommentLength) this.engage(post, me, 'comment');
    return this.view(post, userId);
  }

  report(userId: string, postId: string): PostView {
    const me = this.requirePerson(userId);
    const post = this.getPost(postId);
    if (post.authorId === me.id) throw new PeyaError('bad_request', 'You cannot report your own post');
    if (!post.reports.includes(me.id)) post.reports.push(me.id);
    if (post.reports.length >= BONUS_RULES.holdAfterReports && post.status === 'live') {
      post.status = 'held';
      post.noBonus = 'Held for review after reports from the community';
      // Points not yet paid out from a held post are frozen.
      for (const e of this.events) if (e.postId === post.id) e.void = true;
    }
    return this.view(post, userId);
  }

  /**
   * Demo helper: a few established sample members like and comment on your
   * post, so you can see the bonus work end to end.
   */
  simulateEngagement(userId: string, postId: string): PostView {
    const post = this.getPost(postId);
    if (!this.owns(userId, post.authorId)) throw new PeyaError('forbidden', 'Only for your own posts', 403);
    const cutoff = new Date(this.now().getTime() - BONUS_RULES.engagerMinAgeHours * HOUR).toISOString();
    const crowd = [...this.profiles.values()].filter((p) => p.kind === 'person' && !p.userId && p.joinedAt <= cutoff).slice(0, 4);
    const lines = ['Zikomo for sharing this!', 'Very useful for us here, thank you.', 'Good to know. Sharing with my group.', 'Tikuthokoza, keep posting!'];
    crowd.forEach((p, i) => {
      if (!post.likes.includes(p.id)) {
        post.likes.push(p.id);
        this.engage(post, p, 'like');
      }
      if (i < 2) {
        post.comments.push({ id: this.id('cmt'), authorId: p.id, text: lines[i]!, createdAt: this.iso(), ...langOf(lines[i]!) });
        this.engage(post, p, 'comment');
      }
    });
    return this.view(post, userId);
  }

  // ---------- bonus ----------

  claimBonus(userId: string, accountId: string, idempotencyKey?: string): { txn: Txn; claim: BonusClaim; bonus: BonusSummary } {
    return this.once(userId, idempotencyKey, () => {
      const acct = this.myAccount(userId, accountId);
      const s = this.bonusSummary(acct);
      if (s.available < BONUS_RULES.minClaimPoints) throw new PeyaError('below_minimum', `You can claim from ${BONUS_RULES.minClaimPoints} points`);
      const amount = s.available * BONUS_RULES.tambalaPerPoint;
      if (this.poolSpent + amount > this.poolBudget) throw new PeyaError('pool_empty', 'The bonus pool is used up for this month. Your points stay safe.', 409);
      const user = this.svc.getUser(userId);
      const txn = this.svc.transfer({
        kind: 'social_bonus',
        fromAccount: POOL,
        from: { id: POOL, name: 'Ticheze Malawi bonus' },
        toAccount: user.id,
        to: { id: user.id, name: user.name },
        amount,
        reference: `TCZ ${acct.handle}`,
      });
      this.poolSpent += amount;
      const claim: BonusClaim = { id: this.id('clm'), accountId: acct.id, points: s.available, amount, txnId: txn.id, at: this.iso() };
      this.claims.push(claim);
      return { txn, claim, bonus: this.bonusSummary(acct) };
    });
  }

  bonusSummary(acct: SocialProfile): BonusSummary {
    const mine = this.events.filter((e) => e.accountId === acct.id);
    const live = mine.filter((e) => !e.void);
    const earned = live.reduce((a, e) => a + e.points, 0);
    const claimed = this.claims.filter((c) => c.accountId === acct.id).reduce((a, c) => a + c.points, 0);
    const available = Math.max(0, earned - claimed);
    const today = this.day(this.iso());
    const month = today.slice(0, 7);
    const earnedToday = mine.filter((e) => this.day(e.at) === today).reduce((a, e) => a + e.points, 0);
    const earnedThisMonth = mine.filter((e) => this.day(e.at).startsWith(month)).reduce((a, e) => a + e.points, 0);
    return {
      accountId: acct.id,
      handle: acct.handle,
      name: acct.name,
      kind: acct.kind,
      available,
      availableAmount: available * BONUS_RULES.tambalaPerPoint,
      earnedToday,
      dailyCap: BONUS_RULES.dailyCap[acct.kind],
      earnedThisMonth,
      monthlyCap: BONUS_RULES.monthlyCap[acct.kind],
      rewardedPostsToday: this.posts.filter((p) => p.authorId === acct.id && p.rewarded && this.day(p.createdAt) === today).length,
      canClaim: acct.verified && available >= BONUS_RULES.minClaimPoints,
      events: mine.slice(-30).reverse(),
      claims: this.claims.filter((c) => c.accountId === acct.id).slice().reverse(),
    };
  }

  // ---------- Malawi pulse ----------

  pulse(days = 30): Pulse {
    const since = new Date(this.now().getTime() - days * 24 * HOUR).toISOString();
    const posts = this.posts.filter((p) => p.status === 'live' && p.createdAt >= since);
    const min = BONUS_RULES.minGroupAuthors;
    const group = <K extends string>(keyOf: (p: SocialPost) => K[]) => {
      const m = new Map<K, { posts: number; authors: Set<string> }>();
      for (const p of posts) {
        for (const k of keyOf(p)) {
          const g = m.get(k) ?? { posts: 0, authors: new Set<string>() };
          g.posts++;
          g.authors.add(p.authorId);
          m.set(k, g);
        }
      }
      return [...m.entries()].filter(([, g]) => g.authors.size >= min).map(([k, g]) => ({ key: k, posts: g.posts })).sort((a, b) => b.posts - a.posts);
    };
    const prices = new Map<string, { item: string; unit: string; district: string; amounts: number[]; reporters: Set<string> }>();
    for (const p of posts) {
      if (!p.price) continue;
      const k = `${p.price.item}|${p.price.unit}|${p.district}`;
      const g = prices.get(k) ?? { item: p.price.item, unit: p.price.unit, district: p.district, amounts: [], reporters: new Set<string>() };
      g.amounts.push(p.price.amount);
      g.reporters.add(p.authorId);
      prices.set(k, g);
    }
    return {
      since: since.slice(0, 10),
      posts: posts.length,
      creators: new Set(posts.map((p) => p.authorId)).size,
      districts: group((p) => [p.district]).map((g) => ({ district: g.key, posts: g.posts })),
      categories: group((p) => [p.category]).map((g) => ({ category: g.key, posts: g.posts })),
      tags: group((p) => p.tags).slice(0, 10).map((g) => ({ tag: g.key, posts: g.posts })),
      prices: [...prices.values()]
        .filter((g) => g.reporters.size >= BONUS_RULES.minPriceReporters)
        .map((g) => ({ item: g.item, unit: g.unit, district: g.district, median: median(g.amounts), reports: g.amounts.length }))
        .sort((a, b) => a.item.localeCompare(b.item) || a.district.localeCompare(b.district)),
      note: `Anonymised. Counts only, never names. A district, topic or tag shows once ${min} or more different people have posted about it in the last ${days} days.`,
      languages: this.languagePulse(posts, since, min),
    };
  }

  private languagePulse(posts: SocialPost[], since: string, min: number): LanguagePulse {
    type Item = { author: string; district: District; lang: DetectedLang; mixed: boolean };
    const items: Item[] = [];
    for (const p of posts) {
      if (p.text.trim()) items.push({ author: p.authorId, district: p.district, lang: p.lang, mixed: !!p.mixedWith });
      for (const c of p.comments) {
        if (c.createdAt < since) continue;
        const who = this.profiles.get(c.authorId);
        if (who) items.push({ author: c.authorId, district: who.district, lang: c.lang, mixed: !!c.mixedWith });
      }
    }
    const share = (n: number, of: number) => (of ? Math.round((n / of) * 1000) / 10 : 0);
    // Count items per language, keeping only languages written by at least `min` different people.
    const tally = (list: Item[]) => {
      const m = new Map<DetectedLang, { items: number; people: Set<string> }>();
      for (const x of list) {
        const g = m.get(x.lang) ?? { items: 0, people: new Set<string>() };
        g.items++;
        g.people.add(x.author);
        m.set(x.lang, g);
      }
      const shown = [...m.entries()].filter(([, g]) => g.people.size >= min);
      const kept = shown.reduce((a, [, g]) => a + g.items, 0);
      return { kept, hidden: list.length - kept, rows: shown.map(([lang, g]) => ({ lang, items: g.items, share: share(g.items, list.length) })).sort(byItems) };
    };
    const byItems = (a: { items: number }, b: { items: number }) => b.items - a.items;
    const national = tally(items);
    let hidden = 0;
    const regions = REGIONS.map((region) => {
      const t = tally(items.filter((x) => regionOf(x.district) === region));
      hidden += t.hidden;
      return { region, items: t.kept + t.hidden, langs: t.rows };
    }).filter((r) => r.langs.length > 0);
    const districts = DISTRICTS.map((district) => {
      const list = items.filter((x) => x.district === district);
      const t = tally(list);
      return { district, region: regionOf(district), items: list.length, langs: t.rows.map(({ lang, share: s }) => ({ lang, share: s })) };
    })
      .filter((d) => d.langs.length > 0)
      .sort(byItems);
    return {
      items: items.length,
      national: national.rows,
      regions,
      districts,
      mixedShare: share(items.filter((x) => x.mixed).length, items.length),
      hidden,
      note: `Languages are detected automatically on the device, from the words people write. A language shows in a region or district once ${min} or more different people have written in it there. Tumbuka and Yao are fair; Lomwe, Sena and Tonga are experimental.`,
    };
  }

  // ---------- internals ----------

  /** Count a like or comment towards the author's bonus, if it passes every check. */
  private engage(post: SocialPost, from: SocialProfile, kind: 'like' | 'comment'): void {
    const authorAcct = this.getProfile(post.authorId);
    if (post.status !== 'live' || post.noBonus) return;
    if (!this.eligibleEngager(from, authorAcct)) return;
    const mark = `${kind}:${from.id}`;
    if (post.counted.includes(mark)) return;
    const pairKey = `${from.id}>${authorAcct.id}@${this.day(this.iso())}`;
    const n = this.pairs.get(pairKey) ?? 0;
    if (n >= BONUS_RULES.pairDailyLimit) return;
    this.pairs.set(pairKey, n + 1);
    post.counted.push(mark);
    if (!post.confirmedBy.includes(from.id)) post.confirmedBy.push(from.id);

    if (!post.rewarded && post.confirmedBy.length >= BONUS_RULES.confirmations) {
      const today = this.day(this.iso());
      const rewardedToday = this.posts.filter((p) => p.authorId === authorAcct.id && p.rewarded && this.day(p.createdAt) === today).length;
      if (rewardedToday >= BONUS_RULES.maxRewardedPostsPerDay) {
        post.noBonus = `Only ${BONUS_RULES.maxRewardedPostsPerDay} posts a day earn the post bonus`;
      } else {
        post.rewarded = true;
        const pts = BONUS_RULES.post + (post.photos.length ? BONUS_RULES.photo : 0) + (DATA_CATEGORIES.includes(post.category) ? BONUS_RULES.dataPost : 0);
        this.award(authorAcct, pts, DATA_CATEGORIES.includes(post.category) ? `Local ${CATEGORY_LABEL[post.category].toLowerCase()} post confirmed by the community` : 'Local post confirmed by the community', post.id);
      }
    }
    this.award(authorAcct, kind === 'like' ? BONUS_RULES.like : BONUS_RULES.comment, kind === 'like' ? `Like from ${from.handle}` : `Comment from ${from.handle}`, post.id);
  }

  private eligibleEngager(from: SocialProfile, to: SocialProfile): boolean {
    if (from.kind !== 'person' || !from.verified) return false;
    if (from.id === to.id) return false;
    // Liking your own business page's posts doesn't count.
    if (to.ownerUserId && from.userId === to.ownerUserId) return false;
    const age = this.now().getTime() - new Date(from.joinedAt).getTime();
    return age >= BONUS_RULES.engagerMinAgeHours * HOUR;
  }

  private award(acct: SocialProfile, points: number, reason: string, postId?: string): void {
    if (!acct.verified || points <= 0) return;
    const today = this.day(this.iso());
    const month = today.slice(0, 7);
    const mine = this.events.filter((e) => e.accountId === acct.id);
    const dayLeft = BONUS_RULES.dailyCap[acct.kind] - mine.filter((e) => this.day(e.at) === today).reduce((a, e) => a + e.points, 0);
    const monthLeft = BONUS_RULES.monthlyCap[acct.kind] - mine.filter((e) => this.day(e.at).startsWith(month)).reduce((a, e) => a + e.points, 0);
    const grant = Math.min(points, dayLeft, monthLeft);
    if (grant <= 0) return;
    this.events.push({ id: this.id('bon'), accountId: acct.id, at: this.iso(), points: grant, reason: grant < points ? `${reason} (cap reached)` : reason, postId });
  }

  private makePost(authorId: string, input: { text: string; photos: string[]; district: string; category: PostCategory; price?: PriceReport; place?: string }, createdAt: string): SocialPost {
    const normalized = input.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const contentHash = normalized ? hashHex(`post:${normalized}`).slice(0, 24) : hashHex(`photos:${input.photos.join('|')}`).slice(0, 24);
    let noBonus: string | undefined;
    const acct = this.getProfile(authorId);
    if (!acct.verified) noBonus = 'Confirm the business email to earn';
    else if (input.text.length < BONUS_RULES.minTextLength && input.photos.length === 0) noBonus = `Posts earn when they have a photo or at least ${BONUS_RULES.minTextLength} characters`;
    else if (this.posts.some((p) => p.contentHash === contentHash)) noBonus = 'Looks the same as an earlier post, so it does not earn';
    return {
      id: this.id('pst'),
      authorId,
      text: input.text,
      photos: input.photos,
      district: district(input.district),
      category: input.category,
      tags: [...new Set((input.text.match(/#[\p{L}0-9_]{2,30}/gu) ?? []).map((t) => t.slice(1).toLowerCase()))].slice(0, 10),
      price: input.price,
      place: input.place,
      createdAt,
      ...langOf(input.text),
      likes: [],
      comments: [],
      reports: [],
      status: 'live',
      noBonus,
      contentHash,
      confirmedBy: [],
      rewarded: false,
      counted: [],
    };
  }

  private view(p: SocialPost, userId: string): PostView {
    const me = this.personOf(userId);
    const mine = this.owns(userId, p.authorId);
    const pts = mine ? this.events.filter((e) => e.postId === p.id && !e.void).reduce((a, e) => a + e.points, 0) : 0;
    return {
      id: p.id,
      author: author(this.getProfile(p.authorId)),
      text: p.text,
      photos: p.photos,
      district: p.district,
      category: p.category,
      tags: p.tags,
      price: p.price,
      place: p.place,
      createdAt: p.createdAt,
      lang: p.lang,
      mixedWith: p.mixedWith,
      likeCount: p.likes.length,
      likedByMe: !!me && p.likes.includes(me.id),
      commentCount: p.comments.length,
      comments: p.comments.slice(-3).map((c) => ({ ...c, author: author(this.getProfile(c.authorId)) })),
      status: p.status,
      mine,
      reportedByMe: !!me && p.reports.includes(me.id),
      earning: mine
        ? {
            points: pts,
            confirmed: Math.min(p.confirmedBy.length, BONUS_RULES.confirmations),
            needed: BONUS_RULES.confirmations,
            note: p.noBonus ?? (p.rewarded ? undefined : `Earns once ${BONUS_RULES.confirmations} people like or comment`),
          }
        : undefined,
    };
  }

  private actingAs(userId: string, asPageId?: string): string {
    const me = this.requirePerson(userId);
    if (!asPageId) return me.id;
    const page = this.myAccount(userId, asPageId);
    if (!page.verified) throw new PeyaError('page_not_verified', 'Confirm the business email before posting as this page');
    return page.id;
  }

  private requirePerson(userId: string): SocialProfile {
    const p = this.personOf(userId);
    if (!p) throw new PeyaError('not_joined', 'Join Ticheze Malawi first', 403);
    return p;
  }

  private personOf(userId: string): SocialProfile | undefined {
    return [...this.profiles.values()].find((p) => p.kind === 'person' && p.userId === userId);
  }

  private myAccount(userId: string, accountId: string): SocialProfile {
    const a = this.profiles.get(accountId);
    if (!a || !this.owns(userId, a.id)) throw new PeyaError('not_found', 'Account not found', 404);
    return a;
  }

  private owns(userId: string, profileId: string): boolean {
    const p = this.profiles.get(profileId);
    return !!p && (p.kind === 'person' ? p.userId === userId : p.ownerUserId === userId);
  }

  private getProfile(id: string): SocialProfile {
    const p = this.profiles.get(id);
    if (!p) throw new PeyaError('not_found', 'No such Ticheze account', 404);
    return p;
  }

  private getPost(id: string): SocialPost {
    const p = this.posts.find((x) => x.id === id);
    if (!p) throw new PeyaError('not_found', 'Post not found', 404);
    return p;
  }

  private followerCount(id: string): number {
    let n = 0;
    for (const set of this.follows.values()) if (set.has(id)) n++;
    return n;
  }

  private checkHandle(raw: string): string {
    const handle = toHandle(raw);
    if (!/^[a-z0-9_]{3,24}\.mw$/.test(handle)) throw new PeyaError('bad_handle', 'Handles are 3 to 24 letters, numbers or _, and end in .mw');
    if (['ticheze.mw', 'mobipeya.mw', 'admin.mw', 'support.mw', 'malawi.mw', 'gov.mw'].includes(handle)) throw new PeyaError('handle_taken', 'That handle is reserved');
    if ([...this.profiles.values()].some((p) => p.handle === handle)) throw new PeyaError('handle_taken', 'That handle is taken');
    return handle;
  }

  private once<T>(userId: string, key: string | undefined, run: () => T): T {
    if (!key) return run();
    const k = `${userId}:${key}`;
    if (this.done.has(k)) return this.done.get(k) as T;
    const out = run();
    this.done.set(k, out);
    return out;
  }

  private iso(): string {
    return this.now().toISOString();
  }

  /** Calendar day in Malawi (UTC+2), so caps reset at local midnight. */
  private day(iso: string): string {
    return new Date(new Date(iso).getTime() + 2 * HOUR).toISOString().slice(0, 10);
  }

  private id(prefix: string): string {
    return `${prefix}_${String(++this.seq).padStart(6, '0')}`;
  }
}

function langOf(text: string): { lang: DetectedLang; mixedWith?: LangCode } {
  const g = detectLanguage(text);
  return g.mixedWith ? { lang: g.lang, mixedWith: g.mixedWith } : { lang: g.lang };
}

function author(p: SocialProfile): AuthorView {
  return { id: p.id, kind: p.kind, handle: p.handle, name: p.name, district: p.district, verified: p.verified, hue: p.hue, businessCategory: p.businessCategory };
}

function district(v: string): District {
  const d = DISTRICTS.find((x) => x.toLowerCase() === v.trim().toLowerCase());
  if (!d) throw new PeyaError('bad_request', 'Pick a district in Malawi');
  return d;
}

function categoryOf(v: string): PostCategory {
  if (!(v in CATEGORY_LABEL)) throw new PeyaError('bad_request', 'Pick a topic');
  return v as PostCategory;
}

function checkPhoto(p: string): void {
  if (/^scene:[a-z]+$/.test(p)) return;
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p)) throw new PeyaError('bad_request', 'Photos must be JPEG, PNG or WebP');
  if (p.length > 450_000) throw new PeyaError('bad_request', 'That photo is too large');
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
}

function hueOf(s: string): number {
  return parseInt(hashHex(s).slice(0, 4), 16) % 360;
}

function maskPhone(phone: string): string {
  const n = normalizePhone(phone);
  return `+265 ${n.slice(1, 3)}••• ••${n.slice(-2)}`;
}
