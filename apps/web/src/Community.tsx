import { useEffect, useMemo, useState } from 'react';
import {
  ASSET_TYPE_LABEL,
  ASSET_TYPES,
  COMMUNITY_KIND_LABEL,
  COMMUNITY_KINDS,
  COMMUNITY_RULES,
  DISTRICTS,
  NATIONAL_CATEGORIES,
  PLATED_TYPES,
  UPDATE_CATEGORIES,
  UPDATE_CATEGORY_LABEL,
  formatMoney,
  insideCommunity,
  type Announcement,
  type AssetType,
  type Compliance,
  type VehicleClass,
  type CommunityHome,
  type CommunityKind,
  type CommunityUpdate,
  type CommunityView,
  type Contact,
  type DetectedEvent,
  type DiscoverPlace,
  type LatLng,
  type PostView,
  type Severity,
  type TrackerLive,
  type UpdateCategory,
  type WalletView,
} from '@peya/core';
import { DEFAULT_LOCATION, newKey } from './api';
import { announcements, community } from './communityApi';
import { loadPlaces } from './discoverApi';
import { motoring } from './motoringApi';
import { APK, communityWeb, IS_NATIVE, mobipeyaWeb, openApp, tichezeWeb } from './links';
import { MapView, type MapMarker } from './map';
import { publicSocial } from './socialApi';
import { Icon, useLoad, type IconName } from './ui';
import { t } from './i18n';

type View =
  | { v: 'home' }
  | { v: 'space'; id: string }
  | { v: 'join'; id: string }
  | { v: 'register' }
  | { v: 'trackers' }
  | { v: 'tracker'; id: string }
  | { v: 'addChild' }
  | { v: 'addAsset' };

// t() looks these up in ./i18n/ny/community.json.
const SAMPLE_NOTE = 'Sample data. Communities, people, updates, police offices and their numbers here are made up for the demo. The national emergency numbers are real.';

const CATEGORY_ICON: Record<UpdateCategory, IconName> = {
  general: 'chat', security: 'shield', health: 'heart', education: 'people', event: 'spark', market: 'bag', fuel: 'car', outbreak: 'heart', utilities: 'home', lost_found: 'flag',
};

/** Community spaces: local updates, services, police contacts, events and market, and child and asset tracking. */
export function Community({ wallet, onPaid, onBack, onMotoring, standalone }: { wallet: WalletView; onPaid: () => void; onBack: () => void; onMotoring?: () => void; standalone?: boolean }) {
  const [view, setView] = useState<View>({ v: 'home' });
  const [tick, setTick] = useState(0);
  const home = useLoad(() => community.home(), [tick]);
  const go = (v: View) => {
    setView(v);
    scrollTo(0, 0);
  };
  const refresh = () => setTick((n) => n + 1);
  const back = () => go(view.v === 'tracker' || view.v === 'addChild' || view.v === 'addAsset' ? { v: 'trackers' } : view.v === 'join' ? { v: 'home' } : { v: 'home' });
  const h = home.data;
  if (home.error) return <div className="screen"><button className="back" onClick={onBack}>‹ {t('Back')}</button><p className="error">{t(home.error)}</p></div>;
  if (!h) return <div className="screen"><span className="muted">{t('Loading…')}</span></div>;
  const find = (id: string) => h.communities.find((c) => c.id === id);

  return (
    <div className="screen">
      {!(standalone && view.v === 'home') && <button className="back" onClick={view.v === 'home' ? onBack : back}>‹ {t('Back')}</button>}
      {view.v === 'home' && <Home h={h} go={go} />}
      {view.v === 'space' && find(view.id) && <Space c={find(view.id)!} h={h} me={wallet.user.id} onChange={refresh} go={go} />}
      {view.v === 'join' && find(view.id) && <Join c={find(view.id)!} onDone={() => { refresh(); go({ v: 'space', id: view.id }); }} />}
      {view.v === 'register' && <Register onDone={(c) => { refresh(); go({ v: 'space', id: c.id }); }} />}
      {view.v === 'trackers' && <Trackers go={go} />}
      {view.v === 'tracker' && <TrackerDetail id={view.id} onGone={() => go({ v: 'trackers' })} onMotoring={onMotoring} />}
      {view.v === 'addChild' && <AddChild h={h} onDone={(tr) => go({ v: 'tracker', id: tr.id })} />}
      {view.v === 'addAsset' && <AddAsset h={h} wallet={wallet} onDone={(tr) => { onPaid(); go({ v: 'tracker', id: tr.id }); }} />}
    </div>
  );
}

// ---------- home ----------

function Home({ h, go }: { h: CommunityHome; go: (v: View) => void }) {
  const [district, setDistrict] = useState('');
  const others = h.communities.filter((c) => !h.mine.some((m) => m.id === c.id) && (!district || c.district === district));
  return (
    <>
      <div className="stack" style={{ gap: 4 }}>
        <h1>{t('My community')}</h1>
        <span className="muted small">{t('Updates from where you live, local services, police contacts, and tracking for your children and things.')}</span>
      </div>
      <div className="notice">{t(SAMPLE_NOTE)}</div>

      {h.announcements.length > 0 && (
        <section className="stack">
          <h2>{t('Announcements')}</h2>
          {h.announcements.map((a) => <AnnouncementItem key={a.id} a={a} />)}
        </section>
      )}

      <section className="stack">
        <div className="between"><h2>{t('Your communities')}</h2><button className="link" onClick={() => go({ v: 'register' })}>+ {t('Register a community')}</button></div>
        {h.mine.length === 0 && <span className="muted small">{t('You have not joined a community yet. Find yours below.')}</span>}
        {h.mine.map((c) => <CommunityRow key={c.id} c={c} onOpen={() => go({ v: 'space', id: c.id })} />)}
      </section>

      <button className="card between" style={{ textAlign: 'left', width: '100%' }} onClick={() => go({ v: 'trackers' })}>
        <span className="row">
          <span className="avatar" style={{ background: 'var(--accent-dim)' }}><Icon name="pin" size={18} color="var(--accent)" /></span>
          <span className="stack" style={{ gap: 0 }}>
            <strong>{t('Children and assets')}</strong>
            <span className="muted small">{t('Track with consent. Only you see where they are.')}</span>
          </span>
        </span>
        <span className="up">›</span>
      </button>

      <Emergency h={h} />

      <section className="stack">
        <div className="between">
          <h2>{t('Find your community')}</h2>
          <select className="input" style={{ width: 150, height: 36, fontSize: 13 }} value={district} onChange={(e) => setDistrict(e.target.value)} aria-label={t('District')}>
            <option value="">{t('All districts')}</option>
            {DISTRICTS.map((d) => <option key={d} value={d}>{t(d)}</option>)}
          </select>
        </div>
        {others.length === 0 && <span className="muted small">{t('No registered community here yet. Register yours.')}</span>}
        {others.map((c) => <CommunityRow key={c.id} c={c} onOpen={() => go({ v: 'join', id: c.id })} />)}
      </section>
    </>
  );
}

