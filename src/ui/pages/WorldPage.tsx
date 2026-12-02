import { useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import worldData from 'world-atlas/countries-110m.json';
import { Plane, MapPin, Home, Briefcase, Globe2, TrendingDown, Plus, Minus, Package } from 'lucide-react';
import { Core, World, Career, Economy, formatDate, fmtMoney } from '../engineExtras';
import { useGame, useUI, act } from '../store';
import { Card, Chip, Empty, PageHead, Segmented, Slider, Modal, Stat } from '../components/ui';
import { LineChart } from '../components/charts';
import { CITIES, COUNTRIES, distanceKm, getCity, getCountry, type City } from '../../engine/data/world';

const W = 960;
const H = 500;
const projection = geoNaturalEarth1().fitExtent([[6, 6], [W - 6, H - 6]], { type: 'Sphere' } as any);
const pathGen = geoPath(projection);
const countries = (feature(worldData as any, (worldData as any).objects.countries) as any).features as any[];
const playable = new Set(COUNTRIES.map((c) => c.isoNumeric));

export default function WorldPage() {
  const g = useGame();
  const p = Core.player(g);
  const [sel, setSel] = useState<string>(p.cityId);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const [trip, setTrip] = useState(false);
  const [move, setMove] = useState(false);
  const city = getCity(sel);
  const country = getCountry(city.countryId);
  const home = getCity(p.cityId);
  const paths = useMemo(() => countries.map((f) => ({ id: String(f.id).padStart(3, '0'), d: pathGen(f) ?? '', name: f.properties?.name })), []);
  const pins = useMemo(() => CITIES.map((c) => ({ c, xy: projection([c.lon, c.lat])! })), []);
  const imm = World.immigrationStatus(g, sel);

  const onWheel = (e: React.WheelEvent) => {
    const k = Math.max(1, Math.min(8, view.k * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
    setView({ ...view, k });
  };
  return (
    <div className="page">
      <PageHead title="World" sub={`${CITIES.length} cities in ${COUNTRIES.length} countries · you live in ${home.name}`} actions={<><button className="btn icon" onClick={() => setView({ ...view, k: Math.min(8, view.k * 1.4) })}><Plus size={16} /></button><button className="btn icon" onClick={() => setView({ ...view, k: Math.max(1, view.k / 1.4) })}><Minus size={16} /></button><button className="btn sm" onClick={() => setView({ k: 1, x: 0, y: 0 })}>Reset view</button></>} />
      <div className="grid" style={{ gridTemplateColumns: '1.7fr 1fr', alignItems: 'start' }}>
        <div className="stack">
          <div className="map-wrap" style={{ height: 520 }} onWheel={onWheel}
            onMouseDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; }}
            onMouseMove={(e) => { if (drag.current) setView({ ...view, x: drag.current.vx + (e.clientX - drag.current.x) / view.k, y: drag.current.vy + (e.clientY - drag.current.y) / view.k }); }}
            onMouseUp={() => { drag.current = null; }} onMouseLeave={() => { drag.current = null; }}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
              <g transform={`translate(${W / 2} ${H / 2}) scale(${view.k}) translate(${-W / 2 + view.x} ${-H / 2 + view.y})`}>
                {paths.map((c, i) => <path key={i} d={c.d} className={`map-country ${playable.has(c.id) ? 'playable' : ''}`} onClick={() => { const cc = COUNTRIES.find((x) => x.isoNumeric === c.id); if (cc) setSel(CITIES.find((x) => x.countryId === cc.id)!.id); }}><title>{c.name}</title></path>)}
                {g.travel.visitedCities.length > 1 && pins.filter((x) => g.travel.visitedCities.includes(x.c.id) && x.c.id !== p.cityId).map(({ c, xy }) => { const h = projection([home.lon, home.lat])!; return <path key={`arc${c.id}`} d={`M${h[0]},${h[1]} Q${(h[0] + xy[0]) / 2},${Math.min(h[1], xy[1]) - 40} ${xy[0]},${xy[1]}`} fill="none" stroke="var(--accent)" strokeOpacity={0.35} strokeWidth={1.2 / view.k} strokeDasharray={`${4 / view.k} ${4 / view.k}`} />; })}
                {pins.map(({ c, xy }) => {
                  const isHome = c.id === p.cityId;
                  const isSel = c.id === sel;
                  const visited = g.travel.visitedCities.includes(c.id);
                  const r = (isHome || isSel ? 5.5 : c.kind === 'city' ? 3.4 : 2.6) / Math.sqrt(view.k);
                  return (
                    <g key={c.id} className="map-pin" transform={`translate(${xy[0]} ${xy[1]})`} onClick={(e) => { e.stopPropagation(); setSel(c.id); }}>
                      {(isHome || isSel) && <circle r={r * 2.4} fill={isHome ? 'var(--good)' : 'var(--accent)'} opacity={0.22} />}
                      <circle className="dot" r={r} fill={isHome ? 'var(--good)' : isSel ? 'var(--accent)' : visited ? 'var(--warn)' : 'var(--text)'} stroke="var(--map-sea)" strokeWidth={1 / view.k} />
                      {(view.k > 2.2 || isHome || isSel) && <text className="map-label" y={-r * 1.8} textAnchor="middle" style={{ fontSize: 10 / Math.sqrt(view.k) }}>{c.name}</text>}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
          <div className="row small faint"><span className="row"><span style={{ width: 9, height: 9, borderRadius: 9, background: 'var(--good)' }} /> Home</span><span className="row"><span style={{ width: 9, height: 9, borderRadius: 9, background: 'var(--warn)' }} /> Visited</span><span className="row"><span style={{ width: 9, height: 9, borderRadius: 9, background: 'var(--accent)' }} /> Selected</span><span>Scroll to zoom · drag to pan · click a country or pin</span></div>
          <EconomyCard />
        </div>

        <div className="stack">
          <Card className="hero">
            <div className="tiny faint bold" style={{ letterSpacing: '.1em' }}>{city.kind.toUpperCase()} · {country.name.toUpperCase()}</div>
            <h2>{city.name}</h2>
            <p className="small muted" style={{ marginTop: 4 }}>{city.blurb}</p>
            <div className="row wrap" style={{ marginTop: 10 }}>
              {sel === p.cityId && <Chip tone="good"><Home size={12} />You live here</Chip>}
              {g.travel.visitedCities.includes(sel) && sel !== p.cityId && <Chip tone="warn">Visited</Chip>}
              <Chip>{(city.population / 1e6 >= 1 ? `${(city.population / 1e6).toFixed(1)}M` : `${Math.round(city.population / 1000)}k`)} people</Chip>
              <Chip>{city.climate}</Chip>
              {sel !== p.cityId && <Chip>{Math.round(distanceKm(home, city)).toLocaleString()} km away</Chip>}
            </div>
            <div className="grid g3" style={{ marginTop: 14 }}>
              <Stat label="Cost of living" value={Math.round(country.col * city.col * 100)} />
              <Stat label="Wages" value={Math.round(country.wage * city.wage * 100)} />
              <Stat label="Safety" value={city.safety} />
            </div>
            <div className="kv small" style={{ marginTop: 12 }}>
              <dt>Home prices</dt><dd>{fmtMoney(g, city.sqm * g.economy.priceIndex * (g.economy.propertyIndex[sel] ?? 1))}/m²</dd>
              <dt>Currency</dt><dd>{country.currency}</dd>
              <dt>Healthcare</dt><dd>{country.healthcare}</dd>
              <dt>Top income tax</dt><dd>{(country.tax.brackets[country.tax.brackets.length - 1][1] * 100).toFixed(0)}%</dd>
              <dt>Languages</dt><dd>{country.languages.join(', ')}</dd>
              <dt>Strong industries</dt><dd>{city.industries.join(', ')}</dd>
            </div>
            <p className="small" style={{ marginTop: 10 }}>{country.culture}</p>
            <div className="row wrap" style={{ marginTop: 8 }}>{city.places.map((pl) => <Chip key={pl}>{pl}</Chip>)}</div>
          </Card>
          {sel !== p.cityId && (
            <Card title="Go there" icon={<Plane size={16} />} iconTone="info">
              <div className={`notice ${imm.allowed ? 'good' : 'warn'} small`}>{imm.allowed ? <>You can live and work here: <b>{imm.route}</b>.</> : <>Immigration: {imm.route}</>}</div>
              <div className="row wrap" style={{ marginTop: 10 }}>
                <button className="btn primary" onClick={() => setTrip(true)}><Plane size={15} /> Plan a trip</button>
                <button className="btn" onClick={() => { Career.browseCity(g, sel); useUI.getState().set({ page: 'career' }); useUI.getState().toast({ text: `Switch the job market city to ${city.name} to see its openings.`, tone: 'neutral' }); }}><Briefcase size={15} /> Jobs here</button>
                <button className="btn" disabled={!imm.allowed} onClick={() => setMove(true)}><Package size={15} /> Move here</button>
              </div>
            </Card>
          )}
          <Card title="Travel log" icon={<Globe2 size={16} />}>
            {g.travel.trips.length === 0 ? <Empty>No trips yet. The world is waiting.</Empty> : g.travel.trips.slice(0, 8).map((t, i) => <div key={i} className="list-item small"><MapPin size={14} className="faint" /><span className="grow">{getCity(t.cityId).name}, {getCountry(getCity(t.cityId).countryId).name}</span><span className="muted">{formatDate(t.startDay, 'short')} · {t.endDay - t.startDay}d</span></div>)}
            <div className="tiny faint" style={{ marginTop: 8 }}>{g.travel.visitedCities.length} cities visited.</div>
          </Card>
        </div>
      </div>
      {trip && <TripModal city={city} onClose={() => setTrip(false)} />}
      {move && (
        <Modal title={`Move to ${city.name}?`} icon={<Package size={18} />} onClose={() => setMove(false)} footer={<><button className="btn ghost" onClick={() => setMove(false)}>Cancel</button><button className="btn primary" onClick={() => { const r = act(() => World.relocate(g, sel), { modal: true }); if (r?.ok) setMove(false); }}>Relocate</button></>}>
          <div className="stack small">
            <p>You’ll move your household to {city.name}, {country.name}, into temporary housing while you find a proper home.</p>
            {p.job && !p.job.remote && <div className="notice warn">You will have to leave your job as {p.job.title}. (Accept a job offer in {city.name} first to move with a job.)</div>}
            <p className="muted">Your friends and family stay behind — relationships need more effort across distance (calls instead of visits). Costs of living and salaries will change.</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

function TripModal({ city, onClose }: { city: City; onClose: () => void }) {
  const g = useGame();
  const [days, setDays] = useState(7);
  const [style, setStyle] = useState<World.TripStyle>('standard');
  const [family, setFamily] = useState(false);
  const hs = Core.householdSize(g);
  const companions = family ? hs.adults - 1 + hs.children : 0;
  const q = World.tripQuote(g, city.id, days, style, companions);
  const blocked = World.travelBlocked(g, city.id, days);
  return (
    <Modal title={`Trip to ${city.name}`} icon={<Plane size={18} />} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!!blocked} onClick={() => { const r = act(() => World.takeTrip(g, city.id, days, style, family)); if (r?.ok) onClose(); }}>Book for {fmtMoney(g, q.total)}</button></>}>
      <div className="stack">
        <div><div className="row between small"><b>Duration</b><span>{days} days</span></div><Slider value={days} min={2} max={30} onChange={setDays} /></div>
        <Segmented value={style} onChange={setStyle} items={[{ id: 'budget', label: 'Backpacker' }, { id: 'standard', label: 'Comfortable' }, { id: 'luxury', label: 'Luxury' }]} />
        {hs.adults + hs.children > 1 && <label className="row small"><input type="checkbox" checked={family} onChange={(e) => setFamily(e.target.checked)} /> Bring your household ({hs.adults - 1 + hs.children} people) — strengthens family bonds</label>}
        <div className="kv"><dt>Travel ({q.km.toLocaleString()} km)</dt><dd>{fmtMoney(g, q.transport)}</dd><dt>Accommodation</dt><dd>{fmtMoney(g, q.lodging)}</dd><dt>Food & fun</dt><dd>{fmtMoney(g, q.spending)}</dd><dt>Total</dt><dd>{fmtMoney(g, q.total)}</dd></div>
        {blocked && <div className="notice warn small">{blocked}</div>}
        <div className="tiny faint">Holidays slash stress and lift happiness. Employed? Each trip uses paid vacation days.</div>
      </div>
    </Modal>
  );
}

function EconomyCard() {
  const g = useGame();
  const e = g.economy;
  const hist = e.history.slice(-120);
  return (
    <Card title="Global economy" icon={<TrendingDown size={16} />} iconTone={e.phase === 'recession' ? 'bad' : 'good'} actions={<Chip tone={e.phase === 'recession' ? 'bad' : e.phase === 'expansion' ? 'good' : 'warn'}>{Economy.economyLabel(g)}</Chip>}>
      <div className="grid g4">
        <Stat label="Inflation" value={`${(e.inflation * 100).toFixed(1)}%`} />
        <Stat label="Interest rate" value={`${(e.interestRate * 100).toFixed(2)}%`} />
        <Stat label="Unemployment" value={`${(e.unemployment * 100).toFixed(1)}%`} />
        <Stat label="Price level" value={`×${e.priceIndex.toFixed(2)}`} />
      </div>
      {hist.length > 2 && <div style={{ marginTop: 12 }}><LineChart data={hist.map((h) => h.unemployment * 100)} height={110} color="var(--warn)" format={(v) => `${v.toFixed(1)}% unemployment`} labels={hist.map((h) => formatDate(h.day, 'month'))} /></div>}
      <div className="tiny faint" style={{ marginTop: 6 }}>Recessions cut job openings, raise layoff risk, hit stocks and property, and squeeze businesses.</div>
    </Card>
  );
}
