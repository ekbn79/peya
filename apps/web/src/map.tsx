import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

/**
 * One map component for rides, delivery and fleet tracking. It draws with
 * Google Maps when VITE_GOOGLE_MAPS_KEY is set at build time, and with
 * OpenStreetMap tiles (Leaflet, no key needed) otherwise.
 */

export type MarkerKind = 'car' | 'kabaza' | 'bicycle' | 'van' | 'pickup' | 'dropoff' | 'home' | 'shop' | 'me' | 'vehicle' | 'poi';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: MarkerKind;
  /** Short text inside or under the pin, such as a plate. */
  label?: string;
  color?: string;
  heading?: number;
  /** One character inside a pin (poi markers). */
  glyph?: string;
  title?: string;
  onClick?: () => void;
}

export interface MapLine {
  id: string;
  points: Array<{ lat: number; lng: number }>;
  color?: string;
  dashed?: boolean;
}

export interface MapCircle {
  id: string;
  lat: number;
  lng: number;
  radiusM: number;
  color?: string;
}

export interface MapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: MapMarker[];
  lines?: MapLine[];
  circles?: MapCircle[];
  /** Change this value to re-fit the view to everything drawn. */
  fitKey?: string;
  onClick?: (p: { lat: number; lng: number }) => void;
  height?: number | string;
  label?: string;
}

const GOOGLE_KEY = (import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined)?.trim();
export const MAP_PROVIDER: 'google' | 'osm' = GOOGLE_KEY ? 'google' : 'osm';

export function MapView(props: MapProps) {
  return MAP_PROVIDER === 'google' ? <GoogleMap {...props} /> : <LeafletMap {...props} />;
}

const KIND_COLOR: Record<MarkerKind, string> = {
  car: '#2dd4a7', kabaza: '#f5b544', bicycle: '#7aa2f7', van: '#c792ea', pickup: '#2dd4a7', dropoff: '#ff7a7a', home: '#f5b544', shop: '#7aa2f7', me: '#e8eef4', vehicle: '#2dd4a7', poi: '#f5b544',
};
const MOVING: MarkerKind[] = ['car', 'kabaza', 'bicycle', 'van', 'vehicle'];

