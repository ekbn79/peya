import { useEffect, useState } from 'react';
import type { Verification } from '@peya/core';
import { client } from './api';
import { codeFrom, motoring } from './motoringApi';
import { Icon } from './ui';
import { LangSwitch } from './i18n/LangSwitch';
import { t } from './i18n';

/**
 * Public check for an insurance certificate or road traffic receipt, opened
 * by scanning its QR with any phone camera. Shows only what the printed
 * certificate shows.
 */
export function Verify({ code: initial }: { code: string }) {
  const [text, setText] = useState(initial);
  const [result, setResult] = useState<Verification>();
  const [error, setError] = useState('');
  const check = async (raw: string) => {
    setError('');
    setResult(undefined);
    try {
      setResult(await motoring.verify(codeFrom(raw)));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    if (initial) void check(initial);
  }, [initial]);
  const ok = result?.valid;
  return (
    <div className="phone">
      <div className="screen">
        <div className="between"><a href="#/" className="back">‹ MobiPeya</a><LangSwitch compact /></div>
        <h1>{t('Check a certificate')}</h1>
        <span className="muted small">{t('For traffic officers, testing stations and garages. Scan the QR on an insurance certificate or road traffic receipt, or paste its code.')}</span>
        <label className="field">{t('Code or link')}<input className="input mono" value={text} onChange={(e) => setText(e.target.value)} placeholder="MPV1.P.…" /></label>
        <button className="btn" disabled={!text.trim()} onClick={() => check(text)}>{t('Check')}</button>
        {error && <div className="error" role="alert">{t(error)}</div>}
        {result && (
          <div className="card stack" style={{ borderColor: ok ? 'var(--accent)' : 'var(--red)' }} role="status">
            <div className="row">
              <span className="avatar" style={{ background: ok ? 'var(--accent-dim)' : '#2a1616' }}>
                {ok ? <Icon name="check" size={20} color="var(--accent)" width={2.5} /> : <span className="down" style={{ fontSize: 18 }}>✕</span>}
              </span>
              <div className="stack" style={{ gap: 0 }}>
                <strong className={ok ? 'up' : 'down'}>{ok ? t('Valid') : t('Not valid')}</strong>
                <span className="muted small">{result.reason ? t(result.reason) : `${t(result.title ?? '')} · ${t(result.status ?? '')}`}</span>
              </div>
            </div>
            {result.kind && (
              <div className="breakdown">
                {result.number && <Line k={result.kind === 'policy' ? t('Policy') : t('Receipt')} v={result.number} />}
                {result.holder && <Line k={t('Holder')} v={result.holder} />}
                {result.plate && <Line k={t('Vehicle')} v={result.plate} />}
                {result.issuer && <Line k={t('Issued by')} v={t(result.issuer)} />}
                {result.validFrom && <Line k={t('From')} v={result.validFrom} />}
                {result.validUntil && <Line k={t('Until')} v={result.validUntil} />}
              </div>
            )}
            <span className="muted small">{t('Checked {time}', { time: new Date(result.checkedAt).toLocaleString() })}</span>
          </div>
        )}
        {client.mode === 'demo' && <span className="muted small">{t('Demo mode: certificates live in the browser that issued them, so checks work on this device only. With the API connected, any phone can check them.')}</span>}
      </div>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return <div className="between"><span className="muted">{k}</span><span>{v}</span></div>;
}
