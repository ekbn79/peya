import { useEffect, useState } from 'react';
import {
  COVER_LABEL,
  CRYPTO,
  ROAD_SERVICE_LABEL,
  VEHICLE_CLASS_LABEL,
  formatAsset,
  formatMoney,
  fundingLabel,
  toMinor,
  type BillQuote,
  type Claim,
  type CoverType,
  type CryptoAsset,
  type InsuranceQuote,
  type MotoringOverview,
  type PayMethod,
  type Policy,
  type Reminder,
  type ServiceReceipt,
  type TrafficFine,
  type WalletView,
} from '@peya/core';
import { newKey } from './api';
import { motoring, verifyUrl } from './motoringApi';
import { Icon, QrImage, useLoad } from './ui';
import { t } from './i18n';

type View =
  | { v: 'home' }
  | { v: 'quote'; cover?: CoverType; vehicleId?: string }
  | { v: 'roadtax'; vehicleId: string }
  | { v: 'cof'; vehicleId: string }
  | { v: 'licence' }
  | { v: 'fine'; reference?: string }
  | { v: 'claim'; policyId: string }
  | { v: 'claimDetail'; claimId: string }
  | { v: 'policy'; policyId: string }
  | { v: 'receipt'; receipt: ServiceReceipt };

// t() looks this up in ./i18n/ny/motoring.json.
const CONCEPT_NOTE = 'Concept. Insurers and the road traffic authority are simulated with sample prices. A live service needs an insurance intermediary licence and an agreement with the authority.';

/** Car and road: insurance, road tax, fitness certificates, licences and traffic fines. */
export function Motoring({ wallet, onPaid, onBack }: { wallet: WalletView; onPaid: () => void; onBack: () => void }) {
  const [view, setView] = useState<View>({ v: 'home' });
  const [tick, setTick] = useState(0);
  const data = useLoad(() => motoring.overview(), [tick]);
  const go = (v: View) => {
    setView(v);
    scrollTo(0, 0);
  };
  const refresh = () => {
    setTick((n) => n + 1);
    onPaid();
  };
  const paid = (receipt: ServiceReceipt) => {
    refresh();
    go({ v: 'receipt', receipt });
  };
  const o = data.data;
  if (data.error) return <div className="screen"><button className="back" onClick={onBack}>‹ {t('Back')}</button><p className="error">{t(data.error)}</p></div>;
  if (!o) return <div className="screen"><span className="muted">{t('Loading…')}</span></div>;
  const back = () => go({ v: 'home' });

  return (
    <div className="screen">
      <button className="back" onClick={view.v === 'home' ? onBack : back}>‹ {t('Back')}</button>
      {view.v === 'home' && <Home o={o} go={go} />}
      {view.v === 'quote' && <Quote o={o} wallet={wallet} initial={view} onPaid={paid} />}
      {view.v === 'roadtax' && <RoadTax o={o} wallet={wallet} vehicleId={view.vehicleId} onPaid={paid} />}
      {view.v === 'cof' && <Cof o={o} wallet={wallet} vehicleId={view.vehicleId} onPaid={paid} />}
      {view.v === 'licence' && <Licence o={o} wallet={wallet} onPaid={paid} />}
      {view.v === 'fine' && <Fine wallet={wallet} initial={view.reference} onPaid={paid} />}
      {view.v === 'claim' && <NewClaim policy={o.policies.find((p) => p.id === view.policyId)!} onFiled={(c) => { refresh(); go({ v: 'claimDetail', claimId: c.id }); }} />}
      {view.v === 'claimDetail' && <ClaimDetail claim={o.claims.find((c) => c.id === view.claimId)} onChange={refresh} />}
      {view.v === 'policy' && <PolicyView policy={o.policies.find((p) => p.id === view.policyId)!} go={go} />}
      {view.v === 'receipt' && <ReceiptView receipt={view.receipt} policy={o.policies.find((p) => view.receipt.details.includes(`Policy ${p.number}`))} />}
    </div>
  );
}

// ---------- home ----------

