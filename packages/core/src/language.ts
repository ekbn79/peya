import { LANGUAGE_MODEL } from './languageModel';

/**
 * Which language a short post or comment is written in, worked out offline on
 * the phone or the server with no outside service. It is a small statistical
 * model: it compares the three-letter pieces of the words with counts learnt
 * from sample text in each language (a naive Bayes classifier), and adds weight
 * for common words that belong to one language. It also spots posts that mix
 * English with a Malawian language.
 *
 * How good it is depends on how much real text each language had to learn from:
 * Chichewa and English are good, Tumbuka and Yao fair, and Lomwe, Sena and Tonga
 * are rough (marked `experimental`). Short posts of one or two words come back
 * as 'und' (not sure). Rebuild the model with scripts/build-language-model.mjs.
 */

export type LangCode = 'en' | 'ny' | 'tum' | 'yao' | 'lon' | 'seh' | 'tog';
export type DetectedLang = LangCode | 'und';

export const LANGUAGES: Record<LangCode, { name: string; native: string; experimental?: boolean; homeDistricts: string[] }> = {
  ny: { name: 'Chichewa', native: 'Chichewa', homeDistricts: [] },
  en: { name: 'English', native: 'English', homeDistricts: [] },
  tum: { name: 'Tumbuka', native: 'Chitumbuka', homeDistricts: ['Mzimba', 'Rumphi', 'Karonga', 'Chitipa'] },
  yao: { name: 'Yao', native: 'Chiyao', homeDistricts: ['Mangochi', 'Machinga', 'Balaka', 'Zomba'] },
  lon: { name: 'Lomwe', native: 'Elhomwe', experimental: true, homeDistricts: ['Mulanje', 'Thyolo', 'Phalombe', 'Chiradzulu'] },
  seh: { name: 'Sena', native: 'Chisena', experimental: true, homeDistricts: ['Nsanje', 'Chikwawa'] },
  tog: { name: 'Tonga', native: 'Chitonga', experimental: true, homeDistricts: ['Nkhata Bay', 'Likoma'] },
};
export const LANG_CODES = Object.keys(LANGUAGES) as LangCode[];

export interface LanguageGuess {
  lang: DetectedLang;
  /** 0 to 1: how sure the model is about `lang`. */
  confidence: number;
  /** A second language mixed in, usually English alongside a Malawian language. */
  mixedWith?: LangCode;
  /** The best few candidates, most likely first. */
  scores: Array<{ lang: LangCode; p: number }>;
}

/**
 * Common words that point to one language. Words shared between languages
 * (zikomo, ndalama, ntchito, kuti...) are left out on purpose. Weights: 2 for a
 * strong sign, 1 for a softer one. Written without ŵ (it is folded into w).
 */
