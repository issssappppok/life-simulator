// NPC artificial life. Every NPC is simulated monthly whether or not the player
// interacts with them: they study, work, get promoted or laid off, date, marry,
// have children, move away, age, fall ill and die — and reach out to the player.
import type { GameState, Person } from '../types';
import { chance, gaussian, pick, rand, randInt } from '../rng';
import { clamp } from '../util';
import { citiesOf, getCity, getCountry } from '../data/world';
import { getCareer } from '../data/careers';
import { MAJORS, institutionsIn } from '../data/education';
import { ageOf, cost, ensureRel, fullName, getRel, log, otherId, player, relKey, wage } from './core';
import { annualMortality, deathCause, npcMonthlyHealth } from './health';
import { assignNpcJob, birthDayForAge, createAdultNpc, createPerson, cultureOf, randomName } from './person';
import { isFamily, orientationMatch, relationLabel } from './relationships';
import { settleEstate } from './family';

/** How much the player cares about this NPC (drives whether we simulate them in detail). */
export function isClose(g: GameState, n: Person): boolean {
  const p = player(g);
  if (isFamily(g, p, n)) return true;
  const r = getRel(g, p.id, n.id);
  return !!r && (r.bond >= 35 || ['dating', 'partner', 'engaged', 'spouse'].includes(r.type));
}

export function monthlyNpcs(g: GameState) {
  const p = player(g);
  for (const id of Object.keys(g.people)) {
    const n = g.people[id];
    if (!n || id === g.playerId || !n.alive) continue;
    const age = ageOf(g, n);
    npcMonthlyHealth(g, n);
    if (chance(g, annualMortality(g, n) / 12)) { npcDies(g, n); continue; }
    const close = isClose(g, n);
    npcEducation(g, n, age);
    if (age >= 18) npcCareer(g, n, age);
    if (age >= 18) npcRomance(g, n, age, close);
    npcMove(g, n, age, close);
    npcWealth(g, n, age);
    n.happiness = clamp(n.happiness + (62 - n.happiness) * 0.1 + gaussian(g, 0, 3));
    if (close && n.id !== p.partnerId) npcReachOut(g, n, age);
  }
  prune(g);
}

function npcDies(g: GameState, n: Person) {
  const p = player(g);
  n.alive = false;
  n.deathDay = g.day;
  n.causeOfDeath = deathCause(g, n);
  n.job = null;
  const r = getRel(g, p.id, n.id);
  const fam = isFamily(g, p, n);
  if (n.partnerId) {
    const partner = g.people[n.partnerId];
    if (partner && partner.id !== p.id) partner.partnerId = null;
  }
  const inherited = settleEstate(g, n);
  if (p.partnerId === n.id) {
    p.partnerId = null;
    g.flags.tryingForBaby = false;
    n.householdWithPlayer = false;
  }
  if (fam || (r && r.bond > 15) || p.partnerId === n.id) {
    g.scheduled.push({ day: g.day, defId: 'death_of_loved_one', params: { npcId: n.id, inherited } });
  } else if (r) {
    log(g, `${fullName(n)} died at ${ageOf(g, n)}.`, 'social', 0);
  }
}

function npcEducation(g: GameState, n: Person, age: number) {
  const p = player(g);
  if (p.childrenIds.includes(n.id) && age < 18) return; // handled by the family system
  const lvl = n.education.level;
  if (age === 12 && lvl === 'none') n.education.level = 'primary';
  if (age === 15 && lvl === 'primary') n.education.level = 'secondary';
  if (age === 18 && (lvl === 'secondary' || lvl === 'primary') && chance(g, 0.12)) {
    n.education.level = chance(g, 0.85) ? 'highschool' : 'secondary';
    if (n.education.level === 'highschool' && !n.education.current && chance(g, clamp(0.2 + (n.attributes.intelligence - 50) / 80 + (n.wealth > 0 ? 0.1 : 0), 0.05, 0.85))) {
      const major = pick(g, MAJORS.filter((m) => m.difficulty * 100 < n.attributes.intelligence + 30));
      const insts = institutionsIn(getCity(n.cityId)).filter((i) => i.kind === 'university');
      n.education.current = {
        kind: 'university', institution: insts.length ? pick(g, insts).name : `University of ${getCity(n.cityId).name}`, tier: 2, cityId: n.cityId, year: 1,
        totalYears: major?.years ?? 3, majorId: major?.id, awards: major?.awards ?? 'bachelor', performance: 60, termGrades: [], attendance: 100, absences: 0,
        startDay: g.day, tuitionPerYear: 0, weeklyHours: 18, clubs: [], scholarship: 0,
      };
    }
  }
  const e = n.education.current;
  if (e && e.kind === 'university' && g.day - e.startDay > e.totalYears * 365) {
    const major = e.majorId ? MAJORS.find((m) => m.id === e.majorId) : undefined;
    n.education.degrees.push({ level: e.awards ?? 'bachelor', majorId: e.majorId, name: `Degree in ${major?.name ?? 'Arts'}`, institution: e.institution, tier: e.tier, gpa: Math.round(clamp(gaussian(g, 3, 0.4), 2, 4) * 10) / 10, year: new Date(g.day * 86400000).getUTCFullYear() });
    n.education.level = e.awards ?? 'bachelor';
    n.education.current = null;
    if (isClose(g, n)) log(g, `${n.firstName} graduated from ${e.institution}.`, 'social', 1);
  }
}

