// Family: birth family generation, pregnancy, births, raising children,
// adoption/IVF, inheritance and the family home.
import type { ActionResult, GameState, Person, Property } from '../types';
import { fmtMoney } from '../format';
import { chance, gaussian, pick, rand, randInt } from '../rng';
import { clamp, newId } from '../util';
import { addYears, dateOf } from '../time';
import { citiesOf, getCity, getCountry } from '../data/world';
import { MAJORS } from '../data/education';
import {
  ageOf, canAfford, charge, childrenOf, cost, earn, ensureRel, fullName, getRel, log, moodlet, partnerOf, player, practice, remember, stat, wage,
} from './core';
import { birthDayForAge, createPerson, cultureOf, randomName } from './person';
import { visitCost } from './health';
import { parentsOf } from './relationships';

const TIER_WEALTH = [3000, 18000, 70000, 280000, 2500000];
const TIER_SALARY = [0.55, 0.85, 1, 1.45, 2.6];

export const FAMILY_TIERS = [
  { id: 0, label: 'Struggling', description: 'Your parents work hard but money is always tight.' },
  { id: 1, label: 'Working class', description: 'A modest home and few luxuries.' },
  { id: 2, label: 'Middle class', description: 'Comfortable and stable.' },
  { id: 3, label: 'Upper-middle class', description: 'Professional parents and a nice house.' },
  { id: 4, label: 'Wealthy', description: 'Old money, private schools and connections.' },
];

/** Create parents, grandparents, siblings and the family home for a newborn player. */
export function generateBirthFamily(g: GameState, me: Person, tier: number) {
  const cityId = me.cityId;
  const culture = cultureOf(me.nationality);
  const motherAge = clamp(Math.round(gaussian(g, 26 + tier * 1.6, 4)), 18, 42);
  const fatherAge = clamp(motherAge + randInt(g, -2, 5), 18, 55);
  const mother = createPerson(g, { gender: 'female', birthDay: birthDayForAge(g, motherAge), cityId, nationality: me.nationality, culture, wealthTier: tier, orientation: 'straight' });
  const father = createPerson(g, { gender: 'male', birthDay: birthDayForAge(g, fatherAge), cityId, nationality: me.nationality, culture, lastName: me.lastName, wealthTier: tier, orientation: 'straight' });
  mother.lastName = chance(g, 0.7) ? me.lastName : mother.lastName;
  for (const par of [mother, father]) {
    par.offscreenPartner = null;
    par.offscreenChildren = 0;
    par.wealth = Math.round(TIER_WEALTH[tier] * g.economy.priceIndex * (0.5 + rand(g)) / 2);
    if (par.job) par.job.salary = Math.round(par.job.salary * TIER_SALARY[tier]);
    par.householdWithPlayer = true;
  }
  if (tier <= 1 && chance(g, 0.3)) mother.job = null;
  const together = chance(g, tier >= 2 ? 0.88 : 0.75);
  if (together) {
    mother.partnerId = father.id; father.partnerId = mother.id;
    mother.married = father.married = chance(g, 0.85);
  } else {
    father.householdWithPlayer = false;
    g.flags.parentsSeparated = true;
  }
  me.fatherId = father.id;
  me.motherId = mother.id;
  mother.childrenIds.push(me.id);
  father.childrenIds.push(me.id);
  me.generation = 1;
  ensureRel(g, me.id, mother.id, { type: 'family', bond: 65, metAt: 'Your mother' });
  ensureRel(g, me.id, father.id, { type: 'family', bond: together ? 60 : 30, metAt: 'Your father' });
  // Grandparents.
  for (const par of [father, mother]) {
    for (const gender of ['male', 'female'] as const) {
      const age = ageOf(g, par) + randInt(g, 22, 34);
      const gp = createPerson(g, { gender, birthDay: birthDayForAge(g, age), cityId: chance(g, 0.6) ? cityId : pick(g, getCountryCities(me.nationality)), nationality: me.nationality, culture, wealthTier: tier, orientation: 'straight', lastName: gender === 'male' ? par.lastName : undefined });
      gp.childrenIds.push(par.id);
      if (gender === 'male') par.fatherId = gp.id; else par.motherId = gp.id;
      gp.offscreenChildren = 0;
      gp.offscreenPartner = null;
      gp.retired = age >= 65;
      if (chance(g, clamp((age - 62) / 30, 0.02, 0.85))) {
        gp.alive = false;
        gp.deathDay = g.day - randInt(g, 100, 3000);
        gp.causeOfDeath = 'natural causes';
      } else ensureRel(g, me.id, gp.id, { type: 'family', bond: 45, metAt: 'Your grandparent' });
    }
    const [gf, gm] = [g.people[par.fatherId!], g.people[par.motherId!]];
    if (gf && gm) { gf.partnerId = gm.id; gm.partnerId = gf.id; gf.married = gm.married = true; }
  }
  // Older siblings.
  const nSib = Math.max(0, Math.round(gaussian(g, tier <= 1 ? 1.2 : 0.8, 0.9)));
  for (let i = 0; i < nSib; i++) {
    const age = randInt(g, 1, Math.min(14, motherAge - 18));
    if (age < 1) continue;
    const sib = createPerson(g, { birthDay: birthDayForAge(g, age), cityId, father, mother, culture, lastName: me.lastName, generation: 1 });
    sib.householdWithPlayer = true;
    ensureRel(g, me.id, sib.id, { type: 'family', bond: 40, metAt: 'Your sibling' });
  }
  g.flags.familyTier = tier;
  g.residenceId = createFamilyHome(g, cityId, tier).id;
}

