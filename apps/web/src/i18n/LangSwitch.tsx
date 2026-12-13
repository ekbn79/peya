import { LANGS, setLang, t, useLang } from '.';

/** English / Chichewa toggle. compact shows EN / NY for tight headers. */
export function LangSwitch({ compact = false }: { compact?: boolean }) {
  const lang = useLang();
  return (
    <div className="seg lang-switch" role="radiogroup" aria-label={t('Language')}>
      {LANGS.map((l) => (
        <button key={l.id} type="button" role="radio" aria-checked={l.id === lang} lang={l.id} title={l.label} className={`chip ${l.id === lang ? 'on' : ''}`} onClick={() => setLang(l.id)}>
          {compact ? l.short : l.label}
        </button>
      ))}
    </div>
  );
}
