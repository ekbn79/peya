import { useSyncExternalStore } from 'react';
import app from './ny/app.json';
import community from './ny/community.json';
import core from './ny/core.json';
import fleet from './ny/fleet.json';
import language from './ny/language.json';
import merchant from './ny/merchant.json';
import mobility from './ny/mobility.json';
import motoring from './ny/motoring.json';
import { NY_PATTERNS } from './ny/patterns';
import ticheze from './ny/ticheze.json';
import website from './ny/website.json';

/**
 * Languages for the whole app. English text is the key: write t('Send money')
 * and add the Chichewa for it to a file in ./ny. Missing entries fall back to
 * English, and `npm test` lists any t() text that has no Chichewa yet.
 */
export type Lang = 'en' | 'ny';
export const LANGS: Array<{ id: Lang; label: string; short: string }> = [
  { id: 'en', label: 'English', short: 'EN' },
  { id: 'ny', label: 'Chichewa', short: 'NY' },
];

type Dict = Record<string, string>;
export type Pattern = [RegExp, string];

const DICTS: Record<Exclude<Lang, 'en'>, Dict> = {
  ny: { ...core, ...app, ...mobility, ...motoring, ...fleet, ...merchant, ...ticheze, ...language, ...website, ...community },
};
const PATTERNS: Record<Exclude<Lang, 'en'>, Pattern[]> = { ny: [...NY_PATTERNS] };

/** For a new feature's own strings (one JSON file per feature in ./ny). */
export function addTranslations(lang: Exclude<Lang, 'en'>, dict: Dict, patterns: Pattern[] = []): void {
  Object.assign(DICTS[lang], dict);
  PATTERNS[lang].push(...patterns);
}

const KEY = 'peya.lang';
let current: Lang = initial();
const listeners = new Set<() => void>();

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'ny') return saved;
  } catch {
    /* storage blocked */
  }
  return typeof navigator !== 'undefined' && /^(ny|nya)\b/i.test(navigator.language) ? 'ny' : 'en';
}

function apply(lang: Lang) {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}
apply(current);

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* storage blocked */
  }
  apply(lang);
  listeners.forEach((l) => l());
}

/** Re-renders the caller when the language changes. App uses it, so every screen follows. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => current,
    () => current,
  );
}

function fill(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/**
 * Translate English text into the current language. Use {name} placeholders
 * for values: t('Pay {amount}', { amount }). Text from the server (fee lines,
 * errors, labels) goes through the same call and also matches patterns.
 */
export function t(text: string, vars?: Record<string, string | number>): string {
  if (current === 'en' || !text) return fill(text, vars);
  const dict = DICTS[current];
  const hit = dict[text];
  if (hit !== undefined) return fill(hit, vars);
  for (const [re, out] of PATTERNS[current]) {
    const m = re.exec(text);
    // Captured parts (labels, names) are translated too where an entry exists.
    if (m) return fill(out.replace(/\$(\d)/g, (_, i: string) => { const part = m[Number(i)] ?? ''; return dict[part] ?? part; }), vars);
  }
  return fill(text, vars);
}