function npcCareer(g: GameState, n: Person, age: number) {
  const country = getCountry(getCity(n.cityId).countryId);
  if (n.retired) return;
  if (age >= country.retirementAge + randInt(g, -2, 3) && chance(g, 0.2)) {
    n.retired = true;
    if (n.job) n.careerHistory.unshift({ careerId: n.job.careerId, title: n.job.title, employer: n.job.employer, startDay: n.job.startDay, endDay: g.day, reason: 'Retired', finalSalary: n.job.salary });
    n.job = null;
    if (isClose(g, n)) log(g, `${n.firstName} retired.`, 'social', 1);
    return;
  }
  if (n.education.current && n.education.current.kind !== 'course') return;
  const econ = g.economy.phase;
  if (!n.job) {
    if (chance(g, econ === 'recession' ? 0.06 : 0.14)) {
      assignNpcJob(g, n, age, 2);
      const nj = n.job as import('../types').Job | null;
      if (nj && isClose(g, n)) log(g, `${n.firstName} started a new job as ${nj.title}.`, 'social', 1);
    }
    return;
  }
  const job = n.job;
  const career = getCareer(job.careerId);
  // Lay-offs in bad times.
  const layoff = (econ === 'recession' ? 0.015 : 0.002) * (career?.sensitivity ?? 0.5);
  if (chance(g, layoff)) {
    n.careerHistory.unshift({ careerId: job.careerId, title: job.title, employer: job.employer, startDay: job.startDay, endDay: g.day, reason: 'Laid off', finalSalary: job.salary });
    n.job = null;
    if (isClose(g, n)) {
      log(g, `${n.firstName} lost ${n.gender === 'male' ? 'his' : n.gender === 'female' ? 'her' : 'their'} job.`, 'social', 2);
      if (chance(g, 0.35)) g.scheduled.push({ day: g.day + randInt(g, 3, 25), defId: 'npc_needs_money', params: { npcId: n.id } });
    }
    return;
  }
  // Promotions and raises.
  if (career && !career.special && job.level < career.levels.length - 1 && chance(g, 0.012 + (n.personality.conscientiousness - 50) / 5000)) {
    job.level += 1;
    job.title = career.levels[job.level].title;
    job.salary = Math.round(Math.max(job.salary * 1.12, wage(g, career.levels[job.level].salary, n.cityId)));
    if (isClose(g, n)) log(g, `${n.firstName} was promoted to ${job.title}.`, 'social', 1);
  }
  if (g.day >= job.nextReviewDay) {
    job.salary = Math.round(job.salary * (1 + g.economy.inflation * 0.8 + rand(g) * 0.02));
    job.nextReviewDay = g.day + 365;
  }
  // Occasionally change jobs.
  if (chance(g, 0.004)) {
    assignNpcJob(g, n, age, 2);
  }
}