function Home({ o, go }: { o: MotoringOverview; go: (v: View) => void }) {
  const [tab, setTab] = useState<'insurance' | 'road' | 'receipts'>('insurance');
  return (
    <>
      <div className="stack" style={{ gap: 4 }}>
        <h1>{t('Car and road')}</h1>
        <span className="muted small">{t('Insurance, road tax, fitness certificates, licences and fines, paid from your wallet with a QR receipt.')}</span>
      </div>
      <div className="notice">{t(CONCEPT_NOTE)}</div>

      {o.reminders.length > 0 && (
        <section className="stack">
          <h2>{t('Due soon')}</h2>
          {o.reminders.map((r) => <ReminderRow key={r.id} r={r} o={o} go={go} />)}
        </section>
      )}

      <section className="stack">
        <h2>{t('My vehicles')}</h2>
        {o.vehicles.length === 0 && <span className="muted small">{t('No vehicles on your profile.')}</span>}
        {o.vehicles.map((v) => (
          <div key={v.id} className="card stack" style={{ gap: 8 }}>
            <div className="between">
              <div className="stack" style={{ gap: 0 }}>
                <strong>{v.plate}</strong>
                <span className="muted small">{v.year} {v.make} {v.model} · {t(VEHICLE_CLASS_LABEL[v.vehicleClass])}</span>
              </div>
              <span className={`pill ${v.compliance.ok ? '' : 'warn'}`}>{v.compliance.ok ? t('Road ready') : t('Action needed')}</span>
            </div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              <Status ok={v.compliance.insurance.valid} label={v.compliance.insurance.valid ? t('Insured to {date}', { date: short(v.compliance.insurance.until!) }) : t('Not insured')} />
              <Status ok={v.compliance.roadTax.valid} label={t(v.compliance.roadTax.valid ? 'Road tax to {date}' : 'Road tax expired {date}', { date: short(v.compliance.roadTax.until) })} />
              <Status ok={v.compliance.cof.valid} label={t(v.compliance.cof.valid ? 'COF to {date}' : 'COF expired {date}', { date: short(v.compliance.cof.until) })} />
              {v.compliance.unpaidFines > 0 && <Status ok={false} label={t(v.compliance.unpaidFines > 1 ? '{n} unpaid fines' : '{n} unpaid fine', { n: v.compliance.unpaidFines })} />}
            </div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              <button className="chip" onClick={() => go({ v: 'quote', cover: 'comprehensive', vehicleId: v.id })}>{t('Insure')}</button>
              <button className="chip" onClick={() => go({ v: 'roadtax', vehicleId: v.id })}>{t('Road tax')}</button>
              <button className="chip" onClick={() => go({ v: 'cof', vehicleId: v.id })}>{t('Book COF')}</button>
            </div>
          </div>
        ))}
      </section>

      <div className="actions">
        <Tile label={t('Get insured')} onClick={() => go({ v: 'quote' })} />
        <Tile label={t('Pay a fine')} onClick={() => go({ v: 'fine' })} />
        <Tile label={t("Driver's licence")} onClick={() => go({ v: 'licence' })} />
        <Tile label={t('Check a QR')} onClick={() => { location.hash = '#/verify'; }} />
      </div>

      <div className="row" role="tablist" style={{ gap: 6 }}>
        {(['insurance', 'road', 'receipts'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
            {k === 'insurance' ? t('Policies and claims') : k === 'road' ? t('Fines and bookings') : t('Receipts')}
          </button>
        ))}
      </div>

      {tab === 'insurance' && (
        <section className="stack">
          {o.policies.map((p) => (
            <button key={p.id} className="source" onClick={() => go({ v: 'policy', policyId: p.id })}>
              <span className="stack" style={{ gap: 2 }}>
                <strong>{t(COVER_LABEL[p.cover])}{p.plate ? ` · ${p.plate}` : ''}</strong>
                <span className="muted small">{p.insurerName} · {p.number}</span>
              </span>
              <span className="muted small" style={{ textAlign: 'right' }}>{t('to {date}', { date: short(p.end) })}<br /><span className="up">{t('Certificate')} ›</span></span>
            </button>
          ))}
          {o.claims.length > 0 && <h2>{t('Claims')}</h2>}
          {o.claims.map((c) => (
            <button key={c.id} className="source" onClick={() => go({ v: 'claimDetail', claimId: c.id })}>
              <span className="stack" style={{ gap: 2 }}><strong>{c.number}</strong><span className="muted small">{c.insurerName} · {c.incidentDate}</span></span>
              <span className={`pill ${c.status === 'rejected' ? 'warn' : ''}`}>{t(c.status)}</span>
            </button>
          ))}
        </section>
      )}

      {tab === 'road' && (
        <section className="stack">
          {o.fines.map((f) => (
            <button key={f.reference} className="source" onClick={() => go({ v: 'fine', reference: f.reference })} disabled={f.status === 'paid'}>
              <span className="stack" style={{ gap: 2 }}><strong>{f.reference} · {f.plate}</strong><span className="muted small">{t(f.offence)}</span></span>
              <span className="stack" style={{ gap: 2, alignItems: 'flex-end' }}><strong>{formatMoney(f.amount)}</strong><span className={`small ${f.status === 'paid' ? 'up' : 'down'}`}>{t(f.status)}</span></span>
            </button>
          ))}
          {o.bookings.map((b) => <CofBookingRow key={b.id} b={b} />)}
        </section>
      )}

      {tab === 'receipts' && (
        <section className="stack">
          {o.receipts.length === 0 && <span className="muted small">{t('Payments you make here get a receipt with a QR code that anyone can check.')}</span>}
          {o.receipts.map((r) => (
            <button key={r.id} className="source" onClick={() => go({ v: 'receipt', receipt: r })}>
              <span className="stack" style={{ gap: 2 }}><strong>{t(r.title)}</strong><span className="muted small">{r.number} · {new Date(r.issuedAt).toLocaleDateString()}</span></span>
              <strong>{formatMoney(r.amount)}</strong>
            </button>
          ))}
        </section>
      )}
    </>
  );
}

