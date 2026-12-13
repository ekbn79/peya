import { useEffect, useMemo, useState } from 'react';
import {
  formatAsset,
  formatMoney,
  fundingLabel,
  PARCEL_LABEL,
  RIDE_CLASSES,
  roadPath,
  type DriverDashboard,
  type OrderQuote,
  type ParcelSize,
  type PayMethod,
  type RideClass,
  type RideView,
  type ServiceQuote,
  type Stop,
  type TrackingView,
  type WalletView,
} from '@peya/core';
import { client, newKey, type Estimate, type RidePlace } from './api';
import { MAP_PROVIDER, MapView, type MapMarker, type MarkerKind } from './map';
import { useLoad } from './ui';
import { LangSwitch } from './i18n/LangSwitch';
import { t } from './i18n';

/** Screens for rides (car and kabaza), parcel delivery, shop orders, the driver app and public tracking. */

const CITIES = {
  Lilongwe: { lat: -13.9626, lng: 33.7741 },
  Blantyre: { lat: -15.7861, lng: 35.0058 },
} as const;
type City = keyof typeof CITIES;

export function markerKind(c: RideClass): MarkerKind {
  return c === 'bicycle' ? 'bicycle' : c === 'kabaza' ? 'kabaza' : c === 'van' ? 'van' : 'car';
}

function usePoll<T>(fn: () => Promise<T>, ms: number, deps: unknown[]): { data?: T; error?: string; reload: () => void } {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    const run = () => fn().then((d) => live && (setData(d), setError(undefined)), (e: Error) => live && setError(e.message));
    run();
    const timer = setInterval(run, ms);
    return () => {
      live = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, reload: () => setTick((x) => x + 1) };
}

function payMethods(wallet: WalletView): PayMethod[] {
  const crypto = wallet.balances.filter((b) => (b.asset === 'USDC' || b.asset === 'USDT') && b.balance > 0).map((b) => b.asset as PayMethod);
  return ['wallet', ...wallet.user.linked, ...crypto];
}

function methodLabel(m: PayMethod): string {
  if (m === 'wallet') return t('MobiPeya wallet');
  if (m === 'USDC' || m === 'USDT' || m === 'ETH') return t('{asset} (test network)', { asset: m });
  return t('{name} (linked)', { name: t(fundingLabel(m)) });
}

function MethodPicker({ wallet, value, onChange }: { wallet: WalletView; value: PayMethod; onChange: (m: PayMethod) => void }) {
  return (
    <div className="stack" role="radiogroup" aria-label={t('Pay with')}>
      <span className="muted small">{t('Pay with')}</span>
      <div className="seg">
        {payMethods(wallet).map((m) => (
          <button key={m} role="radio" aria-checked={m === value} className={`chip ${m === value ? 'on' : ''}`} onClick={() => onChange(m)}>{methodLabel(m)}</button>
        ))}
      </div>
    </div>
  );
}

function QuoteLines({ q, title }: { q: ServiceQuote; title: string }) {
  return (
    <>
      <div className="between"><span className="muted">{title}</span><span>{formatMoney(q.amount, 'MWK')}</span></div>
      {q.lines.map((l) => <div className="between" key={l.label}><span className="muted">{t(l.label)}</span><span style={{ color: 'var(--amber)' }}>{formatMoney(l.amount, 'MWK')}</span></div>)}
    </>
  );
}

function useCity(): [City, (c: City) => void] {
  const [city, setCity] = useState<City>(() => (localStorage.getItem('peya.city') as City) || 'Lilongwe');
  return [city, (c) => (localStorage.setItem('peya.city', c), setCity(c))];
}

function CityPicker({ city, onChange }: { city: City; onChange: (c: City) => void }) {
  return (
    <div className="seg">
      {(Object.keys(CITIES) as City[]).map((c) => <button key={c} className={`chip ${c === city ? 'on' : ''}`} onClick={() => onChange(c)}>{t(c)}</button>)}
    </div>
  );
}

function nearestCity(p: { lat: number; lng: number }): City {
  const d = (c: City) => Math.hypot(CITIES[c].lat - p.lat, CITIES[c].lng - p.lng);
  return d('Blantyre') < d('Lilongwe') ? 'Blantyre' : 'Lilongwe';
}

function locate(onDone: (p: { lat: number; lng: number }) => void, onError: (m: string) => void) {
  if (!navigator.geolocation) return onError(t('Location is not available on this device'));
  navigator.geolocation.getCurrentPosition(
    (p) => onDone({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }),
    () => onError(t('Location was not shared. Pick a place or tap the map.')),
    { timeout: 8000 },
  );
}

// ---------- book a ride or send a parcel ----------

export function RideBooking({ wallet, kind, onBack, onChange }: { wallet: WalletView; kind: 'ride' | 'delivery'; onBack: () => void; onChange: () => void }) {
  const current = usePoll(() => client.currentRide(), 2000, []);
  const [booked, setBooked] = useState<RideView>();
  const [dismissed, setDismissed] = useState<string>();
  const ride = current.data && (!booked || current.data.id === booked.id) ? current.data : booked;
  if (ride && ride.id !== dismissed) {
    return <ActiveRide ride={ride} onCancelled={() => (current.reload(), onChange())} onDone={() => (setDismissed(ride.id), setBooked(undefined), onChange())} />;
  }
  return <Booking wallet={wallet} kind={kind} onBack={onBack} onBooked={(r) => (setBooked(r), current.reload(), onChange())} />;
}