function CommunityRow({ c, onOpen }: { c: CommunityView; onOpen: () => void }) {
  const status = c.status === 'pending' ? t('Waiting for its check') : c.my?.status === 'pending' ? t('Waiting for approval') : c.my ? t(c.my.role === 'member' ? 'Member' : c.my.role === 'leader' ? 'Leader' : 'Moderator') : t('Join');
  return (
    <button className="list-item" style={{ border: 0, textAlign: 'left', width: '100%', color: 'inherit' }} onClick={onOpen}>
      <div className="avatar"><Icon name="people" size={18} /></div>
      <div className="stack" style={{ gap: 0, flex: 1 }}>
        <strong>{c.name}</strong>
        <span className="muted small">{t(COMMUNITY_KIND_LABEL[c.kind])} · {t(c.district)} · {t('{n} members', { n: c.members })}</span>
      </div>
      <span className={`pill ${c.status === 'pending' || c.my?.status === 'pending' ? 'warn' : ''}`}>{status}</span>
    </button>
  );
}

export function AnnouncementItem({ a, compact }: { a: Announcement; compact?: boolean }) {
  return (
    <article className={`card stack ann ann-${a.severity}`} style={{ gap: 6 }}>
      <div className="between">
        <span className="row small" style={{ gap: 6 }}><Icon name="bell" size={16} color={a.severity === 'critical' ? 'var(--red)' : 'var(--amber)'} /><b>{t(UPDATE_CATEGORY_LABEL[a.category])}</b></span>
        <span className="muted small">{a.districts.length ? a.districts.map((d) => t(d)).join(', ') : t('Whole country')}</span>
      </div>
      <strong>{a.title}</strong>
      {!compact && <span className="small" style={{ lineHeight: 1.45 }}>{a.text}</span>}
      <span className="muted small">{t('From {source}', { source: a.source })}{a.confirmedWith ? ` · ${t('Confirmed with {office}', { office: a.confirmedWith })}` : ''} · {ago(a.publishedAt)}{a.sample ? ` · ${t('Sample')}` : ''}</span>
    </article>
  );
}

function Emergency({ h }: { h: Pick<CommunityHome, 'emergency'> }) {
  return (
    <section className="card stack" aria-label={t('Emergency numbers')}>
      <div className="row"><Icon name="phone" size={18} color="var(--red)" /><h2>{t('Emergency numbers')}</h2></div>
      <div className="stack" style={{ gap: 6 }}>
        {h.emergency.map((e) => (
          <a key={e.phone} className="between" href={`tel:${e.phone}`}>
            <span className="stack" style={{ gap: 0 }}><span style={{ color: 'var(--ink)' }}>{t(e.name)}</span>{e.note && <span className="muted small">{t(e.note)}</span>}</span>
            <strong className="num">{e.phone}</strong>
          </a>
        ))}
      </div>
      <span className="muted small">{t('Lines can be busy. If nobody answers, go to the nearest police station or hospital.')}</span>
    </section>
  );
}

// ---------- one community ----------

type SpaceTab = 'updates' | 'services' | 'events' | 'police';