function npcRomance(g: GameState, n: Person, age: number, close: boolean) {
  const p = player(g);
  if (n.partnerId === p.id) return; // player relationship handled elsewhere
  const partner = n.partnerId ? g.people[n.partnerId] : undefined;
  if (!partner && !n.offscreenPartner && age >= 18 && age < 70) {
    const pFind = age < 22 ? 0.008 : age < 40 ? 0.018 : 0.006;
    if (chance(g, pFind)) {
      if (close) {
        const pa = createAdultNpc(g, n.cityId, Math.max(18, age - 4), age + 4, {
          gender: n.orientation === 'straight' ? (n.gender === 'male' ? 'female' : 'male') : n.orientation === 'gay' ? n.gender : undefined,
          orientation: n.orientation === 'gay' ? 'gay' : 'straight',
        });
        if (orientationMatch(n, pa)) {
          pa.married = false; pa.offscreenPartner = null; pa.offscreenChildren = 0;
          n.partnerId = pa.id; pa.partnerId = n.id;
          g.flags[`couple_${relKey(n.id, pa.id)}`] = g.day;
          ensureRel(g, p.id, pa.id, { bond: 5, metAt: `${n.firstName}’s partner` });
          log(g, `${n.firstName} is dating someone new: ${pa.firstName}.`, 'social', 1);
        } else delete g.people[pa.id];
      } else {
        n.offscreenPartner = `${randomName(g, cultureOf(n.nationality), n.gender === 'male' ? 'female' : 'male')} ${n.lastName}`;
      }
    }
    return;
  }
  if (partner && partner.alive) {
    const since = g.flags[`couple_${relKey(n.id, partner.id)}`] ?? g.day - 400;
    if (!n.married && g.day - since > 500 && chance(g, 0.025)) {
      n.married = partner.married = true;
      if (close) g.scheduled.push({ day: g.day + randInt(g, 5, 30), defId: 'wedding_invite', params: { npcId: n.id } });
    }
    if (n.married && chance(g, 0.0012)) {
      n.married = partner.married = false;
      n.partnerId = null; partner.partnerId = null;
      if (close) log(g, `${n.firstName} and ${partner.firstName} are getting divorced.`, 'social', 2);
      return;
    }
    // Children (real NPCs when close: grandchildren, nieces & nephews).
    const mother = n.gender === 'female' ? n : partner.gender === 'female' ? partner : null;
    const father = mother === n ? partner : n;
    if (mother && father.gender === 'male' && ageOf(g, mother) >= 20 && ageOf(g, mother) <= 42 && n.childrenIds.length < 4) {
      const want = n.goals.includes('family') || partner.goals.includes('family') ? 0.016 : 0.007;
      if (chance(g, want)) {
        if (close) {
          const baby = createPerson(g, { birthDay: g.day, cityId: n.cityId, father, mother, lastName: father.lastName, generation: n.generation + 1 });
          ensureRel(g, p.id, baby.id, { type: 'family', bond: 30, metAt: 'Born into the family' });
          const label = relationLabel(g, p, baby);
          log(g, `👶 ${n.firstName} had a baby: ${baby.firstName} (your ${label.toLowerCase()}).`, 'family', 2);
          if (['Grandson', 'Granddaughter', 'Grandchild'].includes(label)) g.scheduled.push({ day: g.day + 1, defId: 'grandchild_born', params: { npcId: baby.id } });
        } else n.offscreenChildren += 1;
      }
    }
  } else if (n.offscreenPartner) {
    if (!n.married && chance(g, 0.02)) n.married = true;
    if (age >= 22 && age <= 42 && n.offscreenChildren < 3 && chance(g, 0.008)) n.offscreenChildren += 1;
    if (chance(g, 0.002)) { n.offscreenPartner = null; n.married = false; }
  }
  // The player's parents may have more children while the player is young.
  if ((p.fatherId === n.id || p.motherId === n.id) && n.gender === 'female' && partner && ageOf(g, n) < 42 && ageOf(g, p) < 12 && chance(g, 0.006)) {
    const baby = createPerson(g, { birthDay: g.day, cityId: n.cityId, father: partner, mother: n, lastName: partner.lastName, generation: p.generation });
    baby.householdWithPlayer = true;
    ensureRel(g, p.id, baby.id, { type: 'family', bond: 45, metAt: 'Your younger sibling' });
    g.scheduled.push({ day: g.day + 1, defId: 'sibling_born', params: { npcId: baby.id } });
  }
}

function npcMove(g: GameState, n: Person, age: number, close: boolean) {
  const p = player(g);
  if (n.householdWithPlayer || age < 20 || age > 65) return;
  if ((p.fatherId === n.id || p.motherId === n.id) && ageOf(g, p) < 18) return;
  if (!chance(g, age < 35 ? 0.003 : 0.0012)) return;
  const domestic = chance(g, 0.75);
  const options = domestic ? citiesOf(getCity(n.cityId).countryId).filter((c) => c.id !== n.cityId) : citiesOf(pick(g, n.citizenships)).filter((c) => c.id !== n.cityId);
  if (!options.length) return;
  const dest = pick(g, options);
  n.cityId = dest.id;
  if (n.partnerId && g.people[n.partnerId] && n.partnerId !== p.id) g.people[n.partnerId].cityId = dest.id;
  if (close) log(g, `${n.firstName} moved to ${dest.name}.`, 'social', 1);
}

