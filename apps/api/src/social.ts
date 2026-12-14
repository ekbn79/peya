import type { Express, Request, RequestHandler, Response } from 'express';
import { detectLanguage, PeyaError, upcomingEvents, type SocialService } from '@peya/core';
import { body, int, str } from './app';

interface Deps {
  social: SocialService;
  /** The signed-in user's id, or a 401. */
  principal: (req: Request) => string;
  route: (fn: (req: Request, res: Response) => unknown) => RequestHandler;
  idem: (req: Request) => string | undefined;
}

const TABS = ['for_you', 'following', 'district', 'now'] as const;

/** Ticheze Malawi: feed, stories, business pages, bonus and Malawi pulse. Every route needs a user session, except /api/social/public/* for the website. */
export function registerSocialRoutes(app: Express, { social, principal, route, idem }: Deps) {
  const opt = (v: unknown, name: string, max: number) => (v === undefined || v === '' ? undefined : str(v, name, max));
  const photos = (v: unknown): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((p) => typeof p !== 'string')) throw new PeyaError('bad_request', 'photos must be a list of image data URLs');
    return v as string[];
  };
  const id = (req: Request) => String(req.params.id).slice(0, 40);

  // Read-only, no sign-in: the Ticheze Malawi website shows these to anyone.
  app.get('/api/social/public/feed', route((req) => social.publicFeed({
    district: opt(req.query.district, 'district', 20),
    category: opt(req.query.category, 'category', 20),
    tag: opt(req.query.tag, 'tag', 31),
    limit: req.query.limit === undefined ? undefined : int(req.query.limit, 'limit'),
  })));
  app.get('/api/social/public/events', route(() => upcomingEvents(social.publicFeed({ limit: 100 }), new Date())));

  app.get('/api/social/me', route((req) => social.me(principal(req))));
  app.post('/api/social/join', route((req) => {
    const b = body(req);
    return social.join(principal(req), { handle: str(b.handle, 'handle', 30), district: str(b.district, 'district', 20), bio: opt(b.bio, 'bio', 160) });
  }));

  app.get('/api/social/feed', route((req) => {
    const q = req.query;
    const tab = q.tab === undefined ? undefined : (TABS as readonly string[]).includes(String(q.tab)) ? (String(q.tab) as (typeof TABS)[number]) : undefined;
    return social.feed(principal(req), {
      tab,
      district: opt(q.district, 'district', 20),
      category: opt(q.category, 'category', 20),
      tag: opt(q.tag, 'tag', 31),
      limit: q.limit === undefined ? undefined : int(q.limit, 'limit'),
    });
  }));
  app.post('/api/social/posts', route((req) => {
    const b = body(req);
    let price: { item: string; unit: string; amount: number } | undefined;
    if (b.price !== undefined) {
      if (!b.price || typeof b.price !== 'object') throw new PeyaError('bad_request', 'price must be an object');
      const p = b.price as Record<string, unknown>;
      price = { item: str(p.item, 'price.item', 40), unit: str(p.unit, 'price.unit', 20), amount: int(p.amount, 'price.amount') };
    }
    return social.createPost(principal(req), {
      text: typeof b.text === 'string' ? b.text.slice(0, 2001) : '',
      photos: photos(b.photos),
      district: str(b.district, 'district', 20),
      category: str(b.category, 'category', 20),
      asPageId: opt(b.asPageId, 'asPageId', 40),
      price,
      place: opt(b.place, 'place', 60),
    }, idem(req));
  }));
  app.post('/api/social/posts/:id/like', route((req) => social.like(principal(req), id(req))));
  app.post('/api/social/posts/:id/comments', route((req) => social.comment(principal(req), id(req), str(body(req).text, 'text', 500))));
  app.post('/api/social/posts/:id/report', route((req) => social.report(principal(req), id(req))));
  app.post('/api/social/posts/:id/simulate-engagement', route((req) => social.simulateEngagement(principal(req), id(req))));

  app.get('/api/social/stories', route((req) => social.storyGroups(principal(req))));
  app.post('/api/social/stories', route((req) => {
    const b = body(req);
    return social.addStory(principal(req), { photo: str(b.photo, 'photo', 450_000), caption: opt(b.caption, 'caption', 140), asPageId: opt(b.asPageId, 'asPageId', 40) });
  }));
  app.post('/api/social/stories/:id/view', route((req) => social.viewStory(principal(req), id(req))));

  app.get('/api/social/profiles/:handle', route((req) => social.profile(principal(req), String(req.params.handle).slice(0, 40))));
  app.post('/api/social/follow', route((req) => social.follow(principal(req), str(body(req).targetId, 'targetId', 40))));

  app.post('/api/social/pages', route((req) => {
    const b = body(req);
    return social.createPage(principal(req), {
      name: str(b.name, 'name', 60),
      handle: str(b.handle, 'handle', 30),
      district: str(b.district, 'district', 20),
      category: str(b.category, 'category', 40),
      email: str(b.email, 'email', 120),
      bio: opt(b.bio, 'bio', 160),
    });
  }));
  app.post('/api/social/pages/:id/confirm', route((req) => social.confirmPage(principal(req), id(req), str(body(req).code, 'code', 12))));

  app.post('/api/social/bonus/claim', route((req) => social.claimBonus(principal(req), str(body(req).accountId, 'accountId', 40), idem(req))));
  app.get('/api/social/pulse', route((req) => {
    principal(req);
    return social.pulse();
  }));
  /** Which language a piece of text is in (the same offline model the app runs on the phone). */
  app.post('/api/social/language', route((req) => {
    principal(req);
    return detectLanguage(str(body(req).text, 'text', 2000));
  }));
}
