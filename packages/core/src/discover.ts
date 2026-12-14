import { encodeQr } from './emvqr';
import { haversineKm } from './places';
import { DISTRICTS, type District, type PostCategory } from './social';

/**
 * Ticheze Malawi website: find events, places to visit, hospitals and schools
 * around someone, and hand payments over to MobiPeya.
 *
 * The "AI" here runs on the device, with no outside service, like the
 * language detector: it reads Ticheze posts to spot events (what, when, where,
 * how much), understands searches typed in English or Chichewa, and ranks
 * places by distance, what was asked, what the person tends to open and what
 * people are talking about on Ticheze. Each result says why it was picked.
 */

// ---------- places ----------

export type PlaceCategory = 'hospital' | 'clinic' | 'pharmacy' | 'school' | 'college' | 'attraction' | 'nature' | 'museum' | 'lodge' | 'worship' | 'market';
export type PlaceGroup = 'health' | 'education' | 'visit' | 'shopping';

export const PLACE_GROUPS: Record<PlaceGroup, PlaceCategory[]> = {
  health: ['hospital', 'clinic', 'pharmacy'],
  education: ['school', 'college'],
  visit: ['attraction', 'nature', 'museum', 'lodge', 'worship'],
  shopping: ['market'],
};

export const CATEGORY_NAME: Record<PlaceCategory, string> = {
  hospital: 'Hospital',
  clinic: 'Clinic',
  pharmacy: 'Pharmacy',
  school: 'School',
  college: 'College or university',
  attraction: 'Place to visit',
  nature: 'Park or nature',
  museum: 'Museum or heritage',
  lodge: 'Lodge or hotel',
  worship: 'Place of worship',
  market: 'Market',
};

export function groupOf(c: PlaceCategory): PlaceGroup {
  return (Object.keys(PLACE_GROUPS) as PlaceGroup[]).find((g) => PLACE_GROUPS[g].includes(c))!;
}

/** Something that can be paid for with MobiPeya: a ticket, a room, a fee. Amount in tambala. */
export interface Offer {
  id: string;
  title: string;
  amount: number;
  merchantId: string;
  merchantName: string;
  city: string;
  mcc: string;
}

export interface DiscoverPlace {
  id: string;
  name: string;
  category: PlaceCategory;
  lat: number;
  lng: number;
  /** osm = live from OpenStreetMap; landmark = built-in list of well-known places; mobipeya = a MobiPeya merchant. */
  source: 'osm' | 'landmark' | 'mobipeya';
  district?: District;
  address?: string;
  hours?: string;
  phone?: string;
  website?: string;
  /** The location is roughly right only (built-in list). */
  approximate?: boolean;
  note?: string;
  offers?: Offer[];
}

/** District centres (approximate), for people who choose a district instead of sharing their location. */
export const DISTRICT_CENTRES: Record<District, { lat: number; lng: number; town: string }> = {
  Chitipa: { lat: -9.702, lng: 33.27, town: 'Chitipa' },
  Karonga: { lat: -9.933, lng: 33.933, town: 'Karonga' },
  Likoma: { lat: -12.064, lng: 34.735, town: 'Likoma' },
  Mzimba: { lat: -11.458, lng: 34.017, town: 'Mzuzu' },
  'Nkhata Bay': { lat: -11.607, lng: 34.296, town: 'Nkhata Bay' },
  Rumphi: { lat: -11.018, lng: 33.857, town: 'Rumphi' },
  Dedza: { lat: -14.378, lng: 34.333, town: 'Dedza' },
  Dowa: { lat: -13.654, lng: 33.937, town: 'Dowa' },
  Kasungu: { lat: -13.033, lng: 33.483, town: 'Kasungu' },
  Lilongwe: { lat: -13.963, lng: 33.774, town: 'Lilongwe' },
  Mchinji: { lat: -13.798, lng: 32.88, town: 'Mchinji' },
  Nkhotakota: { lat: -12.927, lng: 34.296, town: 'Nkhotakota' },
  Ntcheu: { lat: -14.82, lng: 34.636, town: 'Ntcheu' },
  Ntchisi: { lat: -13.374, lng: 34.0, town: 'Ntchisi' },
  Salima: { lat: -13.781, lng: 34.459, town: 'Salima' },
  Balaka: { lat: -14.979, lng: 34.956, town: 'Balaka' },
  Blantyre: { lat: -15.786, lng: 35.006, town: 'Blantyre' },
  Chikwawa: { lat: -16.033, lng: 34.8, town: 'Chikwawa' },
  Chiradzulu: { lat: -15.7, lng: 35.15, town: 'Chiradzulu' },
  Machinga: { lat: -15.06, lng: 35.23, town: 'Liwonde' },
  Mangochi: { lat: -14.478, lng: 35.264, town: 'Mangochi' },
  Mulanje: { lat: -16.031, lng: 35.5, town: 'Mulanje' },
  Mwanza: { lat: -15.599, lng: 34.518, town: 'Mwanza' },
  Neno: { lat: -15.398, lng: 34.653, town: 'Neno' },
  Nsanje: { lat: -16.92, lng: 35.262, town: 'Nsanje' },
  Phalombe: { lat: -15.806, lng: 35.653, town: 'Phalombe' },
  Thyolo: { lat: -16.067, lng: 35.141, town: 'Thyolo' },
  Zomba: { lat: -15.386, lng: 35.318, town: 'Zomba' },
};

