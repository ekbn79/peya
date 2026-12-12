import { haversineKm } from './places';

export interface LatLng {
  lat: number;
  lng: number;
}

/** Length of a path in kilometres. */
export function pathKm(path: LatLng[]): number {
  let km = 0;
  for (let i = 1; i < path.length; i++) km += haversineKm(path[i - 1]!.lat, path[i - 1]!.lng, path[i]!.lat, path[i]!.lng);
  return km;
}

/** Compass heading from a to b in degrees (0 = north, 90 = east). */
export function headingDeg(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

/** The point `km` along a path, with the heading of that segment. Clamps to the ends. */
export function along(path: LatLng[], km: number): LatLng & { heading: number } {
  if (path.length === 0) throw new RangeError('Empty path');
  if (path.length === 1 || km <= 0) return { ...round(path[0]!), heading: path.length > 1 ? headingDeg(path[0]!, path[1]!) : 0 };
  let left = km;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const seg = haversineKm(a.lat, a.lng, b.lat, b.lng);
    if (left <= seg && seg > 0) {
      const f = left / seg;
      return { ...round({ lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f }), heading: headingDeg(a, b) };
    }
    left -= seg;
  }
  const last = path[path.length - 1]!;
  return { ...round(last), heading: headingDeg(path[path.length - 2]!, last) };
}

/**
 * A street-like path between two points: along one axis, then the other.
 * Stands in for a routing engine (such as OSRM on OpenStreetMap data) in the demo.
 */
export function roadPath(a: LatLng, b: LatLng): LatLng[] {
  if (Math.abs(a.lat - b.lat) < 1e-6 || Math.abs(a.lng - b.lng) < 1e-6) return [a, b];
  return [a, { lat: a.lat, lng: b.lng }, b];
}

/** A closed loop through waypoints, each leg street-like. */
export function loopPath(waypoints: LatLng[]): LatLng[] {
  const out: LatLng[] = [];
  for (let i = 0; i < waypoints.length; i++) {
    const leg = roadPath(waypoints[i]!, waypoints[(i + 1) % waypoints.length]!);
    out.push(...(i === 0 ? leg : leg.slice(1)));
  }
  return out;
}

function round(p: LatLng): LatLng {
  return { lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 };
}

/** Deterministic 0..1 noise from a string, for repeatable simulations. */
export function noise(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
