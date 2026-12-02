// Housing: listings, renting, buying with mortgages, selling, renovating,
// furnishing, landlording, building, and monthly property dynamics.
import { fmtMoney } from '../format';
import type { ActionResult, GameState, Property } from '../types';
import { chance, pick, rand, randInt, weightedPick } from '../rng';
import { clamp, newId } from '../util';
import { getCity, getCountry } from '../data/world';
import { FURNITURE_SLOTS, FURNITURE_TIERS, HOUSE_PLANS, PROPERTY_KINDS, RENOVATIONS } from '../data/assets';
import { ageOf, canAfford, charge, childrenOf, cost, earn, getRel, livesWithParents, log, moodlet, partnerOf, player, stat } from './core';
import { loanOffer, monthlyGrossIncome, takeLoan } from './finance';
import { randomName, cultureOf } from './person';

export function marketValue(g: GameState, cityId: string, hoodName: string, kindId: string, size: number, condition: number, quality: number): number {
  const city = getCity(cityId);
  const hood = city.neighborhoods.find((n) => n.name === hoodName) ?? city.neighborhoods[0];
  const kind = PROPERTY_KINDS.find((k) => k.id === kindId)!;
  const idx = g.economy.propertyIndex[cityId] ?? 1;
  return Math.round(size * city.sqm * hood.priceMult * kind.mult * (0.62 + condition * 0.0035 + quality * 0.003) * idx * g.economy.priceIndex);
}

export function marketRent(g: GameState, p: Property): number {
  const city = getCity(p.cityId);
  const yieldRate = city.sqm > 8000 ? 0.03 : city.sqm > 4000 ? 0.035 : 0.05;
  // Small units rent for more per m² (as in real markets).
  const smallUnit = 1 + Math.max(0, 40 - p.sizeSqm) / 40;
  return Math.round(((p.value * yieldRate) / 12) * smallUnit + cost(g, 60, p.cityId));
}

function makeProperty(g: GameState, cityId: string, kindId: string, ownership: Property['ownership']): Property {
  const city = getCity(cityId);
  const kind = PROPERTY_KINDS.find((k) => k.id === kindId)!;
  const hood = weightedPick(g, city.neighborhoods, (n) => (kindId === 'villa' || kindId === 'penthouse' ? n.priceMult : 1 / n.priceMult))!;
  const size = Math.round(kind.sizeRange[0] + rand(g) * (kind.sizeRange[1] - kind.sizeRange[0]));
  const bedrooms = randInt(g, kind.bedrooms[0], kind.bedrooms[1]);
  const condition = kindId === 'land' ? 100 : randInt(g, 30, 98);
  const quality = kindId === 'land' ? 0 : randInt(g, 25, kindId === 'villa' || kindId === 'penthouse' ? 98 : 85);
  const value = marketValue(g, cityId, hood.name, kindId, size, condition, quality);
  const label = kindId === 'land' ? `${size} m² building plot` : `${bedrooms ? `${bedrooms}-bed ` : ''}${kind.label}`;
  const prop: Property = {
    id: newId(g, 'h'), kind: kindId, name: `${label}, ${hood.name}`, cityId, neighborhood: hood.name, sizeSqm: size, bedrooms, condition, quality, value,
    purchasePrice: 0, purchaseDay: 0, ownership, rent: 0, tenant: null, furniture: [], renovations: [], construction: null, leaseEndDay: null,
  };
  prop.rent = marketRent(g, prop);
  return prop;
}

export function generatePropertyListings(g: GameState, cityId: string) {
  const city = getCity(cityId);
  const kinds = PROPERTY_KINDS.filter((k) => k.allowed.includes(city.kind));
  const out: Property[] = [];
  const rentKinds = kinds.filter((k) => !['land', 'farmhouse', 'villa'].includes(k.id));
  for (let i = 0; i < 9; i++) out.push(makeProperty(g, cityId, weightedPick(g, rentKinds, (k) => (k.id === 'apartment' ? 3 : k.id === 'studio' ? 2 : 1))!.id, 'rented'));
  for (let i = 0; i < 9; i++) out.push(makeProperty(g, cityId, weightedPick(g, kinds, (k) => (k.id === 'apartment' || k.id === 'house' ? 3 : k.id === 'villa' || k.id === 'penthouse' ? 0.6 : 1))!.id, 'owned'));
  g.propertyMarket = { refreshedDay: g.day, cityId, listings: out };
}

