import { MALAWI_LANDMARKS, MOBIPEYA_LISTINGS, nearestDistrict, overpassQuery, parseOverpass, type DiscoverPlace, type PlaceCategory } from '@peya/core';

/**
 * Places for the Ticheze Malawi website. Live places come from OpenStreetMap
 * (the free Overpass API, no key); when that can't be reached we fall back to
 * a built-in list of well-known places. MobiPeya merchants are always added.
 */

const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const CACHE_PREFIX = 'tcz.places.';
const CACHE_MS = 6 * 3600_000;

export interface PlacesResult {
  places: DiscoverPlace[];
  source: 'osm' | 'offline';
}

function cacheKey(lat: number, lng: number) {
  // About 1 km squares, so moving a little reuses the answer.
  return `${CACHE_PREFIX}${lat.toFixed(2)},${lng.toFixed(2)}`;
}

async function fromOsm(lat: number, lng: number): Promise<DiscoverPlace[]> {
  const key = cacheKey(lat, lng);
  try {
    const hit = JSON.parse(sessionStorage.getItem(key) ?? 'null') as { at: number; places: DiscoverPlace[] } | null;
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.places;
  } catch {
    /* storage blocked */
  }
  const body = `data=${encodeURIComponent(overpassQuery(lat, lng))}`;
  let lastError: unknown;
  for (const url of MIRRORS) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20_000);
      const res = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`OpenStreetMap answered ${res.status}`);
      const places = parseOverpass(await res.json()).map((p) => ({ ...p, district: nearestDistrict(p.lat, p.lng) }));
      try {
        sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), places }));
      } catch {
        /* full */
      }
      return places;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/** Same place twice (OSM and the built-in list): keep the OSM one. */
function sameName(a: string, b: string) {
  const n = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
  return n(a).includes(n(b)) || n(b).includes(n(a));
}

export async function loadPlaces(lat: number, lng: number): Promise<PlacesResult> {
  let osm: DiscoverPlace[] = [];
  let source: PlacesResult['source'] = 'osm';
  try {
    osm = await fromOsm(lat, lng);
  } catch {
    source = 'offline';
  }
  const landmarks = MALAWI_LANDMARKS.filter((l) => !osm.some((o) => o.category === l.category && sameName(o.name, l.name)));
  return { places: [...MOBIPEYA_LISTINGS, ...osm, ...landmarks], source };
}

// ---------- what the person likes to open (kept on this device only) ----------

const INTEREST_KEY = 'tcz.interests';

export function interests(): Partial<Record<PlaceCategory, number>> {
  try {
    return JSON.parse(localStorage.getItem(INTEREST_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function noteInterest(c: PlaceCategory): void {
  try {
    const i = interests();
    i[c] = (i[c] ?? 0) + 1;
    localStorage.setItem(INTEREST_KEY, JSON.stringify(i));
  } catch {
    /* storage blocked */
  }
}

export function forgetInterests(): void {
  try {
    localStorage.removeItem(INTEREST_KEY);
  } catch {
    /* storage blocked */
  }
}