const WORDS: Record<LangCode, Record<string, number>> = {
  en: Object.fromEntries(
    ('the and is are was were to of in on at for with this that these those it its you your we our they their my me he she his her ' +
      'have has had will would can could should not but from by about what when where who how why please thanks thank today ' +
      'tomorrow yesterday good morning very all any some there here be been do does did just so if or than then our us them ' +
      'week weekend price prices market free great nice love new get going know want need people').split(' ').map((w) => [w, 2]),
  ),
  ny: {
    ndili: 2, tili: 2, ali: 1, uli: 1, bwanji: 2, chiyani: 2, kwambiri: 2, ndikufuna: 2, zinthu: 2, zakudya: 2, kudya: 2, ife: 1, inu: 2,
    ayi: 2, lero: 1, mawa: 2, dzulo: 2, tsopano: 2, koma: 2, sindikudziwa: 2, zabwino: 2, wabwino: 2, kodi: 2, ndithu: 2, nonse: 2,
    anzanga: 2, msika: 1, chimanga: 1, mvula: 1, abambo: 2, amayi: 2, anthu: 1, kupita: 2, kubwera: 2, chonde: 2, zonse: 2, tiyeni: 2,
    mwina: 2, ndipo: 1, nanga: 2, eya: 1, nkhaniyi: 2, ndimakonda: 2, kuno: 1, ambiri: 2, bwerani: 2, chabwino: 2, apa: 1, pano: 1,
    sabata: 1, mtengo: 1, mwezi: 1, ndife: 2, zikomo: 0, ndi: 1,
  },
  tum: {
    makora: 2, chomene: 2, yayi: 1, enya: 2, ise: 2, imwe: 1, ivyo: 2, vinthu: 2, vyose: 2, vyakurya: 2, kurya: 2, kuluta: 2, kwiza: 2,
    nkhukhumba: 2, kukhumba: 1, nchivichi: 2, kweni: 2, kweniso: 2, mbwenu: 2, yewo: 1, sono: 1, para: 1, chara: 2, nkhumanya: 2,
    kumanya: 2, namachero: 2, mazuwa: 2, ghano: 2, wanthu: 1, wana: 1, wanandi: 2, tose: 2, mose: 1, kasi: 1, chiuta: 1, nili: 2,
    nkhuluta: 2, tikuluta: 2, wovwiri: 1, vula: 1, uryo: 2, pamoza: 1, zani: 1, ndimwe: 2, njani: 2, lane: 2, makola: 0,
  },
  yao: {
    chenene: 2, mnope: 2, elo: 1, wandu: 2, mundu: 2, jwalijose: 2, nambo: 2, soni: 2, ni: 1, wosope: 2, lelo: 1, masengo: 2,
    ligongo: 2, lya: 2, jwa: 2, ja: 1, gali: 2, akwete: 2, tukutogolela: 2, achimwene: 2, achalongo: 2, wanache: 2, chilambo: 2,
    ngusaka: 2, ngusosa: 2, kusosa: 2, mbiya: 2, ula: 1, uwe: 2, mli: 2, tuli: 2, chetu: 2, yindu: 2, asyene: 2, kwende: 1,
    chikamuchisyo: 2, ambusye: 2, mpela: 2, achinjangu: 2, mwangalola: 2, ana: 0,
  },
  lon: {
    atthu: 2, othene: 2, saana: 2, muluku: 2, okhala: 2, ohaana: 2, nnakhala: 2, nave: 2, vano: 1, itthu: 2, etthu: 2, mutthu: 2,
    nyuwo: 2, miyo: 2, ehali: 2, kiri: 1, khweene: 2, sothene: 2, moota: 2, wira: 1, ohiya: 2, nnarowa: 2, omusi: 1,
  },
  seh: {
    tani: 2, mbwenye: 2, pinthu: 2, pyonsene: 2, kobiri: 2, nkhabe: 2, pontho: 2, ndiri: 2, tiri: 2, uri: 1, ari: 1, muri: 1,
    towera: 2, tenepa: 2, tenepo: 2, ndisafuna: 2, tisalima: 2, kakamwe: 2, mwadzuka: 2, asaenda: 2, tisaenda: 2, iri: 1,
  },
  tog: {
    makola: 2, ukongwa: 2, waka: 1, nadi: 1, tawonga: 1, mwawuka: 1, kulya: 2, chakulya: 2, vyakulya: 2, tilye: 2, limoza: 2,
    nthowa: 2, somba: 1, zisaniya: 2, nkhukhumba: 0,
  },
};

const LEXICON = new Map<string, Array<[LangCode, number]>>();
for (const lang of LANG_CODES) {
  for (const [w, weight] of Object.entries(WORDS[lang])) {
    if (!weight) continue;
    const list = LEXICON.get(w) ?? [];
    list.push([lang, weight]);
    LEXICON.set(w, list);
  }
}

/** Unseen pieces get a small share, as if from this many possible pieces. */
const VOCAB = 6000;
/** How much one strong known word is worth, in the same units as a trigram's log-likelihood. */
const WORD_WEIGHT = 1.6;
/** Spreads out the scores so short texts aren't overconfident. */
const TEMPERATURE = 0.6;
const MIN_CONFIDENCE = 0.5;