export function ensureListings(g: GameState, cityId: string) {
  if (g.propertyMarket.cityId !== cityId || g.day - g.propertyMarket.refreshedDay > 30) generatePropertyListings(g, cityId);
}

function moveHousehold(g: GameState, propId: string) {
  const p = player(g);
  const old = g.residenceId ? g.properties[g.residenceId] : null;
  if (old && old.ownership === 'rented' && old.id !== propId) {
    if (old.leaseEndDay && old.leaseEndDay > g.day) {
      charge(g, old.rent, 'Early lease termination fee', 'housing');
    }
    delete g.properties[old.id];
  }
  g.residenceId = propId;
  const prop = g.properties[propId];
  p.cityId = prop.cityId;
  const partner = partnerOf(g, p);
  if (partner && getRel(g, p.id, partner.id)?.livingTogether) partner.cityId = prop.cityId;
  for (const c of childrenOf(g, p)) if (c.householdWithPlayer) c.cityId = prop.cityId;
  stat(g, 'homesLived');
  moodlet(g, 'new_home', 'Moved into a new home', 8, 30);
}

export function rentProperty(g: GameState, listingId: string): ActionResult {
  const p = player(g);
  const l = g.propertyMarket.listings.find((x) => x.id === listingId && x.ownership === 'rented');
  if (!l) return { ok: false, message: 'Listing no longer available.' };
  if (ageOf(g, p) < 18) return { ok: false, message: 'You must be 18 to sign a lease.' };
  const deposit = l.rent * 2;
  if (!canAfford(g, deposit + l.rent)) return { ok: false, message: `You need ${fmtMoney(g, deposit + l.rent)} for the deposit and first month.` };
  const income = monthlyGrossIncome(g) + (g.finances.parentSupport ?? 0) + (g.finances.unemployment?.monthly ?? 0);
  const partner = partnerOf(g, p);
  const partnerIncome = partner && getRel(g, p.id, partner.id)?.livingTogether ? (partner.job?.salary ?? 0) / 12 : 0;
  const guarantor = (g.flags.familyTier ?? 2) >= 2 && ageOf(g, p) < 26 && !!(p.fatherId || p.motherId);
  if ((income + partnerIncome) * 0.4 < l.rent && g.finances.savings + g.finances.checking < l.rent * 12 && !guarantor) {
    return { ok: false, message: 'The landlord rejected you: rent must be under 40% of your income (or show 12 months’ rent in savings).', tone: 'bad' };
  }
  charge(g, deposit, 'Rental deposit', 'housing');
  g.flags.rentDeposit = deposit;
  const prop: Property = { ...l, ownership: 'rented', leaseEndDay: g.day + 365, purchaseDay: g.day };
  g.properties[prop.id] = prop;
  g.propertyMarket.listings = g.propertyMarket.listings.filter((x) => x.id !== listingId);
  const wasHome = livesWithParents(g);
  moveHousehold(g, prop.id);
  if (wasHome) { stat(g, 'movedOut'); log(g, `You moved out of your parents’ home into ${prop.name}.`, 'life', 3); }
  else log(g, `Signed a 12-month lease on ${prop.name} (${fmtMoney(g, prop.rent)}/month).`, 'life', 2);
  return { ok: true, message: `Welcome home! Rent is ${fmtMoney(g, prop.rent)}/month. Your deposit of ${fmtMoney(g, deposit)} will be returned when you leave.`, tone: 'good' };
}

export function closingCosts(g: GameState, price: number, cityId: string) {
  const c = getCountry(getCity(cityId).countryId);
  const transfer = ['gb', 'fr', 'de', 'es', 'it', 'be'].includes(c.id) ? 0.06 : c.id === 'sg' ? 0.08 : 0.03;
  return Math.round(price * transfer);
}

