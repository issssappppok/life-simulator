// Vehicles: dealership (new & used), financing, maintenance, upgrades,
// insurance, depreciation, accidents and breakdowns.
import { fmtMoney } from '../format';
import type { ActionResult, GameState, Vehicle } from '../types';
import { chance, pick, rand, randInt } from '../rng';
import { clamp, newId } from '../util';
import { dateOf } from '../time';
import { getCity, getCountry } from '../data/world';
import { VEHICLE_MODELS, VEHICLE_UPGRADES, type VehicleModel } from '../data/assets';
import { ageOf, canAfford, charge, cost, earn, log, moodlet, player, skill, stat } from './core';
import { takeLoan } from './finance';

export function carPriceMult(g: GameState): number {
  const c = getCountry(getCity(player(g).cityId).countryId);
  if (c.id === 'sg') return 2.8;
  if (['br', 'in', 'tr', 'dz', 'eg', 'ng'].includes(c.id)) return 1.15;
  return Math.pow(c.col, 0.2);
}

export function newPrice(g: GameState, m: VehicleModel) {
  return Math.round(m.price * g.economy.priceIndex * carPriceMult(g));
}

function usedValue(newP: number, age: number, condition: number, category: string) {
  const dep = category === 'ev' ? 0.82 : category === 'luxury' || category === 'supercar' ? 0.84 : category === 'bicycle' ? 0.88 : 0.86;
  return Math.round(newP * Math.pow(dep, age) * (0.6 + condition / 250));
}

export interface DealerListing { id: string; modelId: string; year: number; condition: number; mileageKm: number; price: number; isNew: boolean; }

export function dealership(g: GameState): DealerListing[] {
  const key = `${dateOf(g.day).y}-${dateOf(g.day).m}`;
  const cached = g.flags.dealership as { key: string; listings: DealerListing[] } | undefined;
  if (cached && cached.key === key) return cached.listings;
  const y = dateOf(g.day).y;
  const listings: DealerListing[] = VEHICLE_MODELS.map((m) => ({ id: newId(g, 'd'), modelId: m.id, year: y, condition: 100, mileageKm: 0, price: newPrice(g, m), isNew: true }));
  for (let i = 0; i < 10; i++) {
    const m = pick(g, VEHICLE_MODELS.filter((x) => x.category !== 'supercar' || chance(g, 0.2)));
    const age = randInt(g, 1, 14);
    const condition = randInt(g, 35, 92);
    listings.push({ id: newId(g, 'd'), modelId: m.id, year: y - age, condition, mileageKm: age * randInt(g, 7000, 18000), price: usedValue(newPrice(g, m), age, condition, m.category), isNew: false });
  }
  g.flags.dealership = { key, listings };
  return listings;
}

export function buyVehicle(g: GameState, listingId: string, financing: 'cash' | 'loan', months = 60): ActionResult {
  const p = player(g);
  const listing = dealership(g).find((l) => l.id === listingId);
  if (!listing) return { ok: false, message: 'This vehicle has been sold.' };
  const m = VEHICLE_MODELS.find((x) => x.id === listing.modelId)!;
  if (m.needsLicense && ageOf(g, p) < 16) return { ok: false, message: 'You are too young to own a motor vehicle.' };
  if (!m.needsLicense && ageOf(g, p) < 6) return { ok: false, message: 'You are too young.' };
  const name = `${listing.isNew ? '' : `${listing.year} `}${m.make} ${m.model}`;
  const id = newId(g, 'v');
  let loanId: string | null = null;
  if (financing === 'loan') {
    const down = Math.round(listing.price * 0.1);
    if (!canAfford(g, down)) return { ok: false, message: `You need a ${fmtMoney(g, down)} down payment.` };
    const r = takeLoan(g, 'auto', listing.price - down, months, { label: `Car loan – ${name}`, collateralId: id, disburse: false });
    if (!r.ok) return r;
    loanId = r.loan!.id;
    charge(g, down, `Down payment – ${name}`, 'transport');
  } else {
    if (!canAfford(g, listing.price)) return { ok: false, message: `You need ${fmtMoney(g, listing.price)}.` };
    charge(g, listing.price, `Bought ${name}`, 'transport');
  }
  const v: Vehicle = { id, modelId: m.id, name, category: m.category, year: listing.year, value: listing.price, purchasePrice: listing.price, purchaseDay: g.day, condition: listing.condition, mileageKm: listing.mileageKm, upgrades: [], insured: m.needsLicense, loanId };
  g.vehicles[id] = v;
  const cached = g.flags.dealership as { key: string; listings: DealerListing[] };
  cached.listings = cached.listings.filter((l) => l.id !== listingId || l.isNew);
  stat(g, 'vehiclesBought');
  moodlet(g, 'new_vehicle', `New ${m.category === 'bicycle' ? 'bike' : 'wheels'}`, 6 + Math.round(m.prestige / 15), 45);
  log(g, `Bought a ${name}.`, 'money', 2);
  if (m.needsLicense && !g.flags.driversLicense) return { ok: true, message: `You bought a ${name} — but you don’t have a licence yet. Take driving lessons (Education → Courses).`, tone: 'neutral' };
  return { ok: true, message: `You drove away in your ${name}!`, tone: 'good' };
}