export function nearestDistrict(lat: number, lng: number): District {
  let best: District = 'Lilongwe';
  let km = Infinity;
  for (const d of DISTRICTS) {
    const c = DISTRICT_CENTRES[d];
    const k = haversineKm(lat, lng, c.lat, c.lng);
    if (k < km) (km = k), (best = d);
  }
  return best;
}

const lm = (id: string, name: string, category: PlaceCategory, district: District, lat: number, lng: number, note?: string): DiscoverPlace => ({
  id: `lm_${id}`, name, category, district, lat, lng, source: 'landmark', approximate: true, note,
});

/**
 * Well-known real places, shown when OpenStreetMap can't be reached. The
 * positions are approximate: people should check before they travel.
 */
export const MALAWI_LANDMARKS: DiscoverPlace[] = [
  lm('kch', 'Kamuzu Central Hospital', 'hospital', 'Lilongwe', -13.9875, 33.788, 'Referral hospital for the Central Region'),
  lm('qech', 'Queen Elizabeth Central Hospital', 'hospital', 'Blantyre', -15.8027, 35.0217, 'Referral hospital for the Southern Region'),
  lm('zch', 'Zomba Central Hospital', 'hospital', 'Zomba', -15.387, 35.326),
  lm('mzch', 'Mzuzu Central Hospital', 'hospital', 'Mzimba', -11.442, 34.009, 'Referral hospital for the Northern Region'),
  lm('unima', 'University of Malawi', 'college', 'Zomba', -15.388, 35.337),
  lm('mzuni', 'Mzuzu University', 'college', 'Mzimba', -11.421, 33.996),
  lm('luanar', 'LUANAR Bunda Campus', 'college', 'Lilongwe', -14.18, 33.77, 'Agriculture and natural resources'),
  lm('mubas', 'Malawi University of Business and Applied Sciences', 'college', 'Blantyre', -15.8, 35.03),
  lm('lmnp', 'Lake Malawi National Park, Cape Maclear', 'nature', 'Mangochi', -14.02, 34.84, 'UNESCO World Heritage Site'),
  lm('liwonde', 'Liwonde National Park', 'nature', 'Machinga', -14.85, 35.35, 'Elephants, hippos and boat safaris on the Shire'),
  lm('zplat', 'Zomba Plateau', 'nature', 'Zomba', -15.34, 35.3, 'Forest walks, waterfalls and views'),
  lm('mulanje', 'Mount Mulanje', 'nature', 'Mulanje', -15.95, 35.6, 'Highest mountain in Malawi'),
  lm('nyika', 'Nyika National Park', 'nature', 'Rumphi', -10.58, 33.8, 'Plateau with zebra and antelope'),
  lm('vwaza', 'Vwaza Marsh Wildlife Reserve', 'nature', 'Rumphi', -11.13, 33.53),
  lm('majete', 'Majete Wildlife Reserve', 'nature', 'Chikwawa', -15.95, 34.65, 'Big five reserve'),
  lm('lwc', 'Lilongwe Wildlife Centre', 'nature', 'Lilongwe', -13.975, 33.775),
  lm('chongoni', 'Chongoni Rock Art Area', 'museum', 'Dedza', -14.28, 34.28, 'UNESCO World Heritage Site'),
  lm('kungoni', 'Kungoni Centre of Culture and Art, Mua', 'museum', 'Dedza', -14.28, 34.52),
  lm('mom', 'Museum of Malawi, Chichiri', 'museum', 'Blantyre', -15.8, 35.03),
  lm('senga', 'Senga Bay', 'attraction', 'Salima', -13.72, 34.62, 'Beaches on Lake Malawi'),
  lm('livingstonia', 'Livingstonia', 'attraction', 'Rumphi', -10.6, 34.11, 'Mission town with views over the lake'),
  lm('likoma', "St Peter's Cathedral, Likoma Island", 'worship', 'Likoma', -12.06, 34.73),
];

// ---------- MobiPeya merchants on the map (sample) ----------

const offer = (id: string, title: string, mwk: number, m: { id: string; name: string; city: string; mcc: string }): Offer => ({
  id, title, amount: mwk * 100, merchantId: m.id, merchantName: m.name, city: m.city, mcc: m.mcc,
});

const LAKESHORE = { id: 'mch_lakeshore', name: 'Lakeshore Lodge', city: 'Salima', mcc: '7011' };
const CITYCARE = { id: 'mch_citycare', name: 'City Care Clinic', city: 'Lilongwe', mcc: '8011' };
const ZOMBAHILL = { id: 'mch_zombahill', name: 'Zomba Hill Secondary', city: 'Zomba', mcc: '8211' };
const TRAILS = { id: 'mch_trails', name: 'Malawi Trails Tours', city: 'Zomba', mcc: '4722' };
const LIVE = { id: 'mch_lilongwelive', name: 'Lilongwe Live Events', city: 'Lilongwe', mcc: '7922' };

/** The sample merchants behind the payable places and events. Added to the demo wallet service. */
export const DISCOVER_MERCHANTS = [LAKESHORE, CITYCARE, ZOMBAHILL, TRAILS, LIVE].map((m) => ({ ...m, settlementAccount: 'Bank account (sample)' }));