function Space({ c, h, me, onChange, go }: { c: CommunityView; h: CommunityHome; me: string; onChange: () => void; go: (v: View) => void }) {
  const [tab, setTab] = useState<SpaceTab>('updates');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      onChange();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <div className="stack" style={{ gap: 4 }}>
      <h1>{c.name}</h1>
      <span className="muted small">{t(COMMUNITY_KIND_LABEL[c.kind])} · {c.area} · {t(c.district)} · {t('{n} members', { n: c.members })}</span>
    </div>
  );

  if (c.status === 'pending') {
    return (
      <>
        {header}
        <div className="notice">
          <b>{t('Waiting for its check.')}</b> {t('The district council and the Ticheze Malawi desk check that {leader} backs this community and that the area is right. Then people can join.', { leader: c.leaderName })}
        </div>
        <AreaMap c={c} />
        {err && <p className="error">{t(err)}</p>}
        <button className="btn ghost" disabled={busy} onClick={() => run(() => community.simulateApproval(c.id))}>{t('Simulate the check (demo)')}</button>
      </>
    );
  }
  if (!c.my) return <>{header}<button className="btn" onClick={() => go({ v: 'join', id: c.id })}>{t('Join')}</button></>;
  if (c.my.status === 'pending') {
    return (
      <>
        {header}
        <div className="notice"><b>{t('Waiting for approval.')}</b> {t('Your home is outside the marked area, so a leader or moderator approves you first.')}</div>
        {err && <p className="error">{t(err)}</p>}
        <button className="btn ghost" disabled={busy} onClick={() => run(() => community.simulateMemberApproval(c.id))}>{t('Simulate leader approval (demo)')}</button>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="seg" role="tablist">
        {([['updates', t('Updates')], ['services', t('Services')], ['events', t('Events and market')], ['police', t('Police')]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`chip ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'updates' && <Updates c={c} me={me} />}
      {tab === 'services' && <Services c={c} h={h} />}
      {tab === 'events' && <EventsMarket c={c} />}
      {tab === 'police' && <Police c={c} h={h} />}
    </>
  );
}

function AreaMap({ c, home, onPick }: { c: CommunityView; home?: LatLng; onPick?: (p: LatLng) => void }) {
  const markers: MapMarker[] = home ? [{ id: 'home', kind: 'home', lat: home.lat, lng: home.lng, title: t('Home') }] : [];
  return (
    <MapView
      center={c.center}
      zoom={13}
      height={220}
      circles={[{ id: 'area', lat: c.center.lat, lng: c.center.lng, radiusM: c.radiusKm * 1000, color: '#2dd4a7' }]}
      markers={markers}
      fitKey={c.id}
      onClick={onPick}
      label={t('Map of {name}', { name: c.name })}
    />
  );
}

// ---------- updates ----------

function Updates({ c, me }: { c: CommunityView; me: string }) {
  const [cat, setCat] = useState<UpdateCategory | ''>('');
  const [tick, setTick] = useState(0);
  const [writing, setWriting] = useState(false);
  const feed = useLoad(() => community.updates(c.id, cat || undefined), [c.id, cat, tick]);
  const mod = c.my?.role !== 'member';
  return (
    <section className="stack">
      {!writing && <button className="btn" onClick={() => setWriting(true)}><span className="row" style={{ justifyContent: 'center' }}><Icon name="plus" size={18} />{t('Post an update')}</span></button>}
      {writing && <NewUpdateForm c={c} onDone={() => { setWriting(false); setTick((n) => n + 1); }} onCancel={() => setWriting(false)} />}
      <div className="hscroll" style={{ gap: 6 }}>
        <button className={`chip ${cat === '' ? 'on' : ''}`} onClick={() => setCat('')}>{t('All')}</button>
        {UPDATE_CATEGORIES.map((x) => <button key={x} className={`chip ${cat === x ? 'on' : ''}`} style={{ flex: 'none' }} onClick={() => setCat(x)}>{t(UPDATE_CATEGORY_LABEL[x])}</button>)}
      </div>
      {feed.error && <p className="error">{t(feed.error)}</p>}
      {feed.data?.length === 0 && <span className="muted small">{t('No updates on this topic yet.')}</span>}
      {feed.data?.map((u) => <UpdateCard key={u.id} u={u} me={me} mod={mod} district={c.district} onChange={() => setTick((n) => n + 1)} />)}
    </section>
  );
}

const NATIONAL_STEP: Record<CommunityUpdate['national'], string> = {
  none: '',
  proposed: 'Put forward for the whole country. Waiting for the community to check it.',
  community_checked: 'Checked by the community. Waiting for the Ticheze Malawi desk.',
  approved: 'Now a national announcement in MobiPeya and on Ticheze Malawi.',
  declined: 'The desk kept this local.',
};

/** Which Ticheze topic a community update goes under when its author shares it on Ticheze Malawi. */
const TICHEZE_TOPIC: Record<UpdateCategory, string> = {
  general: 'happening', security: 'news', health: 'health', education: 'education', event: 'happening',
  market: 'prices', fuel: 'news', outbreak: 'health', utilities: 'news', lost_found: 'happening',
};

function UpdateCard({ u, me, mod, district, onChange }: { u: CommunityUpdate; me: string; mod: boolean; district: string; onChange: () => void }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      onChange();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const canGoNational = NATIONAL_CATEGORIES.includes(u.category);
  return (
    <article className={`card stack ann-${u.severity}`} style={{ gap: 8 }}>
      <div className="between">
        <span className="row small" style={{ gap: 6 }}>
          <Icon name={CATEGORY_ICON[u.category]} size={16} color="var(--accent)" />
          <b>{t(UPDATE_CATEGORY_LABEL[u.category])}</b>
          {u.severity !== 'info' && <span className={`pill ${u.severity === 'critical' ? 'warn' : ''}`}>{t(u.severity === 'critical' ? 'Critical' : 'Important')}</span>}
        </span>
        <span className="muted small">{ago(u.createdAt)}</span>
      </div>
      <strong>{u.title}</strong>
      <span className="small" style={{ lineHeight: 1.45 }}>{u.text}</span>
      <span className="muted small">{u.place ? `${u.place} · ` : ''}{u.authorName}{u.confirmations.length ? ` · ${t('{n} confirmed', { n: u.confirmations.length })}` : ''}</span>
      {u.national !== 'none' && (
        <div className="small row" style={{ gap: 6, color: u.national === 'approved' ? 'var(--accent)' : 'var(--amber)' }}>
          <Icon name="bell" size={14} />{t(NATIONAL_STEP[u.national])}{u.national === 'declined' && u.reviewNote ? ` (${u.reviewNote})` : ''}
        </div>
      )}
      {err && <p className="error">{t(err)}</p>}
      <div className="seg">
        {u.authorId !== me && (u.confirmations.includes(me)
          ? <span className="chip on"><Icon name="check" size={14} />{t('You confirmed this')}</span>
          : <button className="chip" disabled={busy} onClick={() => act(() => community.confirm(u.id))}><Icon name="check" size={14} />{t('I can confirm this')}</button>)}
        {canGoNational && u.national === 'none' && <button className="chip" disabled={busy} onClick={() => act(() => community.propose(u.id))}>{t('Put forward for the whole country')}</button>}
        {mod && u.national === 'proposed' && <button className="chip" disabled={busy} onClick={() => act(() => community.check(u.id))}>{t('Mark as checked')}</button>}
        {(u.national === 'proposed' || u.national === 'community_checked') && <button className="chip" disabled={busy} onClick={() => act(() => community.simulateReview(u.id))}>{t('Simulate the next review (demo)')}</button>}
        {/* Only the author can share their own update publicly; tracker alerts stay inside the community. */}
        {u.authorId === me && !u.trackerId && (
          <a className="chip" href={tichezeWeb({ about: u.place || u.title, category: TICHEZE_TOPIC[u.category], district, text: `${u.title}. ${u.text}` })} target={IS_NATIVE ? '_blank' : undefined} rel="noopener noreferrer">{t('Share on Ticheze')}</a>
        )}
      </div>
    </article>
  );
}

function NewUpdateForm({ c, onDone, onCancel }: { c: CommunityView; onDone: () => void; onCancel: () => void }) {
  const [category, setCategory] = useState<UpdateCategory>('general');
  const [severity, setSeverity] = useState<Severity>('info');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [place, setPlace] = useState('');
  const [national, setNational] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const can = NATIONAL_CATEGORIES.includes(category);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await community.post(c.id, { category, severity, title, text, place: place || undefined, national: can && national });
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card stack" onSubmit={submit}>
      <label className="stack small" style={{ gap: 4 }}>{t('Topic')}
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value as UpdateCategory)}>
          {UPDATE_CATEGORIES.map((x) => <option key={x} value={x}>{t(UPDATE_CATEGORY_LABEL[x])}</option>)}
        </select>
      </label>
      <div className="seg" role="radiogroup" aria-label={t('How urgent')}>
        {(['info', 'important', 'critical'] as const).map((s) => (
          <button type="button" key={s} role="radio" aria-checked={severity === s} className={`chip ${severity === s ? 'on' : ''}`} onClick={() => setSeverity(s)}>{t(s === 'info' ? 'For information' : s === 'important' ? 'Important' : 'Critical')}</button>
        ))}
      </div>
      <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Short title')} aria-label={t('Short title')} maxLength={80} />
      <textarea className="input" style={{ height: 96, paddingTop: 10 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('What is happening? Say where and when.')} aria-label={t('What is happening?')} maxLength={1000} />
      <input className="input" value={place} onChange={(e) => setPlace(e.target.value)} placeholder={t('Place (optional)')} aria-label={t('Place (optional)')} maxLength={60} />
      {can && (
        <label className="row small" style={{ alignItems: 'flex-start' }}>
          <input type="checkbox" checked={national} onChange={(e) => setNational(e.target.checked)} />
          <span>{t('This matters to the whole country. After the community and the Ticheze Malawi desk check it, it becomes an announcement in MobiPeya and on the Ticheze Malawi website.')}</span>
        </label>
      )}
      {err && <p className="error">{t(err)}</p>}
      <button className="btn" disabled={busy}>{t('Post update')}</button>
      <button type="button" className="link" onClick={onCancel}>{t('Cancel')}</button>
    </form>
  );
}

// ---------- services ----------

function Services({ c, h }: { c: CommunityView; h: CommunityHome }) {
  const [places, setPlaces] = useState<DiscoverPlace[] | undefined>();
  const [source, setSource] = useState<'osm' | 'offline'>('osm');
  useEffect(() => {
    let live = true;
    loadPlaces(c.center.lat, c.center.lng).then((r) => live && (setPlaces(r.places), setSource(r.source)), () => live && setPlaces([]));
    return () => {
      live = false;
    };
  }, [c.id]);
  const near = (cats: string[]) =>
    (places ?? [])
      .filter((p) => cats.includes(p.category))
      .map((p) => ({ p, km: km(c.center, p) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 5);
  const group = (title: string, cats: string[]) => (
    <section className="stack">
      <h2>{title}</h2>
      {!places && <span className="muted small">{t('Looking around you…')}</span>}
      {places && near(cats).length === 0 && <span className="muted small">{t('Nothing found nearby.')}</span>}
      {near(cats).map(({ p, km: d }) => (
        <div key={p.id} className="list-item">
          <div className="stack" style={{ gap: 0, flex: 1 }}>
            <strong style={{ fontSize: 14 }}>{p.name}</strong>
            <span className="muted small">{t('{km} km away', { km: d.toFixed(1) })}{p.hours ? ` · ${p.hours}` : ''}</span>
          </div>
          {p.phone ? <a className="chip" href={`tel:${p.phone}`}><Icon name="phone" size={14} />{t('Call')}</a> : <a className="chip" href={`https://www.openstreetmap.org/directions?route=${c.center.lat}%2C${c.center.lng}%3B${p.lat}%2C${p.lng}`} target="_blank" rel="noopener noreferrer">{t('Directions')}</a>}
        </div>
      ))}
    </section>
  );
  return (
    <>
      {group(t('Hospitals, clinics and pharmacies'), ['hospital', 'clinic', 'pharmacy'])}
      {group(t('Schools and colleges'), ['school', 'college'])}
      <span className="muted small">{source === 'osm' ? t('From OpenStreetMap, around the centre of your community.') : t('Offline list of well-known places. Connect to see more.')}</span>
      <Emergency h={h} />
      <a className="btn quiet" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }} href={tichezeWeb()}>{t('Explore more on Ticheze Malawi')} ›</a>
    </>
  );
}

