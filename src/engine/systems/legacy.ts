// Death, obituaries, estates and continuing the family line as an heir.
import { fmtMoney } from '../format';
import type { GameState, LineageEntry, Person } from '../types';
import { clamp, newId } from '../util';
import { getCity, getCountry } from '../data/world';
import { EDU_LABEL } from '../data/careers';
import { ageOf, childrenOf, ensureRel, fullName, getRel, liquid, log, player, stat } from './core';
import { netWorth } from './finance';
import { initFinances } from './finance';
import { createFamilyHome } from './family';
import { parentsOf, siblingsOf } from './relationships';
import { jobTitleLine } from './career';

export function playerDies(g: GameState, cause: string) {
  const p = player(g);
  if (!p.alive) return;
  p.alive = false;
  p.deathDay = g.day;
  p.causeOfDeath = cause;
  g.dead = true;
  g.pendingEvents = [];
  g.scheduled = [];
  g.travel.currentTrip = null;
  const age = ageOf(g, p);
  const nw = Math.round(netWorth(g));
  const career = p.job ? p.job.title : p.careerHistory[0]?.title ?? (p.retired ? 'Retired' : 'None');
  const entry: LineageEntry = {
    personId: p.id, name: fullName(p), birthDay: p.birthDay, deathDay: g.day, causeOfDeath: cause, netWorth: nw, career,
    education: EDU_LABEL[p.education.level], children: p.childrenIds.length, generation: g.meta.generation,
    summary: obituary(g, p),
  };
  g.lineage.push(entry);
  stat(g, 'deaths');
  log(g, `🕯️ ${fullName(p)} died of ${cause} at the age of ${age}.`, 'life', 3);
}

export function obituary(g: GameState, p: Person): string {
  const age = ageOf(g, p);
  const city = getCity(p.cityId);
  const kids = childrenOf(g, p);
  const partner = p.partnerId ? g.people[p.partnerId] : undefined;
  const parts: string[] = [];
  parts.push(`${fullName(p)} passed away in ${city.name}, ${getCountry(city.countryId).name}, at the age of ${age}.`);
  const best = p.education.degrees.slice().sort((a, b) => b.year - a.year)[0];
  if (best) parts.push(`${p.firstName} earned a ${best.name} from ${best.institution}.`);
  const top = [p.job, ...p.careerHistory].filter(Boolean)[0] as any;
  if (top) parts.push(`${p.gender === 'female' ? 'She' : p.gender === 'male' ? 'He' : 'They'} worked as ${/^[aeiou]/i.test(top.title) ? 'an' : 'a'} ${top.title}${top.employer && top.employer !== 'Self-employed' ? ` at ${top.employer}` : ''}.`);
  if (partner) parts.push(`${p.firstName} is survived by ${p.married ? 'their spouse' : 'their partner'} ${partner.firstName}.`);
  if (kids.length) parts.push(`${kids.length} ${kids.length === 1 ? 'child' : 'children'}: ${kids.map((k) => k.firstName).join(', ')}.`);
  if (g.travel.visitedCities.length > 3) parts.push(`A keen traveller, ${p.firstName} visited ${g.travel.visitedCities.length} cities.`);
  return parts.join(' ');
}

export function heirs(g: GameState): Person[] {
  const p = player(g);
  const kids = childrenOf(g, p).filter((c) => c.alive);
  const grandkids = childrenOf(g, p).flatMap((c) => childrenOf(g, c)).filter((c) => c.alive);
  return [...kids, ...grandkids].sort((a, b) => a.birthDay - b.birthDay);
}