/** Sample places that take MobiPeya, with prices. Names are made up. */
export const MOBIPEYA_LISTINGS: DiscoverPlace[] = [
  {
    id: 'mp_lakeshore', name: 'Lakeshore Lodge (sample)', category: 'lodge', district: 'Salima', lat: -13.735, lng: 34.605, source: 'mobipeya', hours: 'Mo-Su 06:00-22:00',
    note: 'Rooms and boat trips at Senga Bay',
    offers: [offer('of_room', 'Room for one night', 45_000, LAKESHORE), offer('of_boat', 'Boat trip, per person', 12_000, LAKESHORE)],
  },
  {
    id: 'mp_citycare', name: 'City Care Clinic (sample)', category: 'clinic', district: 'Lilongwe', lat: -13.978, lng: 33.766, source: 'mobipeya', hours: 'Mo-Sa 07:30-19:00',
    note: 'General doctor and under-five clinic',
    offers: [offer('of_consult', 'Doctor consultation', 15_000, CITYCARE), offer('of_malaria', 'Malaria test', 3_500, CITYCARE)],
  },
  {
    id: 'mp_zombahill', name: 'Zomba Hill Secondary School (sample)', category: 'school', district: 'Zomba', lat: -15.379, lng: 35.322, source: 'mobipeya', hours: 'Mo-Fr 07:00-16:30',
    note: 'Day secondary school',
    offers: [offer('of_revision', 'Form 4 revision classes, December', 5_000, ZOMBAHILL), offer('of_fees', 'School fees, one term', 85_000, ZOMBAHILL)],
  },
  {
    id: 'mp_trails', name: 'Malawi Trails Tours (sample)', category: 'attraction', district: 'Zomba', lat: -15.36, lng: 35.31, source: 'mobipeya', hours: 'Mo-Su 06:00-18:00',
    note: 'Guided walks on Zomba Plateau and trips to Liwonde',
    offers: [offer('of_walk', 'Guided plateau walk, per person', 15_000, TRAILS), offer('of_liwonde', 'Day trip to Liwonde', 60_000, TRAILS)],
  },
];

/** Business pages on Ticheze that can take payment for their events. */
export const PAGE_MERCHANTS: Record<string, { id: string; name: string; city: string; mcc: string }> = {
  biz_lakeshore: LAKESHORE,
  biz_lilongwelive: LIVE,
  biz_trails: TRAILS,
};

// ---------- OpenStreetMap ----------

/** Overpass API query for named health, education and visitor places within radiusM of a point. */
export function overpassQuery(lat: number, lng: number, radiusM = 15_000, limit = 300): string {
  const around = `(around:${Math.round(radiusM)},${lat.toFixed(5)},${lng.toFixed(5)})`;
  const sel = [
    'nwr["amenity"~"^(hospital|clinic|doctors|pharmacy|school|college|university|marketplace|place_of_worship)$"]["name"]',
    'nwr["tourism"~"^(attraction|museum|viewpoint|hotel|guest_house|lodge|zoo|gallery)$"]["name"]',
    'nwr["leisure"~"^(park|nature_reserve)$"]["name"]',
    'nwr["boundary"="national_park"]["name"]',
    'nwr["historic"]["name"]',
  ];
  return `[out:json][timeout:25];(${sel.map((s) => s + around + ';').join('')});out center tags ${limit};`;
}

interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export function osmCategory(tags: Record<string, string>): PlaceCategory | undefined {
  const a = tags.amenity;
  if (a === 'hospital') return 'hospital';
  if (a === 'clinic' || a === 'doctors') return 'clinic';
  if (a === 'pharmacy') return 'pharmacy';
  if (a === 'school') return 'school';
  if (a === 'college' || a === 'university') return 'college';
  if (a === 'marketplace') return 'market';
  const tr = tags.tourism;
  if (tr === 'museum' || tr === 'gallery' || tags.historic) return 'museum';
  if (tr === 'hotel' || tr === 'guest_house' || tr === 'lodge') return 'lodge';
  if (tags.leisure === 'park' || tags.leisure === 'nature_reserve' || tags.boundary === 'national_park' || tr === 'zoo') return 'nature';
  if (tr === 'attraction' || tr === 'viewpoint') return 'attraction';
  if (a === 'place_of_worship') return 'worship';
  return undefined;
}