// ---------- events and market ----------

function EventsMarket({ c }: { c: CommunityView }) {
  const [scope, setScope] = useState<'district' | 'country'>('district');
  const events = useLoad(() => publicSocial.events(), []);
  const feed = useLoad(() => publicSocial.feed(), []);
  const local = useLoad(() => community.updates(c.id), [c.id]);
  const inScope = (d: string) => scope === 'country' || d === c.district;
  const ev: DetectedEvent[] = (events.data ?? []).filter((e) => inScope(e.district)).slice(0, 8);
  const market: PostView[] = (feed.data ?? []).filter((p) => (p.category === 'business' || p.category === 'prices') && inScope(p.district)).slice(0, 8);
  const ours = (local.data ?? []).filter((u) => u.category === 'event' || u.category === 'market').slice(0, 5);
  return (
    <>
      <div className="seg">
        <button className={`chip ${scope === 'district' ? 'on' : ''}`} onClick={() => setScope('district')}>{t('{district} district', { district: t(c.district) })}</button>
        <button className={`chip ${scope === 'country' ? 'on' : ''}`} onClick={() => setScope('country')}>{t('Whole country')}</button>
      </div>
      {ours.length > 0 && (
        <section className="stack">
          <h2>{t('In your community')}</h2>
          {ours.map((u) => (
            <div key={u.id} className="list-item">
              <div className="avatar"><Icon name={CATEGORY_ICON[u.category]} size={16} /></div>
              <div className="stack" style={{ gap: 0, flex: 1 }}><strong style={{ fontSize: 14 }}>{u.title}</strong><span className="muted small">{u.place ?? ''} {ago(u.createdAt)}</span></div>
            </div>
          ))}
        </section>
      )}
      <section className="stack">
        <h2>{t('Events')}</h2>
        {!events.data && <span className="muted small">{t('Loading…')}</span>}
        {events.data && ev.length === 0 && <span className="muted small">{t('No events found. Try the whole country.')}</span>}
        {ev.map((e) => (
          <div key={e.postId} className="list-item">
            <div className="avatar"><Icon name="spark" size={16} /></div>
            <div className="stack" style={{ gap: 0, flex: 1 }}>
              <strong style={{ fontSize: 14 }}>{e.title}</strong>
              <span className="muted small">{new Date(e.start).toLocaleString([], e.hasTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' })} · {e.venue ?? t(e.district)}</span>
            </div>
            {(e.free || e.price !== undefined) && <span className="pill">{e.free ? t('Free') : formatMoney(e.price!, 'MWK')}</span>}
          </div>
        ))}
      </section>
      <section className="stack">
        <h2>{t('Market')}</h2>
        {feed.data && market.length === 0 && <span className="muted small">{t('Nothing for sale found. Try the whole country.')}</span>}
        {market.map((p) => (
          <div key={p.id} className="list-item">
            <div className="avatar"><Icon name="bag" size={16} /></div>
            <div className="stack" style={{ gap: 0, flex: 1 }}>
              <span className="small" style={{ lineHeight: 1.4 }}>{p.text.length > 120 ? `${p.text.slice(0, 117)}…` : p.text}</span>
              <span className="muted small">{p.author.name} · {t(p.district)}{p.price ? ` · ${p.price.item} ${formatMoney(p.price.amount, 'MWK')} / ${p.price.unit}` : ''}</span>
            </div>
          </div>
        ))}
        <a className="link" href={mobipeyaWeb('#/ticheze')}>{t('See more on Ticheze')} ›</a>
      </section>
    </>
  );
}

// ---------- police ----------

function ContactCard({ title, c }: { title: string; c: Contact }) {
  return (
    <div className="card stack" style={{ gap: 6 }}>
      <span className="muted small">{title}</span>
      <strong>{c.name}</strong>
      <div className="between">
        <span className="num">{c.phone}</span>
        {c.sample ? <span className="pill warn">{t('Sample, do not call')}</span> : <a className="chip" href={`tel:${c.phone}`}><Icon name="phone" size={14} />{t('Call')}</a>}
      </div>
      {c.note && <span className="muted small">{t(c.note)}</span>}
    </div>
  );
}

function Police({ c, h }: { c: CommunityView; h: CommunityHome }) {
  return (
    <>
      <ContactCard title={t('Your police office')} c={c.police} />
      <ContactCard title={t('Community policing forum')} c={c.communityPolicing} />
      <div className="notice">{t('When the community registers for real, its police office and forum give their own numbers, and MobiPeya checks them before they show here.')}</div>
      <Emergency h={h} />
    </>
  );
}

// ---------- join and register ----------

function Join({ c, onDone }: { c: CommunityView; onDone: () => void }) {
  const [home, setHome] = useState<LatLng>({ lat: DEFAULT_LOCATION.lat, lng: DEFAULT_LOCATION.lng });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const inside = insideCommunity(c, home);
  const join = async () => {
    setBusy(true);
    setErr('');
    try {
      await community.join(c.id, home);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="stack" style={{ gap: 4 }}>
        <h1>{t('Join {name}', { name: c.name })}</h1>
        <span className="muted small">{t(COMMUNITY_KIND_LABEL[c.kind])} · {c.area} · {t(c.district)} · {t('{n} members', { n: c.members })}</span>
      </div>
      <span className="small">{t('Tap the map where you live. Members whose home is inside the marked area join at once. Others are approved by a leader.')}</span>
      <AreaMap c={c} home={home} onPick={setHome} />
      <div className="row small" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span className={`pill ${inside ? '' : 'warn'}`}>{inside ? t('Inside the area') : t('Outside the area')}</span>
        <button className="link" onClick={() => setHome(c.center)}>{t('Use the centre of the area (demo)')}</button>
      </div>
      <span className="muted small">{t('Your home is only used for this check, rounded to about 100 m. Other members do not see it.')}</span>
      {err && <p className="error">{t(err)}</p>}
      <button className="btn" disabled={busy} onClick={join}>{inside ? t('Join') : t('Ask to join')}</button>
    </>
  );
}

function Register({ onDone }: { onDone: (c: CommunityView) => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CommunityKind>('village');
  const [district, setDistrict] = useState('Lilongwe');
  const [area, setArea] = useState('');
  const [leaderName, setLeaderName] = useState('');
  const [center, setCenter] = useState<LatLng>({ lat: DEFAULT_LOCATION.lat, lng: DEFAULT_LOCATION.lng });
  const [radiusKm, setRadius] = useState(1);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      onDone(await community.register({ name, kind, district, area, leaderName, center, radiusKm }));
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <h1>{t('Register a community')}</h1>
      <span className="muted small">{t('A village, an area of a town, a township, a trading centre or an estate. You become its leader, and the district council and the Ticheze Malawi desk check it before people can join.')}</span>
      <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Name, for example Chinsapo 2')} aria-label={t('Name')} maxLength={60} />
      <select className="input" value={kind} onChange={(e) => setKind(e.target.value as CommunityKind)} aria-label={t('Kind of place')}>
        {COMMUNITY_KINDS.map((k) => <option key={k} value={k}>{t(COMMUNITY_KIND_LABEL[k])}</option>)}
      </select>
      <select className="input" value={district} onChange={(e) => setDistrict(e.target.value)} aria-label={t('District')}>
        {DISTRICTS.map((d) => <option key={d} value={d}>{t(d)}</option>)}
      </select>
      <input className="input" value={area} onChange={(e) => setArea(e.target.value)} placeholder={t('Traditional authority, ward or area')} aria-label={t('Traditional authority, ward or area')} maxLength={60} />
      <input className="input" value={leaderName} onChange={(e) => setLeaderName(e.target.value)} placeholder={t('Village head, chief or committee chair who backs it')} aria-label={t('Village head, chief or committee chair who backs it')} maxLength={60} />
      <span className="small">{t('Tap the map at the centre of the area, then set how far it reaches.')}</span>
      <MapView center={center} zoom={13} height={220} circles={[{ id: 'area', lat: center.lat, lng: center.lng, radiusM: radiusKm * 1000, color: '#f5b544' }]} onClick={setCenter} label={t('Mark the area')} />
      <label className="stack small" style={{ gap: 4 }}>
        {t('Reaches {km} km from the centre', { km: radiusKm.toFixed(1) })}
        <input type="range" min={COMMUNITY_RULES.minRadiusKm} max={COMMUNITY_RULES.maxRadiusKm} step={0.1} value={radiusKm} onChange={(e) => setRadius(Number(e.target.value))} />
      </label>
      {err && <p className="error">{t(err)}</p>}
      <button className="btn" disabled={busy}>{t('Send for checking')}</button>
    </form>
  );
}

// ---------- trackers ----------

function useTicking(ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return n;
}

function trackerMarker(tr: TrackerLive, onClick?: () => void): MapMarker | undefined {
  if (!tr.position) return undefined;
  const lost = tr.status === 'missing' || tr.status === 'stolen';
  return {
    id: tr.id,
    kind: tr.kind === 'child' ? 'me' : tr.assetType === 'car' ? 'car' : tr.assetType === 'minibus' || tr.assetType === 'truck' ? 'van' : tr.assetType === 'motorbike' ? 'kabaza' : tr.assetType === 'bicycle' ? 'bicycle' : 'poi',
    glyph: tr.kind === 'asset' && !['car', 'minibus', 'truck', 'motorbike', 'bicycle'].includes(tr.assetType ?? '') ? tr.label.slice(0, 1).toUpperCase() : undefined,
    lat: tr.position.lat,
    lng: tr.position.lng,
    label: tr.kind === 'child' ? tr.label : tr.plate ?? tr.regNumber,
    color: lost ? '#ff7a7a' : undefined,
    title: tr.label,
    onClick,
  };
}

function statusText(tr: TrackerLive): string {
  if (tr.status === 'awaiting_pairing') return t("Waiting for the child's phone");
  if (tr.status === 'missing') return t('Reported missing');
  if (tr.status === 'stolen') return t('Reported stolen');
  if (!tr.position) return t('No location yet');
  const where = tr.inZone ? t('At {place}', { place: tr.inZone }) : t('Outside safe places');
  return tr.position.speedKph > 0 ? `${where} · ${t('moving {kph} km/h', { kph: tr.position.speedKph })}` : where;
}

function Trackers({ go }: { go: (v: View) => void }) {
  const tick = useTicking(5000);
  const list = useLoad(() => community.trackers(), [tick]);
  const markers = (list.data ?? []).map((tr) => trackerMarker(tr, () => go({ v: 'tracker', id: tr.id }))).filter(Boolean) as MapMarker[];
  return (
    <>
      <div className="stack" style={{ gap: 4 }}>
        <h1>{t('Children and assets')}</h1>
        <span className="muted small">{t('Only you see these locations. Locations in this demo are simulated.')}</span>
      </div>
      {markers.length > 0 && <MapView center={markers[0]!} zoom={14} height={240} markers={markers} fitKey={String(markers.length)} label={t('Your trackers')} />}
      {list.error && <p className="error">{t(list.error)}</p>}
      {list.data?.length === 0 && <span className="muted small">{t('Nothing registered yet.')}</span>}
      {list.data?.map((tr) => (
        <button key={tr.id} className="list-item" style={{ border: 0, textAlign: 'left', width: '100%', color: 'inherit' }} onClick={() => go({ v: 'tracker', id: tr.id })}>
          <div className="avatar"><Icon name={tr.kind === 'child' ? 'people' : 'box'} size={18} /></div>
          <div className="stack" style={{ gap: 0, flex: 1 }}>
            <strong>{tr.label}{tr.childAge ? `, ${tr.childAge}` : ''}{tr.plate ? ` · ${tr.plate}` : ''}</strong>
            <span className="muted small">{statusText(tr)}</span>
          </div>
          <span className={`pill ${tr.status === 'missing' || tr.status === 'stolen' || tr.status === 'awaiting_pairing' ? 'warn' : ''}`}>{tr.kind === 'child' ? t('Child') : t(ASSET_TYPE_LABEL[tr.assetType!])}</span>
        </button>
      ))}
      <div className="row">
        <button className="btn" onClick={() => go({ v: 'addChild' })}>{t('Add a child')}</button>
        <button className="btn ghost" onClick={() => go({ v: 'addAsset' })}>{t('Add a vehicle or asset')}</button>
      </div>
      <a className="small" style={{ textAlign: 'center' }} href={mobipeyaWeb('#/fleet')}>{t('Run several vehicles for a business? Use fleet tracking')} ›</a>
    </>
  );
}

function TrackerDetail({ id, onGone, onMotoring }: { id: string; onGone: () => void; onMotoring?: () => void }) {
  const tick = useTicking(4000);
  const [changed, setChanged] = useState(0);
  const tr = useLoad(() => community.tracker(id), [id, tick, changed]);
  const [details, setDetails] = useState('');
  const [reporting, setReporting] = useState(false);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      setChanged((n) => n + 1);
      after?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const x = tr.data;
  const marker = x && trackerMarker(x);
  const circles = useMemo(() => (x?.safeZones ?? []).map((z, i) => ({ id: `z${i}`, lat: z.center.lat, lng: z.center.lng, radiusM: z.radiusM, color: '#f5b544' })), [x?.id, x?.safeZones.length]);
  if (tr.error) return <p className="error">{t(tr.error)}</p>;
  if (!x) return <span className="muted">{t('Loading…')}</span>;
  const lost = x.status === 'missing' || x.status === 'stolen';
  return (
    <>
      <div className="stack" style={{ gap: 4 }}>
        <h1>{x.label}{x.childAge ? `, ${x.childAge}` : ''}</h1>
        <span className="muted small">{x.kind === 'child' ? t('Child') : t(ASSET_TYPE_LABEL[x.assetType!])}{x.plate ? ` · ${x.plate}` : ''} · {t('Registration {reg}', { reg: x.regNumber })}</span>
      </div>
      {x.plate && <RoadStatus plate={x.plate} onMotoring={onMotoring} />}

      {x.status === 'awaiting_pairing' && (
        <section className="stack">
          <div className="notice">{t("On your child's phone, open MobiPeya, choose \"This is a child's phone\" and type this code. The phone will always show that its location is shared with you, and your child can see it.")}</div>
          <div className="card" style={{ textAlign: 'center' }}><span className="muted small">{t('Pairing code')}</span><div className="balance num" style={{ letterSpacing: 6 }}>{x.pairingCode}</div></div>
          <div className="card stack">
            <strong>{t("On the child's phone (demo)")}</strong>
            <span className="small">{t('This phone will share its location with a parent or guardian. A notice stays on screen while it is shared.')}</span>
            <input className="input num" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('Pairing code')} aria-label={t('Pairing code')} maxLength={6} />
            {err && <p className="error">{t(err)}</p>}
            <button className="btn" disabled={busy || code.length < 6} onClick={() => act(() => community.pair(x.id, code))}>{t('Pair this phone')}</button>
          </div>
        </section>
      )}

      {x.kind === 'child' && x.consent?.childNoticeShown && (
        <div className="card row small" style={{ gap: 8 }}>
          <Icon name="shield" size={18} color="var(--accent)" />
          <span>{t("{name}'s phone shows: \"Your location is shared with your {relation}\". Only you can see where {name} is.", { name: x.label, relation: t(x.consent.relation === 'parent' ? 'parent' : 'guardian') })}</span>
        </div>
      )}

      {marker && (
        <MapView
          center={marker}
          zoom={15}
          height={260}
          markers={[marker]}
          circles={circles}
          lines={[{ id: 'trail', points: [...x.trail, marker], color: lost ? '#ff7a7a' : '#2dd4a7', dashed: true }]}
          label={t('Where {name} is', { name: x.label })}
        />
      )}
      {x.position && (
        <div className="between small">
          <span>{statusText(x)}</span>
          <span className="muted">{t('Battery {pct}%', { pct: x.position.battery })} · {new Date(x.position.at).toLocaleTimeString([], { timeStyle: 'short' })}</span>
        </div>
      )}
      {x.safeZones.length > 0 && <span className="muted small">{t('Safe places: {list}', { list: x.safeZones.map((z) => z.name).join(', ') })}</span>}

      {lost && (
        <div className="notice"><b>{x.status === 'missing' ? t('Missing-child alert is out.') : t('Stolen alert is out.')}</b> {t('Your community and its police office can see the alert and where it was last seen. They cannot follow the live location. Call 997 if you have not yet.')}</div>
      )}
      {err && x.status !== 'awaiting_pairing' && <p className="error">{t(err)}</p>}

      {x.status === 'active' && !reporting && (
        <button className="btn" style={{ background: 'var(--red)', color: '#2a0c0c' }} onClick={() => setReporting(true)}>{x.kind === 'child' ? t('Report missing') : t('Report stolen')}</button>
      )}
      {reporting && x.status === 'active' && (
        <div className="card stack">
          <span className="small">{x.kind === 'child' ? t('Your community, its police office and the Ticheze Malawi desk get an alert with where your child was last seen. Call 997 too.') : t('Your community and its police office get an alert with the registration number and where it was last seen.')}</span>
          <textarea className="input" style={{ height: 80, paddingTop: 10 }} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={x.kind === 'child' ? t('What are they wearing? When did you last see them?') : t('Colour, marks, plate or tag number')} aria-label={t('Details')} maxLength={500} />
          <button className="btn" style={{ background: 'var(--red)', color: '#2a0c0c' }} disabled={busy} onClick={() => act(() => community.alert(x.id, details), () => setReporting(false))}>{t('Send the alert')}</button>
          <button className="link" onClick={() => setReporting(false)}>{t('Cancel')}</button>
        </div>
      )}
      {lost && <button className="btn" disabled={busy} onClick={() => act(() => community.clear(x.id))}>{x.kind === 'child' ? t('Found safe') : t('Recovered')}</button>}
      <button className="link" style={{ color: 'var(--muted)' }} disabled={busy} onClick={() => act(() => community.remove(x.id), onGone)}>{x.kind === 'child' ? t('Stop sharing and remove') : t('Remove this asset')}</button>
    </>
  );
}

function AddChild({ h, onDone }: { h: CommunityHome; onDone: (tr: TrackerLive) => void }) {
  const active = h.mine.filter((c) => c.my?.status === 'active' && c.status === 'registered');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [relation, setRelation] = useState<'parent' | 'guardian'>('parent');
  const [declared, setDeclared] = useState(false);
  const [communityId, setCommunityId] = useState(active[0]?.id ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      onDone(await community.addChild({ name, age: Number(age), relation, guardianDeclaration: declared, communityId: communityId || undefined }));
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <h1>{t('Add a child')}</h1>
      <div className="notice">{t('Free. For children up to 17. Only you see where your child is. Their phone always shows that it is shared, and you can stop at any time.')}</div>
      <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('First name or nickname')} aria-label={t('First name or nickname')} maxLength={30} />
      <input className="input" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))} placeholder={t('Age')} aria-label={t('Age')} maxLength={2} />
      <div className="seg" role="radiogroup" aria-label={t('You are the')}>
        {(['parent', 'guardian'] as const).map((r) => <button type="button" key={r} role="radio" aria-checked={relation === r} className={`chip ${relation === r ? 'on' : ''}`} onClick={() => setRelation(r)}>{t(r === 'parent' ? 'Parent' : 'Legal guardian')}</button>)}
      </div>
      <select className="input" value={communityId} onChange={(e) => setCommunityId(e.target.value)} aria-label={t('Community')}>
        {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        {active.length === 0 && <option value="">{t('Join a community first')}</option>}
      </select>
      <label className="row small" style={{ alignItems: 'flex-start' }}>
        <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} />
        <span>{t('I am this child’s parent or legal guardian. I will tell my child that their phone shares its location with me, and I will only use it to keep them safe.')}</span>
      </label>
      {err && <p className="error">{t(err)}</p>}
      <button className="btn" disabled={busy || !declared}>{t('Register and get a pairing code')}</button>
    </form>
  );
}

