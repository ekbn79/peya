import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CRYPTO,
  cryptoNetworkFee,
  encodeQr,
  formatAsset,
  formatMoney,
  fundingLabel,
  toAtomic,
  toMinor,
  type CryptoAsset,
  type FundingSource,
  type Quote,
  type Txn,
  type WalletView,
} from '@peya/core';
import jsQR from 'jsqr';
import { client, DEFAULT_LOCATION, newKey, type ReadQr } from './api';
import { Icon, QrImage, Sparkline, useLoad, type IconName } from './ui';
import { DriverMode, OrderDelivery, RideBooking } from './Mobility';
import { Motoring, MotoringCard } from './Motoring';
import { LangSwitch } from './i18n/LangSwitch';
import { t } from './i18n';
import { Social, SocialCard } from './Social';
import { Announcements, CommunityCard, CommunityLauncher } from './Community';

type Screen =
  | { name: 'home' }
  | { name: 'rates' }
  | { name: 'scan' }
  | { name: 'pay'; payload: string }
  | { name: 'send' }
  | { name: 'receipt'; txn: Txn }
  | { name: 'receive' }
  | { name: 'crypto' }
  | { name: 'shop' }
  | { name: 'ride' }
  | { name: 'deliver' }
  | { name: 'order'; shopId?: string }
  | { name: 'driver' }
  | { name: 'motoring' }
  | { name: 'social' }
  | { name: 'community' };

type Go = (s: Screen) => void;

export function Mobile({ start = 'home', payload }: { start?: 'home' | 'social' | 'pay' | 'motoring' | 'community'; payload?: string } = {}) {
  const [wallet, setWallet] = useState<WalletView>();
  const [screen, setScreen] = useState<Screen>(start === 'pay' ? (payload ? { name: 'pay', payload } : { name: 'home' }) : ({ name: start } as Screen));
  const go: Go = (s) => {
    setScreen(s);
    scrollTo(0, 0);
  };
  const refresh = () => client.wallet().then(setWallet).catch(() => setWallet(undefined));
  // Already signed in on this tab (for example, coming back from the Ticheze Malawi website)? Skip the sign-in screen.
  useEffect(() => {
    client.wallet().then(setWallet, () => undefined);
  }, []);

  if (!wallet) return <SignIn onDone={setWallet} paying={screen.name === 'pay'} />;
  const done = (txn: Txn) => {
    // A payment link has done its job: reloading must not open the same payment again.
    if (location.hash.startsWith('#/pay/')) history.replaceState(null, '', '#/');
    refresh();
    go({ name: 'receipt', txn });
  };

  return (
    <div className="phone">
      {client.mode === 'demo' && <div className="banner">{t('Demo mode: sample data, runs in your browser. Crypto is on a test network.')}</div>}
      {screen.name === 'home' && <Home wallet={wallet} go={go} />}
      {screen.name === 'rates' && <Rates />}
      {screen.name === 'scan' && <Scan go={go} />}
      {screen.name === 'pay' && <Pay payload={screen.payload} wallet={wallet} go={go} onDone={done} />}
      {screen.name === 'send' && <Send wallet={wallet} go={go} onDone={done} />}
      {screen.name === 'receipt' && <Receipt txn={screen.txn} me={wallet.user.id} go={go} />}
      {screen.name === 'receive' && <Receive wallet={wallet} />}
      {screen.name === 'crypto' && <Crypto wallet={wallet} onDone={done} />}
      {screen.name === 'shop' && <Shop go={go} />}
      {screen.name === 'ride' && <RideBooking wallet={wallet} kind="ride" onBack={() => go({ name: 'home' })} onChange={refresh} />}
      {screen.name === 'deliver' && <RideBooking wallet={wallet} kind="delivery" onBack={() => go({ name: 'home' })} onChange={refresh} />}
      {screen.name === 'order' && <OrderDelivery wallet={wallet} shopId={screen.shopId} onBack={() => go({ name: 'home' })} onChange={refresh} />}
      {screen.name === 'driver' && <DriverMode wallet={wallet} onBack={() => go({ name: 'home' })} onChange={refresh} />}
      {screen.name === 'motoring' && <Motoring wallet={wallet} onPaid={refresh} onBack={() => go({ name: 'home' })} />}
      {screen.name === 'social' && <Social wallet={wallet} onPaid={refresh} onBack={() => go({ name: 'home' })} />}
      {screen.name === 'community' && <CommunityLauncher onBack={() => go({ name: 'home' })} />}
      <TabBar screen={screen.name} go={go} />
    </div>
  );
}

/** Another app's name and words on the sign-in screen (MobiPeya Community Space). */
export type SignInBrand = { title: string; text: string; icon: string; extra?: React.ReactNode };