function Booking({ wallet, kind, onBack, onBooked }: { wallet: WalletView; kind: 'ride' | 'delivery'; onBack: () => void; onBooked: (r: RideView) => void }) {
  const [city, setCity] = useCity();
  const places = useLoad(() => client.ridePlaces(), []);
  const cityPlaces = (places.data ?? []).filter((p) => p.city === city);
  const [pickup, setPickup] = useState<Stop>();
  const [dropoff, setDropoff] = useState<Stop>();
  const [setting, setSetting] = useState<'pickup' | 'dropoff'>('pickup');
  const [rideClass, setRideClass] = useState<RideClass>(kind === 'delivery' ? 'kabaza' : 'go');
  const [method, setMethod] = useState<PayMethod>('wallet');
  const [size, setSize] = useState<ParcelSize>('small');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(newKey);

  useEffect(() => {
    if (!places.data) return;
    const ps = places.data.filter((p) => p.city === city);
    setPickup(ps[0]);
    setDropoff(ps[1]);
    setSetting('dropoff');
  }, [places.data, city]);

  const centre = CITIES[city];
  const drivers = usePoll(() => client.nearbyDrivers((pickup ?? centre).lat, (pickup ?? centre).lng), 2500, [pickup?.lat, pickup?.lng, city]);
  const estimates = useLoad(
    () => (pickup && dropoff ? client.estimates(pickup, dropoff, kind === 'delivery' ? size : undefined) : Promise.resolve([] as Estimate[])),
    [pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng, size, kind],
  );
  const est = estimates.data?.find((e) => e.rideClass === rideClass);
  useEffect(() => {
    if (estimates.data && estimates.data.length && !est) setRideClass(estimates.data[0]!.rideClass);
  }, [estimates.data, est]);
  const pay = useLoad(() => (est ? client.payQuote(est.fare, method) : Promise.resolve(undefined)), [est?.fare, method]);

  const tapMap = (p: { lat: number; lng: number }) => {
    const stop = { name: t('Pinned point {lat}, {lng}', { lat: p.lat.toFixed(4), lng: p.lng.toFixed(4) }), ...p };
    if (setting === 'pickup') {
      setPickup(stop);
      setSetting('dropoff');
    } else setDropoff(stop);
  };

  const markers: MapMarker[] = [
    ...(drivers.data ?? []).map((d) => ({ id: d.id, lat: d.position.lat, lng: d.position.lng, kind: markerKind(d.rideClass), heading: d.position.heading, title: `${d.name}, ${t(RIDE_CLASSES[d.rideClass].label)}` })),
    ...(pickup ? [{ id: 'pickup', kind: 'pickup' as const, ...pickup, title: pickup.name }] : []),
    ...(dropoff ? [{ id: 'dropoff', kind: 'dropoff' as const, ...dropoff, title: dropoff.name }] : []),
  ];
  const lines = pickup && dropoff ? [{ id: 'route', points: roadPath(pickup, dropoff) }] : [];

  const deliveryReady = kind === 'ride' || (receiverName.trim() && receiverPhone.trim() && description.trim());
  const book = async () => {
    if (!pickup || !dropoff || !est) return;
    setBusy(true);
    setError('');
    try {
      const r = await client.requestRide({ pickup, dropoff, rideClass, method, parcel: kind === 'delivery' ? { size, description, receiverName, receiverPhone } : undefined }, key);
      setKey(newKey());
      onBooked(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <button className="back" onClick={onBack}>‹ {t('Back')}</button>
      <div className="between" style={{ flexWrap: 'wrap' }}>
        <h1>{kind === 'ride' ? t('Get a ride') : t('Send a parcel')}</h1>
        <CityPicker city={city} onChange={setCity} />
      </div>
      <MapView center={centre} zoom={13} markers={markers} lines={lines} fitKey={`${city}:${pickup?.lat}:${dropoff?.lat}`} onClick={tapMap} height={280} label={t('Map of pickup, drop-off and nearby drivers')} />
      <span className="muted small">{t('{n} drivers nearby.', { n: drivers.data?.length ?? 0 })} {setting === 'pickup' ? t('Tap the map to set the pickup (A) point.') : t('Tap the map to set the drop-off (B) point.')}{MAP_PROVIDER === 'osm' ? ` ${t('Map: OpenStreetMap.')}` : ''}</span>

      <StopField label={kind === 'ride' ? t('Pickup (A)') : t('Collect from (A)')} value={pickup} places={cityPlaces} active={setting === 'pickup'} onFocus={() => setSetting('pickup')} onPick={(p) => (setPickup(p), setSetting('dropoff'))} onLocate={() => locate((p) => setPickup({ name: t('My location'), ...p }), setError)} />
      <StopField label={kind === 'ride' ? t('Drop-off (B)') : t('Deliver to (B)')} value={dropoff} places={cityPlaces} active={setting === 'dropoff'} onFocus={() => setSetting('dropoff')} onPick={setDropoff} />

      {kind === 'delivery' && (
        <div className="card stack">
          <h2>{t('Parcel')}</h2>
          <div className="seg">
            {(['small', 'medium', 'large'] as ParcelSize[]).map((s) => <button key={s} className={`chip ${s === size ? 'on' : ''}`} onClick={() => setSize(s)}>{{ small: t('Small'), medium: t('Medium'), large: t('Large') }[s]}</button>)}
          </div>
          <span className="muted small">{t(PARCEL_LABEL[size])}</span>
          <label className="field">{t('What is it?')}<input className="input" maxLength={120} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('Documents, a phone, a box of books…')} /></label>
          <label className="field">{t("Receiver's name")}<input className="input" maxLength={60} value={receiverName} onChange={(e) => setReceiverName(e.target.value)} /></label>
          <label className="field">{t("Receiver's phone")}<input className="input" inputMode="tel" maxLength={20} value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} placeholder="0999…" /></label>
        </div>
      )}

      <section className="stack" aria-label={t('Choose a ride type')}>
        <h2>{kind === 'ride' ? t('Choose a ride') : t('Choose a courier')}</h2>
        {estimates.error && <div className="error">{t(estimates.error)}</div>}
        {estimates.data?.length === 0 && pickup && dropoff && <span className="muted small">{t('Nothing can take this trip. Try a shorter distance or a bigger vehicle.')}</span>}
        {estimates.data?.map((e) => (
          <button key={e.rideClass} className={`option ${e.rideClass === rideClass ? 'on' : ''}`} onClick={() => setRideClass(e.rideClass)} aria-pressed={e.rideClass === rideClass}>
            <ClassIcon c={e.rideClass} />
            <div className="stack" style={{ gap: 2, flex: 1 }}>
              <strong>{t(e.info.label)}</strong>
              <span className="muted small">{t(e.info.description)}</span>
              <span className="muted small">{e.distanceKm} km · {t('about {n} min', { n: e.durationMin })} · {e.nearestEtaMin !== undefined ? t('pickup in {n} min', { n: e.nearestEtaMin }) : t('none nearby now')}</span>
            </div>
            <strong className="num">{formatMoney(e.fare)}</strong>
          </button>
        ))}
      </section>

      {est && (
        <>
          <MethodPicker wallet={wallet} value={method} onChange={setMethod} />
          <div className="breakdown">
            {est.lines.map((l) => <div className="between" key={l.label}><span className="muted">{t(l.label)}</span><span>{formatMoney(l.amount)}</span></div>)}
            <div className="between" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}><span>{t('Fare (fixed)')}</span><strong>{formatMoney(est.fare, 'MWK')}</strong></div>
            {pay.data?.lines.map((l) => <div className="between" key={l.label}><span className="muted">{t(l.label)}</span><span style={{ color: 'var(--amber)' }}>{formatMoney(l.amount, 'MWK')}</span></div>)}
            {pay.data && pay.data.senderFee === 0 && <div className="between"><span className="muted">{t('Payment charge')}</span><span className="up">{t('No charge')}</span></div>}
            {pay.data && <div className="between total"><span>{t('Total you pay')}</span><span>{pay.data.crypto ? formatAsset(pay.data.crypto.amount, pay.data.crypto.asset) : formatMoney(pay.data.totalDebit, 'MWK')}</span></div>}
            <span className="muted small">{t('You pay now and the fare is held until drop-off. Cancel before the trip starts for a full refund to your wallet.')}</span>
          </div>
        </>
      )}
      {error && <div className="error" role="alert">{t(error)}</div>}
      <button className="btn" disabled={!est || busy || !deliveryReady} onClick={book}>
        {busy ? t('Booking…') : !est ? t('Pick A and B') : !deliveryReady ? t('Add the parcel details') : `${kind === 'ride' ? t('Book {name}', { name: t(RIDE_CLASSES[rideClass].label) }) : t('Send by {name}', { name: t(RIDE_CLASSES[rideClass].label) })} · ${formatMoney(pay.data?.totalDebit ?? est.fare, 'MWK')}`}
      </button>
    </div>
  );
}

