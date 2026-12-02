// Careers: job market, qualifications, applications, daily performance,
// reviews, raises, promotions, layoffs, retirement and special careers.
import { fmtMoney } from '../format';
import type { ActionResult, GameState, Job, JobListing, Person } from '../types';
import { chance, gaussian, pick, rand, randInt, weightedPick } from '../rng';
import { clamp, newId, sigmoid } from '../util';
import { isWeekday } from '../time';
import { CAREERS, EDU_LABEL, EDU_RANK, PART_TIME_JOBS, getCareer, type Career } from '../data/careers';
import { getCity, getCountry, hasRightToWork } from '../data/world';
import { getCondition } from '../data/people';
import { CERT_NAMES, getMajor } from '../data/education';
import { ageOf, ensureRel, fullName, log, moodlet, player, playerAge, practice, skill, stat, wage } from './core';
import { createAdultNpc, employerName } from './person';
import { annualTax } from './finance';

export function experienceYears(g: GameState, p: Person, careerId: string): number {
  let days = p.careerHistory.filter((c) => c.careerId === careerId).reduce((s, c) => s + (c.endDay - c.startDay), 0);
  if (p.job?.careerId === careerId) days += g.day - p.job.startDay;
  return days / 365.25;
}
export function totalExperience(g: GameState, p: Person): number {
  let days = p.careerHistory.reduce((s, c) => s + (c.endDay - c.startDay), 0);
  if (p.job) days += g.day - p.job.startDay;
  return days / 365.25;
}

export interface Qualification { ok: boolean; missing: string[]; score: number; }

/** Does a person meet the requirements of a career level? */
export function qualification(g: GameState, p: Person, career: Career, level: number, cityId?: string): Qualification {
  const missing: string[] = [];
  const age = ageOf(g, p);
  const lv = career.levels[level];
  let score = 0.6;
  if (age < career.minAge) missing.push(`Minimum age ${career.minAge}`);
  if (level === 0 && career.maxEntryAge && age > career.maxEntryAge) missing.push(`Entry age limit ${career.maxEntryAge}`);
  const needEdu = lv.edu ?? career.edu;
  if (EDU_RANK[p.education.level] < EDU_RANK[needEdu]) missing.push(EDU_LABEL[needEdu]);
  if (career.majors && EDU_RANK[career.edu] >= EDU_RANK.bachelor) {
    const hasMajor = p.education.degrees.some((d) => d.majorId && career.majors!.includes(d.majorId));
    const hasCert = career.certs?.some((c) => p.education.certs.includes(c));
    if (!hasMajor && !(career.certMode === 'alternative' && hasCert)) {
      missing.push(`Degree in ${career.majors.map((m) => getMajor(m)?.name ?? m).slice(0, 3).join(' / ')}${career.certMode === 'alternative' && career.certs ? ` or ${CERT_NAMES[career.certs[0]] ?? career.certs[0]}` : ''}`);
    } else if (!hasMajor && hasCert) score -= 0.1;
    else score += 0.1;
  } else if (career.certMode === 'alternative' && career.certs && EDU_RANK[p.education.level] < EDU_RANK[career.edu]) {
    // handled above by edu check
  }
  if (career.certMode === 'required' && career.certs) {
    for (const c of career.certs) if (!p.education.certs.includes(c)) missing.push(CERT_NAMES[c] ?? c);
  }
  if (career.experienceFrom) {
    const yrs = experienceYears(g, p, career.experienceFrom.careerId);
    if (yrs < career.experienceFrom.years) missing.push(`${career.experienceFrom.years} years as a ${getCareer(career.experienceFrom.careerId)?.name.toLowerCase()} professional`);
  }
  const exp = experienceYears(g, p, career.id);
  if (level > 0 && exp < lv.years * 0.75) missing.push(`${Math.ceil(lv.years * 0.75)}+ years of ${career.name.toLowerCase()} experience`);
  const primary = career.skills[0];
  const needSkill = career.skillMin + level * 7;
  if (skill(p, primary) < needSkill) missing.push(`${primary[0].toUpperCase() + primary.slice(1)} skill ${needSkill}+`);
  if (career.fitness && p.health.fitness < career.fitness) missing.push(`Fitness ${career.fitness}+`);
  if (p.criminalRecord > 0 && ['police', 'judge', 'teacher', 'childcare', 'military', 'lawyer', 'diplomat'].includes(career.id)) missing.push('A clean criminal record');
  if (cityId) {
    const countryId = getCity(cityId).countryId;
    if (!hasRightToWork(p.citizenships, countryId)) score -= 0.25; // visa sponsorship needed
  }
  // Quality score for competitive screening.
  score += (skill(p, primary) - needSkill) / 120 + (career.skills[1] ? skill(p, career.skills[1]) / 400 : 0);
  const bestDeg = p.education.degrees.reduce((m, d) => Math.max(m, d.tier), 0);
  score += bestDeg * 0.03 + (p.education.degrees.find((d) => d.gpa >= 3.5) ? 0.04 : 0);
  score += Math.min(0.15, (exp - lv.years) * 0.02);
  score += (p.attributes.social - 50) / 400;
  if (p.criminalRecord > 0) score -= 0.15;
  return { ok: missing.length === 0, missing, score: clamp(score, 0.02, 0.98) };
}