/** Sign in or create an account. embedded: inside the Ticheze Malawi website rather than as the app's own screen. */
export function SignIn({ onDone, paying, embedded, brand }: { onDone: (w: WalletView) => void; paying?: boolean; embedded?: boolean; brand?: SignInBrand }) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('0991234567');
  const [pin, setPin] = useState(client.mode === 'demo' ? '1234' : '');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const registering = mode === 'register';
  const switchTo = (m: 'signin' | 'register') => {
    setMode(m);
    setError('');
    setPin(m === 'signin' && client.mode === 'demo' ? '1234' : '');
    setPin2('');
    if (m === 'register') setPhone('');
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (registering && pin !== pin2) return setError('The two PINs are different');
    setBusy(true);
    setError('');
    try {
      onDone(registering ? await client.register(name, phone, pin) : await client.signIn(phone, pin));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={embedded ? 'card site-signin' : 'phone'}>
      {!embedded && <div className="lang-corner"><LangSwitch /></div>}
      <form className="screen" onSubmit={submit} style={{ justifyContent: 'center' }}>
        <div className="stack" style={{ alignItems: 'center', gap: 14 }}>
          {embedded ? <span className="tcz-logo" aria-hidden="true">t</span> : <img src={brand?.icon ?? `${import.meta.env.BASE_URL}icon.svg`} width={72} height={72} alt="" />}
          <h1 style={{ textAlign: 'center' }}>{embedded ? t('Join Ticheze Malawi') : brand?.title ?? 'MobiPeya'}</h1>
          <p className="muted" style={{ margin: 0, textAlign: 'center' }}>{brand ? brand.text : embedded ? t('Sign in with your MobiPeya number, or create an account. Share photos and stories, explore Malawi, and earn bonus points paid into your MobiPeya wallet.') : paying ? t('Sign in to finish your payment. You will see the amount and every fee before you pay.') : t("Pay by QR, see every fee first, track today's rates and hold crypto on a test network.")}</p>
        </div>
        <div className="seg" role="tablist" style={{ justifyContent: 'center' }}>
          <button type="button" role="tab" aria-selected={!registering} className={`chip ${!registering ? 'on' : ''}`} onClick={() => switchTo('signin')}>{t('Sign in')}</button>
          <button type="button" role="tab" aria-selected={registering} className={`chip ${registering ? 'on' : ''}`} onClick={() => switchTo('register')}>{t('Create account')}</button>
        </div>
        {registering && <label className="field">{t('Your name')}<input className="input" autoComplete="name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>}
        <label className="field">{t('Phone number')}<input className="input" inputMode="tel" autoComplete="tel" placeholder={registering ? '0999 123 456' : undefined} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="field">{registering ? t('Choose a PIN (4 to 6 digits)') : t('PIN')}<input className="input" type="password" inputMode="numeric" autoComplete={registering ? 'new-password' : 'current-password'} maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} /></label>
        {registering && <label className="field">{t('Type the PIN again')}<input className="input" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value)} /></label>}
        {error && <div className="error" role="alert">{t(error)}</div>}
        <button className="btn" disabled={busy || (registering && (!name.trim() || !phone || pin.length < 4 || !pin2))}>
          {busy ? (registering ? t('Creating…') : t('Signing in…')) : registering ? t('Create account') : t('Sign in')}
        </button>
        {registering && (
          <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>
            {t('For Malawian numbers (+265 Airtel or TNM).')} {client.mode === 'demo' ? t('Demo: your account is saved on this phone or browser only, and starts with MWK 50,000 of sample money.') : t('New accounts start with MWK 50,000 of sample money.')}
          </p>
        )}
        {!registering && client.mode === 'demo' && <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>{t('Demo users: 0991234567, 0881234567 or 0997654321, PIN 1234.')} {t('Or create your own account.')}</p>}
        {brand?.extra}
        {!embedded && !brand && <a href="#/dashboard" className="small" style={{ textAlign: 'center' }}>{t('Merchant dashboard')} ›</a>}
        {!embedded && !brand && <a href="#/malawi" className="small" style={{ textAlign: 'center' }}>{t('Ticheze Malawi website: events and places near you')} ›</a>}
      </form>
    </div>
  );
}