function ClassIcon({ c }: { c: RideClass }) {
  const label = { bicycle: 'BK', kabaza: 'KB', go: 'GO', comfort: 'CF', van: 'VN' }[c];
  const color = { bicycle: 'var(--blue)', kabaza: 'var(--amber)', go: 'var(--accent)', comfort: 'var(--accent)', van: '#c792ea' }[c];
  return <div className="avatar" style={{ width: 42, height: 42, color: '#0b1016', background: color }} aria-hidden="true">{label}</div>;
}

function StopField({ label, value, places, active, onFocus, onPick, onLocate }: { label: string; value?: Stop; places: RidePlace[]; active: boolean; onFocus: () => void; onPick: (p: Stop) => void; onLocate?: () => void }) {
  return (
    <div className={`card stack`} style={{ gap: 8, borderColor: active ? 'var(--accent)' : undefined }} onClick={onFocus}>
      <div className="between"><span className="muted small">{label}</span>{onLocate && <button className="link" onClick={(e) => (e.stopPropagation(), onLocate())}>{t('Use my location')}</button>}</div>
      <strong>{value?.name ?? t('Not set')}</strong>
      <div className="hscroll">
        {places.map((p) => <button key={p.name} className={`chip ${value?.name === p.name ? 'on' : ''}`} style={{ flex: 'none' }} onClick={(e) => (e.stopPropagation(), onPick(p))}>{p.name}</button>)}
      </div>
    </div>
  );
}