const CLASS_TO_TYPE: Record<VehicleClass, AssetType> = { private_car: 'car', minibus: 'minibus', light_goods: 'truck', heavy_goods: 'truck', motorcycle: 'motorbike' };

function AddAsset({ h, wallet, onDone }: { h: CommunityHome; wallet: WalletView; onDone: (tr: TrackerLive) => void }) {
  const active = h.mine.filter((c) => c.my?.status === 'active' && c.status === 'registered');
  const [label, setLabel] = useState('');
  const [assetType, setType] = useState<AssetType>('car');
  const [plate, setPlate] = useState('');
  const [communityId, setCommunityId] = useState(active[0]?.id ?? '');
  const [key] = useState(newKey);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = useLoad(() => motoring.overview(), []);
  const tracked = useLoad(() => community.trackers(), []);
  const already = new Set((tracked.data ?? []).map((tr) => tr.plate).filter(Boolean));
  const vehicles = (mine.data?.vehicles ?? []).filter((v) => !already.has(v.plate));
  const plated = PLATED_TYPES.includes(assetType);
  const balance = wallet.balances.find((b) => b.asset === wallet.homeCurrency)?.balance ?? 0;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      onDone((await community.addAsset({ label, assetType, plate: plated && plate.trim() ? plate : undefined, communityId: communityId || undefined }, key)).tracker);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <h1>{t('Add a vehicle or asset')}</h1>
      <span className="muted small">{t('Register a car, minibus, truck, tractor, motorbike, bicycle, livestock or phone with a MobiPeya registration number and a tracker. If it is stolen, one tap alerts your community and its police office.')}</span>
      {vehicles.length > 0 && (
        <section className="stack" style={{ gap: 6 }}>
          <span className="small">{t('Your vehicles in Car and road')}</span>
          <div className="seg">
            {vehicles.map((v) => (
              <button type="button" key={v.id} className={`chip ${plate === v.plate ? 'on' : ''}`} onClick={() => { setType(CLASS_TO_TYPE[v.vehicleClass]); setPlate(v.plate); setLabel(`${v.make} ${v.model}, ${v.year}`); }}>
                <Icon name="car" size={14} />{v.plate} · {v.make} {v.model}
              </button>
            ))}
          </div>
        </section>
      )}
      <select className="input" value={assetType} onChange={(e) => setType(e.target.value as AssetType)} aria-label={t('Kind of asset')}>
        {ASSET_TYPES.map((a) => <option key={a} value={a}>{t(ASSET_TYPE_LABEL[a])}</option>)}
      </select>
      {plated && <input className="input" value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder={t('Number plate, for example LL 4821')} aria-label={t('Number plate')} maxLength={12} />}
      <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={plated ? t('Make, model and colour, for example Silver Toyota Corolla') : t('Describe it, for example 6 goats with ear tags')} aria-label={t('Description')} maxLength={60} />
      {plated && <span className="muted small">{t('With the number plate, its insurance, road tax and COF from Car and road show on the tracker.')}</span>}
      <select className="input" value={communityId} onChange={(e) => setCommunityId(e.target.value)} aria-label={t('Community')}>
        {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        {active.length === 0 && <option value="">{t('Join a community first')}</option>}
      </select>
      <div className="card between">
        <span className="stack" style={{ gap: 0 }}><span>{t('Registration for one year')}</span><span className="muted small">{t('Paid from your wallet. No other charges.')}</span></span>
        <strong className="num">{formatMoney(h.trackerFees.asset)} {wallet.homeCurrency}</strong>
      </div>
      {balance < h.trackerFees.asset && <p className="error">{t('Not enough balance for this payment and its fee')}</p>}
      {err && <p className="error">{t(err)}</p>}
      <button className="btn" disabled={busy}>{t('Pay {amount} and register', { amount: `${formatMoney(h.trackerFees.asset)} ${wallet.homeCurrency}` })}</button>
    </form>
  );
}

