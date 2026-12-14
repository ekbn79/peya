import { timingSafeEqual } from 'node:crypto';
import type { Express, Request, RequestHandler, Response } from 'express';
import {
  ASSET_TYPES,
  COMMUNITY_KINDS,
  CRYPTO,
  DISTRICTS,
  PeyaError,
  SEVERITIES,
  UPDATE_CATEGORIES,
  type CommunityService,
  type District,
  type LatLng,
  type PayMethod,
} from '@peya/core';
import { body, num, oneOf, sha, str } from './app';

interface Deps {
  community: CommunityService;
  /** The signed-in user's id, or a 401. */
  principal: (req: Request) => string;
  route: (fn: (req: Request, res: Response) => unknown) => RequestHandler;
  idem: (req: Request) => string | undefined;
  /** sha256 of the key the Ticheze Malawi desk sends in X-Desk-Key. */
  deskKeyHash: string;
  /** Let members move national updates on themselves ("simulate review"). Turn off once a real desk works. */
  demoReview: boolean;
}

const METHODS: PayMethod[] = ['wallet', 'airtel', 'tnm', 'mpesa', 'mtn', 'card', ...(Object.keys(CRYPTO) as PayMethod[])];

/** Community spaces. Every route needs a user session, except public announcements and the desk's review. */
export function registerCommunityRoutes(app: Express, { community, principal, route, idem, deskKeyHash, demoReview }: Deps) {
  const id = (req: Request, name = 'id') => String(req.params[name]).slice(0, 40);
  const point = (v: unknown, name: string): LatLng => {
    if (!v || typeof v !== 'object') throw new PeyaError('bad_request', `${name} must be a point`);
    const p = v as Record<string, unknown>;
    return { lat: num(p.lat, `${name}.lat`, -90, 90), lng: num(p.lng, `${name}.lng`, -180, 180) };
  };
  const optPoint = (v: unknown, name: string) => (v === undefined ? undefined : point(v, name));
  const optStr = (v: unknown, name: string, max: number) => (v === undefined || v === '' ? undefined : str(v, name, max));
  const desk = (req: Request) => {
    const given = Buffer.from(sha(String(req.headers['x-desk-key'] ?? '')));
    if (!timingSafeEqual(given, Buffer.from(deskKeyHash))) throw new PeyaError('unauthorized', 'Desk key required', 401);
  };

  // Public: the Ticheze Malawi website and the app home show these to anyone.
  app.get('/api/community/public/announcements', route((req) => community.activeAnnouncements(optStr(req.query.district, 'district', 20))));

  app.get('/api/community', route((req) => community.home(principal(req))));
  app.post('/api/community/register', route((req) => {
    const b = body(req);
    return community.register(principal(req), {
      name: str(b.name, 'name', 60),
      kind: oneOf(b.kind, COMMUNITY_KINDS, 'kind'),
      district: str(b.district, 'district', 20),
      area: str(b.area, 'area', 60),
      center: point(b.center, 'center'),
      radiusKm: num(b.radiusKm, 'radiusKm', 0, 100),
      leaderName: str(b.leaderName, 'leaderName', 60),
    });
  }));
  app.post('/api/community/:id/join', route((req) => community.join(principal(req), id(req), point(body(req).home, 'home'))));
  app.post('/api/community/:id/leave', route((req) => community.leave(principal(req), id(req))));
  app.get('/api/community/:id/pending', route((req) => community.pending(principal(req), id(req))));
  app.post('/api/community/:id/members/:userId/approve', route((req) => community.approveMember(principal(req), id(req), id(req, 'userId'))));
  app.post('/api/community/:id/members/:userId/role', route((req) => community.setRole(principal(req), id(req), id(req, 'userId'), oneOf(body(req).role, ['moderator', 'member'] as const, 'role'))));

  app.get('/api/community/:id/updates', route((req) => community.feed(principal(req), id(req), req.query.category === undefined ? undefined : oneOf(req.query.category, UPDATE_CATEGORIES, 'category'))));
  app.post('/api/community/:id/updates', route((req) => {
    const b = body(req);
    return community.postUpdate(principal(req), id(req), {
      category: oneOf(b.category, UPDATE_CATEGORIES, 'category'),
      severity: oneOf(b.severity, SEVERITIES, 'severity'),
      title: str(b.title, 'title', 80),
      text: str(b.text, 'text', 1000),
      place: optStr(b.place, 'place', 60),
      national: b.national === true,
    });
  }));
  app.post('/api/community/updates/:id/confirm', route((req) => community.confirm(principal(req), id(req))));
  app.post('/api/community/updates/:id/propose', route((req) => community.propose(principal(req), id(req))));
  app.post('/api/community/updates/:id/check', route((req) => community.check(principal(req), id(req))));
  app.post('/api/community/updates/:id/simulate-review', route((req) => {
    if (!demoReview) throw new PeyaError('not_found', 'No such route', 404);
    return community.simulateReview(principal(req), id(req));
  }));
  app.post('/api/community/:id/simulate-approval', route((req) => {
    if (!demoReview) throw new PeyaError('not_found', 'No such route', 404);
    return community.simulateApproval(principal(req), id(req));
  }));
  app.post('/api/community/:id/simulate-member-approval', route((req) => {
    if (!demoReview) throw new PeyaError('not_found', 'No such route', 404);
    return community.simulateMemberApproval(principal(req), id(req));
  }));

  // The Ticheze Malawi desk decides what becomes a national announcement.
  app.post('/api/community/desk/updates/:id/review', route((req) => {
    desk(req);
    const b = body(req);
    const districts = b.districts === undefined ? undefined : Array.isArray(b.districts) ? b.districts.map((d) => oneOf(d, DISTRICTS as readonly District[], 'districts')) : [];
    return community.deskReview(id(req), { approve: b.approve === true, note: optStr(b.note, 'note', 200), confirmedWith: optStr(b.confirmedWith, 'confirmedWith', 80), districts });
  }));

  // ---------- trackers: only the person who registered one can see it ----------

  app.get('/api/community/trackers', route((req) => community.myTrackers(principal(req))));
  app.get('/api/community/trackers/:id', route((req) => community.tracker(principal(req), id(req))));
  app.post('/api/community/trackers/child', route((req) => {
    const b = body(req);
    const school = b.school === undefined ? undefined : { name: str((b.school as Record<string, unknown>)?.name, 'school.name', 40), at: point((b.school as Record<string, unknown>)?.at, 'school.at') };
    return community.registerChild(principal(req), {
      name: str(b.name, 'name', 30),
      age: num(b.age, 'age', 0, 120),
      relation: oneOf(b.relation, ['parent', 'guardian'] as const, 'relation'),
      guardianDeclaration: b.guardianDeclaration === true,
      communityId: optStr(b.communityId, 'communityId', 40),
      home: optPoint(b.home, 'home'),
      school,
    });
  }));
  app.post('/api/community/trackers/:id/pair', route((req) => community.pairChildDevice(principal(req), id(req), str(body(req).code, 'code', 10))));
  app.post('/api/community/trackers/asset', route((req) => {
    const b = body(req);
    return community.registerAsset(principal(req), {
      label: str(b.label, 'label', 60),
      assetType: oneOf(b.assetType, ASSET_TYPES, 'assetType'),
      plate: optStr(b.plate, 'plate', 12),
      communityId: optStr(b.communityId, 'communityId', 40),
      home: optPoint(b.home, 'home'),
      method: b.method === undefined ? 'wallet' : oneOf(b.method, METHODS, 'method'),
      idempotencyKey: idem(req),
    });
  }));
  app.post('/api/community/trackers/:id/alert', route((req) => community.raiseAlert(principal(req), id(req), typeof body(req).details === 'string' ? String(body(req).details).slice(0, 500) : '')));
  app.post('/api/community/trackers/:id/clear', route((req) => community.clearAlert(principal(req), id(req))));
  app.delete('/api/community/trackers/:id', route((req) => community.remove(principal(req), id(req))));
}