const STATUS_TEXT: Record<RideView['status'], string> = {
  offered: 'Finding your driver…', // t('Finding your driver…')
  arriving: 'Driver on the way', // t('Driver on the way')
  arrived: 'Your driver is here', // t('Your driver is here')
  in_trip: 'On the way', // t('On the way')
  completed: 'Arrived', // t('Arrived')
  cancelled: 'Cancelled', // t('Cancelled')
  no_driver: 'No drivers free right now', // t('No drivers free right now')
};

export function ActiveRide({ ride, onCancelled, onDone }: { ride: RideView; onCancelled: () => void; onDone: () => void }) {
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const d = ride.driver;
  const delivery = ride.kind === 'delivery';
  const markers: MapMarker[] = [
    { id: 'pickup', kind: 'pickup', ...ride.pickup, title: ride.pickup.name },
    { id: 'dropoff', kind: delivery ? 'home' : 'dropoff', ...ride.dropoff, title: ride.dropoff.name },
    ...(ride.driverPosition && d && ride.status !== 'completed' ? [{ id: 'driver', kind: markerKind(d.rideClass), lat: ride.driverPosition.lat, lng: ride.driverPosition.lng, heading: ride.driverPosition.heading, label: d.vehicle.plate }] : []),
  ];
  const lines = [{ id: 'trip', points: roadPath(ride.pickup, ride.dropoff) }, ...(ride.status === 'arriving' && ride.driverPosition ? [{ id: 'approach', points: roadPath(ride.driverPosition, ride.pickup), dashed: true, color: '#f5b544' }] : [])];
  const cancel = async () => {
    setError('');
    try {
      await client.cancelRide(ride.id);
      onCancelled();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const trackUrl = ride.parcel ? `${location.origin}${location.pathname}#/track/${ride.parcel.trackingId}` : '';
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: t('Track your MobiPeya delivery'), url: trackUrl });
      else {
        await navigator.clipboard?.writeText(trackUrl);
        setCopied(true);
      }
    } catch {
      /* closed */
    }
  };
  const finished = ['completed', 'cancelled', 'no_driver'].includes(ride.status);
  const mine = ride.parcel?.receiverName === ride.riderName;
  return (
    <div className="screen">
      <div className="stack" style={{ gap: 4 }}>
        <span className="muted small">{delivery ? t('Delivery') : t('Ride')} · {t(RIDE_CLASSES[ride.rideClass].label)} · {t(ride.city)}</span>
        <h1>{delivery && ride.status === 'completed' ? t('Delivered') : delivery && ride.status === 'in_trip' ? t('Parcel on the way') : t(STATUS_TEXT[ride.status])}</h1>
        {ride.etaMin !== undefined && ride.status !== 'completed' && <span className="up">{ride.status === 'in_trip' ? t('About {n} min to drop-off', { n: ride.etaMin }) : t('Pickup in about {n} min', { n: ride.etaMin })}</span>}
      </div>
      <MapView center={ride.pickup} markers={markers} lines={lines} fitKey={`${ride.id}:${ride.status}`} height={300} label={t('Live map of your driver')} />
      {['arriving', 'in_trip'].includes(ride.status) && <div className="progress" aria-label={t('Progress')}><span style={{ width: `${Math.round(ride.progress * 100)}%` }} /></div>}
      {d && (
        <div className="card row">
          <ClassIcon c={d.rideClass} />
          <div className="stack" style={{ gap: 2, flex: 1 }}>
            <strong>{d.name} · ★ {d.rating.toFixed(1)}</strong>
            <span className="muted small">{t(d.vehicle.colour)} {d.vehicle.make} {d.vehicle.model} · {t('{n} trips', { n: d.trips.toLocaleString() })}</span>
          </div>
          <div className="stack" style={{ alignItems: 'flex-end', gap: 2 }}>
            <strong className="num">{d.vehicle.plate}</strong>
            <a className="small" href={`tel:${d.phone}`}>{t('Call')}</a>
          </div>
        </div>
      )}
      {!delivery && !finished && (
        <div className="card between"><span className="muted small">{t('Trip code: tell your driver before you get in')}</span><span className="code">{ride.tripCode}</span></div>
      )}
      {delivery && ride.parcel && (
        <div className="card stack">
          <div className="between"><span className="muted small">{t('To')}</span><span>{ride.parcel.receiverName} · {ride.parcel.receiverPhone}</span></div>
          <div className="between"><span className="muted small">{t('Parcel')}</span><span>{t(ride.parcel.size)} · {ride.parcel.description}</span></div>
          {!finished && (
            <>
              <div className="between"><span className="muted small">{mine ? t('Your delivery code: give it to the courier at your door') : t('Delivery code (give it to the receiver only)')}</span><span className="code">{ride.parcel.deliveryCode}</span></div>
              <span className="muted small">{t('The courier needs this code to finish the delivery. That is the proof of delivery.')}</span>
              {!mine && <button className="btn quiet" onClick={share}>{copied ? t('Tracking link copied') : t('Share tracking link with the receiver')}</button>}
            </>
          )}
          {ride.parcel.proof && <span className="up small">{(() => { const vars = { name: ride.parcel.proof.receivedBy, time: new Date(ride.parcel.proof.at).toLocaleTimeString([], { timeStyle: 'short' }) }; return ride.parcel.proof.method === 'code' ? t('Handed to {name} at {time}, delivery code confirmed.', vars) : t('Handed to {name} at {time} (demo courier).', vars); })()}</span>}
        </div>
      )}
      <div className="breakdown">
        <div className="between"><span className="muted">{ride.pickup.name}</span><span className="muted">→</span></div>
        <div className="between"><span>{ride.dropoff.name}</span><span className="muted small">{ride.estimate.distanceKm} km</span></div>
        <div className="between total"><span>{t('Fare')}</span><span>{formatMoney(ride.estimate.fare, 'MWK')}</span></div>
        {ride.payment.lines.map((l) => <div className="between small" key={l.label}><span className="muted">{t(l.label)}</span><span className="muted">{formatMoney(l.amount, 'MWK')}</span></div>)}
        <div className="between small"><span className="muted">{t('Paid with')}</span><span className="muted">{ride.payment.crypto ? formatAsset(ride.payment.crypto.amount, ride.payment.crypto.asset) : methodLabel(ride.payment.method)}</span></div>
        {(ride.status === 'cancelled' || ride.status === 'no_driver') && <span className="up small">{t(mine ? 'Refunded {amount} to your MobiPeya wallet, and the shop refunded your goods.' : 'Refunded {amount} to your MobiPeya wallet.', { amount: formatMoney(ride.estimate.fare, 'MWK') })}</span>}
      </div>
      {error && <div className="error" role="alert">{t(error)}</div>}
      {['offered', 'arriving', 'arrived'].includes(ride.status) && <button className="btn ghost" onClick={cancel}>{delivery ? t('Cancel delivery (full refund)') : t('Cancel ride (full refund)')}</button>}
      {finished && <button className="btn" onClick={onDone}>{t('Done')}</button>}
    </div>
  );
}