function CofBookingRow({ b }: { b: MotoringOverview['bookings'][number] }) {
  const [state, setState] = useState(b.status);
  const [err, setErr] = useState('');
  return (
    <div className="card stack" style={{ gap: 6 }}>
      <div className="between"><strong>{t('COF inspection')} · {b.plate}</strong><span className="pill">{t(state)}</span></div>
      <span className="muted small">{b.station}, {b.date}</span>
      {state === 'booked' && (
        <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => motoring.passCof(b.id).then(() => setState('passed'), (e: Error) => setErr(e.message))}>
          {t('Simulate a pass (demo)')}
        </button>
      )}
      {err && <span className="error">{t(err)}</span>}
    </div>
  );
}

function ReminderRow({ r, o, go }: { r: Reminder; o: MotoringOverview; go: (v: View) => void }) {
  const act = (): [string, View] => {
    switch (r.kind) {
      case 'road_tax': return [t('Renew'), { v: 'roadtax', vehicleId: r.vehicleId! }];
      case 'cof': return [t('Book'), { v: 'cof', vehicleId: r.vehicleId! }];
      case 'insurance': {
        const v = o.vehicles.find((x) => x.id === r.vehicleId);
        return [t('Renew'), { v: 'quote', cover: v?.compliance.insurance.cover === COVER_LABEL.third_party ? 'third_party' : 'comprehensive', vehicleId: r.vehicleId }];
      }
      case 'driver_licence': return [t('Renew'), { v: 'licence' }];
      case 'fine': return [t('Pay'), { v: 'fine', reference: r.title.replace('Unpaid fine ', '') }];
    }
  };
  const [label, view] = act();
  const when = r.daysLeft < 0 ? t(r.daysLeft === -1 ? '{n} day overdue' : '{n} days overdue', { n: -r.daysLeft }) : r.daysLeft === 0 ? t('Today') : t(r.daysLeft === 1 ? 'In {n} day' : 'In {n} days', { n: r.daysLeft });
  return (
    <div className="list-item">
      <span style={{ width: 10, height: 10, borderRadius: 5, flex: 'none', background: r.severity === 'overdue' ? 'var(--red)' : 'var(--amber)' }} />
      <div className="stack" style={{ gap: 0, flex: 1 }}><strong style={{ fontSize: 14 }}>{t(r.title)}</strong><span className="muted small">{when} · {t(r.detail)}</span></div>
      <button className="chip on" onClick={() => go(view)}>{label}</button>
    </div>
  );
}

function Status({ ok, label }: { ok: boolean; label: string }) {
  return <span className="chip" style={{ color: ok ? 'var(--accent)' : 'var(--red)' }}>{ok ? '✓' : '!'} {label}</span>;
}

function Tile({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="action" onClick={onClick}>
      <span className="ic"><Icon name="shield" size={22} color="var(--accent)" /></span>
      {label}
    </button>
  );
}

// ---------- paying ----------