function getCountryCities(countryId: string): string[] {
  return citiesOf(countryId).map((c) => c.id);
}

export function createFamilyHome(g: GameState, cityId: string, tier: number): Property {
  const city = getCity(cityId);
  const hoodIdx = tier >= 4 ? 0 : tier >= 3 ? Math.min(1, city.neighborhoods.length - 1) : tier >= 2 ? Math.min(3, city.neighborhoods.length - 1) : city.neighborhoods.length - 1;
  const hood = city.neighborhoods[hoodIdx];
  const size = [55, 75, 110, 160, 320][tier];
  const prop: Property = {
    id: newId(g, 'h'), kind: tier >= 4 ? 'villa' : tier >= 2 ? 'house' : 'apartment', name: 'Family home', cityId, neighborhood: hood.name,
    sizeSqm: size, bedrooms: [2, 2, 3, 4, 6][tier], condition: 55 + tier * 8, quality: 35 + tier * 14,
    value: Math.round(size * city.sqm * hood.priceMult * g.economy.priceIndex), purchasePrice: 0, purchaseDay: g.day, ownership: 'family', rent: 0,
    tenant: null, furniture: [], renovations: [], construction: null, leaseEndDay: null,
  };
  g.properties[prop.id] = prop;
  return prop;
}

// ── Conception & pregnancy ───────────────────────────────────────────────────

export function fertility(age: number) {
  return age < 18 ? 0.1 : age < 30 ? 0.2 : age < 35 ? 0.15 : age < 40 ? 0.08 : age < 44 ? 0.03 : 0;
}

/** Who could carry a baby in this couple, if anyone. */
export function carrierOf(a: Person, b: Person): Person | null {
  if (a.gender === 'female' && b.gender === 'male') return a;
  if (b.gender === 'female' && a.gender === 'male') return b;
  return null;
}