export function mortgageQuote(g: GameState, price: number, downPct: number, years: number) {
  const principal = Math.round(price * (1 - downPct));
  return { principal, ...loanOffer(g, 'mortgage', principal, years * 12) };
}

export function buyProperty(g: GameState, listingId: string, opts: { downPct: number; years: number; mortgage: boolean; moveIn: boolean }): ActionResult {
  const p = player(g);
  const l = g.propertyMarket.listings.find((x) => x.id === listingId && x.ownership === 'owned');
  if (!l) return { ok: false, message: 'Listing no longer available.' };
  if (ageOf(g, p) < 18) return { ok: false, message: 'You must be an adult to buy property.' };
  const fees = closingCosts(g, l.value, l.cityId);
  const minDown = g.meta.mode === 'realistic' ? 0.2 : 0.1;
  if (opts.mortgage) {
    if (opts.downPct < minDown) return { ok: false, message: `Lenders require at least ${minDown * 100}% down.` };
    const down = Math.round(l.value * opts.downPct);
    if (!canAfford(g, down + fees)) return { ok: false, message: `You need ${fmtMoney(g, down + fees)} for the deposit and closing costs.` };
    const q = mortgageQuote(g, l.value, opts.downPct, opts.years);
    if (!q.approved) return { ok: false, message: `Mortgage declined: ${q.reason}`, tone: 'bad' };
    charge(g, down + fees, `Deposit & closing costs – ${l.name}`, 'housing');
    const loan = takeLoan(g, 'mortgage', q.principal, opts.years * 12, { label: `Mortgage – ${l.name}`, collateralId: l.id, disburse: false });
    if (!loan.ok) return loan;
  } else {
    if (!canAfford(g, l.value + fees)) return { ok: false, message: `You need ${fmtMoney(g, l.value + fees)} to buy outright.` };
    charge(g, l.value + fees, `Purchase – ${l.name}`, 'housing');
  }
  const prop: Property = { ...l, ownership: 'owned', purchasePrice: l.value, purchaseDay: g.day, rent: 0 };
  g.properties[prop.id] = prop;
  g.propertyMarket.listings = g.propertyMarket.listings.filter((x) => x.id !== listingId);
  stat(g, 'propertiesBought');
  log(g, `🏠 Bought ${prop.name} for ${fmtMoney(g, prop.value)}.`, 'money', 3);
  moodlet(g, 'homeowner', 'Bought property', 14, 60);
  if (opts.moveIn && prop.kind !== 'land') moveHousehold(g, prop.id);
  return { ok: true, message: `Congratulations, you now own ${prop.name}!${opts.moveIn && prop.kind !== 'land' ? ' You moved in.' : ''}`, tone: 'good' };
}

export function moveInto(g: GameState, propId: string): ActionResult {
  const prop = g.properties[propId];
  if (!prop || prop.ownership !== 'owned') return { ok: false, message: 'You can only move into a property you own.' };
  if (prop.kind === 'land') return { ok: false, message: 'There is no house on this land yet.' };
  if (prop.construction) return { ok: false, message: 'Construction is not finished.' };
  if (prop.tenant) return { ok: false, message: 'A tenant lives there. End the tenancy first.' };
  if (g.residenceId === propId) return { ok: false, message: 'You already live here.' };
  if (prop.cityId !== player(g).cityId) return { ok: false, message: 'That property is in another city. Relocate first (World Map).' };
  moveHousehold(g, propId);
  return { ok: true, message: `You moved into ${prop.name}.`, tone: 'good' };
}