// ---------- order from a shop, delivered home ----------

const HOME_KEY = 'peya.home';

export function OrderDelivery({ wallet, shopId, onBack, onChange }: { wallet: WalletView; shopId?: string; onBack: () => void; onChange: () => void }) {
  const catalog = useLoad(() => client.catalog(), []);
  const [shop, setShop] = useState(shopId ?? '');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [home, setHome] = useState<Stop | undefined>(() => {
    try {
      return JSON.parse(localStorage.getItem(HOME_KEY) ?? 'null') ?? undefined;
    } catch {
      return undefined;
    }
  });
  const [city, setCity] = useCity();
  const [rideClass, setRideClass] = useState<RideClass>('kabaza');
  const [method, setMethod] = useState<PayMethod>('wallet');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(newKey);
  const [placed, setPlaced] = useState<RideView>();
  const live = usePoll(() => (placed ? client.ride(placed.id) : Promise.resolve(undefined)), 2000, [placed?.id]);

  const shopData = catalog.data?.find((s) => s.shopId === shop);
  const items = Object.entries(cart).filter(([, q]) => q > 0).map(([itemId, qty]) => ({ itemId, qty }));
  const input = shop && home && items.length ? { shopId: shop, items, home, rideClass, method } : undefined;
  const sig = JSON.stringify(input ?? null);
  const quote = useLoad<OrderQuote | undefined>(() => (input ? client.orderQuote(input) : Promise.resolve(undefined)), [sig]);

  const pin = (p: { lat: number; lng: number }, name = t('Home (pinned)')) => {
    const h = { name, ...p };
    setHome(h);
    localStorage.setItem(HOME_KEY, JSON.stringify(h));
  };
  const add = (id: string, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(50, (c[id] ?? 0) + d)) }));

  const place = async () => {
    if (!input) return;
    setBusy(true);
    setError('');
    try {
      const r = await client.placeOrder(input, key);
      setKey(newKey());
      setPlaced(r.ride);
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (placed) {
    return <ActiveRide ride={live.data ?? placed} onCancelled={() => (live.reload(), onChange())} onDone={() => (setPlaced(undefined), setCart({}), onBack())} />;
  }

  if (!shopData) {
    return (
      <div className="screen">
        <button className="back" onClick={onBack}>‹ {t('Back')}</button>
        <h1>{t('Order for delivery')}</h1>
        <span className="muted">{t('Pick a shop. A kabaza or car courier brings your order to your door, and you track them on the map.')}</span>
        {catalog.data?.map((s) => (
          <button key={s.shopId} className="option" onClick={() => setShop(s.shopId)}>
            <div className="avatar" style={{ width: 42, height: 42 }}>{s.shopName.slice(0, 2).toUpperCase()}</div>
            <div className="stack" style={{ gap: 2, flex: 1 }}><strong>{s.shopName}</strong><span className="muted small">{t('{n} items', { n: s.items.length })} · {s.outlets.map((o) => t(o.city)).join(` ${t('and')} `)}</span></div>
            <span className="up">›</span>
          </button>
        ))}
      </div>
    );
  }

  const homeCity = home ? nearestCity(home) : city;
  const centre = home ?? CITIES[city];
  const markers: MapMarker[] = [
    ...shopData.outlets.filter((o) => o.city === homeCity).map((o) => ({ id: `${o.shopId}:${o.city}`, kind: 'shop' as const, lat: o.lat, lng: o.lng, title: `${o.shopName}, ${o.name}` })),
    ...(home ? [{ id: 'home', kind: 'home' as const, ...home, title: t('Your home') }] : []),
  ];
  const lines = quote.data && home ? [{ id: 'route', points: roadPath(quote.data.outlet, home) }] : [];

  return (
    <div className="screen">
      <button className="back" onClick={() => setShop('')}>‹ {t('Shops')}</button>
      <h1>{shopData.shopName}</h1>
      <section className="stack">
        {shopData.items.map((i) => (
          <div key={i.id} className="list-item">
            <div className="stack" style={{ gap: 2, flex: 1 }}><strong>{i.name}</strong><span className="muted small">{formatMoney(i.price, 'MWK')}{i.size !== 'small' ? ` · ${i.size === 'large' ? t('large item') : t('medium item')}` : ''}</span></div>
            <div className="qty">
              <button onClick={() => add(i.id, -1)} aria-label={t('One less {name}', { name: i.name })}>−</button>
              <span className="num" style={{ minWidth: 18, textAlign: 'center' }}>{cart[i.id] ?? 0}</span>
              <button onClick={() => add(i.id, 1)} aria-label={t('One more {name}', { name: i.name })}>+</button>
            </div>
          </div>
        ))}
      </section>

      <section className="stack">
        <div className="between" style={{ flexWrap: 'wrap' }}><h2>{t('Deliver to your home')}</h2><CityPicker city={homeCity} onChange={(c) => (setCity(c), setHome(undefined), localStorage.removeItem(HOME_KEY))} /></div>
        <MapView center={centre} zoom={14} markers={markers} lines={lines} fitKey={`${homeCity}:${home ? 'home' : 'none'}:${quote.data ? 'q' : ''}`} onClick={(p) => pin(p)} height={240} label={t('Map: tap to pin your home')} />
        <div className="between"><span className="muted small">{home ? `${t(home.name)}: ${home.lat.toFixed(5)}, ${home.lng.toFixed(5)}` : t('Tap the map to pin your house.')}</span><button className="link" onClick={() => locate((p) => pin(p, t('Home (my location)')), setError)}>{t('Use my location')}</button></div>
      </section>

      <section className="stack">
        <h2>{t('Courier')}</h2>
        <div className="seg">
          {(['bicycle', 'kabaza', 'go', 'van'] as RideClass[]).map((c) => <button key={c} className={`chip ${c === rideClass ? 'on' : ''}`} onClick={() => setRideClass(c)}>{t(RIDE_CLASSES[c].label)}</button>)}
        </div>
      </section>
      <MethodPicker wallet={wallet} value={method} onChange={setMethod} />

      {quote.error && <div className="error">{t(quote.error)}</div>}
      {quote.data && (
        <div className="breakdown">
          {quote.data.lines.map((l) => <div className="between" key={l.itemId}><span className="muted">{l.qty} × {l.name}</span><span>{formatMoney(l.amount)}</span></div>)}
          <QuoteLines q={quote.data.goodsPayment} title={t('Goods')} />
          <QuoteLines q={quote.data.deliveryPayment} title={t('Delivery, {name}, {km} km from {shop}', { name: t(RIDE_CLASSES[rideClass].label), km: quote.data.delivery.distanceKm, shop: quote.data.outlet.name })} />
          <div className="between total"><span>{t('Total you pay')}</span><span>{formatMoney(quote.data.total, 'MWK')}</span></div>
          <span className="muted small">{t('Goods are paid to the shop; the delivery fare is held until drop-off. Your courier hands over the order when you give them your delivery code.')}</span>
        </div>
      )}
      {error && <div className="error" role="alert">{t(error)}</div>}
      <button className="btn" disabled={!quote.data || busy} onClick={place}>{busy ? t('Placing order…') : !items.length ? t('Add items') : !home ? t('Pin your home on the map') : quote.data ? t('Pay {amount} and order', { amount: formatMoney(quote.data.total, 'MWK') }) : quote.error ? t('Change the courier or your home pin') : t('Checking…')}</button>
    </div>
  );
}

// ---------- driver app ----------

export function DriverMode({ wallet, onBack, onChange }: { wallet: WalletView; onBack: () => void; onChange: () => void }) {
  const dash = usePoll(() => client.driverMe(), 2000, []);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const d: DriverDashboard | undefined = dash.data;

  const act = async (fn: () => Promise<DriverDashboard>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      dash.reload();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (dash.error && !d) {
    return (
      <div className="screen">
        <button className="back" onClick={onBack}>‹ {t('Back')}</button>
        <h1>{t('Drive with MobiPeya')}</h1>
        <p className="muted">{t(dash.error)}.</p>
        <div className="notice">{t('Drivers take ride and delivery requests, see the pickup on the map and get paid into their MobiPeya wallet at drop-off, less a 15% commission. To try it, sign out and sign in as the demo driver 0999111222 (PIN 1234), then go online. Book a Go ride near Lilongwe City Centre from another account and the request comes to you.')}</div>
      </div>
    );
  }
  if (!d) return <div className="screen"><span className="muted">{t('Loading…')}</span></div>;
  const job = d.active ?? d.offer;
  const markers: MapMarker[] = [
    { id: 'me', kind: markerKind(d.driver.rideClass), lat: (job?.driverPosition ?? d.position).lat, lng: (job?.driverPosition ?? d.position).lng, heading: (job?.driverPosition ?? d.position).heading, label: t('You') },
    ...(job ? [{ id: 'pickup', kind: 'pickup' as const, ...job.pickup, title: job.pickup.name }, { id: 'dropoff', kind: 'dropoff' as const, ...job.dropoff, title: job.dropoff.name }] : []),
  ];
  const lines = job ? [{ id: 'trip', points: roadPath(job.pickup, job.dropoff) }] : [];
  const offerLeft = d.offer?.offeredAt ? Math.max(0, 45 - Math.round((Date.now() - Date.parse(d.offer.offeredAt)) / 1000)) : 0;

  return (
    <div className="screen">
      <button className="back" onClick={onBack}>‹ {t('Back')}</button>
      <div className="between">
        <div className="stack" style={{ gap: 2 }}>
          <h1>{t('Driver')}</h1>
          <span className="muted small">{d.driver.name} · {t(RIDE_CLASSES[d.driver.rideClass].label)} · {d.driver.vehicle.plate}</span>
        </div>
        <button className={`chip ${d.driver.online ? 'on' : ''}`} disabled={busy} onClick={() => act(() => client.driverOnline(!d.driver.online))} aria-pressed={d.driver.online}>{d.driver.online ? t('Online') : t('Offline')}</button>
      </div>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <div className="card stack" style={{ gap: 4 }}><span className="muted small">{t('Earned today')}</span><strong className="num" style={{ fontSize: 20 }}>{formatMoney(d.earningsToday, 'MWK')}</strong></div>
        <div className="card stack" style={{ gap: 4 }}><span className="muted small">{t('Trips today')}</span><strong className="num" style={{ fontSize: 20 }}>{d.tripsToday}</strong></div>
      </div>
      <MapView center={d.position} zoom={14} markers={markers} lines={lines} fitKey={`${job?.id}:${job?.status}`} height={260} label={t('Your position and current job')} />
      {!d.driver.online && <span className="muted small">{t('Go online to get ride and delivery requests near you.')}</span>}
      {d.driver.online && !job && <span className="muted small">{t('Waiting for requests…')}</span>}

      {d.offer && (
        <div className="card stack" style={{ borderColor: 'var(--amber)' }}>
          <div className="between"><strong>{d.offer.kind === 'delivery' ? t('New delivery request') : t('New ride request')}</strong><span className="small" style={{ color: 'var(--amber)' }}>{offerLeft}s</span></div>
          <span>{d.offer.pickup.name} → {d.offer.dropoff.name}</span>
          <span className="muted small">{d.offer.estimate.distanceKm} km · {t('pickup {n} min away', { n: d.offer.etaMin ?? '?' })}{d.offer.parcel ? ` · ${t('{size} parcel', { size: t(d.offer.parcel.size) })}` : ''}</span>
          <div className="between"><span className="muted">{t('You earn')}</span><strong className="up">{formatMoney(d.offer.driverEarning, 'MWK')}</strong></div>
          <div className="row">
            <button className="btn ghost" disabled={busy} onClick={() => act(() => client.driverAction(d.offer!.id, 'decline'))}>{t('Decline')}</button>
            <button className="btn" disabled={busy} onClick={() => act(() => client.driverAction(d.offer!.id, 'accept'))}>{t('Accept')}</button>
          </div>
        </div>
      )}

      {d.active && (
        <div className="card stack">
          <strong>{d.active.status === 'arriving' ? t('Go to pickup: {place}', { place: d.active.pickup.name }) : d.active.status === 'arrived' ? t('Waiting for {name}', { name: d.active.riderName }) : t('Drop-off: {place}', { place: d.active.dropoff.name })}</strong>
          {d.active.kind === 'delivery' && d.active.parcel ? (
            <span className="muted small">{t('Parcel: {what}. Receiver {name}, {phone}.', { what: d.active.parcel.description, name: d.active.parcel.receiverName, phone: d.active.parcel.receiverPhone })}</span>
          ) : (
            <span className="muted small">{t('Ask the rider for their 4-digit trip code before they get in.')}</span>
          )}
          {d.active.status === 'arriving' && <button className="btn" disabled={busy} onClick={() => act(() => client.driverAction(d.active!.id, 'arrived'))}>{t('I have arrived')}</button>}
          {d.active.status === 'arrived' && <button className="btn" disabled={busy} onClick={() => act(() => client.driverAction(d.active!.id, 'start'))}>{d.active.kind === 'delivery' ? t('Parcel collected, start') : t('Start trip')}</button>}
          {d.active.status === 'in_trip' && (
            <>
              {d.active.kind === 'delivery' && <label className="field">{t("Receiver's delivery code")}<input className="input num" inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value)} /></label>}
              <button className="btn" disabled={busy || (d.active.kind === 'delivery' && code.length !== 4)} onClick={() => act(() => client.driverAction(d.active!.id, 'complete', d.active!.kind === 'delivery' ? code : undefined)).then(() => setCode(''))}>
                {d.active.kind === 'delivery' ? t('Confirm delivery') : t('Complete trip')} · {t('earn {amount}', { amount: formatMoney(d.active.driverEarning, 'MWK') })}
              </button>
            </>
          )}
        </div>
      )}
      {error && <div className="error" role="alert">{t(error)}</div>}

      <section className="stack">
        <h2>{t('Recent trips')}</h2>
        {d.recent.length === 0 && <span className="muted small">{t('No trips yet today.')}</span>}
        {d.recent.map((r) => (
          <div key={r.id} className="between" style={{ padding: '8px 4px', borderBottom: '1px solid #18212b' }}>
            <div className="stack" style={{ gap: 2 }}><span>{r.pickup.name} → {r.dropoff.name}</span><span className="muted small">{r.kind === 'delivery' ? t('Delivery') : t('Ride')} · {r.completedAt ? new Date(r.completedAt).toLocaleTimeString([], { timeStyle: 'short' }) : ''}</span></div>
            <strong className="up">+ {formatMoney(r.driverEarning)}</strong>
          </div>
        ))}
      </section>
      <span className="muted small">{t('Paid into your MobiPeya wallet ({balance}) at each drop-off.', { balance: formatMoney(wallet.balances[0]!.balance, wallet.homeCurrency) })}</span>
    </div>
  );
}