/** Choose how to pay, see every charge, then pay. Shared by every motoring payment. */
function PayBox({ wallet, amount, payee, onPay }: { wallet: WalletView; amount: number; payee: string; onPay: (method: PayMethod, key: string) => Promise<ServiceReceipt> }) {
  const [method, setMethod] = useState<PayMethod>('wallet');
  const [q, setQ] = useState<BillQuote>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);
  useEffect(() => {
    let live = true;
    setQ(undefined);
    motoring.fees(amount, method).then((x) => live && (setQ(x), setError('')), (e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [amount, method]);
  const methods: PayMethod[] = ['wallet', ...wallet.user.linked, ...(Object.keys(CRYPTO) as CryptoAsset[])];
  const bal = (m: PayMethod) => wallet.balances.find((b) => b.asset === (m === 'wallet' ? wallet.homeCurrency : m))?.display;
  const pay = async () => {
    setBusy(true);
    setError('');
    try {
      await onPay(method, key);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <div className="stack" role="radiogroup" aria-label={t('Pay with')}>
        <span className="muted small">{t('Pay with')}</span>
        {methods.map((m) => (
          <button key={m} role="radio" aria-checked={m === method} className={`source ${m === method ? 'on' : ''}`} onClick={() => setMethod(m)}>
            <span>{m === 'wallet' ? t('MobiPeya wallet') : m in CRYPTO ? t('{asset} (test network)', { asset: m }) : t('{name} (linked)', { name: t(fundingLabel(m as Exclude<PayMethod, CryptoAsset>)) })}</span>
            <span className="muted small">{bal(m) ?? t('charge applies')}</span>
          </button>
        ))}
      </div>
      {q && (
        <div className="breakdown">
          <div className="between"><span className="muted">{t('To {name}', { name: t(payee) })}</span><span>{formatMoney(q.amount, wallet.homeCurrency)}</span></div>
          {q.lines.map((l) => <div className="between" key={l.label}><span className="muted">{t(l.label)}</span><span style={{ color: 'var(--amber)' }}>{formatMoney(l.amount, wallet.homeCurrency)}</span></div>)}
          {q.senderFee === 0 && <div className="between"><span className="muted">{t('Charge')}</span><span className="up">{t('No charge')}</span></div>}
          <div className="between total"><span>{t('Total you pay')}</span><span>{q.crypto ? formatAsset(q.crypto.amount, q.crypto.asset) : formatMoney(q.totalDebit, wallet.homeCurrency)}</span></div>
          {q.crypto && <div className="between small"><span className="muted">{t('Rate')}</span><span className="muted">{t('{price} per {asset}', { price: formatMoney(Math.round(q.crypto.price * 100)), asset: q.crypto.asset })} · {t('worth {amount}', { amount: formatMoney(q.totalDebit, wallet.homeCurrency) })}</span></div>}
        </div>
      )}
      {error && <div className="error" role="alert">{t(error)}</div>}
      <button className="btn" disabled={!q || busy} onClick={pay}>{busy ? t('Paying…') : q ? t('Pay {amount}', { amount: q.crypto ? formatAsset(q.crypto.amount, q.crypto.asset) : formatMoney(q.totalDebit, wallet.homeCurrency) }) : t('Working out charges…')}</button>
    </div>
  );
}

// ---------- insurance ----------

function Quote({ o, wallet, initial, onPaid }: { o: MotoringOverview; wallet: WalletView; initial: { cover?: CoverType; vehicleId?: string }; onPaid: (r: ServiceReceipt) => void }) {
  const [cover, setCover] = useState<CoverType>(initial.cover ?? 'third_party');
  const [vehicleId, setVehicleId] = useState(initial.vehicleId ?? o.vehicles[0]?.id ?? '');
  const [term, setTerm] = useState(12);
  const [declared, setDeclared] = useState('');
  const [parcel, setParcel] = useState('');
  const [quotes, setQuotes] = useState<InsuranceQuote[]>();
  const [chosen, setChosen] = useState<InsuranceQuote>();
  const [error, setError] = useState('');
  const motor = cover === 'third_party' || cover === 'comprehensive';

  const get = async () => {
    setError('');
    setChosen(undefined);
    try {
      let declaredValue: number | undefined;
      if (cover === 'parcel') declaredValue = toMinor(declared || '0');
      setQuotes(await motoring.quotes({ cover, vehicleId: motor ? vehicleId : undefined, termMonths: motor ? term : undefined, declaredValue, parcel: cover === 'parcel' ? parcel : undefined }));
    } catch (e) {
      setQuotes(undefined);
      setError((e as Error).message);
    }
  };

  if (chosen) {
    return (
      <>
        <h1>{t('Pay premium')}</h1>
        <QuoteCard q={chosen} />
        <PayBox wallet={wallet} amount={chosen.premium} payee={chosen.insurerName} onPay={async (m, k) => { const r = await motoring.buy(chosen.id, m, k); onPaid(r.receipt); return r.receipt; }} />
        <button className="btn quiet" onClick={() => setChosen(undefined)}>{t('Compare other quotes')}</button>
      </>
    );
  }
  return (
    <>
      <h1>{t('Get insured')}</h1>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {(Object.keys(COVER_LABEL) as CoverType[]).map((c) => (
          <button key={c} className={`chip ${c === cover ? 'on' : ''}`} onClick={() => { setCover(c); setQuotes(undefined); }}>{t(COVER_LABEL[c])}</button>
        ))}
      </div>
      <span className="muted small">
        {cover === 'third_party' && t('The legal minimum. Pays for injury and damage you cause to others.')}
        {cover === 'comprehensive' && t('Third party cover plus your own vehicle against accident, fire and theft.')}
        {cover === 'ride' && t('Personal accident cover on taxi, kabaza and delivery trips you pay for with MobiPeya. One month.')}
        {cover === 'parcel' && t('Covers a parcel against loss or damage in transit for 7 days.')}
      </span>
      {motor && (
        <>
          <label className="field">{t('Vehicle')}
            <select className="input" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              {o.vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate} · {v.make} {v.model}</option>)}
            </select>
          </label>
          <div className="row" style={{ gap: 6 }}>
            <span className="muted small">{t('Term')}</span>
            {[1, 3, 6, 12].map((n) => <button key={n} className={`chip ${n === term ? 'on' : ''}`} onClick={() => setTerm(n)}>{t(n > 1 ? '{n} months' : '{n} month', { n })}</button>)}
          </div>
        </>
      )}
      {cover === 'parcel' && (
        <>
          <label className="field">{t('What is in the parcel')}<input className="input" maxLength={80} value={parcel} onChange={(e) => setParcel(e.target.value)} placeholder={t('e.g. Phone and charger')} /></label>
          <label className="field">{t('Declared value')} ({wallet.homeCurrency})<input className="input num" inputMode="decimal" value={declared} onChange={(e) => setDeclared(e.target.value)} placeholder="0.00" /></label>
        </>
      )}
      {error && <div className="error" role="alert">{t(error)}</div>}
      <button className="btn" onClick={get} disabled={motor && !vehicleId}>{t('Compare quotes')}</button>
      {quotes?.map((q, i) => (
        <div key={q.id} className="stack" style={{ gap: 6 }}>
          <QuoteCard q={q} best={i === 0} />
          <button className="btn ghost" onClick={() => setChosen(q)}>{t('Choose {name}', { name: q.insurerName.replace(' (sample)', '') })}</button>
        </div>
      ))}
      {quotes && <span className="muted small">{t('Sample insurers and prices. Quotes hold for 30 minutes.')} {quotes[0]?.start === today() ? t('Cover starts today.') : t('Cover starts on {date}, when your current cover ends.', { date: quotes[0]?.start ?? '' })}</span>}
    </>
  );
}

function QuoteCard({ q, best }: { q: InsuranceQuote; best?: boolean }) {
  return (
    <div className="card stack" style={{ gap: 6, borderColor: best ? 'var(--accent)' : undefined }}>
      <div className="between"><strong>{q.insurerName}</strong>{best && <span className="pill">{t('Lowest price')}</span>}</div>
      <div className="between"><span className="muted small">{t(COVER_LABEL[q.cover])}{q.plate ? ` · ${q.plate}` : ''} · {t('{from} to {to}', { from: q.start, to: q.end })}</span></div>
      <span className="balance" style={{ fontSize: 26 }}>{formatMoney(q.premium, 'MWK')}</span>
      {q.sumInsured && <span className="muted small">{t('Sum insured')} {formatMoney(q.sumInsured, 'MWK')}</span>}
      <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>{q.points.map((p) => <li key={p}>{t(p)}</li>)}</ul>
    </div>
  );
}

function PolicyView({ policy: p, go }: { policy: Policy; go: (v: View) => void }) {
  return (
    <>
      <h1>{t('Certificate')}</h1>
      <div className="card stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        <span className="small up">{t('Certificate of insurance')}</span>
        <strong>{t(COVER_LABEL[p.cover])}</strong>
        <span className="muted small">{p.insurerName}</span>
        <QrImage value={verifyUrl(p.verifyCode)} label={t('QR to verify policy {number}', { number: p.number })} size={180} />
        <span className="muted small">{t('Scan to check this policy is genuine and in force')}</span>
      </div>
      <div className="breakdown">
        <Row k={t('Policy number')} v={p.number} />
        <Row k={t('Insured')} v={p.holder} />
        {p.plate && <Row k={t('Vehicle')} v={p.plate} />}
        {p.parcel && <Row k={t('Parcel')} v={p.parcel} />}
        <Row k={t('Cover')} v={t('{from} to {to}', { from: p.start, to: p.end })} />
        <Row k={t('Premium')} v={formatMoney(p.premium, 'MWK')} />
        {p.sumInsured && <Row k={t('Sum insured')} v={formatMoney(p.sumInsured, 'MWK')} />}
      </div>
      {p.cover === 'third_party'
        ? <span className="muted small">{t('Third party cover pays the other party. If you are in an accident, share this certificate so they can claim on your policy.')}</span>
        : <button className="btn" onClick={() => go({ v: 'claim', policyId: p.id })}>{t('File a claim')}</button>}
      {p.vehicleId && <button className="btn quiet" onClick={() => go({ v: 'quote', cover: p.cover, vehicleId: p.vehicleId })}>{t('Renew')}</button>}
    </>
  );
}

function NewClaim({ policy, onFiled }: { policy: Policy; onFiled: (c: Claim) => void }) {
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    setError('');
    try {
      const next = [...photos];
      for (const f of [...files].slice(0, 3 - photos.length)) next.push(await compress(f));
      setPhotos(next);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      onFiled(await motoring.fileClaim({ policyId: policy.id, incidentDate: date, description, amountClaimed: toMinor(amount || '0'), photos }));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <>
      <h1>{t('File a claim')}</h1>
      <span className="muted small">{t(COVER_LABEL[policy.cover])} · {policy.insurerName} · {policy.number}</span>
      <label className="field">{t('When did it happen')}<input className="input" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="field">{t('What happened')}<textarea className="input" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('Where, what was damaged, anyone else involved, police report number if any')} /></label>
      <label className="field">{t('Amount you are claiming')} (MWK)<input className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" /></label>
      <div className="stack">
        <span className="muted small">{t('Photos of the damage (up to 3)')}</span>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {photos.map((p, i) => (
            <button key={i} onClick={() => setPhotos(photos.filter((_, j) => j !== i))} style={{ padding: 0, border: 0, background: 'none' }} aria-label={t('Remove photo {n}', { n: i + 1 })}>
              <img src={p} alt="" style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 12 }} />
            </button>
          ))}
          {photos.length < 3 && (
            <label className="tile" style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <span className="up" style={{ fontSize: 24 }}>+</span>
              <input type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
            </label>
          )}
        </div>
      </div>
      {error && <div className="error" role="alert">{t(error)}</div>}
      <button className="btn" disabled={busy || !description || !amount} onClick={submit}>{busy ? t('Sending…') : t('Send claim')}</button>
    </>
  );
}