export function moveBackHome(g: GameState): ActionResult {
  const p = player(g);
  const parents = [p.fatherId, p.motherId].map((id) => (id ? g.people[id] : null)).filter((x) => x?.alive);
  if (!parents.length) return { ok: false, message: 'You have no parents to move back in with.' };
  if (parents[0]!.cityId !== p.cityId) return { ok: false, message: 'Your parents live in another city.' };
  if (livesWithParents(g)) return { ok: false, message: 'You already live with your parents.' };
  const old = g.residenceId ? g.properties[g.residenceId] : null;
  if (old?.ownership === 'rented') {
    if (old.leaseEndDay && old.leaseEndDay > g.day) charge(g, old.rent, 'Early lease termination fee', 'housing');
    if (g.flags.rentDeposit) { earn(g, g.flags.rentDeposit, 'Rental deposit returned', 'housing'); g.flags.rentDeposit = 0; }
    delete g.properties[old.id];
  }
  let home = Object.values(g.properties).find((x) => x.ownership === 'family');
  if (!home) return { ok: false, message: 'Your parents’ home is not available.' };
  g.residenceId = home.id;
  moodlet(g, 'boomerang', 'Moved back in with parents', -6, 60);
  log(g, 'You moved back in with your parents.', 'life', 2);
  return { ok: true, message: 'You moved back into your childhood bedroom. Cheaper — but less independent.', tone: 'neutral' };
}

export function sellProperty(g: GameState, propId: string): ActionResult {
  const prop = g.properties[propId];
  if (!prop || prop.ownership !== 'owned') return { ok: false, message: 'You do not own this.' };
  if (g.residenceId === propId) return { ok: false, message: 'You live here. Move somewhere else first.' };
  const price = Math.round(prop.value * (0.94 + rand(g) * 0.1));
  const agent = Math.round(price * 0.025);
  const mortgage = g.finances.loans.find((l) => l.collateralId === propId);
  let net = price - agent;
  if (mortgage) { net -= Math.ceil(mortgage.balance); g.finances.loans = g.finances.loans.filter((l) => l !== mortgage); }
  const gain = price - prop.purchasePrice;
  const cgt = gain > 0 && prop.purchasePrice > 0 ? Math.round(gain * getCountry(getCity(prop.cityId).countryId).capitalGains * 0.8) : 0;
  net -= cgt;
  delete g.properties[propId];
  earn(g, net, `Sale of ${prop.name}`, 'housing');
  stat(g, 'propertiesSold');
  log(g, `Sold ${prop.name} for ${fmtMoney(g, price)}${gain > 0 ? ` (profit ${fmtMoney(g, gain)})` : ''}.`, 'money', 2);
  return { ok: true, message: `Sold for ${fmtMoney(g, price)}. After agent fees${mortgage ? ', paying off the mortgage' : ''}${cgt ? ' and capital gains tax' : ''} you received ${fmtMoney(g, net)}.`, tone: net >= 0 ? 'good' : 'bad' };
}

export function renovate(g: GameState, propId: string, renoId: string): ActionResult {
  const prop = g.properties[propId];
  const reno = RENOVATIONS.find((r) => r.id === renoId);
  if (!prop || !reno) return { ok: false, message: 'Invalid renovation.' };
  if (prop.ownership !== 'owned') return { ok: false, message: 'Your landlord won’t allow renovations.' };
  if (prop.kind === 'land') return { ok: false, message: 'Build a house first.' };
  if (prop.renovations.includes(renoId) && ['pool', 'solar', 'kitchen', 'bathroom'].includes(renoId) && g.day - prop.purchaseDay < 3650) return { ok: false, message: 'You already did this recently.' };
  const price = cost(g, (reno.flat ?? 0) + reno.costPerSqm * prop.sizeSqm, prop.cityId);
  if (!canAfford(g, price, true)) return { ok: false, message: `This renovation costs ${fmtMoney(g, price)}.` };
  charge(g, price, `${reno.name} – ${prop.name}`, 'housing');
  const before = prop.value;
  prop.condition = clamp(prop.condition + reno.condition);
  prop.quality = clamp(prop.quality + reno.quality);
  if ((reno as any).size) { prop.sizeSqm += (reno as any).size; }
  prop.renovations.push(renoId);
  prop.value = Math.max(prop.value, marketValue(g, prop.cityId, prop.neighborhood, prop.kind, prop.sizeSqm, prop.condition, prop.quality));
  if (renoId === 'pool') prop.value += Math.round(price * 0.5);
  if (g.residenceId === propId && reno.months > 0) moodlet(g, 'renovating', 'Living through renovations', -5, reno.months * 30);
  stat(g, 'renovations');
  log(g, `Completed: ${reno.name} at ${prop.name}.`, 'life', 1);
  return { ok: true, message: `${reno.name} done. Property value ${fmtMoney(g, before)} → ${fmtMoney(g, prop.value)}.`, tone: 'good' };
}

