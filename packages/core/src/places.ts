export type PlaceKind = 'shopping_centre' | 'merchant' | 'agent';

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  lat: number;
  lng: number;
  hours: string;
  note: string;
}

export interface NearbyPlace extends Place {
  distanceKm: number;
  mapUrl: string;
}

export interface OnlineShop {
  id: string;
  name: string;
  category: string;
  url: string;
}

/** Great-circle distance in kilometres. */
export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function nearby(places: Place[], lat: number, lng: number, opts: { kind?: PlaceKind; radiusKm?: number; limit?: number } = {}): NearbyPlace[] {
  const radius = opts.radiusKm ?? 10;
  return places
    .filter((p) => !opts.kind || p.kind === opts.kind)
    .map((p) => ({
      ...p,
      distanceKm: Math.round(haversineKm(lat, lng, p.lat, p.lng) * 10) / 10,
      mapUrl: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`,
    }))
    .filter((p) => p.distanceKm <= radius)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, opts.limit ?? 20);
}

/** Default location when the user declines location access: Lilongwe city centre. */
export const DEFAULT_LOCATION = { lat: -13.9626, lng: 33.7741, label: 'Lilongwe' };