export function careerSalary(g: GameState, career: Career, level: number, cityId: string) {
  return wage(g, career.levels[level].salary, cityId);
}

// ── Job market ───────────────────────────────────────────────────────────────

function makeListing(g: GameState, career: Career, level: number, cityId: string, remote = false): JobListing {
  const lv = career.levels[level];
  return {
    id: newId(g, 'j'), careerId: career.id, level, title: lv.title, employer: employerName(g, career.industry, cityId), cityId,
    salary: Math.round(careerSalary(g, career, level, cityId) * (0.88 + rand(g) * 0.27)), hoursPerWeek: career.hours + randInt(g, -3, 4),
    remote, partTime: false, postedDay: g.day, expiresDay: g.day + randInt(g, 21, 45), benefits: chance(g, career.benefits),
    competition: clamp(0.3 + g.economy.unemployment * 4 + (rand(g) - 0.5) * 0.3, 0.1, 0.95),
  };
}

export function generateListings(g: GameState, cityId: string): JobListing[] {
  const city = getCity(cityId);
  const p = player(g);
  const age = ageOf(g, p);
  const econ = { expansion: 1.1, peak: 1.2, recession: 0.55, recovery: 0.8 }[g.economy.phase];
  const n = Math.round((city.kind === 'city' ? 16 : city.kind === 'town' ? 10 : 5) * econ);
  const out: JobListing[] = [];
  const careers = CAREERS.filter((c) => !c.special || c.special === 'fame');
  for (let i = 0; i < n; i++) {
    // ~45% of listings are biased toward roles the player could realistically get.
    const biased = chance(g, 0.45);
    const career = weightedPick(g, careers, (c) => {
      let w = 1;
      if (city.industries.includes(c.industry)) w *= 2.2;
      if (city.kind === 'village' && EDU_RANK[c.edu] >= 6) w *= 0.25;
      if (c.industry === 'agriculture' && city.kind !== 'city') w *= 2.5;
      if (biased && !qualification(g, p, c, 0).ok) w *= 0.05;
      return w;
    });
    if (!career) continue;
    let level = 0;
    const exp = experienceYears(g, p, career.id);
    for (let l = 1; l < career.levels.length; l++) if (chance(g, exp >= career.levels[l].years * 0.8 ? 0.5 : 0.18)) level = l; else break;
    out.push(makeListing(g, career, level, cityId, career.remote && chance(g, 0.3)));
  }
  // Part-time & student jobs.
  if (age >= 12) {
    for (const pt of PART_TIME_JOBS) {
      if (age < pt.minAge || !chance(g, city.kind === 'village' ? 0.3 : 0.55)) continue;
      out.push({
        id: newId(g, 'j'), careerId: pt.id, level: 0, title: pt.title, employer: employerName(g, pt.industry, cityId), cityId,
        salary: Math.round(wage(g, pt.hourly * pt.hours * 52, cityId)), hoursPerWeek: pt.hours, remote: false, partTime: true,
        postedDay: g.day, expiresDay: g.day + 30, benefits: false, competition: 0.3,
      });
    }
  }
  return out;
}

export function refreshJobMarket(g: GameState) {
  const p = player(g);
  g.jobMarket.listings = g.jobMarket.listings.filter((l) => l.expiresDay > g.day && l.cityId !== p.cityId);
  g.jobMarket.listings.push(...generateListings(g, p.cityId));
  // Keep a handful of other-city listings only if recently viewed.
  if (g.jobMarket.listings.length > 120) g.jobMarket.listings = g.jobMarket.listings.slice(-120);
  g.jobMarket.refreshedDay = g.day;
}

