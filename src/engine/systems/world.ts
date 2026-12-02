// World: travel (vacations), relocating between cities and countries,
// immigration rules (right to work, visas) and naturalisation.
import { fmtMoney } from '../format';
import type { ActionResult, GameState } from '../types';
import { chance, randInt } from '../rng';
import { clamp } from '../util';
import { CITIES, distanceKm, getCity, getCountry, hasRightToWork } from '../data/world';
import { ageOf, canAfford, charge, cost, childrenOf, getRel, liquid, log, moodlet, partnerOf, player, stat } from './core';
import { leaveJob } from './career';
import { temporaryHousing } from './housing';
import { householdSize } from './core';

export type TripStyle = 'budget' | 'standard' | 'luxury';

export function tripQuote(g: GameState, cityId: string, days: number, style: TripStyle, companions: number) {
  const p = player(g);
  const from = getCity(p.cityId);
  const to = getCity(cityId);
  const km = distanceKm(from, to);
  const travellers = 1 + companions;
  const transport = km < 500 ? cost(g, 40 + km * 0.15, undefined, false) : cost(g, 90 + km * 0.07, undefined, false) * (style === 'luxury' ? 3 : 1);
  const col = getCountry(to.countryId).col * to.col;
  const nightly = { budget: 55, standard: 130, luxury: 420 }[style] * col * g.economy.priceIndex;
  const spending = { budget: 30, standard: 70, luxury: 220 }[style] * col * g.economy.priceIndex * travellers;
  return { km: Math.round(km), transport: Math.round(transport * travellers), lodging: Math.round(nightly * days * Math.ceil(travellers / 2)), spending: Math.round(spending * days), total: Math.round(transport * travellers + nightly * days * Math.ceil(travellers / 2) + spending * days) };
}

export function travelBlocked(g: GameState, cityId: string, days: number): string | null {
  const p = player(g);
  if (ageOf(g, p) < 16) return 'You are too young to travel on your own. (Your family may take you on holiday.)';
  if (g.travel.currentTrip) return 'You are already travelling.';
  if (cityId === p.cityId) return 'You live here!';
  if (days < 2 || days > 30) return 'Trips can last 2–30 days.';
  if (p.job && !p.job.businessId && !p.job.partTime && p.job.vacationDays - p.job.vacationUsed < Math.ceil(days * 5 / 7)) return `Not enough vacation days left (${p.job.vacationDays - p.job.vacationUsed} remaining).`;
  return null;
}

export function takeTrip(g: GameState, cityId: string, days: number, style: TripStyle, bringFamily: boolean): ActionResult {
  const blocked = travelBlocked(g, cityId, days);
  if (blocked) return { ok: false, message: blocked };
  const p = player(g);
  const hs = householdSize(g);
  const companions = bringFamily ? hs.adults - 1 + hs.children : 0;
  const q = tripQuote(g, cityId, days, style, companions);
  if (!canAfford(g, q.total, true)) return { ok: false, message: `This trip costs ${fmtMoney(g, q.total)}.` };
  charge(g, q.total, `Trip to ${getCity(cityId).name}`, 'travel');
  if (p.job && !p.job.businessId && !p.job.partTime) p.job.vacationUsed += Math.ceil((days * 5) / 7);
  g.travel.currentTrip = { cityId, startDay: g.day, endDay: g.day + days, cost: q.total };
  g.travel.trips.unshift({ cityId, startDay: g.day, endDay: g.day + days, cost: q.total });
  if (g.travel.trips.length > 100) g.travel.trips.length = 100;
  if (!g.travel.visitedCities.includes(cityId)) g.travel.visitedCities.push(cityId);
  stat(g, 'trips');
  if (bringFamily) {
    for (const r of [partnerOf(g, p), ...childrenOf(g, p).filter((c) => c.householdWithPlayer)]) {
      const rel = r ? getRel(g, p.id, r.id) : undefined;
      if (rel) { rel.bond = clamp(rel.bond + 8, -100, 100); if (r?.id === p.partnerId) rel.romance = clamp(rel.romance + 8); rel.lastInteractionDay = g.day; }
    }
  }
  log(g, `✈️ Left for ${days} days in ${getCity(cityId).name}${bringFamily && companions ? ' with the family' : ''}.`, 'life', 2);
  if (chance(g, 0.45)) g.scheduled.push({ day: g.day + randInt(g, 1, Math.max(1, days - 1)), defId: 'travel_event', params: { cityId } });
  return { ok: true, message: `Bon voyage! You’re off to ${getCity(cityId).name} for ${days} days.`, tone: 'good' };
}

