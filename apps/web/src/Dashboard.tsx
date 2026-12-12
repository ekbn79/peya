import { useState } from 'react';
import { formatMoney, fundingLabel, toMinor, type Merchant } from '@peya/core';
import { client } from './api';
import { QrImage, useLoad } from './ui';

export function Dashboard() {
  const [merchant, setMerchant] = useState<Merchant>();
  if (!merchant) return <MerchantSignIn onDone={setMerchant} />;
  return <Overview merchant={merchant} />;
}

function MerchantSignIn({ onDone }: { onDone: (m: Merchant) => void }) {
  const [id, setId] = useState('mch_freshmart');
  const [pin, setPin] = useState(client.mode === 'demo' ? '1234' : '');
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      onDone(await client.merchantSignIn(id, pin));
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <div className="phone">
      <form className="screen" onSubmit={submit} style={{ justifyContent: 'center' }}>
        <h1>Merchant dashboard</h1>
        <p className="muted" style={{ margin: 0 }}>Sales, QR codes, settlement and today's rates.</p>
        <label className="field">Merchant id<input className="input" value={id} onChange={(e) => setId(e.target.value)} /></label>
        <label className="field">PIN<input className="input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} /></label>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn">Sign in</button>
        {client.mode === 'demo' && <span className="muted small">Demo: mch_freshmart or mch_techhub, PIN 1234.</span>}
        <a href="#/" className="small">‹ Back to the mobile app</a>
      </form>
    </div>
  );
}