/** Ensure listings exist for a city the player is browsing (e.g. before relocating). */
export function browseCity(g: GameState, cityId: string) {
  if (!g.jobMarket.listings.some((l) => l.cityId === cityId && l.expiresDay > g.day)) g.jobMarket.listings.push(...generateListings(g, cityId));
}

export function applyForJob(g: GameState, listingId: string): ActionResult {
  const listing = g.jobMarket.listings.find((l) => l.id === listingId);
  if (!listing) return { ok: false, message: 'This listing is no longer available.' };
  if (g.applications.some((a) => a.listing.id === listingId)) return { ok: false, message: 'You already applied.' };
  const active = g.applications.filter((a) => ['pending', 'interview', 'offer'].includes(a.status)).length;
  if (active >= 8) return { ok: false, message: 'You have too many open applications — wait for some replies.' };
  const app = { id: newId(g, 'a'), listing, day: g.day, status: 'pending' as const };
  g.applications.unshift(app);
  if (g.applications.length > 40) g.applications.length = 40;
  g.scheduled.push({ day: g.day + randInt(g, 4, 16), defId: 'job_response', params: { appId: app.id } });
  stat(g, 'jobApplications');
  return { ok: true, message: `Application sent to ${listing.employer}. You should hear back within a couple of weeks.`, tone: 'neutral' };
}

/** Screening probability: would the employer invite this applicant to interview? */
export function screeningChance(g: GameState, listing: JobListing): number {
  const p = player(g);
  if (listing.partTime) {
    const pt = PART_TIME_JOBS.find((x) => x.id === listing.careerId)!;
    if (ageOf(g, p) < pt.minAge) return 0;
    if (pt.needs === 'car' && !Object.values(g.vehicles).some((v) => v.category !== 'bicycle')) return 0.02;
    if (pt.needs === 'academic' && skill(p, 'academic') < 40) return 0.1;
    return clamp(0.55 + (p.attributes.social - 50) / 200 + skill(p, pt.skills[0]) / 300 - g.economy.unemployment);
  }
  const career = getCareer(listing.careerId)!;
  const q = qualification(g, p, career, listing.level, listing.cityId);
  if (!q.ok) return 0.02;
  const visa = hasRightToWork(p.citizenships, getCity(listing.cityId).countryId) ? 1 : 0.45;
  const ageBias = playerAge(g) > 55 ? 0.8 : 1;
  return clamp((q.score * 1.15 - listing.competition * 0.35 + 0.15) * visa * ageBias, 0.03, 0.95);
}

export function startJob(g: GameState, listing: JobListing, salary: number, vacationDays: number, remote: boolean) {
  const p = player(g);
  if (p.job) leaveJob(g, `Left for a new job at ${listing.employer}`, false);
  const career = getCareer(listing.careerId);
  p.job = {
    careerId: listing.careerId, level: listing.level, title: listing.title, employer: listing.employer,
    industry: career?.industry ?? PART_TIME_JOBS.find((x) => x.id === listing.careerId)?.industry ?? 'services',
    salary: Math.round(salary), hoursPerWeek: listing.hoursPerWeek, vacationDays, vacationUsed: 0, remote, partTime: listing.partTime,
    startDay: g.day, levelStartDay: g.day, performance: 55, nextReviewDay: g.day + 365, poorReviews: 0, onPIP: false,
    managerId: null, colleagueIds: [], benefits: listing.benefits,
  };
  // The workplace: a manager and a few colleagues with their own lives.
  const age = ageOf(g, p);
  const mgr = createAdultNpc(g, listing.cityId, Math.max(25, age + 3), Math.max(35, age + 20), { tags: ['colleague', 'manager'] });
  p.job.managerId = mgr.id;
  ensureRel(g, p.id, mgr.id, { bond: 5, metAt: `Your manager at ${listing.employer}` });
  const nCol = listing.partTime ? 2 : randInt(g, 3, 5);
  for (let i = 0; i < nCol; i++) {
    const c = createAdultNpc(g, listing.cityId, Math.max(16, age - 8), Math.max(24, age + 15), { tags: ['colleague'] });
    p.job.colleagueIds.push(c.id);
    ensureRel(g, p.id, c.id, { bond: randInt(g, 0, 15), metAt: `Colleague at ${listing.employer}` });
  }
  g.finances.unemployment = null;
  stat(g, 'jobsHeld');
  log(g, `Started work as ${listing.title} at ${listing.employer} (${fmtMoney(g, Math.round(salary))}/yr).`, 'career', 3);
  moodlet(g, 'new_job', 'Started a new job', 10, 45);
}