function Home({ wallet, go }: { wallet: WalletView; go: Go }) {
  const [hide, setHide] = useState(false);
  const rates = useLoad(() => client.rates(), []);
  const tariff = useLoad(() => client.tariff(), []);
  const shops = useLoad(() => client.shops(), []);
  const txns = useLoad(() => client.transactions(), [wallet]);
  const home = wallet.balances.find((b) => b.asset === wallet.homeCurrency)!;
  const crypto = wallet.balances.filter((b) => b.asset !== wallet.homeCurrency);
  const usd = rates.data?.rates.find((r) => r.code === 'USD');
  const tf = tariff.data;

  return (
    <div className="screen">
      <div className="between">
        <div className="row">
          <div className="avatar" style={{ width: 40, height: 40, color: 'var(--accent)', background: '#18303a' }}>{initials(wallet.user.name)}</div>
          <div className="stack" style={{ gap: 0 }}>
            <span className="muted small">{t('Welcome back')}</span>
            <strong>{wallet.user.name}</strong>
          </div>
        </div>
        <div className="row" style={{ gap: 6 }}><LangSwitch compact /><span className="chip"><Icon name="pin" size={14} color="var(--accent)" />{DEFAULT_LOCATION.label}</span></div>
      </div>

      <section className="hero" aria-label={t('Balance')}>
        <div className="between">
          <span className="small" style={{ color: '#a9c9bf' }}>{t('Wallet balance')} · {wallet.homeCurrency}</span>
          <button className="chip" onClick={() => setHide(!hide)}>{hide ? t('Show') : t('Hide')}</button>
        </div>
        <div className="balance">{hide ? '•••••••' : formatMoney(home.balance)}</div>
        <div className="row small" style={{ flexWrap: 'wrap', gap: 8 }}>
          {usd && <span className="chip">≈ USD {formatMoney(Math.floor(home.balance / usd.mid))}</span>}
          {crypto.map((b) => <span key={b.asset} className="chip">{hide ? `•• ${b.asset}` : b.display}</span>)}
        </div>
      </section>

      <div className="actions">
        <Action icon="scan" label={t('Scan')} onClick={() => go({ name: 'scan' })} />
        <Action icon="send" label={t('Send')} onClick={() => go({ name: 'send' })} />
        <Action icon="qr" label={t('Receive')} onClick={() => go({ name: 'receive' })} />
        <Action icon="crypto" label={t('Crypto')} onClick={() => go({ name: 'crypto' })} />
      </div>
      <div className="actions" aria-label={t('Rides and delivery')}>
        <Action icon="car" label={t('Ride')} onClick={() => go({ name: 'ride' })} />
        <Action icon="box" label={t('Deliver')} onClick={() => go({ name: 'deliver' })} />
        <Action icon="bag" label={t('Order')} onClick={() => go({ name: 'order' })} />
        <Action icon="wheel" label={t('Drive')} onClick={() => go({ name: 'driver' })} />
      </div>

      <Announcements onOpen={() => go({ name: 'community' })} />
      <CommunityCard onOpen={() => go({ name: 'community' })} />
      <SocialCard onOpen={() => go({ name: 'social' })} />
      <MotoringCard onOpen={() => go({ name: 'motoring' })} />

      {tf && (
        <div className="notice">
          <b>{t('Charges, shown before you pay.')}</b> {t('Merchant QR pay: free to you. Same network send: free. Other network: {cross}. Cash out: {pct}% (min {min}). Pull from a linked wallet: {pull}%.', { cross: `${formatMoney(tf.crossNetwork.flat ?? 0)} ${tf.currency}`, pct: (tf.sender.cash_out.bps ?? 0) / 100, min: formatMoney(tf.sender.cash_out.min ?? 0), pull: (tf.funding.airtel.bps ?? 0) / 100 })}
        </div>
      )}

      <section className="stack">
        <div className="between"><h2>{t('Forex today')}</h2><button className="link" onClick={() => go({ name: 'rates' })}>{t('See all')}</button></div>
        {rates.data?.rates.slice(0, 3).map((r) => (
          <div className="list-item" key={r.code}>
            <div className="avatar">{r.code}</div>
            <div className="stack" style={{ gap: 0, flex: 1 }}><strong>{r.code} / {rates.data!.base}</strong><span className="muted small">{t('Mid rate')}</span></div>
            <Sparkline values={r.history} />
            <div className="stack" style={{ gap: 0, alignItems: 'flex-end', minWidth: 76 }}>
              <strong className="num">{r.mid.toFixed(2)}</strong>
              <span className={`small ${r.changePct >= 0 ? 'up' : 'down'}`}>{r.changePct >= 0 ? '+' : ''}{r.changePct.toFixed(2)}%</span>
            </div>
          </div>
        ))}
      </section>

      <section className="stack">
        <div className="between"><h2>{t('Shop local online')}</h2><button className="link" onClick={() => go({ name: 'shop' })}>{t('Near me')}</button></div>
        <div className="hscroll">
          {shops.data?.map((s) => (
            <a key={s.id} className="tile" href={s.url} target="_blank" rel="noopener noreferrer">
              <strong style={{ fontSize: 13 }}>{s.name}</strong>
              <span className="muted small">{t(s.category)}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="stack">
        <h2>{t('Recent activity')}</h2>
        {txns.data?.length === 0 && <span className="muted small">{t('No payments yet.')}</span>}
        {txns.data?.slice(0, 6).map((tx) => <TxnRow key={tx.id} txn={tx} me={wallet.user.id} />)}
      </section>
      <a href="#/dashboard" className="small" style={{ textAlign: 'center' }}>{t('Open the merchant dashboard')} ›</a>
    </div>
  );
}

function Action({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button className="action" onClick={onClick}>
      <span className="ic"><Icon name={icon} size={24} color="var(--accent)" /></span>
      {label}
    </button>
  );
}

function TxnRow({ txn, me }: { txn: Txn; me: string }) {
  const out = txn.from.id === me;
  const other = out ? txn.to.name : txn.from.name;
  const label: Record<Txn['kind'], string> = {
    merchant_payment: t('QR payment'), p2p: out ? t('Sent') : t('Received'), cash_out: t('Cash out'), cash_in: t('Cash in'),
    crypto_send: t('Crypto sent'), crypto_receive: t('Crypto received'), crypto_buy: t('Bought crypto'), crypto_sell: t('Sold crypto'), settlement: t('Settlement'),
    ride_payment: txn.reference.startsWith('DLV') ? t('Delivery') : t('Ride'), ride_payout: t('Trip earnings'), ride_refund: t('Refund'), fleet_billing: t('Fleet plan'), shop_order: t('Shop order'), shop_refund: t('Order refund'),
    bill_payment: t('Bill payment'), claim_payout: t('Insurance claim paid'), social_bonus: t('Ticheze bonus'), tracker_registration: t('Asset registration'), welcome_credit: t('Demo credit'),
  };
  const credit = txn.kind === 'crypto_buy' ? true : txn.kind === 'crypto_sell' ? false : !out;
  return (
    <div className="between" style={{ padding: '10px 4px', borderBottom: '1px solid #18212b' }}>
      <div className="stack" style={{ gap: 2 }}>
        <span>{other}</span>
        <span className="muted small">{label[txn.kind]} · {new Date(txn.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
      </div>
      <div className="stack" style={{ gap: 2, alignItems: 'flex-end' }}>
        <strong className={credit ? 'up' : ''}>{credit ? '+' : '-'} {formatAsset(txn.amount, txn.asset)}</strong>
        {out && <span className="muted small">{txn.senderFee > 0 ? t('Fee {amount}', { amount: formatAsset(txn.senderFee, feeAsset(txn)) }) : t('No fee')}</span>}
      </div>
    </div>
  );
}

function feeAsset(txn: Txn) {
  return txn.kind === 'crypto_buy' || txn.kind === 'crypto_sell' ? txn.counter?.asset ?? 'MWK' : txn.asset;
}

function Rates() {
  const rates = useLoad(() => client.rates(), []);
  const [code, setCode] = useState('USD');
  const [amount, setAmount] = useState('100');
  const sheet = rates.data;
  const r = sheet?.rates.find((x) => x.code === code);
  const n = Number(amount.replace(/,/g, ''));
  return (
    <div className="screen">
      <div className="stack" style={{ gap: 4 }}>
        <h1>{t('Forex today')}</h1>
        {sheet && <span className="muted small">{t('{base} per unit', { base: sheet.base })} · {new Date(sheet.asOf).toLocaleString()} · {sheet.indicative ? t('indicative') : t('firm')}</span>}
      </div>
      <div className="card stack">
        <span className="muted small">{t('Converter')}</span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {sheet?.rates.map((x) => <button key={x.code} className={`chip ${x.code === code ? 'on' : ''}`} onClick={() => setCode(x.code)}>{x.code}</button>)}
        </div>
        <label className="field">{t('Amount in {code}', { code })}<input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        {r && Number.isFinite(n) && (
          <div className="between"><span className="muted">{t('You pay')}</span><strong className="num up" style={{ fontSize: 22 }}>{sheet!.base} {formatMoney(Math.round(n * r.sell * 100))}</strong></div>
        )}
        <span className="muted small">{t('At our sell rate. A licensed dealer confirms the final rate before any cross-border send.')}</span>
      </div>
      <div className="between muted small" style={{ padding: '0 12px' }}><span style={{ flex: 1.3 }}>{t('Currency')}</span><span style={{ flex: 1, textAlign: 'right' }}>{t('We buy')}</span><span style={{ flex: 1, textAlign: 'right' }}>{t('We sell')}</span></div>
      {sheet?.rates.map((x) => (
        <div className="list-item" key={x.code} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="between">
            <div className="stack" style={{ gap: 0, flex: 1.3 }}><strong>{x.code}</strong><span className={`small ${x.changePct >= 0 ? 'up' : 'down'}`}>{x.changePct >= 0 ? '+' : ''}{x.changePct.toFixed(2)}%</span></div>
            <span className="num" style={{ flex: 1, textAlign: 'right' }}>{x.buy.toFixed(2)}</span>
            <span className="num" style={{ flex: 1, textAlign: 'right' }}>{x.sell.toFixed(2)}</span>
          </div>
          <Sparkline values={x.history} width={360} height={28} />
        </div>
      ))}
      {sheet && <span className="muted small">{t(sheet.source)}</span>}
    </div>
  );
}

const SAMPLE_QRS = [
  { label: 'Capital Fresh Mart (enter amount)', payload: encodeQr({ dynamic: false, accountId: 'mch_freshmart', accountType: 'merchant', name: 'Capital Fresh Mart', city: 'Lilongwe', currency: 'MWK', mcc: '5411' }) },
  { label: 'Capital Fresh Mart, till sale MWK 12,500', payload: encodeQr({ dynamic: true, amount: 1250000, accountId: 'mch_freshmart', accountType: 'merchant', name: 'Capital Fresh Mart', city: 'Lilongwe', currency: 'MWK', mcc: '5411', reference: 'TILL0042' }) },
  { label: 'Cash out at Agent 1187', payload: encodeQr({ dynamic: false, accountId: 'agt_1187', accountType: 'agent', name: 'Agent 1187, Area 3', city: 'Lilongwe', currency: 'MWK', mcc: '6011' }) },
  { label: 'Pay Chisomo B. (TNM)', payload: encodeQr({ dynamic: false, accountId: 'usr_chisomo', accountType: 'person', name: 'Chisomo B.', city: 'Lilongwe', currency: 'MWK' }) },
];

type Detector = { detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };

function Scan({ go }: { go: Go }) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<'off' | 'on' | 'unsupported' | 'denied'>('off');
  const [pasted, setPasted] = useState('');

  useEffect(() => {
    if (camera !== 'on') return;
    const Ctor = (window as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let stopped = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
        // Native detector where the browser has one; otherwise decode frames in JS (Android WebView, Firefox, Safari).
        const det = Ctor ? new Ctor({ formats: ['qr_code'] }) : undefined;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        timer = window.setInterval(async () => {
          const v = video.current;
          if (!v || v.readyState < 2) return;
          let hit: string | undefined;
          if (det) {
            const codes = await det.detect(v).catch(() => []);
            hit = codes[0]?.rawValue;
          } else if (ctx && v.videoWidth) {
            const scale = Math.min(1, 640 / v.videoWidth);
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            hit = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data;
          }
          if (hit) go({ name: 'pay', payload: hit });
        }, 300);
      })
      .catch(() => setCamera('denied'));
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera, go]);

  const startCamera = () => {
    const supported = !!navigator.mediaDevices?.getUserMedia;
    setCamera(supported ? 'on' : 'unsupported');
  };

  return (
    <div className="screen">
      <h1>{t('Scan to pay')}</h1>
      <div className="viewfinder">
        {camera === 'on' ? (
          <video ref={video} muted playsInline aria-label={t('Camera view')} />
        ) : (
          <div className="stack" style={{ alignItems: 'center', padding: 20, textAlign: 'center' }}>
            <Icon name="scan" size={64} color="var(--accent)" width={1.5} />
            {camera === 'unsupported' && <span className="muted small">{t('This browser has no camera access. Paste the code or use a sample below.')}</span>}
            {camera === 'denied' && <span className="muted small">{t('Camera access was blocked. Allow it in your browser settings, or paste the code.')}</span>}
            {camera === 'off' && <button className="btn" style={{ width: 200 }} onClick={startCamera}>{t('Open camera')}</button>}
          </div>
        )}
      </div>
      <label className="field">{t('Or paste a QR payload')}<textarea className="input" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="000201010211…" /></label>
      <button className="btn quiet" disabled={!pasted.trim()} onClick={() => go({ name: 'pay', payload: pasted.trim() })}>{t('Continue with pasted code')}</button>
      <section className="stack">
        <h2>{t('Sample codes')}</h2>
        {SAMPLE_QRS.map((s) => (
          <button key={s.label} className="source" onClick={() => go({ name: 'pay', payload: s.payload })}>
            <span>{t(s.label)}</span><span className="up">›</span>
          </button>
        ))}
      </section>
    </div>
  );
}

function sourcesFor(wallet: WalletView): FundingSource[] {
  return ['wallet', ...wallet.user.linked];
}

function useQuote(input: Parameters<typeof client.quote>[0] | undefined) {
  const [q, setQ] = useState<Quote>();
  const [err, setErr] = useState('');
  const sig = JSON.stringify(input ?? null);
  useEffect(() => {
    if (!input) return setQ(undefined);
    let live = true;
    client.quote(input).then((x) => live && (setQ(x), setErr('')), (e: Error) => live && setErr(e.message));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return { quote: q, error: err };
}

function parseAmount(text: string): number | undefined {
  try {
    const n = toMinor(text);
    return n > 0 ? n : undefined;
  } catch {
    return undefined;
  }
}

function Breakdown({ q, receiverLabel }: { q: Quote; receiverLabel: string }) {
  return (
    <div className="breakdown">
      <div className="between"><span className="muted">{t('Amount')}</span><span>{formatMoney(q.amount, q.currency)}</span></div>
      {q.lines.filter((l) => l.payer === 'sender').map((l) => (
        <div className="between" key={l.label}><span className="muted">{t(l.label)}</span><span style={{ color: 'var(--amber)' }}>{formatMoney(l.amount, q.currency)}</span></div>
      ))}
      {q.senderFee === 0 && <div className="between"><span className="muted">{t('Charge')}</span><span className="up">{t('No charge')}</span></div>}
      <div className="between total"><span>{t('Total you pay')}</span><span>{formatMoney(q.totalDebit, q.currency)}</span></div>
      <div className="between small"><span className="muted">{t('{name} receives', { name: receiverLabel })}</span><span className="muted">{formatMoney(q.netCredit, q.currency)}</span></div>
    </div>
  );
}

function SourcePicker({ wallet, value, onChange }: { wallet: WalletView; value: FundingSource; onChange: (s: FundingSource) => void }) {
  const home = wallet.balances.find((b) => b.asset === wallet.homeCurrency)!;
  return (
    <div className="stack" role="radiogroup" aria-label={t('Pay from')}>
      <span className="muted small">{t('Pay from')}</span>
      {sourcesFor(wallet).map((s) => (
        <button key={s} role="radio" aria-checked={s === value} className={`source ${s === value ? 'on' : ''}`} onClick={() => onChange(s)}>
          <span>{s === 'wallet' ? t('MobiPeya wallet') : t('{name} (linked)', { name: t(fundingLabel(s)) })}</span>
          <span className="muted small">{s === 'wallet' ? formatMoney(home.balance, wallet.homeCurrency) : t('charge applies')}</span>
        </button>
      ))}
    </div>
  );
}

function Pay({ payload, wallet, go, onDone }: { payload: string; wallet: WalletView; go: Go; onDone: (t: Txn) => void }) {
  const [qr, setQr] = useState<ReadQr>();
  const [error, setError] = useState('');
  const [amountText, setAmountText] = useState('');
  const [source, setSource] = useState<FundingSource>('wallet');
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);

  useEffect(() => {
    client.readQr(payload).then(setQr, (e: Error) => setError(e.message));
  }, [payload]);

  const amount = qr?.dynamic ? qr.amount : parseAmount(amountText);
  const crossNetwork = qr?.accountType === 'person' && qr.accountId !== wallet.user.id; // refined by the server for real routes
  const { quote, error: quoteError } = useQuote(qr && amount ? { kind: qr.quoteKind, amount, source, crossNetwork: crossNetwork && guessCross(wallet, qr) } : undefined);

  const pay = async () => {
    setBusy(true);
    setError('');
    try {
      onDone(await client.payQr(payload, qr?.dynamic ? undefined : amount, source, key));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (error && !qr) {
    return (
      <div className="screen">
        <button className="back" onClick={() => go({ name: 'scan' })}>‹ {t('Back')}</button>
        <h1>{t("Can't use this code")}</h1>
        <p className="error">{t(error)}</p>
      </div>
    );
  }
  if (!qr) return <div className="screen"><span className="muted">{t('Reading code…')}</span></div>;
  const what = qr.accountType === 'merchant' ? t('Paying {name}', { name: qr.name }) : qr.accountType === 'agent' ? t('Cash out at {name}', { name: qr.name }) : t('Sending to {name}', { name: qr.name });
  return (
    <div className="screen">
      <button className="back" onClick={() => go({ name: 'scan' })}>‹ {t('Back')}</button>
      <h1>{t('Confirm payment')}</h1>
      <div className="card row">
        <div className="avatar" style={{ background: 'var(--amber)', color: '#0b1016', width: 42, height: 42 }}>{initials(qr.name)}</div>
        <div className="stack" style={{ gap: 0 }}>
          <span className="small up">{t('QR checked')} · {t(qr.accountType)}</span>
          <strong>{what}</strong>
          <span className="muted small">{qr.city}{qr.reference ? ` · ${t('Ref {ref}', { ref: qr.reference })}` : ''}</span>
        </div>
      </div>
      {qr.dynamic ? (
        <div className="stack" style={{ alignItems: 'center', gap: 2 }}><span className="muted small">{t('Amount set by the QR')}</span><span className="balance">{formatMoney(qr.amount!, qr.currency)}</span></div>
      ) : (
        <label className="field">{t('Amount')} ({qr.currency})<input className="input num" inputMode="decimal" placeholder="0.00" value={amountText} onChange={(e) => setAmountText(e.target.value)} autoFocus /></label>
      )}
      {qr.accountType !== 'agent' && <SourcePicker wallet={wallet} value={source} onChange={setSource} />}
      {quote && <Breakdown q={quote} receiverLabel={qr.name} />}
      {quoteError && <div className="error">{t(quoteError)}</div>}
      {error && <div className="error" role="alert">{t(error)}</div>}
      <button className="btn" disabled={!quote || busy} onClick={pay}>{busy ? t('Paying…') : quote ? t('Pay {amount}', { amount: formatMoney(quote.totalDebit, quote.currency) }) : t('Enter an amount')}</button>
    </div>
  );
}

/** Malawi prefixes: 099/098 Airtel, 088/089 TNM. The server makes the final call. */
function networkOf(phone: string): 'airtel' | 'tnm' | undefined {
  const p = phone.replace(/\D/g, '').replace(/^265/, '0');
  if (/^09[89]/.test(p)) return 'airtel';
  if (/^08[89]/.test(p)) return 'tnm';
  return undefined;
}

function guessCross(wallet: WalletView, qr: ReadQr): boolean {
  // Person QRs do not carry a network; sample users: Chisomo is on TNM.
  return qr.accountId === 'usr_chisomo' ? wallet.user.network !== 'tnm' : false;
}

function Send({ wallet, go, onDone }: { wallet: WalletView; go: Go; onDone: (t: Txn) => void }) {
  const [phone, setPhone] = useState('0881234567');
  const [amountText, setAmountText] = useState('');
  const [source, setSource] = useState<FundingSource>('wallet');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);
  const amount = parseAmount(amountText);
  const net = networkOf(phone);
  const { quote } = useQuote(amount ? { kind: 'p2p', amount, source, crossNetwork: !!net && net !== wallet.user.network } : undefined);
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      onDone(await client.send(phone, amount!, source, key));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen">
      <button className="back" onClick={() => go({ name: 'home' })}>‹ {t('Back')}</button>
      <h1>{t('Send money')}</h1>
      <label className="field">{t('To phone number')}<input className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      {net && <span className="muted small">{net === wallet.user.network ? t('Same network: no send charge') : t('Other network ({net}): cross-network charge applies', { net: net === 'tnm' ? 'TNM' : 'Airtel' })}</span>}
      <label className="field">{t('Amount')} ({wallet.homeCurrency})<input className="input num" inputMode="decimal" placeholder="0.00" value={amountText} onChange={(e) => setAmountText(e.target.value)} /></label>
      <SourcePicker wallet={wallet} value={source} onChange={setSource} />
      {quote && <Breakdown q={quote} receiverLabel={t('Recipient')} />}
      {error && <div className="error" role="alert">{t(error)}</div>}
      <button className="btn" disabled={!quote || busy} onClick={send}>{busy ? t('Sending…') : quote ? t('Send {amount}', { amount: formatMoney(quote.totalDebit, quote.currency) }) : t('Enter an amount')}</button>
    </div>
  );
}

function Receipt({ txn, me, go }: { txn: Txn; me: string; go: Go }) {
  const isCrypto = txn.kind.startsWith('crypto');
  return (
    <div className="screen" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 48 }}>
      <div style={{ width: 88, height: 88, borderRadius: '50%', background: 'var(--accent-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={44} color="var(--accent)" width={2.5} />
      </div>
      <h1>{t('Done')}</h1>
      <div className="breakdown" style={{ width: '100%', textAlign: 'left' }}>
        <div className="between"><span className="muted">{txn.from.id === me ? t('To') : t('From')}</span><span>{txn.from.id === me ? txn.to.name : txn.from.name}</span></div>
        <div className="between"><span className="muted">{t('Amount')}</span><span>{formatAsset(txn.amount, txn.asset)}</span></div>
        {txn.lines.map((l) => (
          <div className="between" key={l.label}><span className="muted">{t(l.label)}{l.payer === 'receiver' ? ` (${t('paid by receiver')})` : ''}</span><span>{formatAsset(l.amount, feeAsset(txn))}</span></div>
        ))}
        {txn.counter && <div className="between"><span className="muted">{txn.kind === 'crypto_buy' ? t('You paid') : t('You got')}</span><span>{formatAsset(txn.counter.amount, txn.counter.asset)}</span></div>}
        {txn.counter && <div className="between small"><span className="muted">{t('Price')}</span><span className="muted">{t('{price} per {asset}', { price: formatMoney(Math.round(txn.counter.rate * 100)), asset: txn.asset })}</span></div>}
        {txn.source && txn.source !== 'wallet' && <div className="between small"><span className="muted">{t('Paid from')}</span><span className="muted">{t(fundingLabel(txn.source))}</span></div>}
        <div className="between small"><span className="muted">{t('Reference')}</span><span className="muted">{txn.reference}</span></div>
        {txn.chainTxHash && <div className="stack small" style={{ gap: 2 }}><span className="muted">{t('Test network transaction')}</span><span className="mono">{txn.chainTxHash}</span></div>}
      </div>
      <span className="muted small">{new Date(txn.createdAt).toLocaleString()}{isCrypto ? '' : ` · ${t('receipt also sent by SMS')}`}</span>
      <button className="btn ghost" onClick={() => go({ name: 'home' })}>{t('Back to home')}</button>
    </div>
  );
}

function Receive({ wallet }: { wallet: WalletView }) {
  const [asset, setAsset] = useState<'home' | CryptoAsset>('home');
  const [amountText, setAmountText] = useState('');
  const [payload, setPayload] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let amount: number | undefined;
    try {
      amount = amountText ? (asset === 'home' ? toMinor(amountText) : toAtomic(amountText, asset)) : undefined;
    } catch {
      return setError(t('Check the amount'));
    }
    setError('');
    (asset === 'home' ? client.myQr(amount) : client.cryptoRequest(asset, amount)).then(setPayload, (e: Error) => setError(e.message));
  }, [asset, amountText]);
  return (
    <div className="screen">
      <h1>{t('Receive')}</h1>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <button className={`chip ${asset === 'home' ? 'on' : ''}`} onClick={() => setAsset('home')}>{wallet.homeCurrency}</button>
        {(Object.keys(CRYPTO) as CryptoAsset[]).map((a) => <button key={a} className={`chip ${asset === a ? 'on' : ''}`} onClick={() => setAsset(a)}>{a}</button>)}
      </div>
      {payload && <QrImage value={payload} label={t('QR code to pay {name}', { name: wallet.user.name })} />}
      <strong style={{ textAlign: 'center' }}>{wallet.user.name} · {wallet.user.phone}</strong>
      {asset !== 'home' && <span className="mono" style={{ textAlign: 'center' }}>{wallet.cryptoAddress}</span>}
      <span className="muted small" style={{ textAlign: 'center' }}>{asset === 'home' ? t('Anyone with MobiPeya or a linked wallet can scan this to pay you. Receiving is free.') : t('Send only {asset} on {network}. This is a test network: coins have no value.', { asset, network: wallet.network })}</span>
      <label className="field">{t('Request a set amount (optional)')}<input className="input num" inputMode="decimal" placeholder="0.00" value={amountText} onChange={(e) => setAmountText(e.target.value)} /></label>
      {error && <div className="error">{t(error)}</div>}
      {payload && <button className="btn quiet" onClick={() => navigator.clipboard?.writeText(payload)}>{t('Copy payment code')}</button>}
    </div>
  );
}

function Crypto({ wallet, onDone }: { wallet: WalletView; onDone: (t: Txn) => void }) {
  const [tab, setTab] = useState<'buy' | 'sell' | 'send' | 'explorer'>('buy');
  const [asset, setAsset] = useState<CryptoAsset>('USDC');
  const [amountText, setAmountText] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(newKey);
  const blocks = useLoad(() => client.chainBlocks(), [tab, wallet]);
  const cryptoBalances = wallet.balances.filter((b) => b.asset !== wallet.homeCurrency);

  const amount = useMemo(() => {
    try {
      if (!amountText) return undefined;
      return tab === 'buy' ? toMinor(amountText) : toAtomic(amountText, asset);
    } catch {
      return undefined;
    }
  }, [amountText, tab, asset]);

  const quote = useLoad(
    () => (amount && (tab === 'buy' || tab === 'sell') ? client.cryptoQuote(tab, asset, amount) : Promise.resolve(undefined)),
    [amount, tab, asset],
  );

  const act = async () => {
    if (!amount) return;
    setBusy(true);
    setError('');
    try {
      const txn = tab === 'buy' ? await client.buyCrypto(asset, amount, key) : tab === 'sell' ? await client.sellCrypto(asset, amount, key) : await client.sendCrypto(to, asset, amount, undefined, key);
      setKey(newKey());
      onDone(txn);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const q = quote.data;
  const fee = cryptoNetworkFee(asset);
  return (
    <div className="screen">
      <div className="stack" style={{ gap: 4 }}>
        <h1>{t('Crypto')}</h1>
        <span className="muted small">{t('Runs on {network}, a test network. Coins have no real value.', { network: wallet.network })}</span>
      </div>
      <div className="hscroll">
        {cryptoBalances.map((b) => (
          <button key={b.asset} className="tile" style={{ textAlign: 'left', borderColor: b.asset === asset ? 'var(--accent)' : undefined }} onClick={() => setAsset(b.asset as CryptoAsset)}>
            <span className="muted small">{CRYPTO[b.asset as CryptoAsset].name}</span>
            <strong className="num">{b.display}</strong>
          </button>
        ))}
      </div>
      <div className="row" role="tablist" style={{ gap: 6 }}>
        {(['buy', 'sell', 'send', 'explorer'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => { setTab(k); setAmountText(''); setError(''); }}>
            {{ buy: t('Buy'), sell: t('Sell'), send: t('Send'), explorer: t('Explorer') }[k]}
          </button>
        ))}
      </div>

      {tab !== 'explorer' && (
        <div className="stack">
          {tab === 'send' && <label className="field">{t('To test network address')}<input className="input mono" placeholder="0x…" value={to} onChange={(e) => setTo(e.target.value)} /></label>}
          <label className="field">{tab === 'buy' ? `${t('Spend')} (${wallet.homeCurrency})` : `${t('Amount')} (${asset})`}<input className="input num" inputMode="decimal" placeholder="0.00" value={amountText} onChange={(e) => setAmountText(e.target.value)} /></label>
          {q && (
            <div className="breakdown">
              <div className="between"><span className="muted">{t('Price')}</span><span>{t('{price} per {asset}', { price: formatMoney(Math.round(q.price * 100), wallet.homeCurrency), asset })}</span></div>
              <div className="between"><span className="muted">{t('Conversion fee')}</span><span style={{ color: 'var(--amber)' }}>{formatMoney(q.fee, wallet.homeCurrency)}</span></div>
              <div className="between total"><span>{tab === 'buy' ? t('You get') : t('You receive')}</span><span>{tab === 'buy' ? formatAsset(q.cryptoAmount, asset) : formatMoney(q.fiatTotal, wallet.homeCurrency)}</span></div>
            </div>
          )}
          {tab === 'send' && amount && (
            <div className="breakdown">
              <div className="between"><span className="muted">{t('Amount')}</span><span>{formatAsset(amount, asset)}</span></div>
              <div className="between"><span className="muted">{t('Network fee')}</span><span style={{ color: 'var(--amber)' }}>{formatAsset(fee, asset)}</span></div>
              <div className="between total"><span>{t('Total')}</span><span>{formatAsset(amount + fee, asset)}</span></div>
            </div>
          )}
          {tab === 'send' && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setTo('0x' + 'ab'.repeat(20))}>{t('Use a sample outside address')}</button>}
          {error && <div className="error" role="alert">{t(error)}</div>}
          <button className="btn" disabled={!amount || busy || (tab === 'send' && !to)} onClick={act}>{busy ? t('Working…') : tab === 'buy' ? t('Buy {asset}', { asset }) : tab === 'sell' ? t('Sell {asset}', { asset }) : t('Send {asset}', { asset })}</button>
        </div>
      )}

      {tab === 'explorer' && (
        <div className="stack">
          <span className="muted small">{t("Latest blocks. Each block's hash covers the previous one, so history cannot be edited without detection.")}</span>
          {blocks.data?.map((b) => (
            <div key={b.height} className="card stack" style={{ gap: 4 }}>
              <div className="between"><strong>{t('Block {n}', { n: b.height })}</strong><span className="muted small">{b.height === 0 ? t('genesis') : new Date(b.timestamp).toLocaleTimeString()}</span></div>
              <span className="mono muted">{b.hash}</span>
              {b.txHashes.map((h) => <span key={h} className="mono">tx {h}</span>)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Shop({ go }: { go: Go }) {
  const [loc, setLoc] = useState({ lat: DEFAULT_LOCATION.lat, lng: DEFAULT_LOCATION.lng, label: DEFAULT_LOCATION.label });
  const [locError, setLocError] = useState('');
  const places = useLoad(() => client.places(loc.lat, loc.lng), [loc]);
  const shops = useLoad(() => client.shops(), []);
  const locate = () => {
    if (!navigator.geolocation) return setLocError(t('Location is not available in this browser'));
    navigator.geolocation.getCurrentPosition(
      (p) => setLoc({ lat: p.coords.latitude, lng: p.coords.longitude, label: t('Your location') }),
      () => setLocError(t('Location was not shared. Showing Lilongwe.')),
      { timeout: 8000 },
    );
  };
  const dot = { shopping_centre: 'var(--amber)', merchant: 'var(--accent)', agent: 'var(--blue)' } as const;
  return (
    <div className="screen">
      <h1>{t('Shop near you')}</h1>
      <div className="between">
        <span className="chip"><Icon name="pin" size={14} color="var(--accent)" />{loc.label}</span>
        <button className="link" onClick={locate}>{t('Use my location')}</button>
      </div>
      {locError && <span className="muted small">{locError}</span>}
      <div className="row small muted" style={{ gap: 14 }}>
        <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 5, background: dot.shopping_centre }} />{t('Shopping centre')}</span>
        <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 5, background: dot.merchant }} />{t('Merchant')}</span>
        <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 5, background: dot.agent }} />{t('Cash agent')}</span>
      </div>
      {places.data?.length === 0 && <span className="muted small">{t('Nothing within 10 km yet.')}</span>}
      {places.data?.map((p) => (
        <a key={p.id} className="list-item" href={p.mapUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink)' }}>
          <span style={{ width: 10, height: 10, borderRadius: 5, background: dot[p.kind], flex: 'none' }} />
          <div className="stack" style={{ gap: 0, flex: 1 }}><strong>{p.name}</strong><span className="muted small">{t(p.hours)} · {t(p.note)}</span></div>
          <span className="small">{p.distanceKm} km</span>
        </a>
      ))}
      <button className="btn" onClick={() => go({ name: 'order' })}>{t('Order from a shop, delivered to your door')}</button>
      <h2>{t('Local online shops')}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        {shops.data?.map((s) => (
          <a key={s.id} className="tile" style={{ width: 'auto' }} href={s.url} target="_blank" rel="noopener noreferrer">
            <strong>{s.name}</strong><span className="muted small">{t(s.category)}</span><span className="small up">{t('Pay with MobiPeya')} ›</span>
          </a>
        ))}
      </div>
    </div>
  );
}

function TabBar({ screen, go }: { screen: Screen['name']; go: Go }) {
  const tab = (name: 'home' | 'rates' | 'shop' | 'receive', icon: IconName, label: string) => (
    <button className={`tab ${screen === name ? 'on' : ''}`} aria-current={screen === name ? 'page' : undefined} onClick={() => go({ name } as Screen)}>
      <Icon name={icon} />
      {label}
    </button>
  );
  return (
    <nav className="tabbar" aria-label={t('Main')}>
      {tab('home', 'home', t('Home'))}
      {tab('rates', 'rates', t('Rates'))}
      <button className="scanbtn" aria-label={t('Scan to pay')} onClick={() => go({ name: 'scan' })}><Icon name="scan" size={26} color="var(--accent-ink)" width={2.2} /></button>
      {tab('shop', 'shop', t('Shop'))}
      {tab('receive', 'qr', t('Receive'))}
    </nav>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
}
