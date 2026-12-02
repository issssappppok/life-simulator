import { useState } from 'react';
import { House, Key, Hammer, Sofa, MapPin, Building2, Home, BadgeDollarSign } from 'lucide-react';
import { Core, Housing, Happiness, formatDate, fmtMoney, type Property } from '../engineExtras';
import { useGame, act } from '../store';
import { Card, Chip, Empty, Meter, PageHead, Stat, Tabs, Slider, Segmented, Modal } from '../components/ui';
import { FURNITURE_SLOTS, FURNITURE_TIERS, RENOVATIONS, HOUSE_PLANS, PROPERTY_KINDS } from '../../engine/data/assets';
import { getCity } from '../../engine/data/world';

export function PropertiesPage() {
  const g = useGame();
  const p = Core.player(g);
  const [tab, setTab] = useState<'home' | 'owned' | 'market'>('home');
  const owned = Object.values(g.properties).filter((x) => x.ownership === 'owned');
  return (
    <div className="page">
      <PageHead title="Properties" sub={`Housing market in ${getCity(p.cityId).name} · property index ${((g.economy.propertyIndex[p.cityId] ?? 1) * 100).toFixed(0)}`} actions={<Tabs value={tab} onChange={setTab} items={[{ id: 'home', label: 'My home', icon: <House size={15} /> }, { id: 'owned', label: 'Portfolio', icon: <Building2 size={15} />, count: owned.length || undefined }, { id: 'market', label: 'Market', icon: <Key size={15} /> }]} />} />
      {tab === 'home' && <HomeTab />}
      {tab === 'owned' && <OwnedTab />}
      {tab === 'market' && <MarketTab />}
    </div>
  );
}