export function furnitureQuote(g: GameState, slot: string, tier: number) {
  const s = FURNITURE_SLOTS.find((x) => x.slot === slot)!;
  const t = FURNITURE_TIERS.find((x) => x.tier === tier)!;
  return cost(g, s.base * t.mult);
}

export function buyFurniture(g: GameState, slot: string, tier: number): ActionResult {
  const res = g.residenceId ? g.properties[g.residenceId] : null;
  if (!res || res.ownership === 'family') return { ok: false, message: 'You need your own place to furnish.' };
  if (slot === 'garden' && !['house', 'cottage', 'farmhouse', 'villa', 'townhouse'].includes(res.kind)) return { ok: false, message: 'Your home has no garden.' };
  const s = FURNITURE_SLOTS.find((x) => x.slot === slot);
  const t = FURNITURE_TIERS.find((x) => x.tier === tier);
  if (!s || !t) return { ok: false, message: 'Invalid item.' };
  const price = furnitureQuote(g, slot, tier);
  if (!canAfford(g, price, true)) return { ok: false, message: `That costs ${fmtMoney(g, price)}.` };
  charge(g, price, `${t.label} ${s.label.toLowerCase()}`, 'home');
  res.furniture = res.furniture.filter((f) => f.slot !== slot);
  res.furniture.push({ slot, tier, name: `${t.label} ${s.label.toLowerCase()}`, price });
  moodlet(g, `furn_${slot}`, 'New furniture', 3 + tier, 30);
  return { ok: true, message: `Your new ${s.label.toLowerCase()} has been delivered.`, tone: 'good' };
}

export function findTenant(g: GameState, propId: string): ActionResult {
  const prop = g.properties[propId];
  if (!prop || prop.ownership !== 'owned') return { ok: false, message: 'You do not own this.' };
  if (g.residenceId === propId) return { ok: false, message: 'You live here.' };
  if (prop.kind === 'land' || prop.construction) return { ok: false, message: 'Nothing to rent out.' };
  if (prop.tenant) return { ok: false, message: 'Already rented out.' };
  const agentFee = Math.round(marketRent(g, prop) * 0.5);
  charge(g, agentFee, 'Letting agent fee', 'housing');
  const culture = cultureOf(getCity(prop.cityId).countryId);
  prop.tenant = { name: `${randomName(g, culture, pick(g, ['male', 'female'] as const))} ${pick(g, ['family', 'couple', 'professional', 'student'])}`, rent: Math.round(marketRent(g, prop) * (0.92 + rand(g) * 0.12)), since: g.day, reliability: randInt(g, 40, 98) };
  stat(g, 'tenancies');
  log(g, `Rented out ${prop.name} for ${fmtMoney(g, prop.tenant.rent)}/month.`, 'money', 2);
  return { ok: true, message: `Found a tenant paying ${fmtMoney(g, prop.tenant.rent)}/month.`, tone: 'good' };
}

export function endTenancy(g: GameState, propId: string): ActionResult {
  const prop = g.properties[propId];
  if (!prop?.tenant) return { ok: false, message: 'No tenant.' };
  prop.tenant = null;
  return { ok: true, message: 'The tenancy has ended. The property is now vacant.' };
}

