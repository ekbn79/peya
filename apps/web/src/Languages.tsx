import { useEffect, useMemo, useState } from 'react';
import { detectLanguage, LANGUAGES, type DetectedLang, type LangCode, type LanguagePulse } from '@peya/core';
import { setLang, t, useLang } from './i18n';

/**
 * Language detection in Ticheze Malawi: labels on posts, a live hint while
 * writing, the "Languages" view in Malawi pulse, and a suggestion to switch the
 * app to the language someone writes in. Detection runs on the phone with the
 * small model in @peya/core, so nothing is sent anywhere to work it out.
 */

/** One colour per language, same everywhere. */
const COLOURS: Record<DetectedLang, string> = {
  ny: '#3ddc97',
  en: '#6aa8ff',
  tum: '#f5c46a',
  yao: '#ff8a6a',
  lon: '#c08cff',
  seh: '#5fd4e8',
  tog: '#ff6fae',
  und: '#5b6b7c',
};

export function langName(lang: DetectedLang): string {
  if (lang === 'und') return t('Not sure');
  switch (lang) {
    case 'ny': return t('Chichewa');
    case 'en': return t('English');
    case 'tum': return t('Tumbuka');
    case 'yao': return t('Yao');
    case 'lon': return t('Lomwe');
    case 'seh': return t('Sena');
    case 'tog': return t('Tonga');
  }
}

/** "Chichewa" or "Chichewa + English", for the line under a post's author. */
export function langLabel(lang: DetectedLang, mixedWith?: LangCode): string {
  if (lang === 'und') return '';
  return mixedWith ? t('{a} + {b}', { a: langName(lang), b: langName(mixedWith) }) : langName(lang);
}

/** Shows the language of what is being typed, updating as you write. */
export function LiveLanguage({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    const id = setTimeout(() => setShown(text), 250);
    return () => clearTimeout(id);
  }, [text]);
  const g = useMemo(() => detectLanguage(shown), [shown]);
  if (!shown.trim()) return null;
  return (
    <span className="muted small row" style={{ gap: 6 }} aria-live="polite">
      <Dot lang={g.lang} />
      {g.lang === 'und' ? t('Language: keep writing…') : t('Language: {name} (detected)', { name: langLabel(g.lang, g.mixedWith) })}
    </span>
  );
}

const HINT_KEY = 'peya.langHint';

/**
 * Suggests switching the app to the language someone writes in. The app speaks
 * English and Chichewa, so it only offers those two.
 */
export function LanguageHint({ writesIn }: { writesIn?: LangCode }) {
  const lang = useLang();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(HINT_KEY) === 'no';
    } catch {
      return false;
    }
  });
  const target = writesIn === 'ny' && lang === 'en' ? 'ny' : writesIn === 'en' && lang === 'ny' ? 'en' : undefined;
  if (!target || dismissed) return null;
  const no = () => {
    setDismissed(true);
    try {
      localStorage.setItem(HINT_KEY, 'no');
    } catch {
      /* storage blocked */
    }
  };
  return (
    <div className="notice stack" style={{ gap: 8 }}>
      <span>{target === 'ny' ? t('You mostly write in Chichewa. Use MobiPeya in Chichewa?') : t('You mostly write in English. Use MobiPeya in English?')}</span>
      <div className="row" style={{ gap: 8 }}>
        <button className="chip on" onClick={() => setLang(target)}>{target === 'ny' ? t('Switch to Chichewa') : t('Switch to English')}</button>
        <button className="chip" onClick={no}>{t('No thanks')}</button>
      </div>
    </div>
  );
}

function Dot({ lang }: { lang: DetectedLang }) {
  return <span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: COLOURS[lang], flex: 'none' }} />;
}

