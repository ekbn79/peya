import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_LABEL,
  CATEGORY_NAME,
  DISTRICT_CENTRES,
  DISTRICTS,
  formatMoney,
  groupOf,
  nearestDistrict,
  parseQuery,
  paymentRequest,
  PLACE_GROUPS,
  rankPlaces,
  suggestCaptions,
  tichezeBuzz,
  type DetectedEvent,
  type District,
  type Offer,
  type PlaceGroup,
  type PostCategory,
  type PostView,
  type Announcement,
  type WalletView,
  type QueryIntent,
  type RankedPlace,
  type Reason,
} from '@peya/core';
import { client } from './api';
import { forgetInterests, interests, loadPlaces, noteInterest, type PlacesResult } from './discoverApi';
import { getLang, t } from './i18n';
import { LangSwitch } from './i18n/LangSwitch';
import { MapView, type MapMarker } from './map';
import { Photo } from './scenes';
import { publicSocial } from './socialApi';
import { Icon, QrImage } from './ui';
import { SignIn } from './Mobile';
import { Social, type Draft } from './Social';
import { announcements as loadAnnouncements } from './communityApi';
import { AnnouncementItem } from './Community';
import { APK as APKS, communityWeb, readTichezeShare } from './links';

/**
 * Ticheze Malawi on the web: no wallet or sign-in needed to look around.
 * Finds events in Ticheze posts, and hospitals, schools and places to visit
 * near the reader. Anything with a price is paid with MobiPeya.
 */

type Tab = 'ticheze' | 'discover' | 'events' | 'visit' | 'health' | 'education' | 'search';
type Here = { lat: number; lng: number; district: District; how: 'district' | 'gps' };
type PayItem = { title: string; amount: number; to: { id: string; name: string; city: string; mcc: string } };

const APK = 'https://github.com/ekbn79/peya/releases/latest/download/MobiPeya.apk';
const HERE_KEY = 'tcz.here';
const MALAWI = { minLat: -17.2, maxLat: -9.3, minLng: 32.6, maxLng: 36 };

const TABS: Array<{ id: Exclude<Tab, 'search'>; label: () => string }> = [
  { id: 'ticheze', label: () => t('Ticheze') },
  { id: 'discover', label: () => t('Explore for you') },
  { id: 'events', label: () => t('Events') },
  { id: 'visit', label: () => t('Places to visit') },
  { id: 'health', label: () => t('Hospitals and clinics') },
  { id: 'education', label: () => t('Schools') },
];

/** What a post about a place is filed under. */
const GROUP_TOPIC: Record<PlaceGroup, PostCategory> = { visit: 'tourism', health: 'health', education: 'education', shopping: 'business' };

const GLYPH: Record<PlaceGroup, string> = { health: '+', education: 'S', visit: '★', shopping: 'M' };
const COLOR: Record<PlaceGroup, string> = { health: '#ff7a7a', education: '#7aa2f7', visit: '#f5b544', shopping: '#c792ea' };

function savedHere(): Here {
  try {
    const h = JSON.parse(localStorage.getItem(HERE_KEY) ?? 'null') as Here | null;
    if (h && typeof h.lat === 'number' && DISTRICTS.includes(h.district)) return h;
  } catch {
    /* storage blocked */
  }
  return { ...DISTRICT_CENTRES.Lilongwe, district: 'Lilongwe', how: 'district' };
}

/** Link into the MobiPeya pay screen, with merchant and amount filled in. */
export function payHref(payload: string): string {
  return `${import.meta.env.BASE_URL}#/pay/${encodeURIComponent(payload)}`;
}