/** Insurance, road tax and COF for a tracked vehicle, from Car and road. */
function RoadStatus({ plate, onMotoring }: { plate: string; onMotoring?: () => void }) {
  const c = useLoad<Compliance>(() => motoring.compliance(plate), [plate]);
  if (c.error) return <span className="muted small">{t('Not in Car and road yet. Add it there to see insurance, road tax and COF.')}</span>;
  if (!c.data) return null;
  const row = (label: string, ok: boolean, detail: string) => (
    <div className="between small"><span>{label}</span><span className={ok ? 'up' : 'down'}>{ok ? '✓' : '!'} {detail}</span></div>
  );
  const d = c.data;
  return (
    <div className="card stack" style={{ gap: 6 }}>
      <div className="between"><strong>{t('Car and road')}</strong><span className={`pill ${d.ok ? '' : 'warn'}`}>{d.ok ? t('All in order') : t('Action needed')}</span></div>
      {row(t('Insurance'), d.insurance.valid, d.insurance.valid ? t('until {date}', { date: d.insurance.until ?? '' }) : t('Not insured'))}
      {row(t('Road tax'), d.roadTax.valid, t(d.roadTax.valid ? 'until {date}' : 'expired {date}', { date: d.roadTax.until }))}
      {row(t('COF'), d.cof.valid, t(d.cof.valid ? 'until {date}' : 'expired {date}', { date: d.cof.until }))}
      {d.unpaidFines > 0 && row(t('Fines'), false, t('{n} unpaid', { n: d.unpaidFines }))}
      {onMotoring && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={onMotoring}>{t('Open Car and road')} ›</button>}
    </div>
  );
}

