#!/usr/bin/env node
// Checks that every t('…') text in the web app has a Chichewa entry.
// Usage: node scripts/check-i18n.mjs [--list]   (--list prints missing keys per file as JSON)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const src = join(root, 'apps/web/src');
const dictDir = join(src, 'i18n/ny');

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|jsx?)$/.test(f) ? [p] : [];
  });
}

// t('text') or t("text"), first argument a plain string literal.
const CALL = /\bt\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")\s*[,)]/g;
// t(cond ? 'a' : 'b', …): both texts are keys.
const TERNARY = /\bt\([^'"\n]*?\?\s*'((?:[^'\\\n]|\\.)*)'\s*:\s*'((?:[^'\\\n]|\\.)*)'/g;
const unescape = (s) => s.replace(/\\(.)/g, '$1');

const dict = {};
const dupes = [];
for (const f of readdirSync(dictDir).filter((f) => f.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(join(dictDir, f), 'utf8'));
  for (const [k, v] of Object.entries(d)) {
    if (k in dict && dict[k] !== v) dupes.push(`${k} (${f})`);
    if (typeof v !== 'string' || !v.trim()) throw new Error(`Empty translation for "${k}" in ${f}`);
    dict[k] = v;
  }
}

const missing = {};
const badVars = [];
let total = 0;
// MobiPeya Community Space (apps/community) uses the same dictionary.
const community = join(root, 'apps/community/src');
for (const file of [...walk(src), ...walk(community)]) {
  const text = readFileSync(file, 'utf8');
  const keys = [...text.matchAll(CALL)].map((m) => m[1] ?? m[2]);
  for (const m of text.matchAll(TERNARY)) keys.push(m[1], m[2]);
  for (const raw of keys) {
    const key = unescape(raw);
    total++;
    if (!(key in dict)) (missing[relative(join(root, 'apps'), file)] ??= new Set()).add(key);
    else {
      const want = [...key.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(',');
      const got = [...dict[key].matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(',');
      if (want !== got) badVars.push(`${key}  →  ${dict[key]}`);
    }
  }
}

const list = Object.fromEntries(Object.entries(missing).map(([f, s]) => [f, [...s]]));
const count = Object.values(list).reduce((a, l) => a + l.length, 0);
if (process.argv.includes('--list')) {
  console.log(JSON.stringify(list, null, 2));
  process.exit(0);
}
if (dupes.length) console.error(`Same English text translated differently in two files:\n  ${dupes.join('\n  ')}`);
if (badVars.length) console.error(`Placeholders differ between English and Chichewa:\n  ${badVars.join('\n  ')}`);
if (count) {
  console.error(`${count} text(s) have no Chichewa yet:`);
  for (const [f, keys] of Object.entries(list)) for (const k of keys) console.error(`  ${f}: ${k}`);
}
if (count || dupes.length || badVars.length) process.exit(1);
console.log(`i18n: ${total} t() calls, all have Chichewa (${Object.keys(dict).length} entries).`);