function ClaimDetail({ claim, onChange }: { claim?: Claim; onChange: () => void }) {
  const [error, setError] = useState('');
  if (!claim) return <span className="muted">{t('Loading…')}</span>;
  return (
    <>
      <h1>{t('Claim {number}', { number: claim.number })}</h1>
      <div className="breakdown">
        <Row k={t('Insurer')} v={claim.insurerName} />
        <Row k={t('Policy')} v={claim.policyNumber} />
        <Row k={t('Incident')} v={claim.incidentDate} />
        <Row k={t('Claimed')} v={formatMoney(claim.amountClaimed, 'MWK')} />
        {claim.excess !== undefined && <Row k={t('Excess')} v={formatMoney(claim.excess, 'MWK')} />}
        {claim.approvedAmount !== undefined && <Row k={t('Paid to you')} v={formatMoney(claim.approvedAmount, 'MWK')} />}
        <Row k={t('Status')} v={t(claim.status)} />
      </div>
      <p className="small" style={{ margin: 0 }}>{claim.description}</p>
      {claim.photos.length > 0 && <div className="row" style={{ gap: 8 }}>{claim.photos.map((p, i) => <img key={i} src={p} alt={t('Damage photo {n}', { n: i + 1 })} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 12 }} />)}</div>}
      <section className="stack">
        <h2>{t('Progress')}</h2>
        {claim.history.map((h, i) => (
          <div key={i} className="stack small" style={{ gap: 4, borderLeft: '2px solid var(--line-2)', paddingLeft: 10 }}>
            <span className="row" style={{ gap: 8 }}><span className="pill">{t(h.status)}</span><span className="muted">{new Date(h.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></span>
            <span>{t(h.note)}</span>
          </div>
        ))}
      </section>
      {claim.status === 'submitted' && (
        <>
          <span className="muted small">{t("In a live service the insurer's assessor reviews the claim, and may call you or ask for a garage quote.")}</span>
          <button className="btn quiet" onClick={() => motoring.reviewClaim(claim.id).then(onChange, (e: Error) => setError(e.message))}>{t("Simulate the insurer's decision (demo)")}</button>
        </>
      )}
      {error && <div className="error">{t(error)}</div>}
    </>
  );
}