function npcWealth(g: GameState, n: Person, age: number) {
  if (age < 18) return;
  if (n.job) n.wealth += (n.job.salary / 12) * clamp(0.03 + (n.personality.conscientiousness - 50) / 800, 0.005, 0.1);
  else if (n.retired) n.wealth -= cost(g, 450, n.cityId);
  else if (!n.education.current) n.wealth -= cost(g, 600, n.cityId);
  if (n.wealth > 0) n.wealth *= 1 + (g.economy.inflation + 0.012) / 12;
}

function npcReachOut(g: GameState, n: Person, age: number) {
  const p = player(g);
  const myAge = ageOf(g, p);
  const queued = (id: string) => g.scheduled.some((s) => s.defId === id && s.params.npcId === n.id) || g.pendingEvents.some((e) => e.defId === id && e.params.npcId === n.id);
  const r = getRel(g, p.id, n.id);
  if (!r) return;
  const sameCity = n.cityId === p.cityId;
  if (sameCity && myAge >= 6 && age >= 6 && r.bond > 30 && chance(g, 0.025 * (1 + n.personality.extraversion / 100)) && !queued('npc_invite')) {
    g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'npc_invite', params: { npcId: n.id } });
  }
  if ((p.fatherId === n.id || p.motherId === n.id) && age >= 72 && n.health.health < 55 && myAge >= 25 && !g.flags.elderCare && !queued('parent_needs_care') && chance(g, 0.04)) {
    g.scheduled.push({ day: g.day + randInt(g, 1, 20), defId: 'parent_needs_care', params: { npcId: n.id } });
  }
  if (r.bond < -30 && chance(g, 0.01) && !queued('npc_confrontation')) {
    g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'npc_confrontation', params: { npcId: n.id } });
  }
  if (r.bond > 50 && age >= 18 && myAge >= 18 && n.wealth < cost(g, 1000) && chance(g, 0.008) && !queued('npc_needs_money')) {
    g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'npc_needs_money', params: { npcId: n.id } });
  }
}

/** Forget people who no longer matter to keep the world (and save files) lean. */
function prune(g: GameState) {
  const p = player(g);
  const protectedIds = new Set<string>([p.id, p.partnerId ?? '', p.job?.managerId ?? '', ...(p.job?.colleagueIds ?? [])]);
  for (const id of Object.keys(g.people)) {
    const n = g.people[id];
    if (protectedIds.has(id)) continue;
    const r0 = getRel(g, p.id, id);
    if (n.alive && r0 && (r0.bond >= 15 || g.day - r0.lastInteractionDay < 365 * 3)) continue;
    // Keep anyone in the family tree.
    const related = isFamily(g, p, n) || p.childrenIds.some((c) => g.people[c]?.partnerId === id) || relationLabel(g, p, n).includes('-in-law') || n.generation > 0 && n.childrenIds.some((c) => isFamily(g, p, g.people[c] ?? n));
    if (related) continue;
    const r = getRel(g, p.id, id);
    const dead = !n.alive && g.day - (n.deathDay ?? g.day) > 365 * 2;
    const forgotten = r ? r.bond < 15 && g.day - r.lastInteractionDay > 365 * 3 && !['ex', 'exSpouse', 'enemy', 'spouse'].includes(r.type) : true;
    if (!(dead || forgotten)) continue;
    const isPartnerOfClose = Object.values(g.people).some((x) => x.partnerId === id && x.alive && isClose(g, x));
    if (!isPartnerOfClose) {
      delete g.people[id];
      for (const key of Object.keys(g.rels)) {
        const rel = g.rels[key];
        if (rel.a === id || rel.b === id) delete g.rels[key];
      }
      for (const other of Object.values(g.people)) {
        if (other.partnerId === id) other.partnerId = null;
        if (other.friendIds.length) other.friendIds = other.friendIds.filter((f) => f !== id);
      }
    }
  }
  void otherId;
}

export function spawnClassmates(g: GameState, n: number, context: string) {
  const p = player(g);
  const age = ageOf(g, p);
  const out: Person[] = [];
  for (let i = 0; i < n; i++) {
    const c = createPerson(g, { birthDay: birthDayForAge(g, Math.max(3, age + randInt(g, -1, 0))), cityId: p.cityId, tags: ['classmate'] });
    ensureRel(g, p.id, c.id, { bond: randInt(g, 0, 20), metAt: context });
    out.push(c);
  }
  return out;
}