export function TichezeWeb() {
  const [tab, setTabState] = useState<Tab>('ticheze');
  const [wallet, setWallet] = useState<WalletView>();
  const [draft, setDraft] = useState<Draft>();
  const setTab = (x: Tab) => {
    setTabState(x);
    scrollTo(0, 0);
  };
  const refreshWallet = () => client.wallet().then(setWallet, () => setWallet(undefined));
  const signOut = () => {
    client.signOut();
    setWallet(undefined);
  };
  /** "Share on Ticheze": start a post about a place or event, with a suggested caption. */
  const share = (about: string, category: PostCategory, district: District) => {
    const text = suggestCaptions({ category, district, about, lang: getLang() })[0] ?? '';
    setDraft({ text, category, district, about, id: Date.now() });
    setTab('ticheze');
  };
  const [here, setHereState] = useState<Here>(savedHere);
  const [query, setQuery] = useState('');
  const [intent, setIntent] = useState<QueryIntent>();
  const [places, setPlaces] = useState<PlacesResult>();
  const [events, setEvents] = useState<DetectedEvent[]>();
  const [feed, setFeed] = useState<PostView[]>();
  const [focus, setFocus] = useState<string>();
  const [pay, setPay] = useState<PayItem>();
  const [locNote, setLocNote] = useState('');
  const [likes, setLikes] = useState(interests);
  const [notices, setNotices] = useState<Announcement[]>([]);

  const setHere = (h: Here) => {
    setHereState(h);
    try {
      localStorage.setItem(HERE_KEY, JSON.stringify(h));
    } catch {
      /* storage blocked */
    }
  };

  useEffect(() => {
    document.title = 'Ticheze Malawi';
    refreshWallet();
    // "Share on Ticheze" from Community Space: open the composer with the update, for the person to check and post.
    const shared = readTichezeShare(location.hash);
    if (shared) {
      const district = (DISTRICTS as readonly string[]).includes(shared.district) ? (shared.district as District) : 'Lilongwe';
      const category = (shared.category in CATEGORY_LABEL ? shared.category : 'happening') as PostCategory;
      setDraft({ text: shared.text, category, district, about: shared.about || undefined, id: Date.now() });
      history.replaceState(null, '', '#/malawi');
    }
    publicSocial.events().then(setEvents, () => setEvents([]));
    publicSocial.feed().then(setFeed, () => setFeed([]));
  }, []);

  // National announcements from community spaces, checked by the Ticheze Malawi desk.
  useEffect(() => {
    let live = true;
    loadAnnouncements(here.district).then((a) => live && setNotices(a), () => live && setNotices([]));
    return () => {
      live = false;
    };
  }, [here.district, wallet]);

  useEffect(() => {
    let live = true;
    setPlaces(undefined);
    loadPlaces(here.lat, here.lng).then((p) => live && setPlaces(p));
    return () => {
      live = false;
    };
  }, [here.lat, here.lng]);

  const buzz = useMemo(() => (places && feed ? tichezeBuzz(feed, places.places) : {}), [places, feed]);
  const rank = (i?: QueryIntent) => (places ? rankPlaces(places.places, { lat: here.lat, lng: here.lng, now: new Date(), intent: i, interests: likes, buzz }) : []);
  const byGroup = (g: PlaceGroup) => rank({ categories: PLACE_GROUPS[g], events: false, openNow: false, free: false, words: [], understood: [] }).filter((p) => p.km < 60);

  const ask = (text: string) => {
    setQuery(text);
    const i = parseQuery(text);
    setIntent(i);
    if (i.district && i.district !== here.district) setHere({ ...DISTRICT_CENTRES[i.district], district: i.district, how: 'district' });
    setTab('search');
  };

  const locate = () => {
    if (!navigator.geolocation) return setLocNote(t('This browser cannot share a location. Choose your district instead.'));
    setLocNote(t('Finding you…'));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        if (lat < MALAWI.minLat || lat > MALAWI.maxLat || lng < MALAWI.minLng || lng > MALAWI.maxLng) {
          setLocNote(t('You seem to be outside Malawi, so we kept {district}.', { district: t(here.district) }));
          return;
        }
        setHere({ lat, lng, district: nearestDistrict(lat, lng), how: 'gps' });
        setLocNote('');
      },
      () => setLocNote(t('Location was not shared. Choose your district instead.')),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };

  const open = (p: RankedPlace) => {
    setFocus(p.id);
    noteInterest(p.category);
    setLikes(interests());
  };

  // What the map shows: the places on screen.
  const shown: RankedPlace[] = useMemo(() => {
    if (!places) return [];
    if (tab === 'health') return byGroup('health').slice(0, 25);
    if (tab === 'education') return byGroup('education').slice(0, 25);
    if (tab === 'visit') return byGroup('visit').slice(0, 25);
    if (tab === 'search') return intent && (intent.categories.length || intent.words.length) ? rank(intent).slice(0, 25) : [];
    if (tab === 'discover') return [...byGroup('visit').slice(0, 4), ...byGroup('health').slice(0, 3), ...byGroup('education').slice(0, 3)];
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, tab, intent, here, likes, buzz]);

  const markers: MapMarker[] = [
    { id: 'me', lat: here.lat, lng: here.lng, kind: 'me', label: here.how === 'gps' ? t('You') : DISTRICT_CENTRES[here.district].town },
    ...shown.map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      kind: 'poi' as const,
      glyph: GLYPH[groupOf(p.category)],
      color: p.id === focus ? '#2dd4a7' : COLOR[groupOf(p.category)],
      label: p.id === focus ? p.name : undefined,
      title: p.name,
      onClick: () => open(p),
    })),
  ];

  const nearEvents = (events ?? []).filter((e) => e.district === here.district);
  const otherEvents = (events ?? []).filter((e) => e.district !== here.district);

  return (
    <div className="site">
      <header className="site-head">
        <a href="#/malawi" className="row site-brand" onClick={() => setTab('ticheze')}>
          <span className="tcz-logo" aria-hidden="true">t</span>
          <span className="stack" style={{ gap: 0 }}>
            <strong>Ticheze Malawi</strong>
            <span className="muted small">{t("What's happening around you")}</span>
          </span>
        </a>
        <div className="row site-tools">
          <LangSwitch compact />
          {wallet && (
            <span className="row small site-me">
              <a href={`${import.meta.env.BASE_URL}#/`} className="chip" title={t('Your MobiPeya wallet')}>{wallet.user.name} · {formatMoney(wallet.balances.find((b) => b.asset === 'MWK')?.balance ?? 0, 'MWK')}</a>
              <button className="link" onClick={signOut}>{t('Sign out')}</button>
            </span>
          )}
          <a className="chip" href={communityWeb()}>{t('Community Space')}</a>
          <a className="btn site-cta" href={`${import.meta.env.BASE_URL}#/`}>{t('Open MobiPeya')}</a>
        </div>
      </header>

      <nav className="site-nav" aria-label={t('Sections')}>
        {TABS.map((x) => (
          <button key={x.id} className={`chip ${tab === x.id ? 'on' : ''}`} aria-current={tab === x.id ? 'page' : undefined} onClick={() => setTab(x.id)}>{x.label()}</button>
        ))}
      </nav>

      <section className="site-hero">
        <form className="site-search" onSubmit={(e) => (e.preventDefault(), query.trim() && ask(query))} role="search">
          <Icon name="spark" />
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Ask in English or Chichewa: "hospital open now", "zochitika ku Blantyre"')} aria-label={t('Search')} />
          <button className="btn site-ask">{t('Ask')}</button>
        </form>
        <div className="seg">
          {[t('Hospital near me open now'), t('Places to visit this weekend'), t('Sukulu pafupi ndi ine'), t('Zochitika ku Lilongwe')].map((ex) => (
            <button key={ex} type="button" className="chip" onClick={() => ask(ex)}>{ex}</button>
          ))}
        </div>
        <div className="row site-where">
          <Icon name="pin" size={18} />
          <span className="small">{here.how === 'gps' ? t('Near you, in {district}', { district: t(here.district) }) : t('Near {town}, {district}', { town: DISTRICT_CENTRES[here.district].town, district: t(here.district) })}</span>
          <select className="input site-select" aria-label={t('Choose your district')} value={here.how === 'gps' ? '' : here.district} onChange={(e) => e.target.value && setHere({ ...DISTRICT_CENTRES[e.target.value as District], district: e.target.value as District, how: 'district' })}>
            {here.how === 'gps' && <option value="">{t('My location')}</option>}
            {DISTRICTS.map((d) => <option key={d} value={d}>{t(d)}</option>)}
          </select>
          <button type="button" className="link" onClick={locate}>{t('Use my location')}</button>
        </div>
        {locNote && <div className="muted small" role="status">{locNote}</div>}
      </section>

      {notices.some((a) => a.severity === 'critical') && (
        <section className="site-ann" aria-label={t('Urgent announcements')}>
          {notices.filter((a) => a.severity === 'critical').map((a) => <AnnouncementItem key={a.id} a={a} />)}
        </section>
      )}

      {tab === 'ticheze' && (
        <main className="site-social">
          <div className="site-col">
            {wallet ? (
              <Social wallet={wallet} onPaid={refreshWallet} draft={draft} />
            ) : (
              <>
                {draft && <div className="notice">{t('Sign in or create an account to post this. Your draft will be waiting.')}</div>}
                <SignIn embedded onDone={setWallet} />
                <FeedList posts={feed} district={here.district} />
              </>
            )}
          </div>
          <aside className="site-side stack" aria-label={t('Explore Malawi')}>
            {notices.filter((a) => a.severity !== 'critical').length > 0 && (
              <section className="stack" aria-label={t('Announcements')}>
                <h2>{t('Announcements')}</h2>
                {notices.filter((a) => a.severity !== 'critical').slice(0, 3).map((a) => <AnnouncementItem key={a.id} a={a} />)}
                <a className="link small" href={communityWeb()}>{t('From MobiPeya Community Space')} ›</a>
              </section>
            )}
            <section className="card stack" style={{ gap: 8 }} aria-label={t('MobiPeya Community Space')}>
              <div className="row">
                <img src={`${import.meta.env.BASE_URL}community-icon.svg`} width={36} height={36} alt="" style={{ borderRadius: 10 }} />
                <span className="stack" style={{ gap: 0 }}>
                  <strong>{t('MobiPeya Community Space')}</strong>
                  <span className="muted small">{t('Join the space for where you live: local updates, police contacts, and tracking for your children and things.')}</span>
                </span>
              </div>
              <div className="seg">
                <a className="btn" style={{ display: 'inline-flex', alignItems: 'center' }} href={communityWeb()}>{t('Open Community Space')}</a>
                <a className="link small" href={APKS.community} target="_blank" rel="noopener noreferrer">{t('Download the Android app')} ›</a>
              </div>
            </section>
            <div className="between"><h2>{t('Explore Malawi')}</h2><button className="link" onClick={() => setTab('discover')}>{t('See all')} ›</button></div>
            <span className="muted small">{here.how === 'gps' ? t('Near you, in {district}', { district: t(here.district) }) : t('Near {town}, {district}', { town: DISTRICT_CENTRES[here.district].town, district: t(here.district) })}</span>
            {[...nearEvents, ...otherEvents].slice(0, 3).map((e) => (
              <EventCard key={e.postId} e={e} near={e.district === here.district} onPay={setPay} onShare={() => share(e.title.slice(0, 60), e.category, e.district)} />
            ))}
            {!places && <span className="muted">{t('Looking around you…')}</span>}
            {places && [...byGroup('visit').slice(0, 2), ...byGroup('health').slice(0, 1), ...byGroup('education').slice(0, 1)].map((p) => (
              <PlaceCard key={p.id} p={p} focused={false} onOpen={() => open(p)} onPay={setPay} onShare={() => share(p.name, GROUP_TOPIC[groupOf(p.category)], p.district ?? here.district)} from={here} />
            ))}
            <div className="seg">
              <button className="chip" onClick={() => setTab('events')}>{t('Events')}</button>
              <button className="chip" onClick={() => setTab('visit')}>{t('Places to visit')}</button>
              <button className="chip" onClick={() => setTab('health')}>{t('Hospitals and clinics')}</button>
              <button className="chip" onClick={() => setTab('education')}>{t('Schools')}</button>
            </div>
          </aside>
        </main>
      )}

      {tab !== 'ticheze' && <main className="site-main">
        <div className="site-list">
          {tab === 'search' && intent && <Understood intent={intent} />}

          {(tab === 'discover' || tab === 'events' || (tab === 'search' && intent?.events)) && (
            <section className="stack">
              <div className="between"><h2>{tab === 'discover' ? t('Coming up near you') : t('Events found on Ticheze')}</h2>{events && <span className="muted small">{t('{n} found', { n: events.length })}</span>}</div>
              <p className="muted small" style={{ margin: 0 }}>{t('Found automatically in Ticheze posts: what, when, where and the price. Check with the organiser before you go.')}</p>
              {!events && <span className="muted">{t('Reading Ticheze posts…')}</span>}
              {events && !events.length && <span className="muted">{t('No upcoming events found yet.')}</span>}
              {(tab === 'discover' ? [...nearEvents, ...otherEvents].slice(0, 3) : tab === 'search' && intent?.district ? (events ?? []).filter((e) => e.district === intent.district) : events ?? []).map((e) => (
                <EventCard key={e.postId} e={e} near={e.district === here.district} onPay={setPay} onShare={() => share(e.title.slice(0, 60), e.category, e.district)} post={feed?.find((p) => p.id === e.postId)} />
              ))}
            </section>
          )}

          {tab !== 'events' && (tab !== 'search' || shown.length > 0 || !intent?.events) && (
            <section className="stack">
              <div className="between">
                <h2>{tab === 'discover' ? t('Picked for you') : tab === 'search' ? t('Places') : TABS.find((x) => x.id === tab)?.label()}</h2>
                {places && <span className="muted small">{places.source === 'osm' ? t('Live from OpenStreetMap') : t('Offline: well-known places only')}</span>}
              </div>
              {!places && <span className="muted">{t('Looking around you…')}</span>}
              {places && !shown.length && <span className="muted">{tab === 'search' ? t('Nothing matched. Try other words, or another district.') : t('Nothing found within 60 km. Try another district.')}</span>}
              {shown.map((p) => <PlaceCard key={p.id} p={p} focused={p.id === focus} onOpen={() => open(p)} onPay={setPay} onShare={() => share(p.name, GROUP_TOPIC[groupOf(p.category)], p.district ?? here.district)} from={here} />)}
              {tab === 'discover' && Object.keys(likes).length > 0 && (
                <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => (forgetInterests(), setLikes({}))}>{t('Forget what I like (kept on this device only)')}</button>
              )}
            </section>
          )}

        </div>

        <aside className="site-map">
          <MapView center={here} zoom={12} markers={markers} fitKey={`${tab}:${here.lat}:${here.lng}:${shown.length}:${intent?.understood.join()}`} height="100%" label={t('Map of the places in the list')} />
        </aside>
      </main>}

      <footer className="site-foot muted small">
        <p>{t('Places come from OpenStreetMap contributors. Well-known places from our own list have rough positions. Businesses marked "(sample)", their prices and all posts are sample data.')}</p>
        <p>{t('Ticheze finds events, understands your search and ranks places on your device. Nothing you search for leaves your browser, except the area sent to OpenStreetMap.')}</p>
        <p><a href={`${import.meta.env.BASE_URL}#/ticheze`}>{t('Post on Ticheze in the MobiPeya app')} ›</a> · <a href={APK}>{t('Get the Android app')}</a></p>
      </footer>

      {pay && <PayDialog item={pay} onClose={() => setPay(undefined)} />}
    </div>
  );
}