const LOGP: Record<LangCode, { floor: number; grams: Map<string, number> }> = Object.fromEntries(
  LANG_CODES.map((l) => {
    const m = LANGUAGE_MODEL[l]!;
    const denom = m.total + VOCAB;
    return [l, { floor: Math.log(1 / denom), grams: new Map(Object.entries(m.grams).map(([g, c]) => [g, Math.log((c + 1) / denom)])) }];
  }),
) as Record<LangCode, { floor: number; grams: Map<string, number> }>;

/** Lowercase, fold ŵ into w, drop links, @names, #tags, numbers and punctuation. */
export function normalizeForLanguage(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/ŵ/g, 'w')
    .replace(/[’‘`]/g, "'")
    .replace(/https?:\/\/\S+|[@#][\p{L}0-9_.]+/gu, ' ')
    .replace(/[^a-z']+/g, ' ')
    .replace(/(^|\s)'+|'+(?=\s|$)/g, ' ')
    .trim();
}

export function detectLanguage(text: string): LanguageGuess {
  const words = normalizeForLanguage(text).split(' ').filter((w) => w.length > 0);
  const letters = words.join('').length;
  const und: LanguageGuess = { lang: 'und', confidence: 0, scores: [] };
  if (words.length === 0 || letters < 6) return und;

  const score = Object.fromEntries(LANG_CODES.map((l) => [l, 0])) as Record<LangCode, number>;
  const hits = Object.fromEntries(LANG_CODES.map((l) => [l, 0])) as Record<LangCode, number>;
  let grams = 0;
  for (const w of words) {
    const known = LEXICON.get(w);
    // Common English words count through the word list only, so a Malawian language
    // mixed with English isn't pulled towards whichever language has English-like pieces.
    const s = known?.some(([l]) => l === 'en') ? '' : ` ${w} `;
    for (let i = 0; i + 3 <= s.length; i++) {
      const g = s.slice(i, i + 3);
      grams++;
      for (const l of LANG_CODES) score[l] += LOGP[l].grams.get(g) ?? LOGP[l].floor;
    }
    for (const [l, weight] of known ?? []) {
      score[l] += WORD_WEIGHT * weight;
      hits[l] += weight;
    }
  }

  // Softmax over per-piece averages, scaled by length: longer text earns more certainty.
  const n = Math.max(grams, 1);
  const scale = Math.sqrt(n) / TEMPERATURE;
  const avg = LANG_CODES.map((l) => ({ lang: l, s: (score[l] / n) * scale }));
  const top = Math.max(...avg.map((a) => a.s));
  const sum = avg.reduce((a, x) => a + Math.exp(x.s - top), 0);
  const scores = avg.map((a) => ({ lang: a.lang, p: Math.exp(a.s - top) / sum })).sort((a, b) => b.p - a.p);

  const best = scores[0]!;
  // One or two words: only trust a clear known word.
  const short = words.length < 3 && hits[best.lang] < 2;
  if (best.p < MIN_CONFIDENCE || short) return { ...und, scores: scores.slice(0, 3).map(round) };

  // English mixed into a Malawian language (or the other way round).
  let mixedWith: LangCode | undefined;
  const local = LANG_CODES.filter((l) => l !== 'en').sort((a, b) => hits[b] - hits[a])[0]!;
  if (best.lang !== 'en' && hits.en >= 4 && hits.en >= hits[best.lang] * 0.4) mixedWith = 'en';
  else if (best.lang === 'en' && hits[local] >= 3) mixedWith = local;

  return { lang: best.lang, confidence: Math.min(0.99, Math.round(best.p * 100) / 100), mixedWith, scores: scores.slice(0, 3).map(round) };
}

function round(x: { lang: LangCode; p: number }) {
  return { lang: x.lang, p: Math.round(x.p * 100) / 100 };
}

export function languageName(lang: DetectedLang): string {
  return lang === 'und' ? 'Not sure' : LANGUAGES[lang].name;
}
