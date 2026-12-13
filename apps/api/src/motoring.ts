import type { Express, Request, RequestHandler, Response } from 'express';
import { CRYPTO, PeyaError, type CoverType, type MotoringService, type PayMethod } from '@peya/core';
import { body, int, oneOf, str } from './app';

interface Deps {
  motoring: MotoringService;
  /** The signed-in user's id, or a 401. */
  principal: (req: Request) => string;
  route: (fn: (req: Request, res: Response) => unknown) => RequestHandler;
  idem: (req: Request) => string | undefined;
}

const METHODS: PayMethod[] = ['wallet', 'airtel', 'tnm', 'mpesa', 'mtn', 'card', ...(Object.keys(CRYPTO) as PayMethod[])];
const COVERS: CoverType[] = ['third_party', 'comprehensive', 'ride', 'parcel'];

/** Insurance and road traffic routes. Every route but verify needs a user session. */
export function registerMotoringRoutes(app: Express, { motoring, principal, route, idem }: Deps) {
  const method = (v: unknown): PayMethod => (v === undefined ? 'wallet' : oneOf(v, METHODS, 'method'));
  const date = (v: unknown, name: string) => {
    const s = str(v, name, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new PeyaError('bad_request', `${name} must be YYYY-MM-DD`);
    return s;
  };

  // Public: what a traffic officer or garage sees when they scan a certificate or receipt.
  app.get('/api/verify/:code', route((req) => motoring.verify(String(req.params.code).slice(0, 80))));

  app.get('/api/motoring', route((req) => motoring.overview(principal(req))));
  app.get('/api/motoring/compliance/:plate', route((req) => {
    principal(req);
    return motoring.compliance(String(req.params.plate).slice(0, 16));
  }));
  app.post('/api/motoring/fees', route((req) => {
    const b = body(req);
    return motoring.quoteFees(principal(req), int(b.amount, 'amount'), method(b.method));
  }));

  app.post('/api/motoring/insurance/quotes', route((req) => {
    const id = principal(req);
    const b = body(req);
    return motoring.quoteInsurance(id, {
      cover: oneOf(b.cover, COVERS, 'cover'),
      vehicleId: b.vehicleId === undefined ? undefined : str(b.vehicleId, 'vehicleId', 40),
      termMonths: b.termMonths === undefined ? undefined : int(b.termMonths, 'termMonths'),
      declaredValue: b.declaredValue === undefined ? undefined : int(b.declaredValue, 'declaredValue'),
      parcel: b.parcel === undefined ? undefined : str(b.parcel, 'parcel', 80),
    });
  }));
  app.post('/api/motoring/insurance/buy', route((req) => {
    const id = principal(req);
    const b = body(req);
    return motoring.buyPolicy(id, str(b.quoteId, 'quoteId', 40), method(b.method), idem(req));
  }));
  app.post('/api/motoring/claims', route((req) => {
    const id = principal(req);
    const b = body(req);
    const photos = b.photos === undefined ? [] : b.photos;
    if (!Array.isArray(photos) || photos.some((p) => typeof p !== 'string')) throw new PeyaError('bad_request', 'photos must be a list of image data URLs');
    return motoring.fileClaim(id, {
      policyId: str(b.policyId, 'policyId', 40),
      incidentDate: date(b.incidentDate, 'incidentDate'),
      description: str(b.description, 'description', 1000),
      amountClaimed: int(b.amountClaimed, 'amountClaimed'),
      photos: photos as string[],
    });
  }));
  app.post('/api/motoring/claims/:id/simulate-review', route((req) => motoring.simulateClaimReview(principal(req), String(req.params.id))));

  app.post('/api/motoring/road-tax', route((req) => {
    const id = principal(req);
    const b = body(req);
    return motoring.payRoadTax(id, str(b.vehicleId, 'vehicleId', 40), int(b.termMonths, 'termMonths'), method(b.method), idem(req));
  }));
  app.post('/api/motoring/cof', route((req) => {
    const id = principal(req);
    const b = body(req);
    return motoring.bookCof(id, str(b.vehicleId, 'vehicleId', 40), str(b.station, 'station', 80), date(b.date, 'date'), method(b.method), idem(req));
  }));
  app.post('/api/motoring/cof/:id/simulate-pass', route((req) => motoring.simulateCofPass(principal(req), String(req.params.id))));
  app.post('/api/motoring/driver-licence', route((req) => {
    const id = principal(req);
    return motoring.renewDriverLicence(id, method(body(req).method), idem(req));
  }));
  app.get('/api/motoring/fines/:reference', route((req) => {
    principal(req);
    return motoring.findFine(String(req.params.reference).slice(0, 24));
  }));
  app.post('/api/motoring/fines/pay', route((req) => {
    const id = principal(req);
    const b = body(req);
    return motoring.payFine(id, str(b.reference, 'reference', 24), method(b.method), idem(req));
  }));
}