export function monthlyFamily(g: GameState) {
  const p = player(g);
  const partner = partnerOf(g, p);
  if (partner?.alive && !p.pregnancy && !partner.pregnancy) {
    const r = getRel(g, p.id, partner.id);
    const carrier = carrierOf(p, partner);
    if (carrier && r && ['dating', 'partner', 'engaged', 'spouse'].includes(r.type)) {
      const f = fertility(ageOf(g, carrier)) * (carrier.health.health / 90);
      if (g.flags.tryingForBaby && r.livingTogether && chance(g, f)) conceive(g, carrier, carrier.id === p.id ? partner : p, true);
      else if (!g.flags.tryingForBaby && chance(g, f * 0.025)) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'surprise_pregnancy', params: { carrierId: carrier.id, otherId: carrier.id === p.id ? partner.id : p.id } });
    }
  }
  // Raising children: development driven by parenting decisions.
  for (const c of childrenOf(g, p)) {
    if (!c.alive) continue;
    const age = ageOf(g, c);
    if (age >= 18) continue;
    const r = ensureRel(g, p.id, c.id, { type: 'family' });
    const style = g.parenting.style;
    const time = g.parenting.hoursPerWeek;
    const bondTarget = clamp(25 + time * 2.2 + (style === 'permissive' ? 8 : style === 'strict' ? -6 : 4) + (c.householdWithPlayer ? 10 : -15));
    r.bond = clamp(r.bond + (bondTarget - r.bond) * 0.05, -100, 100);
    const happyT = clamp(45 + time * 1.2 + (style === 'balanced' ? 8 : style === 'permissive' ? 5 : -4) + (g.parenting.childBudget - 1) * 6 + (p.happiness - 50) * 0.2);
    c.happiness = clamp(c.happiness + (happyT - c.happiness) * 0.1);
    if (age < 12) c.attributes.intelligence = clamp(c.attributes.intelligence + (time > 10 ? 0.06 : 0.02) + (g.parenting.childBudget > 1 ? 0.03 : 0));
    practice(c, 'academic', 0.3 + time * 0.02);
    practice(c, 'charisma', 0.15);
    practice(c, 'athletics', 0.15);
    const e = c.education.current;
    if (e) {
      const t = clamp(32 + c.attributes.intelligence * 0.42 + (style === 'strict' ? 6 : style === 'balanced' ? 3 : -2) + (g.parenting.childBudget - 1) * 5 + e.tier * 2 + (c.happiness - 50) * 0.1);
      e.performance = clamp(e.performance + (t - e.performance) * 0.12 + gaussian(g, 0, 1.5));
    }
  }
}

export function conceive(g: GameState, carrier: Person, other: Person, planned: boolean) {
  carrier.pregnancy = { dueDay: g.day + 270 + randInt(g, -10, 12), otherParentId: other.id, conceivedDay: g.day };
  g.flags.tryingForBaby = false;
  stat(g, 'pregnancies');
  g.scheduled.push({ day: g.day + randInt(g, 25, 45), defId: 'pregnancy_news', params: { carrierId: carrier.id, planned } });
}

/** Called daily: deliver babies that are due. */
export function checkBirths(g: GameState) {
  const p = player(g);
  for (const carrier of [p, partnerOf(g, p)]) {
    if (!carrier?.pregnancy || carrier.pregnancy.dueDay > g.day) continue;
    if (g.pendingEvents.some((e) => e.defId === 'birth') || g.scheduled.some((s) => s.defId === 'birth')) continue;
    g.scheduled.push({ day: g.day, defId: 'birth', params: { carrierId: carrier.id, otherId: carrier.pregnancy.otherParentId, twins: chance(g, 0.03) } });
  }
}

export function createBaby(g: GameState, carrierId: string, otherId: string | null, name: string, gender?: Person['gender']): Person {
  const p = player(g);
  const carrier = g.people[carrierId];
  const other = otherId ? g.people[otherId] : undefined;
  const mother = carrier.gender === 'female' ? carrier : other?.gender === 'female' ? other : carrier;
  const father = mother === carrier ? other : carrier;
  const baby = createPerson(g, {
    birthDay: g.day, cityId: p.cityId, father: father ?? undefined, mother, gender: gender ?? (chance(g, 0.5) ? 'male' : 'female'),
    firstName: name, lastName: p.lastName, generation: p.generation + 1, nationality: p.nationality,
  });
  baby.citizenships = Array.from(new Set([...p.citizenships, getCity(p.cityId).countryId]));
  baby.householdWithPlayer = true;
  if (!p.childrenIds.includes(baby.id)) p.childrenIds.push(baby.id);
  if (other && !other.childrenIds.includes(baby.id)) other.childrenIds.push(baby.id);
  ensureRel(g, p.id, baby.id, { type: 'family', bond: 75, metAt: 'Your child' });
  carrier.pregnancy = null;
  stat(g, 'children');
  return baby;
}

export function birthCost(g: GameState) {
  return visitCost(g, 12000);
}

// ── Adoption & IVF ───────────────────────────────────────────────────────────

