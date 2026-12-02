// Game facade: creating a new life and advancing the simulation clock.
import type { Appearance, Attributes, EduLevel, GameMode, GameState, Gender, Orientation, Personality } from './types';
import { chance, randInt } from './rng';
import { clamp } from './util';
import { addYears, ageOn, dateOf, dayFrom } from './time';
import { getCity, getCountry } from './data/world';
import { MAJORS } from './data/education';
import { EDU_RANK, getCareer } from './data/careers';
import { ageOf, ensureRel, log, moodlet, player } from './systems/core';
import { createPerson, setupBackstory, birthDayForAge, createAdultNpc } from './systems/person';
import { initEconomy, initMarket, monthlyEconomy, dailyMarket } from './systems/economy';
import { initFinances, monthlyFinances } from './systems/finance';
import { dailyWork, monthlyCareer, refreshJobMarket } from './systems/career';
import { chargeTuition, dailyCourses, dailySchool, endOfTerm, schoolYearStart } from './systems/education';
import { annualMortality, dailyHealth, deathCause, monthlyHealth } from './systems/health';
import { dailyHappiness } from './systems/happiness';
import { monthlyRomance, weeklySocial } from './systems/relationships';
import { checkBirths, childMilestones, createFamilyHome, generateBirthFamily, monthlyFamily, monthlyTraditions } from './systems/family';
import { monthlyNpcs } from './systems/npc';
import { generatePropertyListings, monthlyProperties } from './systems/housing';
import { monthlyVehicles } from './systems/vehicles';
import { monthlyBusinesses } from './systems/business';
import { dailyTravel, checkNaturalisation } from './systems/world';
import { checkAchievements } from './systems/achievements';
import { playerDies, defaultHabits } from './systems/legacy';
import { resetWeeklyActivities } from './systems/activities';
import { processScheduled, rollRandomEvent } from './events/engine';

export const SAVE_VERSION = 1;

export interface NewGameOptions {
  mode: GameMode;
  firstName: string;
  lastName: string;
  gender: Gender;
  orientation: Orientation;
  birthDate: { y: number; m: number; d: number };
  nationality: string;
  birthCityId: string;
  appearance: Appearance;
  personality: Personality;
  attributes: Attributes;
  traits: string[];
  interests: string[];
  familyTier: number;
  seed?: number;
  sandbox?: { startAge: number; startingMoney: number; cityId?: string; education?: EduLevel; majorId?: string };
}

