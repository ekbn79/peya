import { useEffect, useMemo, useState } from 'react';
import { formatMoney, type FleetOrg, type FleetOverview, type Geofence, type Trip, type VehicleLive } from '@peya/core';
import { client, newKey } from './api';
import { MAP_PROVIDER, MapView, type MapCircle, type MapLine, type MapMarker } from './map';

/** Fleet tracking dashboard for car hire companies and organisations, at #/fleet. */
export function Fleet() {
  const [org, setOrg] = useState<FleetOrg>();
  if (!org) return <FleetSignIn onDone={setOrg} />;
  return <FleetBoard org={org} />;
}

function FleetSignIn({ onDone }: { onDone: (o: FleetOrg) => void }) {
  const [id, setId] = useState('flt_kwacha');
  const [pin, setPin] = useState(client.mode === 'demo' ? '1234' : '');
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      onDone(await client.fleetSignIn(id, pin));
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <div className="phone">
      <form className="screen" onSubmit={submit} style={{ justifyContent: 'center' }}>
        <h1>Fleet tracking</h1>
        <p className="muted" style={{ margin: 0 }}>Live vehicle positions, trip history, speed and geofence alerts, and driver assignment for car hire companies and organisations. Billed monthly through MobiPeya.</p>
        <label className="field">Organisation id<input className="input" value={id} onChange={(e) => setId(e.target.value)} /></label>
        <label className="field">PIN<input className="input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} /></label>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn">Sign in</button>
        {client.mode === 'demo' && <span className="muted small">Demo: flt_kwacha (car hire, Blantyre) or flt_lakeshore (health organisation, Lilongwe), PIN 1234. Vehicles move on simulated GPS.</span>}
        <a href="#/" className="small">‹ Back to the mobile app</a>
      </form>
    </div>
  );
}

const STATUS_COLOR: Record<VehicleLive['status'], string> = { moving: 'var(--accent)', idle: 'var(--amber)', parked: '#7d8a9b', offline: 'var(--red)' };
const STATUS_HEX: Record<VehicleLive['status'], string> = { moving: '#2dd4a7', idle: '#f5b544', parked: '#8d9aab', offline: '#ff7a7a' };
const ALERT_LABEL = { speeding: 'Speeding', geofence_exit: 'Left area', geofence_enter: 'Entered zone' } as const;

