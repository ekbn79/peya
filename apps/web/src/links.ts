import { Capacitor } from '@capacitor/core';

/**
 * Links between the two apps: MobiPeya (wallet and everything else) and
 * MobiPeya Community Space (its own app, same account and wallet).
 *
 * On the web they live side by side: MobiPeya at <site>/ and Community Space
 * at <site>/community/. In the Android apps the files ship inside the APK, so
 * links to the other app's website use the public address in VITE_SITE_URL,
 * and "open the app" uses its own URL scheme (mobipeya:// or
 * mobipeyacommunity://), which Android hands to the installed app.
 */
export const IS_COMMUNITY_APP = import.meta.env.VITE_APP === 'community';
export const IS_NATIVE = Capacitor.isNativePlatform();

const SITE = ((import.meta.env.VITE_SITE_URL as string | undefined)?.trim() || 'https://ekbn79.github.io/peya/').replace(/\/?$/, '/');
const REPO = (import.meta.env.VITE_REPO as string | undefined)?.trim() || 'ekbn79/peya';
const BASE = import.meta.env.BASE_URL;

/** MobiPeya on the web, optionally at a route such as "#/car". */
export function mobipeyaWeb(hash = ''): string {
  if (!IS_COMMUNITY_APP) return `${BASE}${hash}`;
  return IS_NATIVE ? `${SITE}${hash}` : `${BASE}../${hash}`;
}

/** Community Space on the web. */
export function communityWeb(): string {
  if (IS_COMMUNITY_APP) return BASE;
  return IS_NATIVE ? `${SITE}community/` : `${BASE}community/`;
}

export const APK = {
  mobipeya: `https://github.com/${REPO}/releases/latest/download/MobiPeya.apk`,
  community: `https://github.com/${REPO}/releases/latest/download/MobiPeya-Community.apk`,
};

/** Ask Android to open the other app. Nothing happens if it isn't installed, so always show a download link too. */
export function openApp(app: 'mobipeya' | 'community'): void {
  location.href = app === 'mobipeya' ? 'mobipeya://open' : 'mobipeyacommunity://open';
}

/** What "Share on Ticheze" from Community Space carries to the Ticheze Malawi website. */
export type TichezeShare = { about: string; category: string; district: string; text: string };

/** The Ticheze Malawi website, optionally with a post ready to share (the person still reviews and posts it). */
export function tichezeWeb(share?: TichezeShare): string {
  if (!share) return mobipeyaWeb('#/malawi');
  const q = new URLSearchParams({ share: '1', about: share.about.slice(0, 80), cat: share.category, d: share.district, text: share.text.slice(0, 500) });
  return mobipeyaWeb(`#/malawi?${q}`);
}

/** Read a share that tichezeWeb() put in the address, if any. */
export function readTichezeShare(hash: string): TichezeShare | undefined {
  const i = hash.indexOf('?');
  if (i < 0) return undefined;
  const q = new URLSearchParams(hash.slice(i + 1));
  if (q.get('share') !== '1') return undefined;
  return { about: q.get('about') ?? '', category: q.get('cat') ?? '', district: q.get('d') ?? '', text: q.get('text') ?? '' };
}