export function newGame(o: NewGameOptions): GameState {
  const seed = o.seed ?? Math.floor(Math.random() * 2 ** 31);
  const birthDay = dayFrom(o.birthDate.y, o.birthDate.m, o.birthDate.d);
  const startAge = o.mode === 'sandbox' ? clamp(o.sandbox?.startAge ?? 0, 0, 80) : 0;
  const startDay = startAge > 0 ? addYears(birthDay, startAge) : birthDay;
  const g = {
    meta: { id: `life-${seed.toString(36)}-${Date.now().toString(36)}`, saveVersion: SAVE_VERSION, mode: o.mode, createdAt: Date.now(), playTimeMs: 0, generation: 1, familyName: o.lastName },
    settings: { difficulty: o.mode === 'realistic' ? 1.12 : 1, eventFrequency: 1, autosaveMonths: 1, pauseOnEvents: true },
    rng: seed, nextId: 0, day: startDay, hour: 8, startDay, playerId: '', people: {}, rels: {}, finances: initFinances(),
    habits: defaultHabits(startAge), properties: {}, residenceId: null, vehicles: {}, businesses: {},
    economy: null as any, market: null as any, jobMarket: { refreshedDay: 0, listings: [] }, propertyMarket: { refreshedDay: 0, cityId: '', listings: [] },
    applications: [], uniApplications: [], scheduled: [], pendingEvents: [], cooldowns: {}, flags: {}, log: [], moodlets: [],
    week: { startDay: startDay, usedHours: 0 }, achievements: {}, lineage: [], will: { heirId: null, split: 'equal' }, traditions: [],
    travel: { visitedCities: [o.birthCityId], trips: [], currentTrip: null }, stats: {}, dead: false,
    parenting: { style: 'balanced', hoursPerWeek: 8, childBudget: 1 },
  } as unknown as GameState;
  g.economy = initEconomy(g);
  g.market = initMarket(g);

  const cityId = o.mode === 'sandbox' && o.sandbox?.cityId ? o.sandbox.cityId : o.birthCityId;
  const me = createPerson(g, {
    birthDay, cityId: o.birthCityId, nationality: o.nationality, firstName: o.firstName.trim() || 'Alex', lastName: o.lastName.trim() || 'Smith',
    gender: o.gender, orientation: o.orientation, setupAdult: false, generation: 1,
  });
  me.appearance = { ...o.appearance };
  me.personality = { ...o.personality };
  me.attributes = { ...o.attributes };
  me.traits = o.traits.slice(0, 6);
  me.interests = o.interests.length ? o.interests.slice(0, 4) : me.interests;
  me.citizenships = Array.from(new Set([o.nationality, getCity(o.birthCityId).countryId]));
  me.happiness = 75;
  g.playerId = me.id;
  generateBirthFamily(g, me, clamp(o.familyTier, 0, 4));
  g.flags.familyTier = o.familyTier;
  if (o.traits.includes('healthy_genes')) me.health.health = 100;
  if (o.traits.includes('frail')) me.health.health = 82;
  me.health.weightKg = 3.4;

  if (startAge > 0) {
    setupBackstory(g, me, startAge, o.familyTier);
    me.job = null; me.retired = false; me.offscreenPartner = null; me.offscreenChildren = 0; me.married = false; me.education.certs = [];
    if (o.sandbox?.education) {
      const lvl = o.sandbox.education;
      me.education.level = lvl;
      me.education.degrees = [];
      if (EDU_RANK[lvl] >= EDU_RANK.bachelor && startAge >= 21) {
        const major = MAJORS.find((m) => m.id === o.sandbox!.majorId) ?? MAJORS[0];
        me.education.degrees.push({ level: lvl === 'master' || lvl === 'doctorate' ? 'bachelor' : lvl, majorId: major.id, name: `${lvl === 'professional' ? 'Doctor' : 'Bachelor'} of ${major.name}`, institution: `University of ${getCity(cityId).name}`, tier: 3, gpa: 3.3, year: dateOf(startDay).y - 2 });
        if (lvl === 'master' || lvl === 'doctorate') me.education.degrees.push({ level: lvl, majorId: major.id, name: `${lvl === 'master' ? 'Master' : 'PhD'} of ${major.name}`, institution: `University of ${getCity(cityId).name}`, tier: 3, gpa: 3.5, year: dateOf(startDay).y - 1 });
      }
    }
    if (startAge >= 18) g.flags.driversLicense = chance(g, 0.8);
    // Age the parents and grandparents appropriately; some may have passed.
    for (const pid of [me.fatherId, me.motherId]) {
      const par = pid ? g.people[pid] : null;
      if (!par) continue;
      par.birthDay -= startAge * 365;
      if (ageOf(g, par) > 70 && chance(g, (ageOf(g, par) - 65) / 40)) { par.alive = false; par.deathDay = g.day - randInt(g, 30, 2000); par.causeOfDeath = 'natural causes'; }
    }
    for (const id of Object.keys(g.people)) {
      const n = g.people[id];
      if (id === me.id || [me.fatherId, me.motherId].includes(id)) continue;
      if (n.childrenIds.includes(me.fatherId ?? '') || n.childrenIds.includes(me.motherId ?? '')) { n.birthDay -= startAge * 365; if (ageOf(g, n) > 85) { n.alive = false; n.deathDay = g.day - 1000; } }
      if (me.fatherId && n.fatherId === me.fatherId && id !== me.id) n.birthDay -= startAge * 365;
    }
    if (startAge >= 18 && cityId !== me.cityId) me.cityId = cityId;
    if (startAge >= 22) {
      // Independent adult: own rental home.
      const home = createFamilyHome(g, cityId, 1);
      home.ownership = 'rented';
      home.name = 'Apartment';
      home.kind = 'apartment';
      home.rent = Math.round(home.value * 0.045 / 12);
      home.leaseEndDay = g.day + 200;
      g.residenceId = home.id;
      for (const id of Object.keys(g.people)) if (id !== me.id) g.people[id].householdWithPlayer = false;
    }
    g.finances.checking = Math.round(o.sandbox?.startingMoney ?? 0);
    me.health.weightKg = 70 * (me.appearance.heightCm / 172) ** 2 * (me.gender === 'female' ? 0.88 : 1);
    me.health.fitness = clamp(40 + me.attributes.athleticism * 0.3);
    if (startAge >= 6 && startAge < 18) schoolYearStart(g);
  }
  if (o.mode === 'sandbox' && o.sandbox) g.settings.startingMoney = o.sandbox.startingMoney;
  if (o.mode === 'legacy') g.flags.legacyGoals = true;
  if (o.mode === 'realistic') g.finances.creditScore = 620;
  me.health.lastCheckupDay = null;
  refreshJobMarket(g);
  generatePropertyListings(g, me.cityId);
  log(g, startAge === 0 ? `👶 ${me.firstName} ${me.lastName} was born in ${getCity(o.birthCityId).name}, ${getCountry(getCity(o.birthCityId).countryId).name}.` : `${me.firstName} ${me.lastName}’s story begins at age ${startAge} in ${getCity(me.cityId).name}.`, 'life', 3);
  return g;
}

function isBirthday(birthDay: number, day: number) {
  const b = dateOf(birthDay);
  const n = dateOf(day);
  return b.m === n.m && b.d === n.d;
}

