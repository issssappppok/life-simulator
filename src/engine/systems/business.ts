// Player-owned businesses: founding, monthly P&L simulation, staffing,
// marketing, pricing, cash crunches, valuation, selling and closing.
import { fmtMoney } from '../format';
import type { ActionResult, Business, GameState } from '../types';
import { chance, gaussian, rand, randInt } from '../rng';
import { clamp, newId } from '../util';
import { getCity, getCountry } from '../data/world';
import { BUSINESS_TYPES } from '../data/assets';
import { ageOf, canAfford, charge, cost, earn, log, moodlet, player, practice, skill, stat, wage } from './core';
import { takeLoan } from './finance';

export function startupCost(g: GameState, typeId: string) {
  const t = BUSINESS_TYPES.find((x) => x.id === typeId)!;
  return cost(g, t.startup);
}

export function startBusiness(g: GameState, typeId: string, name: string, financing: 'cash' | 'loan'): ActionResult {
  const p = player(g);
  const t = BUSINESS_TYPES.find((x) => x.id === typeId);
  if (!t) return { ok: false, message: 'Unknown business type.' };
  if (ageOf(g, p) < 18) return { ok: false, message: 'You must be 18 to register a company.' };
  if (typeId === 'clinic' && !p.education.degrees.some((d) => ['medicine', 'dentistry', 'nursing', 'pharmacy'].includes(d.majorId ?? ''))) return { ok: false, message: 'A private clinic requires a medical qualification.' };
  if (Object.values(g.businesses).filter((b) => b.status === 'active').length >= 3) return { ok: false, message: 'You can run at most three businesses.' };
  const price = startupCost(g, typeId);
  if (financing === 'loan') {
    if (!canAfford(g, price * 0.2)) return { ok: false, message: `Banks require 20% (${fmtMoney(g, Math.round(price * 0.2))}) of your own money.` };
    const r = takeLoan(g, 'business', Math.round(price * 0.8), 84, { label: `Business loan – ${name}`, disburse: false });
    if (!r.ok) return r;
    charge(g, Math.round(price * 0.2), `Founding capital – ${name}`, 'business');
  } else {
    if (!canAfford(g, price)) return { ok: false, message: `You need ${fmtMoney(g, price)} to start this business.` };
    charge(g, price, `Founding capital – ${name}`, 'business');
  }
  const b: Business = {
    id: newId(g, 'b'), typeId, name: name.trim() || `${p.lastName} ${t.name}`, cityId: p.cityId, foundedDay: g.day, cash: Math.round(price * 0.15), invested: price,
    employees: t.minEmployees, quality: 40, reputation: 20, marketing: cost(g, 800), pricing: 'standard', ownerHours: 45, ownerSalary: 0, history: [], status: 'active', valuation: Math.round(price * 0.6),
  };
  g.businesses[b.id] = b;
  stat(g, 'businessesStarted');
  moodlet(g, 'founder', 'Started my own business', 12, 60);
  log(g, `🚀 Founded ${b.name}, a ${t.name.toLowerCase()} in ${getCity(b.cityId).name}.`, 'career', 3);
  return { ok: true, message: `${b.name} is open for business! Set staffing, marketing and your salary on the Career page.`, tone: 'good' };
}

export interface BizMonth { revenue: number; costs: number; profit: number; tax: number; lines: { label: string; amount: number }[] }