export function leaveJob(g: GameState, reason: string, benefits: boolean) {
  const p = player(g);
  const job = p.job;
  if (!job) return;
  p.careerHistory.unshift({ careerId: job.careerId, title: job.title, employer: job.employer, startDay: job.startDay, endDay: g.day, reason, finalSalary: job.salary });
  p.job = null;
  if (benefits && !job.partTime) {
    const c = getCountry(getCity(p.cityId).countryId);
    if (c.unemployment.months > 0) g.finances.unemployment = { monthly: Math.min(job.salary / 12 * c.unemployment.rate, wage(g, 3500, p.cityId)), monthsLeft: c.unemployment.months };
  }
  log(g, `${reason} — left your role as ${job.title} at ${job.employer}.`, 'career', 2);
}

export function quitJob(g: GameState): ActionResult {
  const p = player(g);
  if (!p.job) return { ok: false, message: 'You are not employed.' };
  if (p.job.businessId) {
    p.job = null;
    return { ok: true, message: 'You stepped back from day-to-day work in your business.' };
  }
  leaveJob(g, 'Resigned', false);
  moodlet(g, 'quit', 'Quit my job', 5, 20);
  return { ok: true, message: 'You handed in your notice and walked out for the last time.', tone: 'neutral' };
}

export function retire(g: GameState): ActionResult {
  const p = player(g);
  const age = ageOf(g, p);
  const country = getCountry(getCity(p.cityId).countryId);
  if (age < 55) return { ok: false, message: 'You can only retire from age 55.' };
  if (p.retired) return { ok: false, message: 'You are already retired.' };
  const lastSalary = p.job?.salary ?? p.careerHistory[0]?.finalSalary ?? 0;
  const years = totalExperience(g, p);
  if (p.job) leaveJob(g, 'Retired', false);
  p.retired = true;
  const early = Math.max(0, country.retirementAge - age);
  const base = lastSalary * country.pensionReplacement * Math.min(1, years / 35) * (1 - early * 0.06);
  g.finances.pension = Math.round(Math.max(wage(g, 700, p.cityId) * (country.pensionReplacement > 0.3 ? 1 : 0.5), base / 12));
  moodlet(g, 'retired', 'Retirement freedom', 15, 120);
  stat(g, 'retired');
  log(g, `You retired at ${age}. State pension: ${fmtMoney(g, g.finances.pension)}/month.`, 'career', 3);
  return { ok: true, message: `Congratulations on your retirement! You will receive a state pension of about ${fmtMoney(g, g.finances.pension)} per month${early ? ' (reduced for retiring early)' : ''}.`, tone: 'good' };
}

// ── Daily work & performance ─────────────────────────────────────────────────

export function workTargetPerformance(g: GameState, p: Person): number {
  const job = p.job!;
  const career = getCareer(job.careerId);
  const effort = { minimal: -22, normal: 0, hard: 10, overtime: 18 }[g.habits.workEffort];
  const skills = career ? career.skills.reduce((s, k) => s + skill(p, k), 0) / career.skills.length : (skill(p, 'charisma') + 40) / 2;
  const need = career ? career.skillMin + job.level * 8 : 20;
  let t = 50 + (skills - need) * 0.45 + effort + (p.personality.conscientiousness - 50) * 0.15 + (p.attributes.intelligence - 50) * 0.08;
  if (p.health.stress > 65) t -= (p.health.stress - 65) * 0.5;
  if (p.health.health < 55) t -= (55 - p.health.health) * 0.4;
  if (p.happiness < 35) t -= (35 - p.happiness) * 0.3;
  for (const c of p.health.conditions) t -= getCondition(c.id).productivity * (c.severity / 100) * (c.treated ? 0.4 : 1);
  if (p.traits.includes('ambitious')) t += 5;
  if (p.traits.includes('organized')) t += 5;
  if (p.traits.includes('lazy')) t -= 10;
  if (p.health.addiction.alcohol > 50) t -= 10;
  if (g.flags.onVacation) t = job.performance;
  return clamp(t, 5, 100);
}