export function sellVehicle(g: GameState, id: string): ActionResult {
  const v = g.vehicles[id];
  if (!v) return { ok: false, message: 'Not found.' };
  const offer = Math.round(v.value * (0.85 + rand(g) * 0.08));
  let net = offer;
  if (v.loanId) {
    const loan = g.finances.loans.find((l) => l.id === v.loanId);
    if (loan) { net -= Math.ceil(loan.balance); g.finances.loans = g.finances.loans.filter((l) => l !== loan); }
  }
  delete g.vehicles[id];
  if (net >= 0) earn(g, net, `Sold ${v.name}`, 'transport');
  else charge(g, -net, `Loan shortfall on ${v.name}`, 'transport');
  if (g.habits.commute === 'car' && !Object.values(g.vehicles).some((x) => VEHICLE_MODELS.find((m) => m.id === x.modelId)?.needsLicense)) g.habits.commute = 'transit';
  return { ok: true, message: `Sold your ${v.name} for ${fmtMoney(g, offer)}${v.loanId ? ` (after paying off the loan you received ${fmtMoney(g, net)})` : ''}.`, tone: 'neutral' };
}

export function repairQuote(g: GameState, v: Vehicle) {
  return Math.round((100 - v.condition) * v.value * 0.0025 + cost(g, v.category === 'bicycle' ? 20 : 120));
}

export function repairVehicle(g: GameState, id: string): ActionResult {
  const v = g.vehicles[id];
  if (!v) return { ok: false, message: 'Not found.' };
  if (v.condition >= 98) return { ok: false, message: 'It’s already in great shape.' };
  const price = repairQuote(g, v);
  if (!canAfford(g, price, true)) return { ok: false, message: `The service costs ${fmtMoney(g, price)}.` };
  charge(g, price, `Service & repairs – ${v.name}`, 'transport');
  v.condition = 100;
  return { ok: true, message: `Your ${v.name} was fully serviced.`, tone: 'good' };
}

export function upgradeVehicle(g: GameState, id: string, upgradeId: string): ActionResult {
  const v = g.vehicles[id];
  const u = VEHICLE_UPGRADES.find((x) => x.id === upgradeId);
  if (!v || !u) return { ok: false, message: 'Invalid upgrade.' };
  if (v.category === 'bicycle' || v.category === 'ebike') return { ok: false, message: 'Not available for bicycles.' };
  if (v.upgrades.includes(upgradeId)) return { ok: false, message: 'Already installed.' };
  const price = cost(g, u.cost, undefined, false);
  if (!canAfford(g, price)) return { ok: false, message: `This upgrade costs ${fmtMoney(g, price)}.` };
  charge(g, price, `${u.name} – ${v.name}`, 'transport');
  v.upgrades.push(upgradeId);
  v.value += cost(g, u.valueAdd, undefined, false);
  moodlet(g, `upg_${upgradeId}`, 'Pimped my ride', 3, 20);
  return { ok: true, message: `${u.name} installed.`, tone: 'good' };
}

export function toggleInsurance(g: GameState, id: string): ActionResult {
  const v = g.vehicles[id];
  if (!v) return { ok: false, message: 'Not found.' };
  if (v.loanId && v.insured) return { ok: false, message: 'Your lender requires insurance while the loan is outstanding.' };
  v.insured = !v.insured;
  return { ok: true, message: v.insured ? 'Insurance activated.' : 'Insurance cancelled. Driving uninsured is illegal and risky.', tone: v.insured ? 'good' : 'bad' };
}

export function primaryCar(g: GameState): Vehicle | undefined {
  return Object.values(g.vehicles).filter((v) => VEHICLE_MODELS.find((m) => m.id === v.modelId)?.needsLicense).sort((a, b) => b.value - a.value)[0];
}

export function monthlyVehicles(g: GameState) {
  const p = player(g);
  for (const v of Object.values(g.vehicles)) {
    const m = VEHICLE_MODELS.find((x) => x.id === v.modelId);
    if (!m) continue;
    const age = dateOf(g.day).y - v.year;
    v.value = Math.max(cost(g, 150, undefined, false), Math.round(v.value * (1 - (m.category === 'ev' ? 0.017 : m.category === 'bicycle' ? 0.009 : 0.013))));
    v.condition = clamp(v.condition - (0.5 + age * 0.03) * (1.5 - m.reliability / 100));
    v.mileageKm += m.needsLicense ? (g.habits.commute === 'car' ? 1300 : 400) : 150;
  }
  const car = primaryCar(g);
  if (car && g.habits.commute === 'car' && g.flags.driversLicense) {
    const m = VEHICLE_MODELS.find((x) => x.id === car.modelId)!;
    const age = ageOf(g, p);
    let risk = 0.0035 * (1 + (40 - Math.min(40, skill(p, 'driving'))) / 30) * (age < 25 ? 1.7 : age > 78 ? 1.6 : 1);
    if (m.category === 'sports' || m.category === 'supercar' || car.upgrades.includes('tune')) risk *= 1.5;
    if (m.category === 'motorcycle') risk *= 2;
    if (g.habits.drinking === 'heavy') risk *= 2;
    if (p.traits.includes('impulsive')) risk *= 1.3;
    if (car.upgrades.includes('safety')) risk *= 0.8;
    if (chance(g, risk)) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'car_accident', params: { vehicleId: car.id } });
    if (car.condition < 40 && chance(g, (40 - car.condition) / 300)) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'breakdown', params: { vehicleId: car.id } });
    if (!car.insured && chance(g, 0.02)) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'uninsured_stop', params: { vehicleId: car.id } });
  }
  if (g.habits.commute === 'car' && car && !g.flags.driversLicense && chance(g, 0.04)) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'unlicensed_stop', params: {} });
  if (g.habits.commute === 'car' && car) {
    // Driving practice.
    p.skills.driving = clamp((p.skills.driving ?? 0) + 0.3 * (1 - (p.skills.driving ?? 0) / 100));
  }
  if (g.habits.commute === 'bike') p.health.fitness = clamp(p.health.fitness + 0.25);
}

export function hasMotorVehicle(g: GameState) { return !!primaryCar(g); }
export { VEHICLE_MODELS, stat };