function markerHtml(m: MapMarker): string {
  const c = m.color ?? KIND_COLOR[m.kind];
  if (MOVING.includes(m.kind)) {
    const arrow = `<svg width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="15" r="13" fill="#0b1016" stroke="${c}" stroke-width="2.5"/><path d="M15 6 L21 21 L15 17.5 L9 21 Z" fill="${c}" transform="rotate(${Math.round(m.heading ?? 0)} 15 15)"/></svg>`;
    return `<div class="mk">${arrow}${m.label ? `<span class="mk-label">${escapeHtml(m.label)}</span>` : ''}</div>`;
  }
  const letter = escapeHtml(m.glyph ?? { pickup: 'A', dropoff: 'B', home: 'H', shop: 'S', me: '•' }[m.kind as 'pickup'] ?? '');
  return `<div class="mk"><div class="mk-pin" style="background:${c}"><span style="transform:rotate(45deg)">${letter}</span></div>${m.label ? `<span class="mk-label">${escapeHtml(m.label)}</span>` : ''}</div>`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

function allPoints(p: MapProps): Array<[number, number]> {
  return [
    ...(p.markers ?? []).map((m) => [m.lat, m.lng] as [number, number]),
    ...(p.lines ?? []).flatMap((l) => l.points.map((x) => [x.lat, x.lng] as [number, number])),
  ];
}

// ---------- OpenStreetMap (Leaflet) ----------

function LeafletMap(props: MapProps) {
  const div = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | undefined>(undefined);
  const layers = useRef<{ markers: Map<string, { m: L.Marker; html: string }>; group: L.LayerGroup } | undefined>(undefined);
  const click = useRef(props.onClick);
  click.current = props.onClick;

  useEffect(() => {
    if (!div.current) return;
    const m = L.map(div.current, { zoomControl: true, attributionControl: true }).setView([props.center.lat, props.center.lng], props.zoom ?? 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => click.current?.({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) }));
    map.current = m;
    layers.current = { markers: new Map(), group: L.layerGroup().addTo(m) };
    return () => {
      // Stop any pan or zoom still animating, or Leaflet throws after the map is gone.
      m.stop();
      m.remove();
      map.current = undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shapes are redrawn; markers are moved in place so they glide.
  useEffect(() => {
    const m = map.current;
    const l = layers.current;
    if (!m || !l) return;
    l.group.clearLayers();
    for (const c of props.circles ?? []) {
      L.circle([c.lat, c.lng], { radius: c.radiusM, color: c.color ?? '#7aa2f7', weight: 1.5, fillOpacity: 0.08 }).addTo(l.group);
    }
    for (const line of props.lines ?? []) {
      L.polyline(line.points.map((p) => [p.lat, p.lng] as [number, number]), { color: line.color ?? '#2dd4a7', weight: 4, opacity: 0.85, dashArray: line.dashed ? '6 8' : undefined }).addTo(l.group);
    }
    const seen = new Set<string>();
    for (const mk of props.markers ?? []) {
      seen.add(mk.id);
      const html = markerHtml(mk);
      const existing = l.markers.get(mk.id);
      if (existing) {
        existing.m.setLatLng([mk.lat, mk.lng]);
        if (existing.html !== html) existing.m.setIcon(icon(html));
        existing.html = html;
        existing.m.off('click');
        if (mk.onClick) existing.m.on('click', mk.onClick);
      } else {
        const marker = L.marker([mk.lat, mk.lng], { icon: icon(html), title: mk.title ?? mk.label ?? '', keyboard: !!mk.onClick }).addTo(m);
        if (mk.onClick) marker.on('click', mk.onClick);
        l.markers.set(mk.id, { m: marker, html });
      }
    }
    for (const [id, x] of l.markers) {
      if (!seen.has(id)) {
        x.m.remove();
        l.markers.delete(id);
      }
    }
  }, [props.markers, props.lines, props.circles]);

  useEffect(() => {
    const m = map.current;
    if (!m || props.fitKey === undefined) return;
    const pts = allPoints(props);
    if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 16, animate: false });
    else if (pts.length === 1) m.setView(pts[0]!, Math.max(m.getZoom(), 14), { animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.fitKey]);

  return <div ref={div} className="map" style={{ height: props.height ?? 300 }} role="application" aria-label={props.label ?? 'Map'} />;
}

function icon(html: string): L.DivIcon {
  return L.divIcon({ html, className: 'mk-wrap', iconSize: [30, 30], iconAnchor: [15, 15] });
}

function round(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

// ---------- Google Maps (when a key is configured) ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
type G = any;
let googleLoad: Promise<G> | undefined;

function loadGoogle(): Promise<G> {
  googleLoad ??= new Promise((resolve, reject) => {
    const w = window as unknown as { google?: G; __peyaMapsReady?: () => void };
    if (w.google?.maps) return resolve(w.google);
    w.__peyaMapsReady = () => resolve(w.google);
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_KEY!)}&callback=__peyaMapsReady&loading=async`;
    s.async = true;
    s.onerror = () => reject(new Error('Google Maps did not load'));
    document.head.appendChild(s);
  });
  return googleLoad;
}

const DARK_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#121921' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8d9aab' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0b1016' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1e2a36' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0e2a24' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
];

function GoogleMap(props: MapProps) {
  const div = useRef<HTMLDivElement>(null);
  const state = useRef<{ g: G; map: G; markers: Map<string, G>; shapes: G[] } | undefined>(undefined);
  const latest = useRef(props);
  latest.current = props;

  const draw = () => {
    const s = state.current;
    if (!s) return;
    const p = latest.current;
    const { g, map } = s;
    s.shapes.forEach((x) => x.setMap(null));
    s.shapes = [];
    for (const c of p.circles ?? []) {
      s.shapes.push(new g.maps.Circle({ map, center: { lat: c.lat, lng: c.lng }, radius: c.radiusM, strokeColor: c.color ?? '#7aa2f7', strokeWeight: 1.5, fillColor: c.color ?? '#7aa2f7', fillOpacity: 0.08, clickable: false }));
    }
    for (const line of p.lines ?? []) {
      s.shapes.push(new g.maps.Polyline({ map, path: line.points, strokeColor: line.color ?? '#2dd4a7', strokeOpacity: line.dashed ? 0 : 0.85, strokeWeight: 4, clickable: false, icons: line.dashed ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: line.color ?? '#2dd4a7', scale: 3 }, offset: '0', repeat: '14px' }] : undefined }));
    }
    const seen = new Set<string>();
    for (const mk of p.markers ?? []) {
      seen.add(mk.id);
      const color = mk.color ?? KIND_COLOR[mk.kind];
      const moving = MOVING.includes(mk.kind);
      const opts = {
        position: { lat: mk.lat, lng: mk.lng },
        title: mk.title ?? mk.label ?? '',
        icon: moving
          ? { path: g.maps.SymbolPath.FORWARD_CLOSED_ARROW, scale: 5, rotation: mk.heading ?? 0, fillColor: color, fillOpacity: 1, strokeColor: '#0b1016', strokeWeight: 1.5 }
          : { path: g.maps.SymbolPath.CIRCLE, scale: 9, fillColor: color, fillOpacity: 1, strokeColor: '#0b1016', strokeWeight: 2 },
      };
      let marker = s.markers.get(mk.id);
      if (marker) marker.setOptions(opts);
      else {
        marker = new g.maps.Marker({ map, ...opts });
        s.markers.set(mk.id, marker);
      }
      g.maps.event.clearListeners(marker, 'click');
      if (mk.onClick) marker.addListener('click', mk.onClick);
    }
    for (const [id, marker] of s.markers) {
      if (!seen.has(id)) {
        marker.setMap(null);
        s.markers.delete(id);
      }
    }
  };

  const fit = () => {
    const s = state.current;
    if (!s) return;
    const pts = allPoints(latest.current);
    if (pts.length > 1) {
      const b = new s.g.maps.LatLngBounds();
      pts.forEach(([lat, lng]) => b.extend({ lat, lng }));
      s.map.fitBounds(b, 36);
    } else if (pts.length === 1) s.map.setCenter({ lat: pts[0]![0], lng: pts[0]![1] });
  };

  useEffect(() => {
    let live = true;
    loadGoogle().then((g) => {
      if (!live || !div.current) return;
      const p = latest.current;
      const map = new g.maps.Map(div.current, { center: p.center, zoom: p.zoom ?? 13, disableDefaultUI: true, zoomControl: true, styles: DARK_STYLE, clickableIcons: false });
      map.addListener('click', (e: G) => latest.current.onClick?.({ lat: round(e.latLng.lat()), lng: round(e.latLng.lng()) }));
      state.current = { g, map, markers: new Map(), shapes: [] };
      draw();
      if (p.fitKey !== undefined) fit();
    }, () => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(draw, [props.markers, props.lines, props.circles]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fit, [props.fitKey]);

  return <div ref={div} className="map" style={{ height: props.height ?? 300 }} role="application" aria-label={props.label ?? 'Map'} />;
}