export function dailyWork(g: GameState) {
  const p = player(g);
  const job = p.job;
  if (!job || job.businessId || !isWeekday(g.day) || g.travel.currentTrip) return;
  const target = workTargetPerformance(g, p);
  job.performance = clamp(job.performance + (target - job.performance) * 0.012 + gaussian(g, 0, 0.3));
  const career = getCareer(job.careerId);
  const effort = { minimal: 0.5, normal: 1, hard: 1.3, overtime: 1.5 }[g.habits.workEffort];
  if (career) {
    practice(p, career.skills[0], 0.045 * effort);
    if (career.skills[1]) practice(p, career.skills[1], 0.025 * effort);
    if (job.level >= 2) practice(p, 'leadership', 0.015);
  } else {
    const pt = PART_TIME_JOBS.find((x) => x.id === job.careerId);
    if (pt) practice(p, pt.skills[0], 0.04);
  }
}

export interface ReviewOutcome { rating: number; raisePct: number; promote: boolean; fired: boolean; pip: boolean; text: string; }

export function computeReview(g: GameState, p: Person): ReviewOutcome {
  const job = p.job!;
  const perf = job.performance;
  const rating = perf >= 85 ? 5 : perf >= 70 ? 4 : perf >= 50 ? 3 : perf >= 35 ? 2 : 1;
  const econ = g.economy.phase === 'recession' ? 0.4 : g.economy.phase === 'peak' ? 1.2 : 1;
  const real = g.meta.mode === 'realistic' ? 0.8 : 1;
  let raisePct = [0, 0, 0, 0.02 + rand(g) * 0.015, 0.04 + rand(g) * 0.025, 0.065 + rand(g) * 0.03][rating] * econ * real + (rating >= 3 ? g.economy.inflation * 0.5 : 0);
  const career = getCareer(job.careerId);
  let promote = false;
  if (career && rating >= 4 && job.level < career.levels.length - 1 && !career.special) {
    const next = career.levels[job.level + 1];
    const yearsAtLevel = (g.day - job.levelStartDay) / 365;
    const expOk = experienceYears(g, p, career.id) >= next.years * 0.8 && yearsAtLevel >= 1.4;
    const eduOk = !next.edu || EDU_RANK[p.education.level] >= EDU_RANK[next.edu];
    const skillOk = skill(p, career.skills[0]) >= career.skillMin + (job.level + 1) * 7;
    const pr = (rating === 5 ? 0.7 : 0.4) + skill(p, 'leadership') / 400 + (p.traits.includes('natural_leader') ? 0.1 : 0);
    promote = expOk && eduOk && skillOk && chance(g, pr);
  }
  const pip = rating <= 2;
  const fired = rating === 1 && job.poorReviews >= 1;
  if (promote) raisePct = 0;
  const words = ['', 'Unsatisfactory', 'Needs improvement', 'Meets expectations', 'Strong performer', 'Exceptional'][rating];
  return { rating, raisePct, promote, fired, pip, text: words };
}

export function applyReview(g: GameState, o: ReviewOutcome, raiseBonus = 0) {
  const p = player(g);
  const job = p.job;
  if (!job) return;
  job.nextReviewDay = g.day + 365;
  if (o.fired) {
    stat(g, 'firings');
    leaveJob(g, 'Fired for poor performance', true);
    moodlet(g, 'fired', 'Got fired', -25, 90);
    return;
  }
  if (o.promote) promote(g, p);
  else if (o.raisePct + raiseBonus > 0) {
    job.salary = Math.round(job.salary * (1 + o.raisePct + raiseBonus));
  }
  if (o.pip) { job.poorReviews += 1; job.onPIP = true; moodlet(g, 'pip', 'Put on a performance plan', -10, 60); }
  else { job.poorReviews = 0; job.onPIP = false; }
  if (o.rating >= 4) moodlet(g, 'good_review', 'Great performance review', 8, 30);
}

export function promote(g: GameState, p: Person) {
  const job = p.job!;
  const career = getCareer(job.careerId)!;
  job.level += 1;
  const lv = career.levels[job.level];
  job.title = lv.title;
  job.levelStartDay = g.day;
  const market = careerSalary(g, career, job.level, p.cityId);
  job.salary = Math.round(Math.max(job.salary * 1.1, market * (0.95 + rand(g) * 0.1)));
  job.performance = clamp(job.performance - 10);
  stat(g, 'promotions');
  moodlet(g, 'promoted', 'Got promoted!', 15, 60);
  log(g, `Promoted to ${lv.title} at ${job.employer}. New salary: ${fmtMoney(g, job.salary)}.`, 'career', 3);
}