export function simulateBusinessMonth(g: GameState, b: Business, apply = true): BizMonth {
  const t = BUSINESS_TYPES.find((x) => x.id === b.typeId)!;
  const p = player(g);
  const city = getCity(b.cityId);
  const country = getCountry(city.countryId);
  const col = country.col * city.col;
  const skillAvg = t.skills.reduce((s, k) => s + skill(p, k as any), 0) / t.skills.length;
  const qTarget = clamp(25 + skillAvg * 0.4 + Math.min(25, b.ownerHours * 0.45) + skill(p, 'leadership') * 0.12 + Math.min(15, b.employees * 1.5) - (b.employees < t.minEmployees ? 15 : 0));
  const econ = { expansion: 1.05, peak: 1.1, recession: 1 - t.sensitivity * 0.45, recovery: 0.95 }[g.economy.phase];
  const mktBoost = 1 + Math.log10(1 + b.marketing / cost(g, 500, b.cityId)) * 0.28;
  const ageYears = (g.day - b.foundedDay) / 365;
  const growth = Math.min(4, Math.pow(1 + 0.25 * t.scale, Math.min(ageYears, 6)));
  const pricing = { budget: { vol: 1.3, price: 0.78, cogs: 0.06 }, standard: { vol: 1, price: 1, cogs: 0 }, premium: { vol: b.quality > 60 ? 0.78 : 0.5, price: 1.35, cogs: -0.03 } }[b.pricing];
  const base = t.baseRevenue * col * g.economy.priceIndex;
  const demand = base * econ * (0.35 + (b.reputation / 100) * 1.3) * mktBoost * growth * pricing.vol * pricing.price * (city.kind === 'village' ? 0.6 : city.kind === 'town' ? 0.85 : 1);
  const capacity = base * Math.pow(1 + b.employees + b.ownerHours / 45, 0.75 * t.scale) * pricing.price * 0.9;
  const revenue = Math.max(0, Math.min(demand, capacity) * (0.85 + rand(g) * 0.3));
  const wages = b.employees * t.wagePerEmployee * country.wage * city.wage * g.economy.priceIndex;
  const rent = t.rentMonthly * col * g.economy.priceIndex;
  const cogs = revenue * clamp(t.cogs + pricing.cogs, 0, 0.9);
  const other = revenue * 0.05 + cost(g, 200, b.cityId);
  const costs = wages + rent + cogs + b.marketing + other + b.ownerSalary;
  const pre = revenue - costs;
  const tax = pre > 0 ? pre * country.corporate : 0;
  const profit = pre - tax;
  const lines = [
    { label: 'Revenue', amount: revenue }, { label: 'Staff wages', amount: -wages }, { label: 'Rent & premises', amount: -rent },
    { label: 'Cost of goods', amount: -cogs }, { label: 'Marketing', amount: -b.marketing }, { label: 'Other operating costs', amount: -other },
    { label: 'Owner’s salary', amount: -b.ownerSalary }, { label: 'Corporate tax', amount: -tax },
  ];
  if (apply) {
    b.quality = clamp(b.quality + (qTarget - b.quality) * 0.15);
    b.reputation = clamp(b.reputation + (b.quality - b.reputation) * 0.08 + (b.marketing > 0 ? 0.3 : -0.3) + gaussian(g, 0, 1));
    b.cash += profit;
    b.history.push({ day: g.day, revenue: Math.round(revenue), profit: Math.round(profit) });
    if (b.history.length > 120) b.history.shift();
    const last12 = b.history.slice(-12);
    const annual = (last12.reduce((s, h) => s + h.profit, 0) / last12.length) * 12;
    const mult = t.id === 'startup' ? 4 + Math.min(12, b.reputation / 8) : 3 + b.reputation / 30;
    b.valuation = Math.round(Math.max(0, annual * mult + b.cash * 0.9 + b.invested * 0.15 * Math.max(0, 1 - ageYears / 5)));
    for (const s of t.skills) practice(p, s as any, b.ownerHours * 0.012);
    practice(p, 'business', b.ownerHours * 0.01);
    if (b.employees > 2) practice(p, 'leadership', 0.3);
  }
  return { revenue, costs, profit, tax, lines };
}

export function monthlyBusinesses(g: GameState) {
  for (const b of Object.values(g.businesses)) {
    if (b.status !== 'active') continue;
    simulateBusinessMonth(g, b);
    if (b.cash < 0 && !g.scheduled.some((s) => s.defId === 'business_crunch' && s.params.businessId === b.id) && !g.pendingEvents.some((e) => e.defId === 'business_crunch')) {
      g.scheduled.push({ day: g.day + 1, defId: 'business_crunch', params: { businessId: b.id } });
    }
    const t = BUSINESS_TYPES.find((x) => x.id === b.typeId)!;
    if (chance(g, 0.05 * (0.5 + t.risk))) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'business_event', params: { businessId: b.id } });
    if (b.valuation > cost(g, 400000) && b.reputation > 55 && chance(g, 0.012)) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'acquisition_offer', params: { businessId: b.id } });
  }
}