function FleetBoard({ org }: { org: FleetOrg }) {
  const [o, setO] = useState<FleetOverview>();
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [trips, setTrips] = useState<Trip[]>();
  const [trip, setTrip] = useState<string>();
  const [fenceDraft, setFenceDraft] = useState<{ lat: number; lng: number }>();
  const [fenceName, setFenceName] = useState('');
  const [fenceRadius, setFenceRadius] = useState('1000');
  const [fenceRule, setFenceRule] = useState<Geofence['rule']>('stay_inside');
  const [msg, setMsg] = useState('');
  const [payKey, setPayKey] = useState(newKey);
  const [fitKey, setFitKey] = useState('start');

  useEffect(() => {
    let live = true;
    const run = () => client.fleetOverview().then((x) => live && (setO(x), setError('')), (e: Error) => live && setError(e.message));
    run();
    const t = setInterval(run, 3000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [tick]);
  const reload = () => setTick((x) => x + 1);

  useEffect(() => {
    setTrip(undefined);
    if (!selected) return setTrips(undefined);
    client.fleetTrips(selected).then(setTrips, (e: Error) => setError(e.message));
  }, [selected]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg('');
    try {
      await fn();
      if (ok) setMsg(ok);
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const vehicles = o?.vehicles ?? [];
  const sel = vehicles.find((v) => v.id === selected);
  const shownTrip = trips?.find((t) => t.id === trip) ?? (selected ? trips?.[0] : undefined);
  const markers = useMemo<MapMarker[]>(() => [
    ...vehicles.filter((v) => v.last).map((v) => ({ id: v.id, kind: 'vehicle' as const, lat: v.last!.lat, lng: v.last!.lng, heading: v.last!.heading, color: STATUS_HEX[v.status], label: v.plate, title: `${v.plate} · ${Math.round(v.last!.speedKph)} km/h`, onClick: () => setSelected(v.id) })),
    ...(fenceDraft ? [{ id: 'fence-draft', kind: 'pickup' as const, ...fenceDraft, title: 'New geofence centre' }] : []),
  ], [vehicles, fenceDraft]);
  const circles: MapCircle[] = (o?.geofences ?? []).map((g) => ({ id: g.id, lat: g.center.lat, lng: g.center.lng, radiusM: g.radiusM, color: g.rule === 'keep_out' ? '#ff7a7a' : '#7aa2f7' }));
  if (fenceDraft) circles.push({ id: 'draft', ...fenceDraft, radiusM: Number(fenceRadius) || 0, color: '#f5b544' });
  const lines: MapLine[] = shownTrip ? [{ id: shownTrip.id, points: shownTrip.path, color: '#f5b544' }] : [];

  const moving = vehicles.filter((v) => v.status === 'moving').length;
  const km = vehicles.reduce((a, v) => a + v.todayKm, 0);
  const inv = o?.invoice;
  const cur = 'MWK';

  return (
    <div className="dash">
      <aside>
        <div className="row"><img src={`${import.meta.env.BASE_URL}icon.svg`} width={34} height={34} alt="" /><strong className="num" style={{ fontSize: 20 }}>MobiPeya Fleet</strong></div>
        <div className="stack" style={{ gap: 2 }}><strong>{org.name}</strong><span className="muted small">{org.kind === 'car_hire' ? 'Car hire' : 'Organisation'} · {org.city}</span></div>
        <nav className="stack" style={{ gap: 4 }} aria-label="Fleet">
          {[['fleet-map', 'Live map'], ['fleet-vehicles', 'Vehicles and drivers'], ['fleet-alerts', 'Alerts'], ['fleet-trips', 'Trip history'], ['fleet-billing', 'Billing']].map(([id, label], i) => (
            <button key={id} className={`navlink ${i === 0 ? 'on' : ''}`} style={{ background: i === 0 ? undefined : 'none', border: 0, textAlign: 'left' }} onClick={() => document.getElementById(id!)?.scrollIntoView({ behavior: 'smooth' })}>{label}</button>
          ))}
        </nav>
        <a href="#/" className="small">‹ Mobile app</a>
        <div className="card muted small" style={{ marginTop: 'auto' }}>{client.mode === 'demo' ? 'Demo: vehicles drive on simulated GPS around Blantyre and Lilongwe.' : 'Live data.'} Map: {MAP_PROVIDER === 'google' ? 'Google Maps' : 'OpenStreetMap'}.</div>
      </aside>
      <main>
        <header className="between" style={{ flexWrap: 'wrap' }}>
          <div className="stack" style={{ gap: 4 }}>
            <span className="muted small">Fleet tracking · updated {o ? new Date(o.asOf).toLocaleTimeString() : '…'}</span>
            <h1>{org.name}</h1>
          </div>
          <button className="btn quiet" style={{ width: 'auto', padding: '0 16px' }} onClick={() => (setSelected(undefined), setFitKey(String(Date.now())))}>Show all vehicles</button>
        </header>
        {error && <div className="error">{error}</div>}
        {o && (
          <>
            <section className="kpis">
              <Kpi label="Vehicles" value={`${moving} moving`} note={`${vehicles.length} tracked · ${vehicles.filter((v) => v.status === 'offline').length} offline`} />
              <Kpi label="Distance today" value={`${km.toFixed(1)} km`} note="All vehicles" />
              <Kpi label="Open alerts" value={String(o.unacknowledged)} note="Speeding and geofence" amber={o.unacknowledged > 0} />
              <Kpi label={`Plan, ${inv!.period}`} value={formatMoney(inv!.amount, cur)} note={inv!.status === 'paid' ? 'Paid' : `Due · ${inv!.vehicles} vehicles`} amber={inv!.status === 'due'} />
            </section>

            <section className="wrap">
              <div className="card wide stack" id="fleet-map">
                <div className="between" style={{ flexWrap: 'wrap' }}>
                  <h2>{sel ? `${sel.plate} · ${sel.make} ${sel.model}` : 'Live map'}</h2>
                  <div className="row small muted" style={{ gap: 12, flexWrap: 'wrap' }}>
                    {(['moving', 'idle', 'parked', 'offline'] as const).map((s) => <span key={s} className="row" style={{ gap: 6 }}><span className="status-dot" style={{ background: STATUS_COLOR[s] }} />{s}</span>)}
                  </div>
                </div>
                <MapView
                  center={org.city === 'Blantyre' ? { lat: -15.7861, lng: 35.0058 } : { lat: -13.9626, lng: 33.7741 }}
                  zoom={12}
                  markers={markers}
                  circles={circles}
                  lines={lines}
                  fitKey={`${fitKey}:${shownTrip?.id ?? ''}`}
                  onClick={(p) => setFenceDraft(p)}
                  height={460}
                  label="Live map of fleet vehicles"
                />
                <span className="muted small">Click a vehicle to see its trips. Click the map to place a new geofence. Blue circles: stay-inside areas. Red: keep-out zones.</span>
              </div>
              <div className="narrow stack" style={{ gap: 16 }}>
                {sel && (
                  <div className="card stack">
                    <div className="between"><h2>{sel.plate}</h2><button className="link" onClick={() => setSelected(undefined)}>Close</button></div>
                    <div className="between small"><span className="muted">Status</span><span style={{ color: STATUS_COLOR[sel.status] }}>{sel.status}</span></div>
                    <div className="between small"><span className="muted">Speed</span><span>{Math.round(sel.last?.speedKph ?? 0)} km/h (limit {sel.speedLimitKph})</span></div>
                    <div className="between small"><span className="muted">Driver</span><span>{sel.driver?.name ?? 'Unassigned'}</span></div>
                    <div className="between small"><span className="muted">Tracker</span><span className="mono">{sel.deviceId}</span></div>
                    <div className="between small"><span className="muted">Last report</span><span>{sel.last ? new Date(sel.last.at).toLocaleTimeString() : 'never'}</span></div>
                    <SpeedLimit v={sel} onSave={(kph) => act(() => client.fleetSpeedLimit(sel.id, kph), `Speed limit for ${sel.plate} set to ${kph} km/h.`)} />
                  </div>
                )}
                <div className="card stack" id="fleet-alerts">
                  <div className="between"><h2>Alerts</h2>{o.unacknowledged > 0 && <button className="link" onClick={() => act(() => client.fleetAckAll())}>Mark all read</button>}</div>
                  {o.alerts.length === 0 && <span className="muted small">No alerts.</span>}
                  <div className="stack" style={{ gap: 0, maxHeight: 360, overflowY: 'auto' }}>
                    {o.alerts.slice(0, 25).map((a) => (
                      <div key={a.id} className="alert-row" style={{ opacity: a.acknowledged ? 0.55 : 1 }}>
                        <span className="status-dot" style={{ marginTop: 6, background: a.kind === 'speeding' ? 'var(--red)' : 'var(--amber)' }} />
                        <div className="stack" style={{ gap: 2, flex: 1 }}>
                          <span className="small"><strong>{ALERT_LABEL[a.kind]}</strong> · {a.plate}{a.driverName ? ` · ${a.driverName}` : ''}</span>
                          <span className="muted small">{a.message} · {new Date(a.at).toLocaleTimeString([], { timeStyle: 'short' })}</span>
                        </div>
                        {!a.acknowledged && <button className="link" onClick={() => act(() => client.fleetAck(a.id))}>OK</button>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="wrap">
              <div className="card wide stack" id="fleet-vehicles">
                <h2>Vehicles and drivers</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table>
                    <thead><tr><th>Vehicle</th><th>Status</th><th className="r">Speed</th><th className="r">Today</th><th>Driver</th><th>Zones</th></tr></thead>
                    <tbody>
                      {vehicles.map((v) => (
                        <tr key={v.id} className={v.id === selected ? 'sel' : ''} onClick={() => setSelected(v.id)} style={{ cursor: 'pointer' }}>
                          <td><strong>{v.plate}</strong><div className="muted small">{v.colour} {v.make} {v.model} · {v.kind}</div></td>
                          <td><span className="row" style={{ gap: 6 }}><span className="status-dot" style={{ background: STATUS_COLOR[v.status] }} />{v.status}</span></td>
                          <td className="r" style={{ color: (v.last?.speedKph ?? 0) > v.speedLimitKph ? 'var(--red)' : undefined }}>{Math.round(v.last?.speedKph ?? 0)} / {v.speedLimitKph}</td>
                          <td className="r">{v.todayKm} km</td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <select className="input" style={{ height: 36, fontSize: 13, padding: '0 8px' }} value={v.driverId ?? ''} aria-label={`Driver for ${v.plate}`} onChange={(e) => act(() => client.fleetAssign(v.id, e.target.value || null), e.target.value ? `Driver assigned to ${v.plate}.` : `${v.plate} has no driver now.`)}>
                              <option value="">Unassigned</option>
                              {o.drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                            </select>
                          </td>
                          <td className="muted small">{v.inside.map((id) => o.geofences.find((g) => g.id === id)?.name).filter(Boolean).join(', ') || 'Outside all'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="narrow stack" style={{ gap: 16 }}>
                <form className="card stack" onSubmit={(e) => {
                  e.preventDefault();
                  if (!fenceDraft) return setMsg('Click the map to place the geofence centre first.');
                  act(() => client.fleetAddGeofence({ name: fenceName || 'New zone', center: fenceDraft, radiusM: Math.round(Number(fenceRadius)), rule: fenceRule }), 'Geofence added.').then(() => (setFenceDraft(undefined), setFenceName('')));
                }}>
                  <h2>Geofences</h2>
                  {o.geofences.map((g) => (
                    <div key={g.id} className="between small">
                      <span><span className="status-dot" style={{ background: g.rule === 'keep_out' ? 'var(--red)' : 'var(--blue)', marginRight: 6 }} />{g.name} · {(g.radiusM / 1000).toFixed(1)} km</span>
                      <button type="button" className="link" onClick={() => act(() => client.fleetRemoveGeofence(g.id))}>Remove</button>
                    </div>
                  ))}
                  <label className="field">Name<input className="input" maxLength={60} value={fenceName} onChange={(e) => setFenceName(e.target.value)} placeholder="Depot, client site, city area…" /></label>
                  <label className="field">Radius in metres<input className="input num" inputMode="numeric" value={fenceRadius} onChange={(e) => setFenceRadius(e.target.value)} /></label>
                  <div className="seg">
                    <button type="button" className={`chip ${fenceRule === 'stay_inside' ? 'on' : ''}`} onClick={() => setFenceRule('stay_inside')}>Alert when leaving</button>
                    <button type="button" className={`chip ${fenceRule === 'keep_out' ? 'on' : ''}`} onClick={() => setFenceRule('keep_out')}>Alert when entering</button>
                  </div>
                  <span className="muted small">{fenceDraft ? `Centre ${fenceDraft.lat.toFixed(4)}, ${fenceDraft.lng.toFixed(4)}` : 'Click the map to set the centre.'}</span>
                  <button className="btn quiet" disabled={!fenceDraft}>Add geofence</button>
                </form>
              </div>
            </section>

            <section className="wrap">
              <div className="card wide stack" id="fleet-trips">
                <h2>Trip history {sel ? `· ${sel.plate}` : ''}</h2>
                {!sel && <span className="muted small">Pick a vehicle on the map or in the table.</span>}
                {sel && trips?.length === 0 && <span className="muted small">No trips recorded yet.</span>}
                {sel && trips && trips.length > 0 && (
                  <div style={{ overflowX: 'auto' }}>
                    <table>
                      <thead><tr><th>Start</th><th>End</th><th>Driver</th><th className="r">Distance</th><th className="r">Avg / max</th><th className="r">Speeding</th></tr></thead>
                      <tbody>
                        {trips.map((t) => (
                          <tr key={t.id} className={t.id === shownTrip?.id ? 'sel' : ''} onClick={() => setTrip(t.id)} style={{ cursor: 'pointer' }}>
                            <td>{new Date(t.startAt).toLocaleTimeString([], { timeStyle: 'short' })}</td>
                            <td>{t.open ? <span className="pill">driving</span> : new Date(t.endAt).toLocaleTimeString([], { timeStyle: 'short' })}</td>
                            <td className="muted">{t.driverName ?? 'Unassigned'}</td>
                            <td className="r">{t.distanceKm} km</td>
                            <td className="r">{t.avgSpeedKph} / {t.maxSpeedKph} km/h</td>
                            <td className="r" style={{ color: t.speedingEvents ? 'var(--red)' : undefined }}>{t.speedingEvents}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {shownTrip && <span className="muted small">The selected trip's route is drawn on the map in amber.</span>}
              </div>
              <div className="narrow stack" style={{ gap: 16 }}>
                <div className="card stack" id="fleet-billing">
                  <h2>Billing</h2>
                  <div className="between small"><span className="muted">Plan</span><span>{org.plan.name}</span></div>
                  <div className="between small"><span className="muted">Per vehicle per month</span><span>{formatMoney(org.plan.perVehicleMonth, cur)}</span></div>
                  <div className="between small"><span className="muted">Vehicles</span><span>{inv!.vehicles}</span></div>
                  <div className="between"><strong>{inv!.period}</strong><strong>{formatMoney(inv!.amount, cur)}</strong></div>
                  <div className="between small"><span className="muted">MobiPeya account balance</span><span>{formatMoney(inv!.balance, cur)}</span></div>
                  {inv!.status === 'paid' ? <span className="up small">Paid. Thank you.</span> : <button className="btn" onClick={() => act(() => client.fleetPay(payKey), 'Plan paid from your MobiPeya account.').then(() => setPayKey(newKey()))}>Pay {formatMoney(inv!.amount, cur)} with MobiPeya</button>}
                </div>
                {msg && <div className="card small" role="status">{msg}</div>}
                <div className="card stack small">
                  <h2>Connect a GPS tracker</h2>
                  <span className="muted">Any tracker or phone app that can send HTTPS can report positions. Set it to post to:</span>
                  <span className="mono">POST /api/fleet/telemetry</span>
                  <span className="muted">with header <span className="mono">X-Device-Key</span> and a body like:</span>
                  <span className="mono">{'{"deviceId":"356938035640101","at":"2026-12-12T10:00:00Z","lat":-15.786,"lng":35.005,"speedKph":42,"heading":90}'}</span>
                  <span className="muted">Trackers that speak their own protocol (Teltonika, Concox and similar) connect through a small gateway, such as Traccar, that forwards to this address.</span>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function SpeedLimit({ v, onSave }: { v: VehicleLive; onSave: (kph: number) => void }) {
  const [kph, setKph] = useState(String(v.speedLimitKph));
  useEffect(() => setKph(String(v.speedLimitKph)), [v.id, v.speedLimitKph]);
  return (
    <form className="row" onSubmit={(e) => (e.preventDefault(), onSave(Number(kph)))}>
      <label className="field" style={{ flex: 1 }}>Speed limit (km/h)<input className="input num" inputMode="numeric" value={kph} onChange={(e) => setKph(e.target.value)} /></label>
      <button className="btn quiet" style={{ width: 'auto', padding: '0 14px', alignSelf: 'flex-end' }}>Save</button>
    </form>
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