export function askForRaise(g: GameState): ActionResult {
  const p = player(g);
  const job = p.job;
  if (!job || job.businessId) return { ok: false, message: 'You need a job first.' };
  const cd = g.cooldowns.askRaise ?? 0;
  if (g.day < cd) return { ok: false, message: 'You asked recently. Wait a few months before asking again.' };
  g.cooldowns.askRaise = g.day + 180;
  const pChance = sigmoid((job.performance - 62) / 9 + (skill(p, 'charisma') - 40) / 40 + (g.economy.phase === 'recession' ? -1.2 : 0) + (p.traits.includes('charming') ? 0.4 : 0));
  if (chance(g, pChance)) {
    const pct = 0.03 + rand(g) * 0.07;
    job.salary = Math.round(job.salary * (1 + pct));
    moodlet(g, 'raise', 'Got a raise', 8, 30);
    log(g, `Negotiated a ${(pct * 100).toFixed(1)}% raise.`, 'career', 2);
    return { ok: true, title: 'Raise approved', message: `Your manager agreed to a ${(pct * 100).toFixed(1)}% raise. New salary: ${fmtMoney(g, job.salary)}.`, tone: 'good' };
  }
  if (job.performance < 45) {
    job.performance = clamp(job.performance - 4);
    if (job.managerId) { const r = ensureRel(g, p.id, job.managerId); r.bond -= 6; }
    return { ok: false, title: 'Raise denied', message: 'Your manager pointed out your recent performance and refused. The conversation was awkward.', tone: 'bad' };
  }
  return { ok: false, title: 'Not this time', message: 'Your manager said budgets are tight but they’ll revisit it at your review.', tone: 'neutral' };
}

export function askForPromotion(g: GameState): ActionResult {
  const p = player(g);
  const job = p.job;
  if (!job || job.businessId) return { ok: false, message: 'You need a job first.' };
  const career = getCareer(job.careerId);
  if (!career || job.partTime) return { ok: false, message: 'There is no promotion path in this role.' };
  if (career.special) return { ok: false, message: career.special === 'election' ? 'In politics you advance by winning elections.' : 'In this career you advance by building your reputation and skill.' };
  if (job.level >= career.levels.length - 1) return { ok: false, message: 'You are already at the top of this career.' };
  const cd = g.cooldowns.askPromo ?? 0;
  if (g.day < cd) return { ok: false, message: 'You asked recently. Prove yourself for a few more months.' };
  g.cooldowns.askPromo = g.day + 240;
  const next = career.levels[job.level + 1];
  const q = qualification(g, p, career, job.level + 1);
  const yearsAtLevel = (g.day - job.levelStartDay) / 365;
  if (!q.ok) return { ok: false, title: 'Not yet', message: `Your manager says you're not ready for ${next.title}: ${q.missing.join(', ')}.`, tone: 'neutral' };
  if (yearsAtLevel < 1) return { ok: false, title: 'Too soon', message: 'You have been in your current role for less than a year.', tone: 'neutral' };
  const pc = sigmoid((job.performance - 72) / 8 + skill(p, 'leadership') / 50 + (p.traits.includes('natural_leader') ? 0.5 : 0) - 0.3);
  if (chance(g, pc)) {
    promote(g, p);
    return { ok: true, title: 'Promoted!', message: `You made your case — and got it. You are now ${next.title}.`, tone: 'good' };
  }
  return { ok: false, title: 'Promotion declined', message: 'Leadership decided to wait. Keep your performance high and try again later.', tone: 'neutral' };
}

