import { useState } from 'react';
import { Car, Bike, Bus, Footprints, Wrench, Shield, Sparkles, IdCard, Gauge } from 'lucide-react';
import { Core, Vehicles, Finance, Education, fmtMoney } from '../engineExtras';
import { useGame, act } from '../store';
import { Card, Chip, Empty, Meter, PageHead, Segmented, Modal, Slider } from '../components/ui';
import { VEHICLE_MODELS, VEHICLE_UPGRADES } from '../../engine/data/assets';
import { getCity, getCountry } from '../../engine/data/world';
import { goTo } from '../controls';

export function VehiclesPage() {
  const g = useGame();
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  const owned = Object.values(g.vehicles);
  const [cat, setCat] = useState('all');
  const [buying, setBuying] = useState<Vehicles.DealerListing | null>(null);
  const listings = Vehicles.dealership(g).filter((l) => cat === 'all' || (cat === 'bikes' ? ['bicycle', 'ebike'].includes(VEHICLE_MODELS.find((m) => m.id === l.modelId)!.category) : cat === 'moto' ? ['motorcycle', 'scooter'].includes(VEHICLE_MODELS.find((m) => m.id === l.modelId)!.category) : cat === 'used' ? !l.isNew : !['bicycle', 'ebike', 'motorcycle', 'scooter'].includes(VEHICLE_MODELS.find((m) => m.id === l.modelId)!.category)));
  const country = getCountry(getCity(p.cityId).countryId);
  const transport = Finance.vehicleMonthlyCosts(g).reduce((s, l) => s - l.amount, 0);
  const hasCar = !!Vehicles.primaryCar(g);
  return (
    <div className="page">
      <PageHead title="Vehicles & transport" sub="How you get around shapes your time, costs, fitness and risks." />
      <div className="grid" style={{ gridTemplateColumns: '1fr 1.4fr', alignItems: 'start' }}>
        <div className="stack">
          <Card title="Driving licence" icon={<IdCard size={16} />} iconTone={g.flags.driversLicense ? 'good' : 'warn'}>
            {g.flags.driversLicense ? <div className="row"><Chip tone="good">Licensed driver</Chip><span className="small muted">Driving skill {Math.round(p.skills.driving ?? 0)}</span></div> : (
              <div className="stack-sm">
                <div className="small muted">No licence. The driving age in {country.name} is {country.drivingAge}.</div>
                <button className="btn sm" disabled={age < country.drivingAge} onClick={() => act(() => Education.enrollCourse(g, 'driving_lessons'))}>Book driving lessons ({fmtMoney(g, Core.cost(g, 1200))})</button>
              </div>
            )}
          </Card>
          <Card title="Commute" icon={<Gauge size={16} />} iconTone="info">
            <Segmented value={g.habits.commute} onChange={(v) => act(() => { g.habits.commute = v; }, { silent: true })} items={[
              { id: 'walk', label: <><Footprints size={13} /> Walk</> }, { id: 'bike', label: <><Bike size={13} /> Bike</>, disabled: !owned.some((v) => ['bicycle', 'ebike'].includes(v.category)) },
              { id: 'transit', label: <><Bus size={13} /> Transit</> }, { id: 'car', label: <><Car size={13} /> Drive</> },
            ]} />
            <div className="small muted" style={{ marginTop: 10 }}>
              {g.habits.commute === 'walk' && 'Free and healthy, but slow.'}
              {g.habits.commute === 'bike' && 'Cheap, quick in cities and great for fitness.'}
              {g.habits.commute === 'transit' && `Monthly pass ≈ ${fmtMoney(g, Core.cost(g, 85))}. Reliable, a bit slower than driving.`}
              {g.habits.commute === 'car' && (hasCar ? (g.flags.driversLicense ? 'Fastest door-to-door — fuel, insurance, maintenance and accident risk included.' : '⚠️ Driving without a licence risks fines and a criminal record!') : 'No car — you’ll use taxis, which are expensive.')}
            </div>
            <div className="kv small" style={{ marginTop: 10 }}><dt>Transport costs</dt><dd>{fmtMoney(g, transport)}/month</dd><dt>Fuel price</dt><dd>{fmtMoney(g, country.fuelPrice * g.economy.priceIndex)}/litre</dd></div>
          </Card>
          <Card title="Your vehicles" icon={<Car size={16} />}>
            {owned.length === 0 ? <Empty>No vehicles.</Empty> : owned.map((v) => <OwnedVehicle key={v.id} id={v.id} />)}
          </Card>
        </div>
        <Card title="Dealership" icon={<Sparkles size={16} />} iconTone="warn" actions={<Segmented value={cat} onChange={setCat} items={[{ id: 'all', label: 'All' }, { id: 'cars', label: 'Cars' }, { id: 'moto', label: 'Motorbikes' }, { id: 'bikes', label: 'Bicycles' }, { id: 'used', label: 'Used' }]} />}>
          <div className="grid g2">
            {listings.map((l) => {
              const m = VEHICLE_MODELS.find((x) => x.id === l.modelId)!;
              return (
                <div key={l.id} className="card tight">
                  <div className="row between"><b className="small">{l.isNew ? '' : `${l.year} `}{m.make} {m.model}</b>{l.isNew ? <Chip tone="good">New</Chip> : <Chip>Used</Chip>}</div>
                  <div className="tiny muted" style={{ margin: '4px 0' }}>{m.description}</div>
                  <div className="row wrap"><Chip>{m.category}</Chip>{m.electric ? <Chip tone="info">Electric</Chip> : m.consumption ? <Chip>{m.consumption} L/100km</Chip> : null}<Chip>Safety {m.safety}</Chip>{!l.isNew && <Chip tone={l.condition > 70 ? 'good' : 'warn'}>Cond. {l.condition}</Chip>}{!l.isNew && <Chip>{Math.round(l.mileageKm / 1000)}k km</Chip>}</div>
                  <div className="row between" style={{ marginTop: 8 }}><span className="num bold" style={{ fontSize: 17 }}>{fmtMoney(g, l.price)}</span><button className="btn sm primary" disabled={age < (m.needsLicense ? 16 : 6)} onClick={() => setBuying(l)}>Buy…</button></div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
      {buying && <BuyVehicle listing={buying} onClose={() => setBuying(null)} />}
    </div>
  );
}

function BuyVehicle({ listing, onClose }: { listing: Vehicles.DealerListing; onClose: () => void }) {
  const g = useGame();
  const m = VEHICLE_MODELS.find((x) => x.id === listing.modelId)!;
  const [months, setMonths] = useState(60);
  const offer = Finance.loanOffer(g, 'auto', listing.price * 0.9, months);
  const canLoan = Core.ageOf(g, Core.player(g)) >= 18 && listing.price > Core.cost(g, 3000);
  return (
    <Modal title={`${m.make} ${m.model}`} icon={<Car size={18} />} onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      {canLoan && <button className="btn" disabled={!offer.approved} onClick={() => { const r = act(() => Vehicles.buyVehicle(g, listing.id, 'loan', months)); if (r?.ok) onClose(); }}>Finance (10% down)</button>}
      <button className="btn primary" onClick={() => { const r = act(() => Vehicles.buyVehicle(g, listing.id, 'cash')); if (r?.ok) onClose(); }}>Pay {fmtMoney(g, listing.price)}</button>
    </>}>
      <div className="stack">
        <p className="muted">{m.description}</p>
        {canLoan && <><div className="row between small"><b>Loan term</b><span>{months} months</span></div><Slider value={months} min={12} max={84} step={12} onChange={setMonths} />
        <div className={`notice ${offer.approved ? 'good' : 'bad'}`}>{offer.approved ? <>Car loan at {(offer.rate * 100).toFixed(2)}%: {fmtMoney(g, offer.payment)}/month.</> : offer.reason}</div></>}
        <div className="tiny faint">Running costs (fuel, insurance, maintenance) are billed monthly. Insurance is pricier for young drivers and after accidents.</div>
      </div>
    </Modal>
  );
}

function OwnedVehicle({ id }: { id: string }) {
  const g = useGame();
  const v = g.vehicles[id];
  const m = VEHICLE_MODELS.find((x) => x.id === v.modelId)!;
  const [upg, setUpg] = useState(false);
  return (
    <div className="list-item" style={{ alignItems: 'flex-start' }}>
      <span className="icon-chip">{['bicycle', 'ebike'].includes(m.category) ? <Bike size={16} /> : <Car size={16} />}</span>
      <div className="grow">
        <div className="row between"><b className="small">{v.name}</b><span className="num small">{fmtMoney(g, v.value)}</span></div>
        <div className="tiny muted">{Math.round(v.mileageKm / 1000)}k km{v.loanId ? ' · financed' : ''}{v.upgrades.length ? ` · ${v.upgrades.length} upgrade(s)` : ''}</div>
        <Meter value={v.condition} thin />
        <div className="row wrap" style={{ marginTop: 6 }}>
          <button className="btn sm" onClick={() => act(() => Vehicles.repairVehicle(g, id))}><Wrench size={12} /> Service ({fmtMoney(g, Vehicles.repairQuote(g, v))})</button>
          {m.needsLicense && <button className={`btn sm ${v.insured ? 'good' : 'danger'}`} onClick={() => act(() => Vehicles.toggleInsurance(g, id))}><Shield size={12} /> {v.insured ? 'Insured' : 'Uninsured'}</button>}
          {m.needsLicense && <button className="btn sm" onClick={() => setUpg(!upg)}>Upgrades</button>}
          <button className="btn sm ghost" onClick={() => { if (window.confirm(`Sell your ${v.name}?`)) act(() => Vehicles.sellVehicle(g, id)); }}>Sell</button>
        </div>
        {upg && <div className="row wrap" style={{ marginTop: 6 }}>{VEHICLE_UPGRADES.map((u) => <button key={u.id} className={`btn sm ${v.upgrades.includes(u.id) ? 'good' : ''}`} disabled={v.upgrades.includes(u.id)} onClick={() => act(() => Vehicles.upgradeVehicle(g, id, u.id))}>{u.name} · {fmtMoney(g, Core.cost(g, u.cost, undefined, false))}</button>)}</div>}
      </div>
    </div>
  );
}
void goTo;