export function startAdoption(g: GameState): ActionResult {
  const p = player(g);
  const age = ageOf(g, p);
  if (age < 25) return { ok: false, message: 'Adoption agencies require you to be at least 25.' };
  if (g.flags.adoptionPending) return { ok: false, message: 'Your adoption application is already in progress.' };
  if (!p.job && !p.retired && (g.finances.checking + g.finances.savings) < cost(g, 50000)) return { ok: false, message: 'Agencies need to see a stable income or substantial savings.' };
  if (p.criminalRecord > 0) return { ok: false, message: 'Your criminal record disqualifies you.' };
  const fee = cost(g, 22000);
  if (!canAfford(g, fee)) return { ok: false, message: `Adoption fees are about ${fmtMoney(g, fee)}.` };
  charge(g, fee, 'Adoption agency fees', 'family');
  g.flags.adoptionPending = true;
  g.scheduled.push({ day: g.day + randInt(g, 180, 540), defId: 'adoption_match', params: {} });
  log(g, 'You began the adoption process. Home studies and paperwork lie ahead.', 'family', 2);
  return { ok: true, message: 'Application submitted. Matching usually takes 6–18 months.', tone: 'good' };
}

export function tryIVF(g: GameState): ActionResult {
  const p = player(g);
  const partner = partnerOf(g, p);
  const carrierCandidate = p.gender === 'female' ? p : partner?.gender === 'female' ? partner : null;
  if (!carrierCandidate) return { ok: false, message: 'IVF requires someone who can carry the pregnancy. Consider adoption or surrogacy.' };
  if (carrierCandidate.pregnancy) return { ok: false, message: 'Already pregnant.' };
  const age = ageOf(g, carrierCandidate);
  if (age > 48) return { ok: false, message: 'IVF clinics will not treat at this age.' };
  const fee = visitCost(g, 15000);
  if (!canAfford(g, fee, true)) return { ok: false, message: `One IVF cycle costs about ${fmtMoney(g, fee)}.` };
  charge(g, fee, 'IVF treatment cycle', 'health');
  stat(g, 'ivfCycles');
  const pSuccess = age < 35 ? 0.42 : age < 38 ? 0.3 : age < 41 ? 0.18 : age < 44 ? 0.08 : 0.03;
  if (chance(g, pSuccess)) {
    const other = carrierCandidate.id === p.id ? (partner ?? p) : p;
    conceive(g, carrierCandidate, other, true);
    return { ok: true, title: 'IVF cycle complete', message: 'The embryo transfer went well. You’ll find out in a few weeks…', tone: 'good' };
  }
  moodlet(g, 'ivf_fail', 'IVF didn’t work', -12, 45);
  return { ok: false, title: 'Not this time', message: 'The cycle was unsuccessful. You can try again.', tone: 'bad' };
}

export function adoptChild(g: GameState, age: number, name: string): Person {
  const p = player(g);
  const partner = partnerOf(g, p);
  const child = createPerson(g, { birthDay: birthDayForAge(g, age), cityId: p.cityId, firstName: name, lastName: p.lastName, generation: p.generation + 1, culture: pick(g, ['anglo', 'spanish', 'indian', 'nigerian', 'chinese', 'maghreb']) });
  child.fatherId = p.gender === 'male' ? p.id : partner?.gender === 'male' ? partner.id : null;
  child.motherId = p.gender === 'female' ? p.id : partner?.gender === 'female' ? partner.id : null;
  p.childrenIds.push(child.id);
  if (partner && getRel(g, p.id, partner.id)?.livingTogether) { partner.childrenIds.push(child.id); ensureRel(g, partner.id, child.id, { type: 'family', bond: 50 }); }
  child.citizenships = Array.from(new Set([...child.citizenships, ...p.citizenships]));
  child.householdWithPlayer = true;
  child.tags.push('adopted');
  ensureRel(g, p.id, child.id, { type: 'family', bond: 55, metAt: 'Your adopted child' });
  g.flags.adoptionPending = false;
  stat(g, 'children');
  log(g, `You adopted ${name} (age ${age}). Welcome to the family!`, 'family', 3);
  moodlet(g, 'adopted', 'New addition to the family', 18, 90);
  return child;
}

// ── Inheritance ──────────────────────────────────────────────────────────────