/** Continue the story as an heir. Estate is distributed according to the will. */
export function continueAs(g: GameState, heirId: string) {
  const old = player(g);
  const heir = g.people[heirId];
  if (!heir || !heir.alive) throw new Error('Invalid heir');
  const estate = Math.max(0, netWorth(g) - Object.values(g.properties).filter((x) => x.ownership === 'owned').reduce((s, x) => s + x.value, 0) - Object.values(g.vehicles).reduce((s, v) => s + v.value, 0) - Object.values(g.businesses).filter((b) => b.status === 'active').reduce((s, b) => s + b.valuation, 0));
  const country = getCountry(getCity(old.cityId).countryId);
  const taxRate = country.id === 'us' ? 0.25 : country.id === 'ae' || country.id === 'ch' ? 0.05 : 0.15;
  const net = estate * (1 - taxRate);
  const allHeirs = childrenOf(g, old).filter((c) => c.alive);
  const spouse = old.partnerId && old.married ? g.people[old.partnerId] : undefined;
  let pool = net;
  if (spouse?.alive) { spouse.wealth += pool * 0.5; pool *= 0.5; }
  let heirCash = 0;
  if (g.will.split === 'charity') {
    heirCash = 0;
    g.stats.charity = (g.stats.charity ?? 0) + pool;
  } else if (g.will.split === 'heir' || allHeirs.length <= 1) {
    heirCash = allHeirs.length <= 1 ? pool : pool * 0.7;
    const rest = pool - heirCash;
    for (const c of allHeirs) if (c.id !== heir.id) c.wealth += rest / Math.max(1, allHeirs.length - 1);
  } else {
    const share = pool / allHeirs.length;
    for (const c of allHeirs) if (c.id === heir.id) heirCash = share; else c.wealth += share;
  }
  // Switch the player.
  const generation = g.meta.generation + 1;
  g.meta.generation = generation;
  g.playerId = heir.id;
  heir.householdWithPlayer = false;
  const hAge = ageOf(g, heir);
  const fin = initFinances();
  fin.creditScore = 650;
  const startCash = Math.max(0, heir.wealth);
  heir.wealth = 0;
  if (hAge >= 18) {
    fin.checking = Math.round(startCash * 0.3 + heirCash * 0.3);
    fin.savings = Math.round(startCash * 0.7 + heirCash * 0.7);
  } else {
    fin.checking = Math.round(startCash);
    g.flags.trustFund = Math.round(heirCash);
    g.scheduled.push({ day: g.day + Math.max(1, (18 - hAge) * 365), defId: 'trust_fund', params: {} });
  }
  // Keep debts out (the estate settled them); keep holdings? Liquidated into the estate.
  fin.netWorthHistory = [];
  g.finances = fin;
  g.applications = [];
  g.uniApplications = [];
  g.moodlets = [{ id: 'grief', label: `Grieving ${old.firstName}`, value: -20, expiresDay: g.day + 180 }];
  g.dead = false;
  g.flags = { familyTier: g.flags.familyTier, driversLicense: hAge >= 18 && heir.skills.driving ? true : false, dealership: undefined };
  g.week = { startDay: g.day, usedHours: 0 };
  // Residence: adults keep the family property if owned; minors live with the surviving parent/guardian.
  const ownedHome = g.residenceId ? g.properties[g.residenceId] : null;
  if (hAge >= 18 && heir.cityId === old.cityId && ownedHome && ownedHome.ownership !== 'family') {
    // heir takes over the home
  } else {
    const guardian = parentsOf(g, heir).find((x) => x.alive && x.id !== old.id);
    const home = createFamilyHome(g, (guardian ?? heir).cityId, clamp(g.flags.familyTier ?? 2, 0, 4));
    if (ownedHome?.ownership === 'rented') delete g.properties[ownedHome.id];
    g.residenceId = home.id;
    heir.cityId = home.cityId;
  }
  if (g.will.split === 'charity' || allHeirs.length > 1 && g.will.split === 'equal' && false) {
    // properties sold for charity
  }
  if (g.will.split === 'charity') { for (const id of Object.keys(g.properties)) if (g.properties[id].ownership === 'owned' && id !== g.residenceId) delete g.properties[id]; g.vehicles = {}; }
  // Relationships re-centred on the heir.
  ensureRel(g, heir.id, old.id, { type: 'family', bond: getRel(g, heir.id, old.id)?.bond ?? 60 });
  for (const sib of siblingsOf(g, heir)) ensureRel(g, heir.id, sib.id, { type: 'family', bond: 40 });
  for (const par of parentsOf(g, heir)) if (par.alive) ensureRel(g, heir.id, par.id, { type: 'family', bond: 55 });
  for (const par of parentsOf(g, heir)) for (const gp of parentsOf(g, par)) if (gp.alive) ensureRel(g, heir.id, gp.id, { type: 'family', bond: 40 });
  for (const c of childrenOf(g, heir)) { c.householdWithPlayer = ageOf(g, c) < 18; ensureRel(g, heir.id, c.id, { type: 'family', bond: 60 }); }
  if (heir.partnerId && g.people[heir.partnerId]) {
    const partner = g.people[heir.partnerId];
    const r = ensureRel(g, heir.id, partner.id, { type: heir.married ? 'spouse' : 'partner', bond: 55, romance: 60, livingTogether: hAge >= 18 });
    if (r.livingTogether) partner.householdWithPlayer = true;
  }
  g.habits = defaultHabits(hAge);
  g.lineage[g.lineage.length - 1].summary += ` The family story continues with ${fullName(heir)}.`;
  g.meta.familyName = heir.lastName;
  stat(g, 'generations');
  log(g, `You are now ${fullName(heir)}, age ${hAge}. Inheritance received: ${fmtMoney(g, Math.round(heirCash))}.`, 'life', 3);
  void newId; void liquid; void jobTitleLine;
}

export function defaultHabits(age: number) {
  return {
    sleepHours: age < 13 ? 10 : age < 18 ? 8.5 : 7.5,
    diet: 'balanced' as const,
    exerciseHours: age < 13 ? 4 : 3,
    studyHours: age >= 6 && age < 23 ? 5 : 0,
    socialHours: age < 6 ? 0 : 6,
    hobbyHours: age < 6 ? 0 : 3,
    hobby: null,
    workEffort: 'normal' as const,
    smoking: 'none' as const,
    drinking: 'none' as const,
    spending: 'moderate' as const,
    commute: age < 16 ? ('walk' as const) : ('transit' as const),
  };
}

export function dynastyScore(g: GameState): number {
  const gens = g.lineage.length + 1;
  const wealth = g.lineage.reduce((s, l) => s + Math.log10(Math.max(10, l.netWorth)), 0) + Math.log10(Math.max(10, netWorth(g)));
  const edu = g.lineage.filter((l) => /Bachelor|Master|Doctorate|Professional/.test(l.education)).length;
  const kids = g.lineage.reduce((s, l) => s + l.children, 0);
  return Math.round(gens * 100 + wealth * 40 + edu * 60 + kids * 25 + Object.keys(g.achievements).length * 15);
}