function Overview({ merchant }: { merchant: Merchant }) {
  const summary = useLoad(() => client.merchantSummary(), []);
  const rates = useLoad(() => client.rates(), []);
  const [qrAmount, setQrAmount] = useState('');
  const [qrRef, setQrRef] = useState('');
  const [dynamicQr, setDynamicQr] = useState('');
  const [msg, setMsg] = useState('');
  const s = summary.data;
  const cur = rates.data?.base ?? 'MWK';

  const makeQr = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    try {
      setDynamicQr(await client.merchantQr(toMinor(qrAmount), qrRef || undefined));
    } catch (err) {
      setMsg((err as Error).message);
    }
  };
  const settle = async () => {
    setMsg('');
    try {
      const t = await client.settle();
      setMsg(`Settled ${formatMoney(t.amount, cur)} to ${t.to.name}.`);
      summary.reload();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  const hours = s?.byHour.slice(6, 22) ?? [];
  const max = Math.max(1, ...hours.map((h) => h.amount));
  const peak = hours.reduce((a, h) => (h.amount > a.amount ? h : a), { hour: -1, amount: 0 });

  return (
    <div className="dash">
      <aside>
        <div className="row"><img src={`${import.meta.env.BASE_URL}icon.svg`} width={34} height={34} alt="" /><strong className="num" style={{ fontSize: 20 }}>MobiPeya</strong></div>
        <nav className="stack" style={{ gap: 4 }} aria-label="Dashboard">
          {['Overview', 'Transactions', 'QR codes', 'Settlement', 'Tariff'].map((l, i) => <a key={l} href={`#/dashboard/${l.toLowerCase()}`} className={`navlink ${i === 0 ? 'on' : ''}`}>{l}</a>)}
        </nav>
        <a href="#/" className="small">‹ Mobile app</a>
        {client.mode === 'demo' && <div className="card muted small" style={{ marginTop: 'auto' }}>Demo mode. Payments you make in the mobile app show up here.</div>}
      </aside>
      <main>
        <header className="between" style={{ flexWrap: 'wrap' }}>
          <div className="stack" style={{ gap: 4 }}>
            <span className="muted small">Merchant · {merchant.name} · {merchant.city}</span>
            <h1>Today, {new Date().toLocaleDateString([], { dateStyle: 'long' })}</h1>
          </div>
          <button className="btn quiet" style={{ width: 'auto', padding: '0 16px' }} onClick={() => summary.reload()}>Refresh</button>
        </header>
        {summary.error && <div className="error">{summary.error}</div>}
        {s && (
          <>
            <section className="kpis">
              <Kpi label="Sales today" value={formatMoney(s.gross, cur)} note={`${s.count} payments`} />
              <Kpi label="Fees (merchant discount)" value={formatMoney(s.fees, cur)} note="0.8%, capped" amber />
              <Kpi label="Net sales" value={formatMoney(s.net, cur)} note="After fees" />
              <Kpi label="Balance to settle" value={formatMoney(s.toSettle, cur)} note={merchant.settlementAccount} />
            </section>

            <section className="wrap">
              <div className="card wide stack">
                <div className="between"><h2>Sales by hour (UTC), {cur}</h2><span className="muted small">{peak.hour >= 0 ? `Peak ${String(peak.hour).padStart(2, '0')}:00` : 'No sales yet'}</span></div>
                <svg width="100%" height="200" viewBox="0 0 640 200" preserveAspectRatio="none" role="img" aria-label="Bar chart of today's sales by hour">
                  <line x1="0" y1="180" x2="640" y2="180" stroke="var(--line-2)" />
                  {hours.map((h, i) => {
                    const height = (h.amount / max) * 160;
                    return <rect key={h.hour} x={i * 40 + 6} y={180 - height} width="28" height={height} rx="5" fill={h.hour === peak.hour ? 'var(--accent)' : '#2a5a52'}><title>{`${h.hour}:00 ${formatMoney(h.amount, cur)}`}</title></rect>;
                  })}
                </svg>
                <div className="between muted small"><span>06:00</span><span>10:00</span><span>14:00</span><span>18:00</span><span>21:00</span></div>
              </div>
              <div className="card narrow stack" style={{ alignItems: 'center' }}>
                <h2 style={{ alignSelf: 'flex-start' }}>Counter QR (static)</h2>
                <QrImage value={s.staticQr} label={`Static QR for ${merchant.name}`} size={150} />
                <span className="muted small" style={{ textAlign: 'center' }}>EMVCo format. Print it at the till; customers type the amount.</span>
              </div>
            </section>

            <section className="wrap">
              <div className="card wide stack">
                <h2>Recent transactions</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table>
                    <thead><tr><th>Time</th><th>From</th><th>Type</th><th className="r">Amount</th><th className="r">Fee</th><th className="r">Net</th><th>Status</th></tr></thead>
                    <tbody>
                      {s.recent.map((t) => (
                        <tr key={t.id}>
                          <td className="muted">{new Date(t.createdAt).toLocaleTimeString([], { timeStyle: 'short' })}</td>
                          <td>{t.from.name}</td>
                          <td className="muted">{t.kind === 'settlement' ? 'Settlement' : `QR, ${fundingLabel(t.source ?? 'wallet')}`}</td>
                          <td className="r">{formatMoney(t.amount)}</td>
                          <td className="r" style={{ color: 'var(--amber)' }}>{formatMoney(t.receiverFee)}</td>
                          <td className="r"><strong>{formatMoney(t.amount - t.receiverFee)}</strong></td>
                          <td><span className="pill">{t.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="narrow stack" style={{ gap: 16 }}>
                <form className="card stack" onSubmit={makeQr}>
                  <h2>Charge a sale (dynamic QR)</h2>
                  <label className="field">Amount ({cur})<input className="input num" inputMode="decimal" value={qrAmount} onChange={(e) => setQrAmount(e.target.value)} placeholder="12,500.00" /></label>
                  <label className="field">Reference (optional)<input className="input" maxLength={25} value={qrRef} onChange={(e) => setQrRef(e.target.value)} /></label>
                  <button className="btn" disabled={!qrAmount}>Show QR</button>
                  {dynamicQr && <QrImage value={dynamicQr} label="QR for this sale" size={150} />}
                  {dynamicQr && <span className="mono muted">{dynamicQr}</span>}
                </form>
                <div className="card stack">
                  <h2>Settlement</h2>
                  <div className="between small"><span className="muted">To</span><span>{merchant.settlementAccount}</span></div>
                  <div className="between"><strong>Amount</strong><strong>{formatMoney(s.toSettle, cur)}</strong></div>
                  <button className="btn ghost" onClick={settle} disabled={s.toSettle <= 0}>Settle now</button>
                </div>
                {msg && <div className="card small">{msg}</div>}
                <div className="card stack">
                  <h2>Forex today, {cur}</h2>
                  {rates.data?.rates.map((r) => (
                    <div className="between small" key={r.code}><span>{r.code}</span><span className="num">{r.mid.toFixed(2)}</span><span className={r.changePct >= 0 ? 'up' : 'down'} style={{ minWidth: 56, textAlign: 'right' }}>{r.changePct >= 0 ? '+' : ''}{r.changePct.toFixed(2)}%</span></div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function Kpi({ label, value, note, amber }: { label: string; value: string; note: string; amber?: boolean }) {
  return (
    <div className="card stack" style={{ gap: 6 }}>
      <span className="muted small">{label}</span>
      <span className="num" style={{ fontSize: 24, fontWeight: 700 }}>{value}</span>
      <span className="small" style={{ color: amber ? 'var(--amber)' : 'var(--muted)' }}>{note}</span>
    </div>
  );
}