/** Distribute a deceased NPC's estate; returns the player's share (already paid). */
export function settleEstate(g: GameState, dead: Person): number {
  const p = player(g);
  const spouse = dead.partnerId && dead.married ? g.people[dead.partnerId] : undefined;
  let estate = Math.max(0, dead.wealth);
  dead.wealth = 0;
  if (estate <= 0) return 0;
  const country = getCountry(getCity(dead.cityId).countryId);
  const threshold = wage(g, 500000, dead.cityId) / Math.max(0.2, country.wage);
  const tax = estate > threshold ? (estate - threshold) * (country.id === 'us' ? 0.4 : country.id === 'ae' ? 0 : 0.25) : 0;
  estate -= tax;
  let toChildren = estate;
  if (spouse?.alive) {
    const half = estate / 2;
    toChildren -= half;
    if (spouse.id === p.id) { earn(g, Math.round(half), `Inheritance from ${dead.firstName}`, 'inheritance'); return Math.round(half); }
    spouse.wealth += half;
  }
  const kids = dead.childrenIds.map((id) => g.people[id]).filter((c) => c?.alive);
  if (!kids.length) return 0;
  let myShare = 0;
  const weights: number[] = kids.map((c) => {
    const r = getRel(g, dead.id, c.id);
    return c.id === p.id && r && r.bond < -40 ? 0 : 1; // estranged children may be written out
  });
  const total = weights.reduce((s, w) => s + w, 0) || 1;
  kids.forEach((c, i) => {
    const share = (toChildren * weights[i]) / total;
    if (c.id === p.id) { myShare = share; if (share > 0) earn(g, Math.round(share), `Inheritance from ${dead.firstName}`, 'inheritance'); }
    else c.wealth += share;
  });
  if (myShare === 0 && kids.some((c) => c.id === p.id)) log(g, `${dead.firstName}’s will left you nothing.`, 'family', 2);
  // The family home passes to the player if they still live there.
  for (const prop of Object.values(g.properties)) {
    if (prop.ownership === 'family' && prop.id === g.residenceId && parentsOf(g, p).every((x) => !x.alive)) {
      prop.ownership = 'owned';
      prop.purchasePrice = 0;
      prop.name = 'Inherited family home';
      log(g, 'You inherited the family home.', 'family', 3);
    }
  }
  return Math.round(myShare);
}

export function childMilestones(g: GameState) {
  // NPC children of the player progress through school by age (on 1 September).
  const p = player(g);
  for (const c of childrenOf(g, p)) {
    if (!c.alive) continue;
    const age = ageOf(g, c);
    const e = c.education.current;
    const kind = age >= 3 && age <= 5 ? 'kindergarten' : age <= 11 && age >= 6 ? 'primary' : age <= 14 && age >= 12 ? 'secondary' : age <= 17 && age >= 15 ? 'highschool' : null;
    if (kind && (!e || e.kind !== kind)) {
      if (e?.kind === 'primary') c.education.level = 'primary';
      if (e?.kind === 'secondary') c.education.level = 'secondary';
      const priv = !!g.flags[`privateSchool_${c.id}`];
      c.education.current = {
        kind, institution: `${pick(g, ['Maplewood', 'Oakridge', 'Lakeside', 'Kingsley', 'Westbrook', 'Ashford'])} ${priv ? 'Academy' : kind === 'highschool' ? 'High School' : kind === 'kindergarten' ? 'Kindergarten' : kind === 'secondary' ? 'Middle School' : 'Primary School'}`,
        tier: priv ? 3 : 2, cityId: c.cityId, year: Math.max(1, age - 5), totalYears: 3, performance: e?.performance ?? clamp(45 + c.attributes.intelligence * 0.3), termGrades: [], attendance: 100, absences: 0,
        startDay: g.day, tuitionPerYear: 0, weeklyHours: 32, clubs: [], scholarship: 0,
      };
      if (kind !== 'kindergarten') log(g, `${c.firstName} started ${kind === 'highschool' ? 'high school' : kind === 'secondary' ? 'middle school' : 'primary school'}.`, 'family', 1);
    } else if (e && kind) {
      e.year = Math.max(1, age - 5);
      e.termGrades.push(Math.round(e.performance));
    }
    if (age === 18 && e?.kind === 'highschool') {
      c.education.level = 'highschool';
      c.education.hsGpa = Math.round(clamp(e.performance / 25, 0, 4) * 100) / 100;
      c.education.current = null;
      log(g, `${c.firstName} graduated from high school (GPA ${c.education.hsGpa.toFixed(2)}).`, 'family', 2);
      g.scheduled.push({ day: g.day + 1, defId: 'child_college', params: { childId: c.id } });
    }
  }
}