function HomeTab() {
  const g = useGame();
  const p = Core.player(g);
  const res = g.residenceId ? g.properties[g.residenceId] : null;
  const age = Core.ageOf(g, p);
  const comfort = Happiness.homeComfort(g);
  if (!res) return <Card><Empty>No residence.</Empty></Card>;
  const isFamily = res.ownership === 'family';
  return (
    <div className="grid" style={{ gridTemplateColumns: '1.3fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <Card className="hero">
          <div className="tiny faint bold" style={{ letterSpacing: '.1em' }}>{isFamily ? 'LIVING WITH FAMILY' : res.ownership === 'owned' ? 'YOUR PROPERTY' : 'RENTING'}</div>
          <h2>{res.name}</h2>
          <div className="row wrap" style={{ marginTop: 6 }}><Chip><MapPin size={12} />{res.neighborhood}, {getCity(res.cityId).name}</Chip><Chip>{PROPERTY_KINDS.find((k) => k.id === res.kind)?.label}</Chip><Chip>{res.sizeSqm} m²</Chip><Chip>{res.bedrooms} bedrooms</Chip></div>
          <div className="grid g3" style={{ marginTop: 16 }}>
            {res.ownership === 'rented' ? <Stat label="Rent" value={fmtMoney(g, res.rent)} delta={<span className="muted">per month</span>} /> : <Stat label="Value" value={fmtMoney(g, res.value, true)} />}
            <Stat label="Comfort" value={Math.round(comfort)} />
            {res.leaseEndDay ? <Stat label="Lease ends" value={formatDate(res.leaseEndDay, 'short')} /> : <Stat label="Since" value={formatDate(res.purchaseDay, 'month')} />}
          </div>
          <div className="grid g2" style={{ marginTop: 14 }}><Meter label="Condition" value={res.condition} /><Meter label="Quality" value={res.quality} /></div>
          {isFamily && age >= 18 && <div className="notice" style={{ marginTop: 12 }}>You live with your family — cheap, but at some point you’ll want your own place. Browse the Market tab.</div>}
          {!isFamily && age >= 18 && <button className="btn sm ghost" style={{ marginTop: 12 }} onClick={() => { if (window.confirm('Move back in with your parents?')) act(() => Housing.moveBackHome(g)); }}><Home size={14} /> Move back with parents</button>}
        </Card>
        {res.ownership === 'owned' && <Renovations prop={res} />}
      </div>
      {!isFamily ? (
        <Card title="Furnishing & décor" icon={<Sofa size={16} />} iconTone="pink">
          <div className="small faint" style={{ marginBottom: 8 }}>Furniture raises home comfort, which improves happiness every day.</div>
          {FURNITURE_SLOTS.map((s) => {
            const cur = res.furniture.find((f) => f.slot === s.slot);
            return (
              <div key={s.slot} className="list-item">
                <div className="grow"><b className="small">{s.label}</b><div className="tiny muted">{cur ? cur.name : 'Nothing yet'}</div></div>
                <div className="row" style={{ gap: 4 }}>
                  {FURNITURE_TIERS.map((t) => <button key={t.tier} className={`btn sm ${cur?.tier === t.tier ? 'good' : ''}`} disabled={cur?.tier === t.tier} title={`${t.label}: ${fmtMoney(g, Housing.furnitureQuote(g, s.slot, t.tier))}`} onClick={() => act(() => Housing.buyFurniture(g, s.slot, t.tier))}>{t.label[0]}{t.tier > 1 ? '+'.repeat(t.tier - 1) : ''}</button>)}
                </div>
              </div>
            );
          })}
          <div className="tiny faint" style={{ marginTop: 6 }}>B = basic, M+ = mid-range, P++ = premium, D+++ = designer. Hover for prices.</div>
        </Card>
      ) : <Card><Empty icon={<Sofa size={26} />}>Your parents decide how the family home is furnished.</Empty></Card>}
    </div>
  );
}

function Renovations({ prop }: { prop: Property }) {
  const g = useGame();
  if (prop.kind === 'land') return null;
  return (
    <Card title="Renovate" icon={<Hammer size={16} />} iconTone="warn">
      {RENOVATIONS.map((r) => {
        const price = Core.cost(g, (r.flat ?? 0) + r.costPerSqm * prop.sizeSqm, prop.cityId);
        return <div key={r.id} className="list-item"><div className="grow"><b className="small">{r.name}</b><div className="tiny muted">+{r.condition} condition · +{r.quality} quality{r.months ? ` · ${r.months} month(s) of disruption` : ''}</div></div><button className="btn sm" onClick={() => act(() => Housing.renovate(g, prop.id, r.id))}>{fmtMoney(g, price, true)}</button></div>;
      })}
    </Card>
  );
}

function OwnedTab() {
  const g = useGame();
  const owned = Object.values(g.properties).filter((x) => x.ownership === 'owned');
  const [build, setBuild] = useState<Property | null>(null);
  const [reno, setReno] = useState<Property | null>(null);
  if (!owned.length) return <Card><Empty icon={<Building2 size={28} />}>You don’t own any property yet. Buying builds equity — but comes with mortgages, taxes and repairs.</Empty></Card>;
  return (
    <div className="grid g-auto">
      {owned.map((x) => {
        const mortgage = g.finances.loans.find((l) => l.collateralId === x.id);
        const equity = x.value - (mortgage?.balance ?? 0);
        const isHome = g.residenceId === x.id;
        return (
          <Card key={x.id} title={x.name} icon={<House size={16} />} actions={isHome ? <Chip tone="good">Home</Chip> : x.tenant ? <Chip tone="info">Rented out</Chip> : x.construction ? <Chip tone="warn">Under construction</Chip> : <Chip>Vacant</Chip>}>
            <div className="kv small">
              <dt>Market value</dt><dd>{fmtMoney(g, x.value)}</dd>
              <dt>Bought for</dt><dd>{x.purchasePrice ? fmtMoney(g, x.purchasePrice) : 'Inherited'}</dd>
              {mortgage && <><dt>Mortgage</dt><dd className="bad">{fmtMoney(g, mortgage.balance)}</dd></>}
              <dt>Equity</dt><dd className="good">{fmtMoney(g, equity)}</dd>
              {x.tenant && <><dt>Tenant</dt><dd>{x.tenant.name} · {fmtMoney(g, x.tenant.rent)}/mo</dd></>}
              {x.construction && <><dt>Completion</dt><dd>{formatDate(x.construction.completeDay, 'short')}</dd></>}
            </div>
            {x.kind !== 'land' && <div style={{ marginTop: 10 }}><Meter label="Condition" value={x.condition} thin /></div>}
            <div className="row wrap" style={{ marginTop: 12 }}>
              {!isHome && x.kind !== 'land' && !x.tenant && !x.construction && <button className="btn sm" onClick={() => act(() => Housing.moveInto(g, x.id))}>Move in</button>}
              {!isHome && x.kind !== 'land' && !x.construction && (x.tenant ? <button className="btn sm" onClick={() => act(() => Housing.endTenancy(g, x.id))}>End tenancy</button> : <button className="btn sm" onClick={() => act(() => Housing.findTenant(g, x.id))}><Key size={13} /> Rent out (~{fmtMoney(g, Housing.marketRent(g, x))}/mo)</button>)}
              {x.kind === 'land' && !x.construction && <button className="btn sm primary" onClick={() => setBuild(x)}><Hammer size={13} /> Build a house</button>}
              {x.kind !== 'land' && <button className="btn sm" onClick={() => setReno(x)}><Hammer size={13} /> Renovate</button>}
              {!isHome && <button className="btn sm danger" onClick={() => { if (window.confirm(`Sell ${x.name} for around ${fmtMoney(g, x.value)}?`)) act(() => Housing.sellProperty(g, x.id), { modal: true }); }}><BadgeDollarSign size={13} /> Sell</button>}
            </div>
          </Card>
        );
      })}
      {build && (
        <Modal title="Build a house" icon={<Hammer size={18} />} onClose={() => setBuild(null)}>
          {HOUSE_PLANS.map((h) => {
            const price = Core.cost(g, h.size * h.costPerSqm, build.cityId);
            return (
              <div key={h.id} className="list-item">
                <div className="grow"><b>{h.name}</b><div className="small muted">{h.size} m² · {h.bedrooms} bedrooms · ~{h.months} months · {fmtMoney(g, price)}</div></div>
                <button className="btn sm" onClick={() => { act(() => Housing.buildHouse(g, build.id, h.id, 'cash')); setBuild(null); }}>Cash</button>
                <button className="btn sm" onClick={() => { act(() => Housing.buildHouse(g, build.id, h.id, 'loan')); setBuild(null); }}>Loan</button>
              </div>
            );
          })}
        </Modal>
      )}
      {reno && <Modal title={`Renovate ${reno.name}`} onClose={() => setReno(null)}><Renovations prop={reno} /></Modal>}
    </div>
  );
}

function MarketTab() {
  const g = useGame();
  const p = Core.player(g);
  const [mode, setMode] = useState<'rented' | 'owned'>('rented');
  const [hood, setHood] = useState('all');
  const [buying, setBuying] = useState<Property | null>(null);
  Housing.ensureListings(g, p.cityId);
  const city = getCity(p.cityId);
  const list = g.propertyMarket.listings.filter((l) => l.ownership === mode && (hood === 'all' || l.neighborhood === hood)).sort((a, b) => (mode === 'rented' ? a.rent - b.rent : a.value - b.value));
  const age = Core.ageOf(g, p);
  return (
    <div className="stack">
      <div className="row wrap">
        <Segmented value={mode} onChange={setMode} items={[{ id: 'rented', label: 'To rent' }, { id: 'owned', label: 'For sale' }]} />
        <select className="select" style={{ width: 220 }} value={hood} onChange={(e) => setHood(e.target.value)}><option value="all">All neighbourhoods</option>{city.neighborhoods.map((n) => <option key={n.id} value={n.name}>{n.name}</option>)}</select>
        <span className="small faint">New listings appear monthly.</span>
      </div>
      <div className="grid g3">{city.neighborhoods.map((n) => <div key={n.id} className={`card tight hover ${hood === n.name ? 'selected' : ''}`} onClick={() => setHood(hood === n.name ? 'all' : n.name)}><b className="small">{n.name}</b><div className="tiny muted">{n.vibe}</div><div className="row wrap" style={{ marginTop: 6 }}><Chip>{n.commuteMin} min commute</Chip><Chip tone={n.safety > 75 ? 'good' : n.safety > 55 ? '' : 'warn'}>Safety {n.safety}</Chip><Chip>×{n.priceMult.toFixed(2)} price</Chip></div></div>)}</div>
      {age < 18 && <div className="notice warn">You must be 18 to rent or buy.</div>}
      <div className="grid g-auto">
        {list.map((l) => (
          <div key={l.id} className="card tight">
            <div className="row between"><b className="small">{l.name}</b><Chip>{l.sizeSqm} m²</Chip></div>
            <div className="row wrap" style={{ margin: '6px 0' }}><Chip>{l.bedrooms} bed</Chip><Chip tone={l.condition > 70 ? 'good' : l.condition > 45 ? '' : 'warn'}>Condition {l.condition}</Chip><Chip>Quality {l.quality}</Chip></div>
            <div className="row between" style={{ marginTop: 8 }}>
              {mode === 'rented' ? <><span className="num bold" style={{ fontSize: 18 }}>{fmtMoney(g, l.rent)}<span className="small muted">/mo</span></span><button className="btn sm primary" disabled={age < 18} onClick={() => { if (window.confirm(`Sign a 12-month lease at ${fmtMoney(g, l.rent)}/month? Deposit: ${fmtMoney(g, l.rent * 2)}.`)) act(() => Housing.rentProperty(g, l.id), { modal: true }); }}>Rent</button></>
                : <><span className="num bold" style={{ fontSize: 18 }}>{fmtMoney(g, l.value)}</span><button className="btn sm primary" disabled={age < 18} onClick={() => setBuying(l)}>Buy…</button></>}
            </div>
          </div>
        ))}
      </div>
      {buying && <BuyModal prop={buying} onClose={() => setBuying(null)} />}
    </div>
  );
}

function BuyModal({ prop, onClose }: { prop: Property; onClose: () => void }) {
  const g = useGame();
  const [down, setDown] = useState(g.meta.mode === 'realistic' ? 20 : 20);
  const [years, setYears] = useState(25);
  const [mortgage, setMortgage] = useState(true);
  const [moveIn, setMoveIn] = useState(prop.kind !== 'land');
  const fees = Housing.closingCosts(g, prop.value, prop.cityId);
  const q = Housing.mortgageQuote(g, prop.value, down / 100, years);
  return (
    <Modal title={`Buy ${prop.name}`} icon={<House size={18} />} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary" disabled={mortgage && !q.approved} onClick={() => { const r = act(() => Housing.buyProperty(g, prop.id, { downPct: down / 100, years, mortgage, moveIn }), { modal: true }); if (r && r.ok) onClose(); }}>Buy</button></>}>
      <div className="stack">
        <div className="kv"><dt>Price</dt><dd>{fmtMoney(g, prop.value)}</dd><dt>Closing costs & taxes</dt><dd>{fmtMoney(g, fees)}</dd><dt>Your cash</dt><dd>{fmtMoney(g, Core.liquid(g))}</dd></div>
        <Segmented value={mortgage ? 'm' : 'c'} onChange={(v) => setMortgage(v === 'm')} items={[{ id: 'm', label: 'With a mortgage' }, { id: 'c', label: 'Pay cash' }]} />
        {mortgage && (
          <>
            <div><div className="row between small"><b>Down payment</b><span className="num">{down}% · {fmtMoney(g, prop.value * down / 100)}</span></div><Slider value={down} min={5} max={60} onChange={setDown} /></div>
            <div><div className="row between small"><b>Term</b><span className="num">{years} years</span></div><Slider value={years} min={10} max={35} step={5} onChange={setYears} /></div>
            <div className={`notice ${q.approved ? 'good' : 'bad'}`}>{q.approved ? <>Mortgage of <b>{fmtMoney(g, q.principal)}</b> at <b>{(q.rate * 100).toFixed(2)}%</b>: <b>{fmtMoney(g, q.payment)}/month</b>. Total interest ≈ {fmtMoney(g, q.payment * years * 12 - q.principal)}.</> : q.reason}</div>
          </>
        )}
        {prop.kind !== 'land' && <label className="row small"><input type="checkbox" checked={moveIn} onChange={(e) => setMoveIn(e.target.checked)} /> Move in after purchase</label>}
        <div className="tiny faint">Owners also pay property tax, maintenance and insurance every month. Property values follow the local market and the economy.</div>
      </div>
    </Modal>
  );
}