// ---------- home-screen pieces ----------

/** The card on the MobiPeya home screen. Community Space is its own app. */
export function CommunityCard({ onOpen }: { onOpen: () => void }) {
  return (
    <button className="card between" style={{ textAlign: 'left', width: '100%' }} onClick={onOpen}>
      <span className="row">
        <img src={`${import.meta.env.BASE_URL}community-icon.svg`} width={36} height={36} alt="" style={{ borderRadius: 10 }} />
        <span className="stack" style={{ gap: 0 }}>
          <strong>{t('MobiPeya Community Space')}</strong>
          <span className="muted small">{t('Its own app, with your MobiPeya account')}</span>
        </span>
      </span>
      <span className="up">›</span>
    </button>
  );
}

/** In MobiPeya: open the Community Space app (or its website), and every national announcement. */
export function CommunityLauncher({ onBack }: { onBack: () => void }) {
  const list = useLoad(() => announcements(), []);
  return (
    <div className="screen">
      <button className="back" onClick={onBack}>‹ {t('Back')}</button>
      <div className="row">
        <img src={`${import.meta.env.BASE_URL}community-icon.svg`} width={56} height={56} alt="" style={{ borderRadius: 14 }} />
        <div className="stack" style={{ gap: 2 }}>
          <h1 style={{ fontSize: 22 }}>{t('MobiPeya Community Space')}</h1>
          <span className="muted small">{t('Updates from where you live, local services, police contacts, and tracking for your children and things.')}</span>
        </div>
      </div>
      <div className="card stack small" style={{ gap: 6 }}>
        <span>{t('A separate app that uses your MobiPeya account. Sign in with the same number and PIN; registration fees are paid from your MobiPeya wallet.')}</span>
        <span>{t('National announcements from communities show here in MobiPeya and on Ticheze Malawi.')}</span>
      </div>
      {IS_NATIVE ? (
        <>
          <button className="btn" onClick={() => openApp('community')}>{t('Open the Community Space app')}</button>
          <a className="btn ghost" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }} href={APK.community} target="_blank" rel="noopener noreferrer">{t('Not installed? Download the app')}</a>
          <a className="link" style={{ alignSelf: 'center' }} href={communityWeb()} target="_blank" rel="noopener noreferrer">{t('Or use it on the web')} ›</a>
        </>
      ) : (
        <>
          <a className="btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }} href={communityWeb()}>{t('Open Community Space')}</a>
          <a className="btn ghost" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }} href={APK.community}>{t('Download the Android app')}</a>
        </>
      )}
      <section className="stack">
        <h2>{t('Announcements')}</h2>
        {list.data?.length === 0 && <span className="muted small">{t('No announcements right now.')}</span>}
        {list.data?.map((a) => <AnnouncementItem key={a.id} a={a} />)}
      </section>
    </div>
  );
}

/** National announcements on the MobiPeya home screen. */
export function Announcements({ onOpen }: { onOpen: () => void }) {
  const list = useLoad(() => announcements(), []);
  const top = (list.data ?? []).slice(0, 2);
  if (!top.length) return null;
  return (
    <section className="stack" aria-label={t('Announcements')}>
      <div className="between"><h2>{t('Announcements')}</h2><button className="link" onClick={onOpen}>{t('See all')}</button></div>
      {top.map((a) => <AnnouncementItem key={a.id} a={a} compact />)}
    </section>
  );
}

// ---------- helpers ----------

function km(a: LatLng, b: LatLng): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 60) return t('{n} min ago', { n: mins });
  const hours = Math.round(mins / 60);
  if (hours < 48) return t('{n} h ago', { n: hours });
  return t('{n} days ago', { n: Math.round(hours / 24) });
}
