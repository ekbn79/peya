import {
  createDemoSocial,
  upcomingEvents,
  type DetectedEvent,
  type BonusClaim,
  type BonusSummary,
  type PeyaService,
  type PostView,
  type ProfileView,
  type Pulse,
  type SocialMe,
  type SocialProfile,
  type SocialService,
  type StoryGroup,
  type Txn,
} from '@peya/core';
import { client } from './api';

export type FeedTab = 'now' | 'for_you' | 'following' | 'district';
export type NewPost = { text: string; photos: string[]; district: string; category: string; asPageId?: string; price?: { item: string; unit: string; amount: number }; place?: string };
export type NewPage = { name: string; handle: string; district: string; category: string; email: string; bio?: string };

/** Ticheze Malawi calls: over HTTP, or against the in-browser demo service. */
export interface SocialClient {
  me(): Promise<SocialMe>;
  join(input: { handle: string; district: string; bio?: string }): Promise<SocialProfile>;
  feed(opts: { tab?: FeedTab; tag?: string; category?: string }): Promise<PostView[]>;
  post(input: NewPost, key: string): Promise<PostView>;
  like(postId: string): Promise<PostView>;
  comment(postId: string, text: string): Promise<PostView>;
  report(postId: string): Promise<PostView>;
  simulate(postId: string): Promise<PostView>;
  stories(): Promise<StoryGroup[]>;
  addStory(photo: string, caption: string, asPageId?: string): Promise<StoryGroup[]>;
  viewStory(id: string): Promise<{ ok: true }>;
  profile(handle: string): Promise<ProfileView>;
  follow(targetId: string): Promise<{ following: boolean; followers: number }>;
  createPage(input: NewPage): Promise<{ page: SocialProfile; demoCode?: string }>;
  confirmPage(pageId: string, code: string): Promise<SocialProfile>;
  claim(accountId: string, key: string): Promise<{ txn: Txn; claim: BonusClaim; bonus: BonusSummary }>;
  pulse(): Promise<Pulse>;
}

type Call = <T>(path: string, init?: { method?: string; body?: unknown; auth?: 'user' | 'merchant'; key?: string }) => Promise<T>;
type Local = { withUser<T>(fn: (s: PeyaService, userId: string) => T): Promise<T> };

function http(call: Call): SocialClient {
  const u = { auth: 'user' as const };
  const p = (id: string) => `/api/social/posts/${encodeURIComponent(id)}`;
  return {
    me: () => call('/api/social/me', u),
    join: (input) => call('/api/social/join', { ...u, body: input }),
    feed: (o) => {
      const q = new URLSearchParams();
      if (o.tab) q.set('tab', o.tab);
      if (o.tag) q.set('tag', o.tag);
      if (o.category) q.set('category', o.category);
      return call(`/api/social/feed?${q}`, u);
    },
    post: (input, key) => call('/api/social/posts', { ...u, body: input, key }),
    like: (id) => call(`${p(id)}/like`, { ...u, body: {} }),
    comment: (id, text) => call(`${p(id)}/comments`, { ...u, body: { text } }),
    report: (id) => call(`${p(id)}/report`, { ...u, body: {} }),
    simulate: (id) => call(`${p(id)}/simulate-engagement`, { ...u, body: {} }),
    stories: () => call('/api/social/stories', u),
    addStory: (photo, caption, asPageId) => call('/api/social/stories', { ...u, body: { photo, caption, asPageId } }),
    viewStory: (id) => call(`/api/social/stories/${encodeURIComponent(id)}/view`, { ...u, body: {} }),
    profile: (handle) => call(`/api/social/profiles/${encodeURIComponent(handle)}`, u),
    follow: (targetId) => call('/api/social/follow', { ...u, body: { targetId } }),
    createPage: (input) => call('/api/social/pages', { ...u, body: input }),
    confirmPage: (id, code) => call(`/api/social/pages/${encodeURIComponent(id)}/confirm`, { ...u, body: { code } }),
    claim: (accountId, key) => call('/api/social/bonus/claim', { ...u, body: { accountId }, key }),
    pulse: () => call('/api/social/pulse', u),
  };
}

const services = new WeakMap<PeyaService, SocialService>();
function soc(s: PeyaService): SocialService {
  let m = services.get(s);
  if (!m) services.set(s, (m = createDemoSocial(s)));
  return m;
}

function local(c: Local): SocialClient {
  const u = <T>(fn: (m: SocialService, id: string) => T) => c.withUser((s, id) => fn(soc(s), id));
  return {
    me: () => u((m, id) => m.me(id)),
    join: (input) => u((m, id) => m.join(id, input)),
    feed: (o) => u((m, id) => m.feed(id, o)),
    post: (input, key) => u((m, id) => m.createPost(id, input, key)),
    like: (postId) => u((m, id) => m.like(id, postId)),
    comment: (postId, text) => u((m, id) => m.comment(id, postId, text)),
    report: (postId) => u((m, id) => m.report(id, postId)),
    simulate: (postId) => u((m, id) => m.simulateEngagement(id, postId)),
    stories: () => u((m, id) => m.storyGroups(id)),
    addStory: (photo, caption, asPageId) => u((m, id) => m.addStory(id, { photo, caption, asPageId })),
    viewStory: (storyId) => u((m, id) => m.viewStory(id, storyId)),
    profile: (handle) => u((m, id) => m.profile(id, handle)),
    follow: (targetId) => u((m, id) => m.follow(id, targetId)),
    createPage: (input) => u((m, id) => m.createPage(id, input)),
    confirmPage: (pageId, code) => u((m, id) => m.confirmPage(id, pageId, code)),
    claim: (accountId, key) => u((m, id) => m.claimBonus(id, accountId, key)),
    pulse: () => u((m) => m.pulse()),
  };
}

export const social: SocialClient =
  client.mode === 'live' ? http((client as unknown as { call: Call }).call.bind(client)) : local(client as unknown as Local);

/** Read-only posts and events for the Ticheze Malawi website: no sign-in needed. */
export const publicSocial: { feed(): Promise<PostView[]>; events(): Promise<DetectedEvent[]> } =
  client.mode === 'live'
    ? {
        feed: () => (client as unknown as { call: Call }).call('/api/social/public/feed?limit=100'),
        events: () => (client as unknown as { call: Call }).call('/api/social/public/events'),
      }
    : {
        feed: () => (client as unknown as { withService<T>(fn: (s: PeyaService) => T): Promise<T> }).withService((s) => soc(s).publicFeed({ limit: 100 })),
        events: () => (client as unknown as { withService<T>(fn: (s: PeyaService) => T): Promise<T> }).withService((s) => upcomingEvents(soc(s).publicFeed({ limit: 100 }), new Date())),
      };