/** Monthly career housekeeping: layoffs, fame-driven careers, athletes ageing out. */
export function monthlyCareer(g: GameState) {
  const p = player(g);
  const job = p.job;
  if (!job || job.businessId) return;
  const career = getCareer(job.careerId);
  // Recession layoffs.
  const layoffBase = { expansion: 0.002, peak: 0.003, recession: 0.03, recovery: 0.008 }[g.economy.phase];
  const sens = career?.sensitivity ?? 0.5;
  const risk = layoffBase * sens * (job.performance < 50 ? 2 : job.performance > 80 ? 0.5 : 1);
  if (chance(g, risk) && !g.scheduled.some((s) => s.defId === 'layoff')) {
    g.scheduled.push({ day: g.day + randInt(g, 1, 20), defId: 'layoff', params: {} });
  }
  if (career?.special === 'fame') {
    const sk = skill(p, career.skills[0]);
    const luck = p.traits.includes('lucky') ? 1.5 : 1;
    const effort = { minimal: 0.3, normal: 1, hard: 1.4, overtime: 1.7 }[g.habits.workEffort];
    p.fame = clamp(p.fame + ((sk - 45) / 25) * effort * 0.6 + gaussian(g, 0, 1.4) * luck - 0.2);
    const reqFame = [0, 12, 30, 55, 80];
    let newLevel = 0;
    for (let i = 1; i < career.levels.length; i++) if (p.fame >= reqFame[i] && experienceYears(g, p, career.id) >= career.levels[i].years * 0.6) newLevel = i;
    if (newLevel > job.level) {
      job.level = newLevel;
      job.title = career.levels[newLevel].title;
      job.levelStartDay = g.day;
      log(g, `Your reputation grows — you are now a ${job.title}!`, 'career', 3);
      moodlet(g, 'fame_up', 'Career breakthrough', 15, 60);
    }
    const base = careerSalary(g, career, job.level, p.cityId);
    job.salary = Math.round(base * (0.45 + p.fame / 90) * (0.85 + rand(g) * 0.3));
  }
  if (career?.special === 'athlete') {
    const age = ageOf(g, p);
    if (age >= 34 + Math.round((p.health.fitness - 70) / 10) || p.health.fitness < 55) {
      leaveJob(g, 'Retired from professional sport', false);
      log(g, 'Your body can no longer compete at the top level. You retire from professional sport.', 'career', 3);
      moodlet(g, 'sport_retire', 'End of a sporting career', -8, 90);
      return;
    }
    p.fame = clamp(p.fame + (skill(p, 'athletics') - 70) / 15 + gaussian(g, 0, 1));
    const reqFame = [0, 10, 40, 75];
    for (let i = job.level + 1; i < career.levels.length; i++) {
      if (p.fame >= reqFame[i]) { job.level = i; job.title = career.levels[i].title; job.salary = Math.round(careerSalary(g, career, i, p.cityId) * (0.7 + rand(g) * 0.6)); log(g, `You are now a ${job.title}!`, 'career', 3); }
    }
  }
}

/** Politics: run for office. Schedules an election in ~2 months. */
export function runForOffice(g: GameState): ActionResult {
  const p = player(g);
  const career = getCareer('politician')!;
  const age = ageOf(g, p);
  if (age < career.minAge) return { ok: false, message: 'You must be at least 21 to stand for office.' };
  if (g.scheduled.some((s) => s.defId === 'election')) return { ok: false, message: 'You are already campaigning.' };
  const level = p.job?.careerId === 'politician' ? Math.min(p.job.level + 1, career.levels.length - 1) : 0;
  if (p.job?.careerId === 'politician' && p.job.level === career.levels.length - 1) return { ok: false, message: 'You already hold the highest office.' };
  if (level > 0 && (g.day - (p.job?.levelStartDay ?? g.day)) < 365 * 2) return { ok: false, message: 'Serve at least two years in your current office first.' };
  g.scheduled.push({ day: g.day + 60, defId: 'election', params: { level } });
  log(g, `You announced your candidacy for ${career.levels[level].title}.`, 'career', 2);
  return { ok: true, message: `You are running for ${career.levels[level].title}. The election is in two months — campaign events will follow.`, tone: 'neutral' };
}

export function electionChance(g: GameState, level: number, spend: number): number {
  const p = player(g);
  const base = (skill(p, 'charisma') - 40) / 25 + (skill(p, 'leadership') - 30) / 40 + p.fame / 30 + Math.log10(1 + spend / 1000) * 0.5 - level * 0.7;
  return clamp(sigmoid(base - 0.3), 0.04, 0.9);
}

export function jobTitleLine(p: Person) {
  if (!p.job) return p.retired ? 'Retired' : 'Unemployed';
  return `${p.job.title}${p.job.employer && p.job.employer !== 'Self-employed' ? ` at ${p.job.employer}` : ''}`;
}

export function netMonthlySalary(g: GameState, job: Job) {
  const t = annualTax(g, getCountry(getCity(player(g).cityId).countryId).id, job.salary);
  return (job.salary - t.total) / 12;
}

export const careerOf = (job: Job | null) => (job ? getCareer(job.careerId) : undefined);
export { fullName, pick };