// ---------- public tracking page ----------

export function TrackPage({ trackingId }: { trackingId: string }) {
  const track = usePoll<TrackingView>(() => client.track(trackingId), 3000, [trackingId]);
  const v = track.data;
  const markers = useMemo<MapMarker[]>(() => {
    if (!v) return [];
    return [
      { id: 'dest', kind: 'home', ...v.dropoff, title: v.to },
      ...(v.position && v.courier ? [{ id: 'courier', kind: markerKind(v.courier.rideClass), lat: v.position.lat, lng: v.position.lng, heading: v.position.heading, label: v.courier.name }] : []),
    ];
  }, [v]);
  const text: Record<TrackingView['status'], string> = { offered: t('Finding a courier'), arriving: t('Courier going to collect'), arrived: t('Courier collecting the parcel'), in_trip: t('On the way to you'), completed: t('Delivered'), cancelled: t('Cancelled'), no_driver: t('Cancelled') };
  return (
    <div className="phone">
      <div className="screen">
        <div className="row"><img src={`${import.meta.env.BASE_URL}icon.svg`} width={32} height={32} alt="" /><strong className="num">{t('MobiPeya delivery')}</strong><span style={{ marginLeft: 'auto' }}><LangSwitch compact /></span></div>
        {track.error && !v && <p className="error">{t(track.error)}</p>}
        {v && (
          <>
            <h1>{text[v.status]}</h1>
            {v.etaMin !== undefined && <span className="up">{t('About {n} min away', { n: v.etaMin })}</span>}
            <MapView center={v.dropoff} markers={markers} fitKey={v.status} height={320} label={t('Live map of your delivery')} />
            <div className="breakdown">
              <div className="between"><span className="muted">{t('From')}</span><span>{v.from}</span></div>
              <div className="between"><span className="muted">{t('To')}</span><span>{v.to}</span></div>
              <div className="between"><span className="muted">{t('Parcel')}</span><span>{t(v.size)}</span></div>
              {v.courier && <div className="between"><span className="muted">{t('Courier')}</span><span>{v.courier.name}, {v.courier.vehicle}</span></div>}
              {v.deliveredAt && <div className="between"><span className="muted">{t('Delivered')}</span><span>{t('{time} to {name}', { time: new Date(v.deliveredAt).toLocaleString(), name: v.receivedBy ?? '' })}</span></div>}
            </div>
            {v.status !== 'completed' && <span className="muted small">{t('When the courier arrives, give them the 4-digit delivery code the sender shared with you.')}</span>}
          </>
        )}
        <a href="#/" className="small">{t('Open MobiPeya')} ›</a>
      </div>
    </div>
  );
}