// ---------- road traffic ----------

function RoadTax({ o, wallet, vehicleId, onPaid }: { o: MotoringOverview; wallet: WalletView; vehicleId: string; onPaid: (r: ServiceReceipt) => void }) {
  const v = o.vehicles.find((x) => x.id === vehicleId)!;
  const [term, setTerm] = useState<3 | 6 | 12>(12);
  const fee = Math.floor((o.fees.roadTax[v.vehicleClass] * o.fees.termBps[term] + 5000) / 10000);
  return (
    <>
      <h1>{t('Road tax')}</h1>
      <div className="card stack" style={{ gap: 2 }}>
        <strong>{v.plate} · {v.make} {v.model}</strong>
        <span className="muted small">{t(VEHICLE_CLASS_LABEL[v.vehicleClass])} · {t(v.compliance.roadTax.valid ? 'current licence valid to {date}' : 'current licence expired on {date}', { date: v.roadTaxExpiry })}</span>
      </div>
      <div className="row" style={{ gap: 6 }}>
        {([3, 6, 12] as const).map((n) => <button key={n} className={`chip ${n === term ? 'on' : ''}`} onClick={() => setTerm(n)}>{t('{n} months', { n })}</button>)}
      </div>
      <span className="muted small">{t('Sample fees.')} {v.compliance.roadTax.valid ? t('The new licence starts the day after the current one ends.') : t('The new licence starts today.')}</span>
      <PayBox key={term} wallet={wallet} amount={fee} payee="Road Traffic Authority" onPay={async (m, k) => { const r = await motoring.roadTax(v.id, term, m, k); onPaid(r.receipt); return r.receipt; }} />
    </>
  );
}