/** Advance the simulation by exactly one day. */
export function tickDay(g: GameState) {
  if (g.dead) return;
  g.day += 1;
  const p = player(g);
  const { m, d, wd } = dateOf(g.day);

  // Weekly rollover (Mondays).
  if (wd === 1) {
    g.week = { startDay: g.day, usedHours: 0 };
    resetWeeklyActivities(g);
    weeklySocial(g);
  }
  // Monthly rollover.
  if (d === 1) monthly(g);
  if (g.dead) return;

  // Calendar-driven events.
  if (m === 9 && d === 1) { schoolYearStart(g); childMilestones(g); chargeTuition(g); }
  if (m === 1 && d === 15) chargeTuition(g);
  if ((m === 12 && d === 13) || (m === 6 && d === 10)) {
    const e = p.education.current;
    if (e && e.kind !== 'kindergarten' && ageOf(g, p) >= 9) g.scheduled.push({ day: g.day, defId: 'exams', params: {} });
  }
  if ((m === 12 && d === 20) || (m === 6 && d === 20)) endOfTerm(g);
  if (m === 1 && d === 1 && p.job) p.job.vacationUsed = 0;

  // Birthdays.
  if (isBirthday(p.birthDay, g.day)) birthday(g);

  // Daily systems.
  dailyMarket(g);
  dailyHealth(g);
  if (!(g.flags.parentalLeaveUntil > g.day)) dailyWork(g);
  dailySchool(g);
  dailyCourses(g);
  dailyTravel(g);
  checkBirths(g);
  dailyHappiness(g);
  if (p.job && !p.job.businessId && g.day >= p.job.nextReviewDay && !g.scheduled.some((s) => s.defId === 'performance_review') && !g.pendingEvents.some((e) => e.defId === 'performance_review')) {
    p.job.nextReviewDay = g.day + 365;
    if (!p.job.partTime && !getCareer(p.job.careerId)?.special) g.scheduled.push({ day: g.day, defId: 'performance_review', params: {} });
  }
  processScheduled(g);
  rollRandomEvent(g);
  if (p.health.health <= 0.5 && !g.dead) playerDies(g, deathCause(g, p));
}

function monthly(g: GameState) {
  const p = player(g);
  monthlyEconomy(g);
  monthlyFinances(g);
  monthlyCareer(g);
  refreshJobMarket(g);
  monthlyHealth(g, p);
  monthlyNpcs(g);
  monthlyFamily(g);
  monthlyTraditions(g);
  monthlyRomance(g);
  monthlyProperties(g);
  monthlyVehicles(g);
  monthlyBusinesses(g);
  checkAchievements(g);
  if (dateOf(g.day).m === 1) checkNaturalisation(g);
  if (g.propertyMarket.cityId !== p.cityId || g.day - g.propertyMarket.refreshedDay > 60) generatePropertyListings(g, p.cityId);
  // Mortality.
  const q = annualMortality(g, p);
  if (chance(g, q / 12)) playerDies(g, deathCause(g, p));
}

function birthday(g: GameState) {
  const p = player(g);
  const age = ageOn(p.birthDay, g.day);
  if (age > 0) {
    moodlet(g, 'birthday', `${age}th birthday`, 5, 3);
    log(g, `🎂 Happy ${age}${['th', 'st', 'nd', 'rd'][age % 10 > 3 || Math.floor(age / 10) === 1 ? 0 : age % 10]} birthday!`, 'life', age % 10 === 0 || age === 18 || age === 1 ? 2 : 1);
  }
  // Habits mature with age.
  if (age === 6 && g.habits.studyHours === 0) g.habits.studyHours = 3;
  if (age === 13) { g.habits.sleepHours = 8.5; g.habits.socialHours = Math.max(g.habits.socialHours, 6); }
  if (age === 18) {
    g.habits.sleepHours = 7.5;
    g.finances.creditScore = 650;
    log(g, 'You are now a legal adult. New freedoms — and responsibilities — await.', 'life', 3);
    moodlet(g, 'adult', 'Officially an adult', 8, 30);
  }
  if (age === 23 && g.flags.familyTier !== undefined && p.education.current === null && !p.job) moodlet(g, 'quarterlife', 'Quarter-life anxiety', -4, 60);
  if (age >= 22 && g.residenceId && g.properties[g.residenceId]?.ownership === 'family' && !g.flags.parentsAskedRent) {
    g.flags.parentsAskedRent = true;
    g.scheduled.push({ day: g.day + 30, defId: 'parents_rent', params: {} });
  }
  const country = getCountry(getCity(p.cityId).countryId);
  if (age === country.retirementAge && !p.retired && p.job) g.scheduled.push({ day: g.day, defId: 'retirement_age', params: {} });
  // Children's birthdays could be added here; NPCs age implicitly.
  void birthDayForAge; void createAdultNpc; void ensureRel;
}

/** Advance up to `days` days, stopping early when a decision is required. */
export function advance(g: GameState, days: number): number {
  let n = 0;
  while (n < days && !g.dead && g.pendingEvents.length === 0) {
    tickDay(g);
    n += 1;
  }
  g.hour = 8;
  return n;
}