function Understood({ intent }: { intent: QueryIntent }) {
  if (!intent.understood.length && !intent.words.length) return <div className="notice">{t("We didn't understand that. Try words like hospital, school, visit, event, chipatala, sukulu or zochitika.")}</div>;
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
      <span className="muted small">{t('Looking for:')}</span>
      {intent.understood.map((u) => <span key={u} className="pill">{t(u)}</span>)}
      {intent.words.map((w) => <span key={w} className="chip">“{w}”</span>)}
    </div>
  );
}

function reasonText(r: Reason): string {
  switch (r.kind) {
    case 'distance':
      return r.km < 1 ? t('{m} m away', { m: Math.round(r.km * 100) * 10 }) : t('{km} km away', { km: r.km < 10 ? r.km.toFixed(1) : Math.round(r.km) });
    case 'match':
      return t('Matches "{what}"', { what: t(r.what) });
    case 'open':
      return t('Open now');
    case 'name':
      return t('Name matches your search');
    case 'interest':
      return t('You often open {kind}', { kind: t(CATEGORY_NAME[r.category]).toLowerCase() });
    case 'buzz':
      return r.posts === 1 ? t('Mentioned on Ticheze') : t('Mentioned in {n} Ticheze posts', { n: r.posts });
    case 'pay':
      return t('Pay with MobiPeya here');
  }
}