function Cof({ o, wallet, vehicleId, onPaid }: { o: MotoringOverview; wallet: WalletView; vehicleId: string; onPaid: (r: ServiceReceipt) => void }) {
  const v = o.vehicles.find((x) => x.id === vehicleId)!;
  const [station, setStation] = useState(o.fees.inspectionStations[0]!);
  const [date, setDate] = useState(addDaysLocal(2));
  return (
    <>
      <h1>{t('Certificate of fitness')}</h1>
      <div className="card stack" style={{ gap: 2 }}>
        <strong>{v.plate} · {v.make} {v.model}</strong>
        <span className="muted small">{t(v.compliance.cof.valid ? 'COF valid to {date}.' : 'COF expired on {date}.', { date: v.cofExpiry })} {t('A pass gives {n} months.', { n: o.fees.cofMonths[v.vehicleClass] })}</span>
      </div>
      <label className="field">{t('Testing station')}
        <select className="input" value={station} onChange={(e) => setStation(e.target.value)}>{o.fees.inspectionStations.map((s) => <option key={s}>{s}</option>)}</select>
      </label>
      <label className="field">{t('Date')}<input className="input" type="date" min={today()} max={addDaysLocal(60)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <PayBox wallet={wallet} amount={o.fees.cofInspection[v.vehicleClass]} payee="Road Traffic Authority" onPay={async (m, k) => { const r = await motoring.bookCof(v.id, station, date, m, k); onPaid(r.receipt); return r.receipt; }} />
    </>
  );
}

function Licence({ o, wallet, onPaid }: { o: MotoringOverview; wallet: WalletView; onPaid: (r: ServiceReceipt) => void }) {
  const l = o.licence;
  if (!l) return <><h1>{t("Driver's licence")}</h1><span className="muted">{t('No licence on your profile.')}</span></>;
  const days = Math.round((Date.parse(l.expiry) - Date.parse(today())) / 86400000);
  return (
    <>
      <h1>{t("Driver's licence")}</h1>
      <div className="card stack" style={{ gap: 2 }}>
        <strong>{l.number}</strong>
        <span className="muted small">{t('Classes {list}', { list: l.classes.join(', ') })} · {t(days < 0 ? 'expired on {date}' : 'valid to {date}', { date: l.expiry })}</span>
      </div>
      {days > 90
        ? <span className="muted small">{t('You can renew from 90 days before it expires. We will remind you.')}</span>
        : <PayBox wallet={wallet} amount={o.fees.driverLicence} payee="Road Traffic Authority" onPay={async (m, k) => { const r = await motoring.renewLicence(m, k); onPaid(r.receipt); return r.receipt; }} />}
      <span className="muted small">{t('Renewal is {n} years. Collect the card at a road traffic office with your ID.', { n: o.fees.driverLicenceYears })}</span>
    </>
  );
}

function Fine({ wallet, initial, onPaid }: { wallet: WalletView; initial?: string; onPaid: (r: ServiceReceipt) => void }) {
  const [ref, setRef] = useState(initial ?? '');
  const [fine, setFine] = useState<TrafficFine>();
  const [error, setError] = useState('');
  const find = async (r = ref) => {
    setError('');
    setFine(undefined);
    try {
      setFine(await motoring.findFine(r));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    if (initial) void find(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);
  return (
    <>
      <h1>{t('Pay a traffic fine')}</h1>
      <label className="field">{t('Reference on the ticket')}<input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="TF-26-004512" /></label>
      <button className="btn quiet" onClick={() => find()} disabled={!ref.trim()}>{t('Find fine')}</button>
      {error && <div className="error" role="alert">{t(error)}</div>}
      {fine && (
        <>
          <div className="breakdown">
            <Row k={t('Offence')} v={t(fine.offence)} />
            <Row k={t('Vehicle')} v={fine.plate} />
            <Row k={t('Where')} v={fine.location} />
            <Row k={t('When')} v={new Date(fine.issuedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} />
            <Row k={t('Pay by')} v={fine.dueDate} />
          </div>
          {fine.status === 'paid'
            ? <span className="up">{t('This fine is already paid.')}</span>
            : <PayBox wallet={wallet} amount={fine.amount} payee="Road Traffic Authority" onPay={async (m, k) => { const r = await motoring.payFine(fine.reference, m, k); onPaid(r.receipt); return r.receipt; }} />}
        </>
      )}
      <span className="muted small">{t('Sample tickets: TF-26-004512, TF-26-004877, TF-26-005020.')}</span>
    </>
  );
}

// ---------- receipts ----------

function ReceiptView({ receipt: r, policy }: { receipt: ServiceReceipt; policy?: Policy }) {
  const code = policy?.verifyCode ?? r.verifyCode;
  return (
    <>
      <div className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--accent-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={36} color="var(--accent)" width={2.5} />
        </div>
        <h1>{t('Paid')}</h1>
        <span className="muted small">{t(ROAD_SERVICE_LABEL[r.kind])}</span>
      </div>
      <div className="card stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        <QrImage value={verifyUrl(code)} label={t(policy ? 'QR to verify policy {number}' : 'QR to verify receipt {number}', { number: policy?.number ?? r.number })} size={170} />
        <span className="muted small">{policy ? t('Your insurance certificate. Show it at roadblocks.') : t('Show this at roadblocks or the testing station. Scanning it checks it is genuine.')}</span>
      </div>
      <div className="breakdown">
        <Row k={t('Receipt')} v={r.number} />
        <Row k={t('For')} v={t(r.title)} />
        {r.details.map((d) => <div key={d} className="small muted">{t(d)}</div>)}
        <Row k={t('Paid to')} v={t(r.payee)} />
        <Row k={t('Amount')} v={formatMoney(r.amount, 'MWK')} />
        {r.validUntil && <Row k={t('Valid until')} v={r.validUntil} />}
        <Row k={t('Paid on')} v={new Date(r.issuedAt).toLocaleString()} />
      </div>
      <button className="btn quiet" onClick={() => navigator.clipboard?.writeText(verifyUrl(code))}>{t('Copy verification link')}</button>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="between"><span className="muted">{k}</span><span style={{ textAlign: 'right' }}>{v}</span></div>;
}

// ---------- helpers ----------

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysLocal(n: number): string {
  return new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
}

function short(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Shrink a photo to at most 1024 px and JPEG, so a claim stays small on mobile data. */
export async function compress(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error(t('Choose a photo'));
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(t('That photo could not be read')));
      i.src = url;
    });
    const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.7, 0.5, 0.35]) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (data.length < 400_000) return data;
    }
    throw new Error(t('That photo is too large'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Small card for the wallet home screen. */
export function MotoringCard({ onOpen }: { onOpen: () => void }) {
  const o = useLoad(() => motoring.overview(), []);
  const due = o.data?.reminders ?? [];
  const overdue = due.filter((r) => r.severity === 'overdue').length;
  return (
    <button className="card between" style={{ textAlign: 'left', width: '100%' }} onClick={onOpen}>
      <span className="row">
        <span className="avatar" style={{ background: 'var(--accent-dim)' }}><Icon name="shield" size={18} color="var(--accent)" /></span>
        <span className="stack" style={{ gap: 0 }}>
          <strong>{t('Car and road')}</strong>
          <span className="muted small">{o.data && due.length ? (overdue ? t('{n} due, {m} overdue', { n: due.length, m: overdue }) : t('{n} due', { n: due.length })) : t('Insurance, road tax, fines')}</span>
        </span>
      </span>
      <span className={overdue ? 'down' : 'up'}>›</span>
    </button>
  );
}