export function updateBusiness(g: GameState, id: string, patch: Partial<Pick<Business, 'employees' | 'marketing' | 'pricing' | 'ownerHours' | 'ownerSalary' | 'name'>>): ActionResult {
  const b = g.businesses[id];
  if (!b || b.status !== 'active') return { ok: false, message: 'Business not active.' };
  const t = BUSINESS_TYPES.find((x) => x.id === b.typeId)!;
  if (patch.employees !== undefined) {
    const n = clamp(Math.round(patch.employees), 0, t.maxEmployees);
    if (n < b.employees) {
      const severance = (b.employees - n) * t.wagePerEmployee * g.economy.priceIndex;
      b.cash -= severance;
      log(g, `Laid off ${b.employees - n} staff at ${b.name}.`, 'career', 1);
    }
    b.employees = n;
  }
  if (patch.marketing !== undefined) b.marketing = Math.max(0, Math.round(patch.marketing));
  if (patch.pricing) b.pricing = patch.pricing;
  if (patch.ownerHours !== undefined) b.ownerHours = clamp(Math.round(patch.ownerHours), 0, 80);
  if (patch.ownerSalary !== undefined) b.ownerSalary = Math.max(0, Math.round(patch.ownerSalary));
  if (patch.name) b.name = patch.name;
  return { ok: true, message: 'Business settings updated.', tone: 'neutral' };
}

export function injectCash(g: GameState, id: string, amount: number): ActionResult {
  const b = g.businesses[id];
  if (!b) return { ok: false, message: 'Not found.' };
  amount = Math.round(amount);
  if (amount <= 0 || !canAfford(g, amount)) return { ok: false, message: 'Not enough personal cash.' };
  charge(g, amount, `Capital injection – ${b.name}`, 'business');
  b.cash += amount;
  b.invested += amount;
  return { ok: true, message: `Injected ${fmtMoney(g, amount)} into ${b.name}.`, tone: 'neutral' };
}

export function withdrawDividend(g: GameState, id: string, amount: number): ActionResult {
  const b = g.businesses[id];
  if (!b) return { ok: false, message: 'Not found.' };
  amount = Math.round(Math.min(amount, b.cash));
  if (amount <= 0) return { ok: false, message: 'The business has no spare cash.' };
  const country = getCountry(getCity(b.cityId).countryId);
  const tax = amount * Math.min(0.3, country.capitalGains + 0.05);
  b.cash -= amount;
  earn(g, Math.round(amount - tax), `Dividend from ${b.name}`, 'business');
  return { ok: true, message: `Paid yourself a dividend of ${fmtMoney(g, amount)} (${fmtMoney(g, Math.round(tax))} tax).`, tone: 'good' };
}

export function sellBusiness(g: GameState, id: string, price?: number): ActionResult {
  const b = g.businesses[id];
  if (!b || b.status !== 'active') return { ok: false, message: 'Not active.' };
  const offer = Math.round(price ?? b.valuation * (0.85 + rand(g) * 0.2));
  if (offer <= 0) return { ok: false, message: 'Nobody wants to buy a business that loses money. Consider closing it.' };
  const country = getCountry(getCity(b.cityId).countryId);
  const gain = Math.max(0, offer - b.invested);
  const tax = gain * country.capitalGains;
  b.status = 'sold';
  earn(g, Math.round(offer - tax), `Sale of ${b.name}`, 'business');
  stat(g, 'businessesSold');
  log(g, `💼 Sold ${b.name} for ${fmtMoney(g, offer)}.`, 'career', 3);
  moodlet(g, 'exit', 'Sold my company', gain > 0 ? 18 : 2, 60);
  return { ok: true, message: `You sold ${b.name} for ${fmtMoney(g, offer)}${tax ? ` (capital gains tax ${fmtMoney(g, Math.round(tax))})` : ''}.`, tone: gain > 0 ? 'good' : 'neutral' };
}

export function closeBusiness(g: GameState, id: string): ActionResult {
  const b = g.businesses[id];
  if (!b || b.status !== 'active') return { ok: false, message: 'Not active.' };
  const t = BUSINESS_TYPES.find((x) => x.id === b.typeId)!;
  const closure = b.employees * t.wagePerEmployee * g.economy.priceIndex + cost(g, 2000);
  const net = b.cash - closure;
  b.status = 'closed';
  if (net > 0) earn(g, Math.round(net), `Liquidation of ${b.name}`, 'business');
  else charge(g, Math.round(-net), `Closing debts of ${b.name}`, 'business');
  stat(g, 'businessesClosed');
  log(g, `Closed ${b.name}.`, 'career', 3);
  moodlet(g, 'closed_biz', 'Closed my business', -12, 60);
  return { ok: true, message: `${b.name} has closed.${net < 0 ? ` You personally covered ${fmtMoney(g, Math.round(-net))} of debts.` : ''}`, tone: 'bad' };
}

export { wage };