export function dailyTravel(g: GameState) {
  const t = g.travel.currentTrip;
  if (!t) return;
  const p = player(g);
  p.health.stress = clamp(p.health.stress - 1.5);
  if (g.day >= t.endDay) {
    g.travel.currentTrip = null;
    moodlet(g, 'vacation', `Holiday in ${getCity(t.cityId).name}`, 10, 21);
    log(g, `Back home from ${getCity(t.cityId).name}, refreshed.`, 'life', 1);
  }
}

/** Can the player legally live and work in the destination? */
export function immigrationStatus(g: GameState, cityId: string): { allowed: boolean; route: string } {
  const p = player(g);
  const countryId = getCity(cityId).countryId;
  if (hasRightToWork(p.citizenships, countryId)) return { allowed: true, route: p.citizenships.includes(countryId) ? 'Citizen' : 'Free movement (EU)' };
  if (g.flags.workVisa === countryId) return { allowed: true, route: 'Work visa (job offer)' };
  const e = p.education.current;
  if (e && getCity(e.cityId).countryId === countryId) return { allowed: true, route: 'Student visa' };
  const partner = partnerOf(g, p);
  if (partner && p.married && partner.citizenships.includes(countryId)) return { allowed: true, route: 'Spouse visa' };
  if (liquid(g) >= cost(g, 600000, undefined, false)) return { allowed: true, route: 'Investor visa' };
  return { allowed: false, route: 'You need a job offer there, a university place, a citizen spouse, or substantial investment funds.' };
}

export function relocate(g: GameState, cityId: string): ActionResult {
  const p = player(g);
  if (ageOf(g, p) < 18) return { ok: false, message: 'You cannot move out on your own until you are 18.' };
  if (cityId === p.cityId) return { ok: false, message: 'You already live here.' };
  const imm = immigrationStatus(g, cityId);
  if (!imm.allowed) return { ok: false, message: `Visa refused. ${imm.route}`, tone: 'bad' };
  const from = getCity(p.cityId);
  const to = getCity(cityId);
  const km = distanceKm(from, to);
  const hs = householdSize(g);
  const moving = cost(g, 800 + Math.min(km, 3000) * 0.6 + (hs.adults + hs.children) * 250, undefined, false) + (from.countryId !== to.countryId ? cost(g, 1500, undefined, false) : 0);
  if (!canAfford(g, moving, true)) return { ok: false, message: `Relocating costs about ${moving}.` };
  charge(g, moving, `Relocation to ${to.name}`, 'housing');
  if (p.job && !p.job.remote && !p.job.businessId && !g.flags.relocatingForJob) leaveJob(g, `Moved to ${to.name}`, false);
  g.flags.relocatingForJob = false;
  const partner = partnerOf(g, p);
  if (partner && getRel(g, p.id, partner.id)?.livingTogether) {
    partner.cityId = cityId;
    if (partner.job && chance(g, 0.5)) { partner.job = null; log(g, `${partner.firstName} had to leave ${partner.gender === 'female' ? 'her' : partner.gender === 'male' ? 'his' : 'their'} job to move with you.`, 'love', 2); }
  }
  for (const c of childrenOf(g, p)) if (c.householdWithPlayer) c.cityId = cityId;
  const oldCountry = from.countryId;
  p.cityId = cityId;
  temporaryHousing(g, cityId);
  if (to.countryId !== oldCountry && !p.citizenships.includes(to.countryId)) g.flags[`residentSince_${to.countryId}`] = g.flags[`residentSince_${to.countryId}`] ?? g.day;
  if (!g.travel.visitedCities.includes(cityId)) g.travel.visitedCities.push(cityId);
  stat(g, 'relocations');
  moodlet(g, 'relocated', `New life in ${to.name}`, 6, 60);
  log(g, `📦 Moved from ${from.name} to ${to.name}, ${getCountry(to.countryId).name}.`, 'life', 3);
  g.jobMarket.refreshedDay = 0;
  return { ok: true, message: `Welcome to ${to.name}! You’re in a temporary studio for now — find a proper home under Properties.`, tone: 'good' };
}

/** Yearly: residents may naturalise after 5 years. */
export function checkNaturalisation(g: GameState) {
  const p = player(g);
  const countryId = getCity(p.cityId).countryId;
  if (p.citizenships.includes(countryId)) return;
  const since = g.flags[`residentSince_${countryId}`] as number | undefined;
  if (since && g.day - since > 365 * 5 && !g.flags[`natOffered_${countryId}`]) {
    g.flags[`natOffered_${countryId}`] = true;
    g.scheduled.push({ day: g.day, defId: 'naturalisation', params: { countryId } });
  }
}

export function citiesForMap() { return CITIES; }