/** A bar split by language share, with a legend underneath. */
function Split({ langs }: { langs: Array<{ lang: DetectedLang; share: number }> }) {
  const rest = Math.max(0, 100 - langs.reduce((a, l) => a + l.share, 0));
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="progress" style={{ display: 'flex', height: 10 }} role="img" aria-label={langs.map((l) => `${langName(l.lang)} ${l.share}%`).join(', ')}>
        {langs.map((l) => <span key={l.lang} style={{ width: `${l.share}%`, background: COLOURS[l.lang] }} />)}
        {rest > 0.5 && <span style={{ width: `${rest}%`, background: '#26313d' }} />}
      </div>
      <div className="row small" style={{ gap: 10, flexWrap: 'wrap' }}>
        {langs.map((l) => (
          <span key={l.lang} className="row" style={{ gap: 4 }}><Dot lang={l.lang} />{langName(l.lang)} <span className="muted num">{l.share}%</span></span>
        ))}
      </div>
    </div>
  );
}

const REGION_LABEL = { Northern: () => t('Northern region'), Central: () => t('Central region'), Southern: () => t('Southern region') };

/** The "Languages people write in" part of Malawi pulse. */
export function LanguagePulseCard({ data }: { data: LanguagePulse }) {
  const [district, setDistrict] = useState('');
  const [tryText, setTryText] = useState('');
  const guess = useMemo(() => detectLanguage(tryText), [tryText]);
  const rows = district ? data.districts.filter((d) => d.district === district) : data.districts;
  return (
    <div className="card stack" style={{ gap: 12 }}>
      <strong>{t('Languages people write in')}</strong>
      <span className="muted small">{t('Worked out automatically from {n} posts and comments in the last 30 days.', { n: data.items })}</span>
      <Split langs={data.national} />
      {data.mixedShare > 0 && <span className="muted small">{t('{p}% mix English with a Malawian language.', { p: data.mixedShare })}</span>}

      <strong className="small">{t('By region')}</strong>
      {data.regions.map((r) => (
        <div key={r.region} className="stack" style={{ gap: 4 }}>
          <span className="small">{REGION_LABEL[r.region]()}</span>
          <Split langs={r.langs} />
        </div>
      ))}

      <div className="between">
        <strong className="small">{t('By district')}</strong>
        <select className="input" style={{ width: 'auto', height: 32, padding: '0 8px' }} value={district} onChange={(e) => setDistrict(e.target.value)} aria-label={t('District')}>
          <option value="">{t('All districts')}</option>
          {data.districts.map((d) => <option key={d.district} value={d.district}>{d.district}</option>)}
        </select>
      </div>
      {rows.length === 0 && <span className="muted small">{t('No district has enough different writers yet.')}</span>}
      {rows.map((d) => (
        <div key={d.district} className="stack" style={{ gap: 4 }}>
          <div className="between small"><span>{d.district} <span className="muted">· {REGION_LABEL[d.region]()}</span></span></div>
          <Split langs={d.langs} />
        </div>
      ))}
      {data.hidden > 0 && <span className="muted small">{t('{n} posts and comments are left out of the region and district rows because too few people wrote in that language there.', { n: data.hidden })}</span>}

      <details>
        <summary className="small" style={{ cursor: 'pointer' }}>{t('Try the language detector')}</summary>
        <div className="stack" style={{ gap: 6, marginTop: 8 }}>
          <input className="input" placeholder={t('Type a sentence in any Malawian language')} value={tryText} onChange={(e) => setTryText(e.target.value)} maxLength={300} />
          {tryText.trim() && (
            <span className="small row" style={{ gap: 6 }}>
              <Dot lang={guess.lang} />
              {guess.lang === 'und'
                ? t('Not sure yet. Try a longer sentence.')
                : t('{name}, {p}% sure', { name: langLabel(guess.lang, guess.mixedWith), p: Math.round(guess.confidence * 100) })}
              {guess.lang !== 'und' && LANGUAGES[guess.lang].experimental && <span className="pill">{t('experimental')}</span>}
            </span>
          )}
        </div>
      </details>
      <p className="muted small" style={{ margin: 0 }}>{t(data.note)}</p>
    </div>
  );
}