export function buildHouse(g: GameState, landId: string, planId: string, financing: 'cash' | 'loan'): ActionResult {
  const land = g.properties[landId];
  const plan = HOUSE_PLANS.find((h) => h.id === planId);
  if (!land || land.kind !== 'land' || land.ownership !== 'owned') return { ok: false, message: 'You need to own a building plot.' };
  if (!plan) return { ok: false, message: 'Unknown plan.' };
  if (land.construction) return { ok: false, message: 'Construction already underway.' };
  const price = cost(g, plan.size * plan.costPerSqm, land.cityId);
  if (financing === 'loan') {
    const r = takeLoan(g, 'mortgage', Math.round(price * 0.85), 25 * 12, { label: `Construction loan – ${plan.name}`, collateralId: landId, disburse: false });
    if (!r.ok) return r;
    if (!canAfford(g, price * 0.15)) return { ok: false, message: 'You need 15% of the build cost in cash.' };
    charge(g, Math.round(price * 0.15), `Build deposit – ${plan.name}`, 'housing');
  } else {
    if (!canAfford(g, price)) return { ok: false, message: `Building costs ${fmtMoney(g, price)}.` };
    charge(g, price, `Construction – ${plan.name}`, 'housing');
  }
  land.construction = { completeDay: g.day + plan.months * 30 + randInt(g, -10, 40), plan: planId, cost: price };
  log(g, `Construction started on a ${plan.name.toLowerCase()}. Expected completion in about ${plan.months} months.`, 'life', 3);
  return { ok: true, message: `Builders are on site. Your ${plan.name.toLowerCase()} should be ready in about ${plan.months} months.`, tone: 'good' };
}

/** Monthly: value changes, wear and tear, tenants, leases, construction. */
export function monthlyProperties(g: GameState) {
  for (const prop of Object.values(g.properties)) {
    if (prop.ownership !== 'rented' && prop.kind !== 'land') prop.condition = clamp(prop.condition - 0.18 - (prop.tenant ? (100 - prop.tenant.reliability) / 400 : 0));
    if (prop.ownership !== 'rented') {
      const target = marketValue(g, prop.cityId, prop.neighborhood, prop.kind, prop.sizeSqm, prop.condition, prop.quality) + (prop.renovations.includes('pool') ? cost(g, 25000, prop.cityId) : 0);
      prop.value = Math.round(prop.value + (target - prop.value) * 0.25);
    }
    if (prop.tenant) {
      if (chance(g, (100 - prop.tenant.reliability) / 1500)) g.scheduled.push({ day: g.day + randInt(g, 1, 20), defId: 'tenant_problem', params: { propId: prop.id } });
      if (chance(g, 0.012)) { log(g, `Your tenant at ${prop.name} moved out.`, 'money', 1); prop.tenant = null; }
    }
    if (prop.construction && prop.construction.completeDay <= g.day) {
      const plan = HOUSE_PLANS.find((h) => h.id === prop.construction!.plan)!;
      prop.kind = planId2kind(plan.id);
      prop.sizeSqm = plan.size;
      prop.bedrooms = plan.bedrooms;
      prop.quality = plan.quality;
      prop.condition = 100;
      prop.name = `${plan.name}, ${prop.neighborhood}`;
      prop.value = Math.round(prop.value + prop.construction.cost * 1.1);
      prop.construction = null;
      log(g, `🏡 Your new ${plan.name.toLowerCase()} is finished!`, 'life', 3);
      moodlet(g, 'built_house', 'Built my own house', 15, 60);
      stat(g, 'housesBuilt');
    }
    if (prop.ownership === 'rented' && prop.id === g.residenceId && prop.leaseEndDay && prop.leaseEndDay <= g.day && !g.scheduled.some((s) => s.defId === 'lease_renewal')) {
      g.scheduled.push({ day: g.day, defId: 'lease_renewal', params: { propId: prop.id } });
    }
  }
}
function planId2kind(planId: string) { return planId === 'luxury' ? 'villa' : 'house'; }

export function housingSummary(g: GameState) {
  const res = g.residenceId ? g.properties[g.residenceId] : null;
  return { residence: res, owned: Object.values(g.properties).filter((p) => p.ownership === 'owned') };
}

/** Temporary housing after relocating to a new city. */
export function temporaryHousing(g: GameState, cityId: string) {
  const prop = makeProperty(g, cityId, 'studio', 'rented');
  prop.name = `Temporary studio, ${prop.neighborhood}`;
  prop.rent = Math.round(prop.rent * 1.25);
  prop.leaseEndDay = g.day + 90;
  prop.purchaseDay = g.day;
  g.properties[prop.id] = prop;
  moveHousehold(g, prop.id);
}