/** Child goes to university (NPC path) with whatever funding was decided. */
export function sendChildToUniversity(g: GameState, c: Person, funding: number) {
  const perf = (c.education.hsGpa ?? 2) * 25;
  const major = pick(g, MAJORS.filter((m) => m.difficulty * 100 < perf + 20));
  const city = getCity(c.cityId);
  const tier = perf > 90 ? 4 : perf > 78 ? 3 : 2;
  c.education.current = {
    kind: 'university', institution: tier >= 3 ? `University of ${city.name}` : `${city.name} Metropolitan University`, tier, cityId: c.cityId, year: 1, totalYears: major?.years ?? 3,
    majorId: major?.id, awards: major?.awards ?? 'bachelor', performance: perf, termGrades: [], attendance: 100, absences: 0, startDay: g.day, tuitionPerYear: 0, weeklyHours: 18, clubs: [], scholarship: funding,
  };
  c.goals = Array.from(new Set([...c.goals, 'career']));
  g.flags[`uniEnd_${c.id}`] = addYears(g.day, major?.years ?? 3);
}

export { dateOf, fullName, remember, randomName };

// ── Family traditions ────────────────────────────────────────────────────────
export const TRADITIONS = [
  { id: 'sunday_dinner', label: 'Sunday family dinner', hours: 3, monthlyCost: 120, bond: 2.5, description: 'A weekly meal with everyone at the table.' },
  { id: 'annual_holiday', label: 'Annual family holiday', hours: 0, monthlyCost: 250, bond: 2, description: 'A trip together every summer.' },
  { id: 'festive_gathering', label: 'Big festive gathering', hours: 1, monthlyCost: 60, bond: 1.5, description: 'Holidays with the whole extended family.' },
  { id: 'game_night', label: 'Weekly game night', hours: 2, monthlyCost: 10, bond: 1.8, description: 'Board games, laughter and friendly rivalry.' },
  { id: 'family_sport', label: 'Weekend sport together', hours: 3, monthlyCost: 20, bond: 1.6, description: 'Hiking, football or cycling as a family.' },
];

export function toggleTradition(g: GameState, id: string): ActionResult {
  const t = TRADITIONS.find((x) => x.id === id);
  if (!t) return { ok: false, message: 'Unknown tradition.' };
  if (g.traditions.some((x) => x.id === id)) {
    g.traditions = g.traditions.filter((x) => x.id !== id);
    return { ok: true, message: `You stopped the “${t.label}” tradition.`, tone: 'neutral' };
  }
  g.traditions.push({ id, label: t.label, startedDay: g.day, lastHeldDay: g.day });
  log(g, `Started a family tradition: ${t.label}.`, 'family', 2);
  return { ok: true, message: `New tradition: ${t.label}. It strengthens family bonds every month.`, tone: 'good' };
}

/** Monthly: traditions cost time & money and strengthen family bonds. */
export function monthlyTraditions(g: GameState) {
  if (!g.traditions.length) return;
  const p = player(g);
  const family = [...parentsOf(g, p), ...childrenOf(g, p), ...(partnerOf(g, p) ? [partnerOf(g, p)!] : [])].filter((x) => x.alive && (x.cityId === p.cityId || x.householdWithPlayer));
  for (const tr of g.traditions) {
    const t = TRADITIONS.find((x) => x.id === tr.id);
    if (!t) continue;
    if (t.monthlyCost) charge(g, cost(g, t.monthlyCost), `Tradition – ${t.label}`, 'family');
    for (const m of family) { const r = ensureRel(g, p.id, m.id); r.bond = clamp(r.bond + t.bond, -100, 100); r.lastInteractionDay = g.day; }
    tr.lastHeldDay = g.day;
  }
  if (family.length) moodlet(g, 'traditions', 'Family traditions', Math.min(8, g.traditions.length * 3), 35);
}