function directions(from: { lat: number; lng: number }, to: { lat: number; lng: number }) {
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${from.lat.toFixed(5)}%2C${from.lng.toFixed(5)}%3B${to.lat.toFixed(5)}%2C${to.lng.toFixed(5)}`;
}

function PlaceCard({ p, focused, onOpen, onPay, onShare, from }: { p: RankedPlace; focused: boolean; onOpen: () => void; onPay: (i: PayItem) => void; onShare: () => void; from: { lat: number; lng: number } }) {
  const g = groupOf(p.category);
  return (
    <article className={`card site-card ${focused ? 'focus' : ''}`} onClick={onOpen}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span className="site-glyph" style={{ background: COLOR[g] }} aria-hidden="true">{GLYPH[g]}</span>
        <div className="stack" style={{ gap: 4, flex: 1, minWidth: 0 }}>
          <div className="between" style={{ alignItems: 'flex-start' }}>
            <strong>{p.name}</strong>
            {p.open !== undefined && <span className={`small ${p.open ? 'up' : 'down'}`}>{p.open ? t('Open now') : t('Closed now')}</span>}
          </div>
          <span className="muted small">
            {t(CATEGORY_NAME[p.category])}
            {p.district ? ` · ${t(p.district)}` : ''}
            {p.source === 'osm' ? ' · OpenStreetMap' : p.source === 'landmark' ? ` · ${t('Well-known place, rough position')}` : ` · ${t('On MobiPeya')}`}
          </span>
          {(p.note || p.address) && <span className="small soft">{[p.note, p.address].filter(Boolean).join(' · ')}</span>}
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {p.why.map((r, i) => <span key={i} className={i === 0 ? 'chip' : 'pill'}>{reasonText(r)}</span>)}
          </div>
          {p.offers?.map((o) => <OfferRow key={o.id} o={o} onPay={onPay} />)}
          <div className="row small" style={{ flexWrap: 'wrap', gap: 14 }}>
            <a href={directions(from, p)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{t('Directions')} ›</a>
            <button className="link" style={{ padding: 0 }} onClick={(e) => (e.stopPropagation(), onShare())}>{t('Share on Ticheze')}</button>
            {p.phone && <a href={`tel:${p.phone.replace(/[^+\d]/g, '')}`} onClick={(e) => e.stopPropagation()}>{p.phone}</a>}
            {p.website && /^https?:\/\//.test(p.website) && <a href={p.website} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{t('Website')} ›</a>}
            {p.hours && <span className="muted">{p.hours}</span>}
          </div>
        </div>
      </div>
    </article>
  );
}

function OfferRow({ o, onPay }: { o: Offer; onPay: (i: PayItem) => void }) {
  return (
    <div className="between price-row">
      <span className="small">{t(o.title)}</span>
      <button className="btn site-pay" onClick={(e) => (e.stopPropagation(), onPay({ title: o.title, amount: o.amount, to: { id: o.merchantId, name: o.merchantName, city: o.city, mcc: o.mcc } }))}>
        {t('Pay {amount} with MobiPeya', { amount: formatMoney(o.amount, 'MWK') })}
      </button>
    </div>
  );
}

function when(e: DetectedEvent) {
  const d = new Date(e.start);
  const day = d.toLocaleDateString('en-GB', { weekday: 'short' });
  return { day: t(day), date: d.getDate(), month: t(d.toLocaleDateString('en-GB', { month: 'short' })) };
}

function EventCard({ e, near, onPay, onShare, post }: { e: DetectedEvent; near: boolean; onPay: (i: PayItem) => void; onShare: () => void; post?: PostView }) {
  const [show, setShow] = useState(false);
  const w = when(e);
  return (
    <article className="card site-card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="site-date" aria-hidden="true"><span className="small">{w.day}</span><strong>{w.date}</strong><span className="small">{w.month}</span></div>
        <div className="stack" style={{ gap: 6, flex: 1, minWidth: 0 }}>
          <strong>{e.title}</strong>
          <span className="muted small">{t(e.district)}{near ? ` · ${t('Your district')}` : ''} · {t('by {name}', { name: e.author.name })}</span>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {e.clues.map((c) => <span key={c} className="chip">{t(c)}</span>)}
          </div>
          <span className="small soft">{t('AI found this event in a Ticheze post ({pct}% sure)', { pct: Math.round(e.confidence * 100) })}</span>
          {e.price && e.payTo ? (
            <div className="between price-row">
              <span className="small">{t('Ticket')}</span>
              <button className="btn site-pay" onClick={() => onPay({ title: t('Ticket: {event}', { event: e.title.slice(0, 40) }), amount: e.price!, to: e.payTo! })}>{t('Pay {amount} with MobiPeya', { amount: formatMoney(e.price, 'MWK') })}</button>
            </div>
          ) : e.price ? (
            <span className="small muted">{t('Price {amount}. This organiser does not take MobiPeya yet: pay at the gate.', { amount: formatMoney(e.price, 'MWK') })}</span>
          ) : null}
          <div className="row small" style={{ gap: 14 }}>
            {post && <button className="link" style={{ padding: 0 }} onClick={() => setShow(!show)}>{show ? t('Hide the post') : t('See the post')}</button>}
            <button className="link" style={{ padding: 0 }} onClick={onShare}>{t('Share on Ticheze')}</button>
          </div>
          {post && show && <PostBody p={post} />}
        </div>
      </div>
    </article>
  );
}

function PostBody({ p }: { p: PostView }) {
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.text}</p>
      {p.photos[0] && <div className="site-photo"><Photo src={p.photos[0]} label={t('Photo from the post')} /></div>}
    </div>
  );
}

function FeedList({ posts, district }: { posts?: PostView[]; district: District }) {
  const [mine, setMine] = useState(false);
  const list = (posts ?? []).filter((p) => !mine || p.district === district);
  return (
    <section className="stack">
      <div className="between">
        <h2>{t('Ticheze feed')}</h2>
        <div className="seg">
          <button className={`chip ${!mine ? 'on' : ''}`} onClick={() => setMine(false)}>{t('All Malawi')}</button>
          <button className={`chip ${mine ? 'on' : ''}`} onClick={() => setMine(true)}>{t(district)}</button>
        </div>
      </div>
      <p className="muted small" style={{ margin: 0 }}>{t('Reading is open to everyone. To post, like, comment and earn bonus points, sign in above with a Malawian number.')}</p>
      {!posts && <span className="muted">{t('Loading…')}</span>}
      {list.map((p) => (
        <article key={p.id} className="card stack site-card" style={{ gap: 8 }}>
          <div className="row">
            <span className="avatar" style={{ background: `hsl(${p.author.hue} 45% 22%)`, color: `hsl(${p.author.hue} 70% 72%)` }}>{p.author.name.replace(/\(.*\)/, '').split(' ').filter(Boolean).map((x) => x[0]).join('').slice(0, 2).toUpperCase()}</span>
            <div className="stack" style={{ gap: 0 }}>
              <strong className="small">{p.author.name} <span className="mw-badge">.mw</span></strong>
              <span className="muted small">@{p.author.handle} · {p.place ? `${p.place}, ` : ''}{t(p.district)} · {t(CATEGORY_LABEL[p.category])}</span>
            </div>
          </div>
          <PostBody p={p} />
          <span className="muted small">♥ {p.likeCount} · 💬 {p.commentCount}</span>
        </article>
      ))}
    </section>
  );
}

function PayDialog({ item, onClose }: { item: PayItem; onClose: () => void }) {
  const payload = useMemo(() => paymentRequest(item.to, item.amount, item.title), [item]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="sheet site-sheet" role="dialog" aria-modal="true" aria-label={t('Pay with MobiPeya')} onClick={onClose}>
      <div className="sheet-body stack" style={{ gap: 14 }} onClick={(e) => e.stopPropagation()}>
        <div className="between"><h2>{t('Pay with MobiPeya')}</h2><button className="link" onClick={onClose}>{t('Close')}</button></div>
        <div className="card stack" style={{ gap: 4 }}>
          <span className="muted small">{t(item.title)}</span>
          <strong>{item.to.name}, {item.to.city}</strong>
          <span className="balance">{formatMoney(item.amount, 'MWK')}</span>
        </div>
        <a className="btn" href={payHref(payload)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{t('Open MobiPeya to pay')}</a>
        <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>{t('Or scan this code with the MobiPeya app on your phone (Scan, then point at the screen).')}</p>
        <QrImage value={payload} label={t('MobiPeya payment code for {name}', { name: item.to.name })} size={180} />
        <p className="muted small" style={{ margin: 0 }}>{t('MobiPeya shows every fee before you confirm with your PIN. The merchant and amount are fixed by this code.')}{client.mode === 'demo' ? ` ${t('Demo: sample money only.')}` : ''}</p>
        <a className="small" href={APK} style={{ textAlign: 'center' }}>{t('No MobiPeya yet? Get the Android app')} ›</a>
      </div>
    </div>
  );
}