/** Turn an Overpass JSON answer into places. Unnamed or unknown things are skipped. */
export function parseOverpass(json: unknown): DiscoverPlace[] {
  const els = (json as { elements?: OsmElement[] })?.elements;
  if (!Array.isArray(els)) return [];
  const out: DiscoverPlace[] = [];
  const seen = new Set<string>();
  for (const el of els) {
    const tags = el.tags ?? {};
    const name = (tags['name:en'] || tags.name || '').trim();
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const category = osmCategory(tags);
    if (!name || lat === undefined || lng === undefined || !category) continue;
    const key = `${name.toLowerCase()}|${category}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const address = [tags['addr:street'], tags['addr:city'] || tags['addr:place']].filter(Boolean).join(', ');
    out.push({
      id: `osm_${el.type}_${el.id}`,
      name,
      category,
      lat,
      lng,
      source: 'osm',
      address: address || undefined,
      hours: tags.opening_hours,
      phone: tags.phone || tags['contact:phone'],
      website: tags.website || tags['contact:website'],
      note: tags.description,
    });
  }
  return out;
}

// ---------- opening hours ----------

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * Open or closed at a time, for simple OpenStreetMap opening_hours such as
 * "24/7" or "Mo-Fr 08:00-17:00; Sa 08:00-12:00". Undefined when unsure.
 */
export function isOpenAt(hours: string | undefined, at: Date): boolean | undefined {
  if (!hours) return undefined;
  const h = hours.trim();
  if (h === '24/7') return true;
  const day = at.getDay();
  const mins = at.getHours() * 60 + at.getMinutes();
  for (const rule of h.split(';').map((r) => r.trim()).filter(Boolean)) {
    const m = /^((?:[A-Z][a-z](?:-[A-Z][a-z])?,?)+)\s+(.+)$/.exec(rule);
    if (!m) return undefined;
    const days = new Set<number>();
    for (const part of m[1]!.split(',').filter(Boolean)) {
      const [a, b] = part.split('-').map((d) => DAYS.indexOf(d));
      if (a === undefined || a < 0 || (b !== undefined && b < 0)) return undefined;
      if (b === undefined) days.add(a);
      else for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (i === b) break; }
    }
    if (!days.has(day)) continue;
    if (/^off$/i.test(m[2]!.trim())) return false;
    for (const span of m[2]!.split(',')) {
      const t = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(span.trim());
      if (!t) return undefined;
      const from = Number(t[1]) * 60 + Number(t[2]);
      let to = Number(t[3]) * 60 + Number(t[4]);
      if (to <= from) to += 24 * 60;
      if (mins >= from && mins < to) return true;
    }
  }
  // No rule for today: closed (as OpenStreetMap reads it).
  return false;
}

// ---------- understanding a search ----------

export interface QueryIntent {
  categories: PlaceCategory[];
  events: boolean;
  district?: District;
  openNow: boolean;
  free: boolean;
  /** Words left over, used to match names. */
  words: string[];
  /** Short notes on what was understood, in English (the website translates them). */
  understood: string[];
}

const LEX: Array<{ words: string[]; categories?: PlaceCategory[]; events?: true; openNow?: true; free?: true; label: string }> = [
  { words: ['hospital', 'hospitals', 'chipatala', 'zipatala', 'emergency', 'doctor', 'doctors', 'dokotala', 'adokotala', 'sick', 'odwala', 'kudwala', 'matenda', 'health', 'thanzi'], categories: ['hospital', 'clinic'], label: 'hospitals and clinics' },
  { words: ['clinic', 'clinics', 'kiliniki', 'health centre', 'health center'], categories: ['clinic', 'hospital'], label: 'clinics' },
  { words: ['pharmacy', 'pharmacies', 'chemist', 'mankhwala', 'medicine', 'drugs'], categories: ['pharmacy'], label: 'pharmacies' },
  { words: ['school', 'schools', 'sukulu', 'primary', 'secondary', 'pulayimale', 'sekondale', 'nursery'], categories: ['school'], label: 'schools' },
  { words: ['university', 'college', 'colleges', 'campus', 'koleji', 'yunivesite', 'kuyunivesite'], categories: ['college'], label: 'colleges and universities' },
  { words: ['visit', 'places to visit', 'tourist', 'tourism', 'sightseeing', 'see', 'okacheza', 'kacheza', 'kuchezera', 'zokopa', 'alendo', 'kuyenda', 'holiday', 'weekend away', 'tikachezere'], categories: ['attraction', 'nature', 'museum', 'lodge'], label: 'places to visit' },
  { words: ['park', 'parks', 'nature', 'wildlife', 'safari', 'animals', 'nyama', 'zakuthengo', 'mountain', 'phiri', 'lake', 'nyanja', 'beach', 'waterfall', 'hiking', 'walk'], categories: ['nature', 'attraction'], label: 'parks and nature' },
  { words: ['museum', 'museums', 'history', 'heritage', 'mbiri', 'culture', 'chikhalidwe', 'art'], categories: ['museum'], label: 'museums and heritage' },
  { words: ['hotel', 'hotels', 'lodge', 'lodges', 'stay', 'room', 'kogona', 'malo ogona', 'guest house', 'accommodation'], categories: ['lodge'], label: 'places to stay' },
  { words: ['church', 'mosque', 'tchalitchi', 'mzikiti', 'pray', 'worship'], categories: ['worship'], label: 'places of worship' },
  { words: ['market', 'markets', 'msika', 'shopping', 'kugula'], categories: ['market'], label: 'markets' },
  { words: ['event', 'events', 'concert', 'festival', 'match', 'show', "what's on", 'whats on', 'happening', 'zochitika', 'chikondwerero', 'msonkhano', 'mpikisano', 'zosangalatsa', 'masewero', 'mpira', 'football', 'party', 'phwando'], events: true, label: 'events' },
  { words: ['open now', 'open', 'lotseguka', 'zotsegula', 'otsegula', 'tsopano'], openNow: true, label: 'open now' },
  { words: ['free', 'kwaulere', 'mwaulere', 'zaulere'], free: true, label: 'free' },
];

/** Town and area names that point to a district. */
const PLACE_TO_DISTRICT: Record<string, District> = {
  mzuzu: 'Mzimba', liwonde: 'Machinga', limbe: 'Blantyre', ndirande: 'Blantyre', senga: 'Salima', 'cape maclear': 'Mangochi', 'monkey bay': 'Mangochi',
  livingstonia: 'Rumphi', nyika: 'Rumphi', mua: 'Dedza', luchenza: 'Thyolo', chileka: 'Blantyre', 'area 25': 'Lilongwe', 'area 47': 'Lilongwe', kawale: 'Lilongwe',
};

const STOP = new Set(['near', 'me', 'nearby', 'around', 'the', 'a', 'an', 'in', 'at', 'to', 'for', 'of', 'and', 'with', 'this', 'pafupi', 'ndi', 'ine', 'ku', 'pa', 'mu', 'a', 'za', 'cha', 'wa', 'la', 'ya', 'kuti', 'kodi', 'ali', 'kuli', 'where', 'find', 'show', 'best', 'good', 'kuno', 'ino', 'lino', 'sabata', 'week', 'today', 'lero', 'now']);

export function parseQuery(raw: string): QueryIntent {
  let q = ` ${raw.toLowerCase().replace(/[^\p{L}\p{N}'\s]/gu, ' ').replace(/\s+/g, ' ').trim()} `;
  const intent: QueryIntent = { categories: [], events: false, openNow: false, free: false, words: [], understood: [] };
  for (const e of LEX) {
    // Longer phrases first so "open now" wins over "open".
    const hit = [...e.words].sort((a, b) => b.length - a.length).find((w) => q.includes(` ${w} `));
    if (!hit) continue;
    q = q.replace(` ${hit} `, ' ');
    if (e.categories) for (const c of e.categories) if (!intent.categories.includes(c)) intent.categories.push(c);
    if (e.events) intent.events = true;
    if (e.openNow) intent.openNow = true;
    if (e.free) intent.free = true;
    if (!intent.understood.includes(e.label)) intent.understood.push(e.label);
  }
  for (const [name, d] of Object.entries(PLACE_TO_DISTRICT)) {
    if (q.includes(` ${name} `)) {
      intent.district = d;
      q = q.replace(` ${name} `, ' ');
      break;
    }
  }
  if (!intent.district) {
    const d = DISTRICTS.find((x) => q.includes(` ${x.toLowerCase()} `));
    if (d) {
      intent.district = d;
      q = q.replace(` ${d.toLowerCase()} `, ' ');
    }
  }
  if (intent.district) intent.understood.push(`in ${intent.district}`);
  intent.words = q.split(' ').filter((w) => w.length > 2 && !STOP.has(w));
  return intent;
}

// ---------- ranking ----------

export interface RankContext {
  lat: number;
  lng: number;
  now: Date;
  intent?: QueryIntent;
  /** How often the person opened each kind of place (kept on their device). */
  interests?: Partial<Record<PlaceCategory, number>>;
  /** How many Ticheze posts mention each place id. */
  buzz?: Record<string, number>;
}

/** One reason a place was picked; the website words it in the reader's language. */
export type Reason =
  | { kind: 'distance'; km: number }
  | { kind: 'match'; what: string }
  | { kind: 'open' }
  | { kind: 'name' }
  | { kind: 'interest'; category: PlaceCategory }
  | { kind: 'buzz'; posts: number }
  | { kind: 'pay' };

export interface RankedPlace extends DiscoverPlace {
  km: number;
  score: number;
  open?: boolean;
  why: Reason[];
}

export function rankPlaces(places: DiscoverPlace[], ctx: RankContext): RankedPlace[] {
  const intent = ctx.intent;
  const interestTotal = Object.values(ctx.interests ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  const ranked: RankedPlace[] = [];
  for (const p of places) {
    const km = haversineKm(ctx.lat, ctx.lng, p.lat, p.lng);
    const open = isOpenAt(p.hours, ctx.now);
    const why: Reason[] = [];
    let score = 3 * Math.exp(-km / 10);
    if (intent?.categories.length) {
      if (!intent.categories.includes(p.category)) continue;
      score += 3;
      why.push({ kind: 'match', what: intent.understood[0] ?? CATEGORY_NAME[p.category] });
    }
    if (intent?.district && p.district && p.district !== intent.district) continue;
    if (intent?.openNow) {
      if (open === false) continue;
      if (open) (score += 1), why.push({ kind: 'open' });
    }
    if (intent?.free && p.offers?.length) continue;
    const nameHits = intent?.words.filter((w) => p.name.toLowerCase().includes(w)).length ?? 0;
    if (nameHits) (score += 3 * nameHits), why.push({ kind: 'name' });
    if (interestTotal >= 3) {
      const share = (ctx.interests?.[p.category] ?? 0) / interestTotal;
      if (share >= 0.25) (score += 1.5 * share), why.push({ kind: 'interest', category: p.category });
    }
    const talk = ctx.buzz?.[p.id] ?? 0;
    if (talk) (score += Math.min(2, 0.8 * talk)), why.push({ kind: 'buzz', posts: talk });
    if (p.offers?.length) (score += 0.4), why.push({ kind: 'pay' });
    if (open === true && !intent?.openNow) score += 0.3;
    why.unshift({ kind: 'distance', km });
    ranked.push({ ...p, km, open, score, why });
  }
  return ranked.sort((a, b) => b.score - a.score);
}

const GENERIC = new Set(['national', 'park', 'hospital', 'central', 'district', 'health', 'centre', 'center', 'school', 'secondary', 'primary', 'university', 'college', 'museum', 'lodge', 'hotel', 'wildlife', 'reserve', 'area', 'the', 'of', 'and', 'malawi', 'lake', 'mount', 'clinic', 'sample', 'campus', 'plateau', 'cape', 'tours', 'island', 'peter', 'cathedral', 'centre', 'culture', 'art', 'rock', 'city', 'care', 'hill', 'trails', 'bay']);

/** The words in a place name that set it apart (Nyika, Liwonde, Senga...). */
export function distinctiveWords(name: string): string[] {
  return name
    .replace(/\(.*?\)/g, ' ')
    .split(/[^\p{L}']+/u)
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 4 && !GENERIC.has(w));
}

const TOWNS = new Set([...DISTRICTS.map((d) => d.toLowerCase()), ...Object.values(DISTRICT_CENTRES).map((c) => c.town.toLowerCase()), 'limbe', 'nkhata']);

/**
 * Count Ticheze posts that mention each place: by a word only that place has
 * (Nyika, Liwonde, Senga), or else by its whole name ("Zomba Plateau"), so a
 * post that just says "Zomba" doesn't count for every place in Zomba.
 */
export function tichezeBuzz(posts: Array<{ text: string }>, places: DiscoverPlace[]): Record<string, number> {
  const out: Record<string, number> = {};
  const clean = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim()} `;
  const texts = posts.map((p) => clean(p.text));
  for (const pl of places) {
    const own = distinctiveWords(pl.name).filter((w) => !TOWNS.has(w));
    const phrases = own.length ? own : [clean(pl.name.replace(/\(.*?\)/g, '').split(',')[0]!).trim()];
    const n = texts.filter((t) => phrases.some((w) => w && t.includes(` ${w} `))).length;
    if (n) out[pl.id] = n;
  }
  return out;
}

// ---------- events in Ticheze posts ----------

export interface DetectedEvent {
  postId: string;
  title: string;
  /** When it starts (local time written as an ISO string without a zone, e.g. 2026-12-19T18:00). */
  start: string;
  hasTime: boolean;
  /** Every week on this day, for posts like "on Thursdays". */
  weekly: boolean;
  venue?: string;
  district: District;
  category: PostCategory;
  /** Ticket or entry price in tambala, if the post gives one. */
  price?: number;
  free: boolean;
  /** 0 to 1: how sure the detector is that this is an event. */
  confidence: number;
  /** What it found, in English: "Saturday", "6 pm", "MWK 10,000", "Senga Bay". */
  clues: string[];
  author: { id: string; handle: string; name: string; kind: 'person' | 'business' };
  payTo?: { id: string; name: string; city: string; mcc: string };
}

const EVENT_WORDS = [
  'concert', 'festival', 'show', 'match', 'game', 'tournament', 'workshop', 'training', 'class', 'classes', 'meeting', 'conference', 'party',
  'celebration', 'ceremony', 'launch', 'fair', 'exhibition', 'walk', 'tour', 'trip', 'trips', 'clinic', 'crusade', 'screening', 'revision', 'gala',
  'competition', 'race', 'marathon', 'night', 'open day', 'service', 'market day', 'braai',
  'chikondwerero', 'msonkhano', 'mpikisano', 'phwando', 'mwambo', 'masewero', 'maphunziro', 'nyimbo', 'mpira', 'chiwonetsero',
];
const INVITE_WORDS = [
  'come', 'join', "don't miss", 'dont miss', 'all welcome', 'everyone welcome', 'open to', 'tickets', 'ticket', 'book', 'register', 'bring',
  'tiyeni', 'bwerani', 'mukuitanidwa', 'musaphonye', 'zani', 'tikuitana', 'matikiti', 'tikiti',
];
const PAST_WORDS = ['was', 'were', 'yesterday', 'last week', 'dzulo', 'sabata yatha', 'linali', 'zinali', 'unali', 'kunali', 'went', 'had a', 'did'];

const WEEKDAYS: Array<[RegExp, number, string]> = [
  [/\b(sundays?|lamulungu|lamlungu)\b/i, 0, 'Sunday'],
  [/\b(mondays?|lolemba)\b/i, 1, 'Monday'],
  [/\b(tuesdays?|lachiwiri)\b/i, 2, 'Tuesday'],
  [/\b(wednesdays?|lachitatu)\b/i, 3, 'Wednesday'],
  [/\b(thursdays?|lachinayi)\b/i, 4, 'Thursday'],
  [/\b(fridays?|lachisanu)\b/i, 5, 'Friday'],
  [/\b(saturdays?|loweruka)\b/i, 6, 'Saturday'],
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

function has(text: string, words: string[]): string | undefined {
  return words.find((w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(text));
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function dayOnly(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function localIso(d: Date, hour?: number, minute = 0): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(hour ?? 0)}:${p(minute)}`;
}

function findDate(text: string, postedAt: Date, now: Date): { day: Date; clue: string; weekly: boolean } | undefined {
  const posted = dayOnly(postedAt);
  const t = text.toLowerCase();
  // "20 December", "December 20", "20 Dec"
  const dm = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}\\b`, 'i').exec(t) ?? undefined;
  const md = dm ? undefined : new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i').exec(t) ?? undefined;
  if (dm || md) {
    const dayN = Number(dm ? dm[1] : md![2]);
    const mon = MONTHS.indexOf((dm ? dm[2]! : md![1]!).slice(0, 3));
    if (dayN >= 1 && dayN <= 31 && mon >= 0) {
      let d = new Date(posted.getFullYear(), mon, dayN);
      if (d.getTime() < posted.getTime() - 3 * 86400_000) d = new Date(posted.getFullYear() + 1, mon, dayN);
      return { day: d, clue: `${dayN} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][mon]}`, weekly: false };
    }
  }
  for (const [re, wd, name] of WEEKDAYS) {
    const m = re.exec(t);
    if (!m) continue;
    const weekly = /s$/.test(m[1]!) && /^[a-z]+days$/.test(m[1]!) || new RegExp(`\\b(every|lililonse|iliyonse)\\s+${m[1]}`).test(t);
    // Weekly events: the next one from today. One-off: the next such day from when it was posted.
    const from = weekly ? dayOnly(now) : posted;
    const d = addDays(from, (wd - from.getDay() + 7) % 7);
    return { day: d, clue: weekly ? `Every ${name}` : name, weekly };
  }
  if (/\b(this weekend|weekend|kumapeto kwa sabata|sabata ino)\b/.test(t)) return { day: addDays(posted, (6 - posted.getDay() + 7) % 7), clue: 'This weekend', weekly: false };
  if (/\b(tomorrow|mawa)\b/.test(t)) return { day: addDays(posted, 1), clue: 'Tomorrow', weekly: false };
  if (/\b(tonight|today|lero|usiku uno|madzulo ano)\b/.test(t)) return { day: posted, clue: 'Today', weekly: false };
  return undefined;
}

function findTime(text: string): { hour: number; minute: number; clue: string } | undefined {
  const t = text.toLowerCase();
  const fmt = (h: number, m: number) => `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
  const ampm = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/.exec(t);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (ampm[3] === 'pm') h += 12;
    const m = Number(ampm[2] ?? 0);
    return { hour: h, minute: m, clue: fmt(h, m) };
  }
  const ny = /\bnthawi ya (\d{1,2})(?:[:.](\d{2}))?\s*(m'mawa|masana|madzulo|usiku)?/.exec(t);
  const en = /\b(?:at|from|starts?|starting|kuyambira)\s+(\d{1,2})(?:[:.](\d{2}))?\b(?!\s*(?:km|kg|%|people|pickers|rooms))/.exec(t);
  const m = ny ?? en;
  if (!m) return undefined;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return undefined;
  const part = ny ? ny[3] : undefined;
  // Malawi habit: "at 3" means the afternoon; "at 8" the morning.
  if (part === 'madzulo' || part === 'usiku' || (part === 'masana' && h < 12) || (!part && h >= 1 && h <= 6)) h = h < 12 ? h + 12 : h;
  return { hour: h, minute: min, clue: fmt(h, min) };
}

const VENUE_NOUNS = 'stadium|hall|grounds?|bay|beach|market|church|centre|center|lodge|hotel|plateau|park|school|academy|jetty|club|arena|square|campus';

function findVenue(text: string): string | undefined {
  const re = new RegExp(`\\b(?:at|ku|pa|in|on)\\s+((?:[A-Z][\\p{L}'’-]*)(?:\\s+(?:[A-Z][\\p{L}'’-]*|\\d{1,3})){0,3}(?:\\s+(?:${VENUE_NOUNS}))?)`, 'gu');
  let best: string | undefined;
  for (const m of text.matchAll(re)) {
    // Stop at a day or month name: "ku Lilongwe Loweruka" is at Lilongwe.
    const words: string[] = [];
    for (const w of m[1]!.trim().split(/\s+/)) {
      if (WEEKDAYS.some(([re]) => re.test(w)) || new RegExp(`^${MONTH_RE}$`, 'i').test(w)) break;
      words.push(w);
    }
    const v = words.join(' ');
    if (!v || /^(MobiPeya|MWK|QR|K\d)/.test(v)) continue;
    if (new RegExp(`(${VENUE_NOUNS})$`, 'i').test(v)) return v;
    best ??= v;
  }
  return best;
}

function findPrice(text: string): number | undefined {
  const m = /(?:\bMWK\s?|\bK\s?)(\d{1,3}(?:,\d{3})+|\d{3,7})(?:\.(\d{2}))?\b/.exec(text);
  if (!m) return undefined;
  return Number(m[1]!.replace(/,/g, '')) * 100 + Number(m[2] ?? 0);
}

function titleOf(text: string): string {
  const first = text.replace(/#\w+/g, '').split(/(?<=[.!?])\s/)[0]!.trim().replace(/[.!]+$/, '');
  return first.length > 90 ? `${first.slice(0, 87).trimEnd()}…` : first;
}

/**
 * Read a Ticheze post and decide whether it announces an event. Returns
 * undefined for ordinary posts, reports of past events, and events already over.
 */
export function detectEvent(
  post: { id: string; text: string; createdAt: string; district: District; category: PostCategory; author: { id: string; handle: string; name: string; kind: 'person' | 'business' } },
  now: Date,
): DetectedEvent | undefined {
  const text = post.text;
  const kw = has(text, EVENT_WORDS);
  const invite = has(text, INVITE_WORDS);
  const past = has(text, PAST_WORDS);
  const date = findDate(text, new Date(post.createdAt), now);
  if (!date || (!kw && !invite)) return undefined;
  const time = findTime(text);
  const venue = findVenue(text);
  const price = findPrice(text);
  const free = !price && !!has(text, ['free', 'kwaulere', 'mwaulere', 'no charge', 'free entry']);
  let score = 2 + (kw ? 2 : 0) + (invite ? 1.5 : 0) + (time ? 1 : 0) + (venue ? 1 : 0) + (price || free ? 1 : 0);
  if (past) score -= 4;
  if (score < 4.5) return undefined;
  const start = localIso(date.day, time?.hour, time?.minute);
  // Over already? Keep it for the rest of its day.
  if (dayOnly(date.day).getTime() < dayOnly(now).getTime()) return undefined;
  const clues = [date.clue, time?.clue, venue, price ? `MWK ${(price / 100).toLocaleString('en-US')}` : free ? 'Free' : undefined].filter((x): x is string => !!x);
  const payTo = price && post.author.kind === 'business' ? PAGE_MERCHANTS[post.author.id] : undefined;
  return {
    postId: post.id,
    title: titleOf(text),
    start,
    hasTime: !!time,
    weekly: date.weekly,
    venue,
    district: post.district,
    category: post.category,
    price,
    free,
    confidence: Math.min(0.97, Math.round((score / 9) * 100) / 100),
    clues,
    author: post.author,
    payTo,
  };
}

/** Upcoming events found in a list of posts, soonest first. */
export function upcomingEvents(posts: Parameters<typeof detectEvent>[0][], now: Date): DetectedEvent[] {
  return posts
    .map((p) => detectEvent(p, now))
    .filter((e): e is DetectedEvent => !!e)
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : b.confidence - a.confidence));
}

// ---------- hand-off to MobiPeya ----------

/**
 * A MobiPeya payment request for a merchant, as the same EMVCo QR text the
 * app scans. The website shows it as a QR code and as a link that opens the
 * MobiPeya pay screen with the amount and merchant filled in.
 */
export function paymentRequest(to: { id: string; name: string; city: string; mcc: string }, amount: number, reference?: string): string {
  return encodeQr({
    dynamic: true,
    accountId: to.id,
    accountType: 'merchant',
    name: to.name,
    city: to.city,
    currency: 'MWK',
    amount,
    mcc: to.mcc,
    reference: reference?.replace(/[^A-Za-z0-9 -]/g, '').slice(0, 25) || undefined,
  });
}

// ---------- help writing a post ----------

export interface CaptionInput {
  category: PostCategory;
  district: District;
  /** A place or event the post is about, if any. */
  about?: string;
  lang: 'en' | 'ny';
}

const CAPTIONS: Record<'en' | 'ny', Partial<Record<PostCategory, string[]>> & { default: string[] }> = {
  en: {
    tourism: ['Spent the day at {about}. Malawi, you are beautiful! #visitmalawi', 'If you are in {district} this weekend, {about} is worth the trip. #visitmalawi', 'Views from {about} today. Who has been here? #warmheartofafrica'],
    culture: ['Going to {about}? See you there! #events #{tag}', 'Proud of our culture in {district}. {about} was something special.'],
    sport: ['Match day! Heading to {about}. Who is coming? #football', 'Great energy at {about} in {district} today.'],
    health: ['Good to know: {about} in {district}. Share with someone who needs it. #health', 'Thank you to the nurses and doctors at {about}. #health'],
    education: ['{about} in {district}: proud of our students and teachers. #education', 'Exam season tips from {district}: start early and rest well. #education'],
    business: ['New in {district}: {about}. Pay with MobiPeya QR. #supportlocal', 'Support local! Visit {about} in {district}. #supportlocal'],
    prices: ['Prices in {district} today: (item) is MWK (price) a (unit). #prices'],
    farming: ['Update from the farm in {district}: (what you planted or harvested). #farming'],
    default: ['Life in {district} today. #{tag}', 'Something good from {district}: {about}. #ticheze'],
  },
  ny: {
    tourism: ['Ndakhala tsiku lonse ku {about}. Malawi ndi wokongola! #visitmalawi', 'Ngati muli ku {district} kumapeto kwa sabata, pitani ku {about}. #visitmalawi', 'Zithunzi za ku {about} lero. Ndani anafikako? #warmheartofafrica'],
    culture: ['Mukupita ku {about}? Tikumana kumeneko! #zochitika', 'Ndimanyadira chikhalidwe chathu cha ku {district}. {about} zinali zabwino kwambiri.'],
    sport: ['Lero ndi tsiku la mpira! Ndikupita ku {about}. Ndani akubwera? #mpira', 'Chisangalalo chachikulu ku {about} lero.'],
    health: ['Dziwani: {about} ku {district}. Gawanani ndi amene akufunika. #thanzi', 'Zikomo kwa anamwino ndi madokotala a ku {about}. #thanzi'],
    education: ['{about} ku {district}: tikunyadira ophunzira ndi aphunzitsi athu. #maphunziro', 'Malangizo a mayeso ochokera ku {district}: yambani msanga ndipo mupume bwino.'],
    business: ['Chatsopano ku {district}: {about}. Lipirani ndi MobiPeya QR. #thandizanimalonda', 'Thandizani mabizinesi a kwathu! Pitani ku {about}. #thandizanimalonda'],
    prices: ['Mitengo ku {district} lero: (katundu) ndi MWK (mtengo) pa (muyeso). #prices'],
    farming: ['Nkhani za kumunda ku {district}: (zomwe mwabzala kapena kukolola). #ulimi'],
    default: ['Moyo wa ku {district} lero. #{tag}', 'Zabwino zochokera ku {district}: {about}. #ticheze'],
  },
};

/**
 * Starting points for a post, written on the device. The writer edits them;
 * a post earns bonus points only once real people like or comment on it.
 */
export function suggestCaptions(input: CaptionInput): string[] {
  const set = CAPTIONS[input.lang];
  const list = set[input.category] ?? set.default;
  const tag = input.district.toLowerCase().replace(/\s+/g, '');
  const about = input.about?.replace(/\s*\(sample\)/i, '').trim();
  return list
    .filter((s) => about || !s.includes('{about}'))
    .map((s) => s.replace(/\{about\}/g, about ?? '').replace(/\{district\}/g, input.district).replace(/\{tag\}/g, tag))
    .concat(about ? [] : set.default.filter((s) => !s.includes('{about}')).map((s) => s.replace(/\{district\}/g, input.district).replace(/\{tag\}/g, tag)))
    .filter((s, i, a) => a.indexOf(s) === i)
    .slice(0, 3);
}
