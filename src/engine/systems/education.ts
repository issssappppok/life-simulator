// Education: K-12 progression, daily performance, exams, graduation,
// university admissions, tuition, courses, clubs, dropping out.
import { fmtMoney } from '../format';
import type { ActionResult, EduLevel, Enrollment, GameState, Person, UniApplication } from '../types';
import { chance, gaussian, pick, rand, randInt } from '../rng';
import { clamp, newId, sigmoid, avg } from '../util';
import { dateOf, dayFrom, isWeekday, nextDate, yearOf } from '../time';
import { getCity, getCountry } from '../data/world';
import { CLUBS, HS_TRACKS, MAJORS, TIER_LABEL, getCourse, getMajor, institutionsIn, letterGrade, toGpa, type Institution } from '../data/education';
import { EDU_RANK } from '../data/careers';
import { ageOf, canAfford, charge, cost, ensureRel, getRel, log, moodlet, player, playerAge, practice, remember, skill, stat } from './core';
import { takeLoan } from './finance';

const SCHOOL_NAMES = ['Maplewood', 'Oakridge', 'St. Joseph’s', 'Riverside', 'Hillview', 'Greenfield', 'Lakeside', 'Kingsley', 'Westbrook', 'Ashford', 'Pinecrest', 'Brookside'];

export function isSchoolDay(day: number) {
  const { m, d } = dateOf(day);
  if (!isWeekday(day)) return false;
  if (m === 7 || m === 8) return false;               // summer break
  if (m === 12 && d >= 22) return false;              // winter break
  if (m === 1 && d <= 3) return false;
  if (m === 4 && d >= 8 && d <= 15) return false;     // spring break
  return true;
}

function schoolEnrollment(g: GameState, p: Person, kind: Enrollment['kind'], grade: number, tier: number): Enrollment {
  const base = SCHOOL_NAMES[Math.floor(rand(g) * SCHOOL_NAMES.length)];
  const suffix = { kindergarten: 'Kindergarten', primary: 'Primary School', secondary: 'Middle School', highschool: 'High School' } as Record<string, string>;
  const name = tier >= 3 ? `${base} ${kind === 'highschool' ? 'Preparatory Academy' : 'Academy'}` : `${base} ${suffix[kind]}`;
  return {
    kind, institution: name, tier, cityId: p.cityId, year: grade, totalYears: kind === 'kindergarten' ? 3 : kind === 'primary' ? 6 : 3,
    performance: clamp(45 + p.attributes.intelligence * 0.3 + gaussian(g, 0, 5)), termGrades: [], attendance: 100, absences: 0,
    startDay: g.day, tuitionPerYear: 0, weeklyHours: kind === 'kindergarten' ? 15 : 32, clubs: [], scholarship: 0,
  };
}

/** Called on 1 September: advance the player through the school system. */
export function schoolYearStart(g: GameState) {
  const p = player(g);
  const age = ageOf(g, p);
  const cur = p.education.current;
  const tier = g.flags.privateSchool ? 3 : g.flags.familyTier >= 3 ? 2 : 2;
  if (cur && ['kindergarten', 'primary', 'secondary', 'highschool'].includes(cur.kind)) {
    const yearAvg = cur.termGrades.length ? avg(cur.termGrades.slice(-2)) : cur.performance;
    const held = cur.kind !== 'kindergarten' && yearAvg < 50 && !g.flags.heldBackOnce;
    if (held) {
      g.flags.heldBackOnce = true;
      log(g, `Your grades were too low — you have to repeat grade ${cur.year}.`, 'school', 2);
      moodlet(g, 'held_back', 'Held back a year', -15, 120);
      cur.performance = clamp(cur.performance + 10);
      return;
    }
    const nextGrade = cur.kind === 'kindergarten' ? 1 : cur.year + 1;
    if (cur.kind === 'highschool' && cur.year >= 12) return; // graduation handled in June
    if (nextGrade === 1 || nextGrade === 7 || nextGrade === 10) {
      if (cur.kind === 'primary') p.education.level = 'primary';
      if (cur.kind === 'secondary') p.education.level = 'secondary';
      const kind = nextGrade === 1 ? 'primary' : nextGrade === 7 ? 'secondary' : 'highschool';
      const e = schoolEnrollment(g, p, kind, nextGrade, tier);
      e.performance = cur.performance;
      e.clubs = cur.clubs;
      p.education.current = e;
      log(g, `Started ${kind === 'highschool' ? 'high school' : kind === 'secondary' ? 'middle school' : 'primary school'} at ${e.institution}.`, 'school', 2);
      if (kind === 'highschool') g.scheduled.push({ day: g.day, defId: 'choose_track', params: {} });
      g.scheduled.push({ day: g.day + randInt(g, 3, 20), defId: 'new_classmates', params: {} });
    } else {
      cur.year = nextGrade;
      cur.absences = 0;
      cur.attendance = 100;
    }
    return;
  }
  if (!cur && !p.education.droppedOut) {
    if (age >= 3 && age <= 5 && !g.flags.noKindergarten) {
      p.education.current = schoolEnrollment(g, p, 'kindergarten', age - 2, tier);
      log(g, `Started kindergarten at ${p.education.current.institution}.`, 'school', 1);
    } else if (age >= 6 && age <= 17) {
      const grade = Math.min(12, age - 5);
      const kind = grade <= 6 ? 'primary' : grade <= 9 ? 'secondary' : 'highschool';
      p.education.current = schoolEnrollment(g, p, kind, grade, tier);
      log(g, `Enrolled at ${p.education.current.institution}.`, 'school', 1);
      g.scheduled.push({ day: g.day + randInt(g, 3, 20), defId: 'new_classmates', params: {} });
    }
  }
}

export function studyTarget(g: GameState, p: Person, e: Enrollment): number {
  const study = Math.min(g.habits.studyHours, 30);
  const difficulty = e.majorId ? (getMajor(e.majorId)?.difficulty ?? 0.5) : e.kind === 'graduate' ? 0.7 : 0.4;
  let t = 28 + p.attributes.intelligence * 0.36 + study * 1.5 + (p.personality.conscientiousness - 50) * 0.15 - difficulty * 18;
  t += (p.happiness - 50) * 0.08 - Math.max(0, p.health.stress - 60) * 0.45 - Math.max(0, 50 - p.health.health) * 0.3;
  t += (e.attendance - 90) * 0.35;
  if (p.traits.includes('organized')) t += 5;
  if (p.traits.includes('lazy')) t -= 8;
  if (p.traits.includes('procrastinator')) t -= 4;
  if (g.parenting.style === 'strict' && ageOf(g, p) < 18) t += 3;
  if (p.job && !p.job.partTime) t -= 8;
  else if (p.job) t -= 3;
  if (g.habits.sleepHours < 6.5) t -= 6;
  if (p.health.addiction.alcohol > 40) t -= 8;
  t += e.tier * 1.5;
  return clamp(t, 5, 100);
}

export function dailySchool(g: GameState) {
  const p = player(g);
  const e = p.education.current;
  if (!e || !isSchoolDay(g.day) || g.travel.currentTrip) return;
  if (e.kind === 'course') return;
  const target = studyTarget(g, p, e);
  e.performance = clamp(e.performance + (target - e.performance) * 0.015 + gaussian(g, 0, 0.4));
  e.attendance = clamp(e.attendance + (100 - e.attendance) * 0.01);
  const studyMult = 1 + Math.min(g.habits.studyHours, 30) / 12;
  const age = ageOf(g, p);
  if (age < 6) {
    practice(p, 'academic', 0.03);
    practice(p, 'charisma', 0.02);
    return;
  }
  practice(p, 'academic', 0.04 * studyMult);
  practice(p, 'math', 0.025 * studyMult);
  practice(p, 'writing', 0.025 * studyMult);
  practice(p, 'science', 0.02 * studyMult);
  practice(p, 'athletics', 0.01);
  if (e.track) {
    const tr = HS_TRACKS.find((t) => t.id === e.track);
    tr?.skills.forEach((s) => practice(p, s, 0.03 * studyMult));
  }
  if (e.majorId) getMajor(e.majorId)?.skills.forEach((s) => practice(p, s, 0.07 * studyMult));
  if (e.kind === 'graduate' && e.majorId) getMajor(e.majorId)?.skills.forEach((s) => practice(p, s, 0.05));
  for (const cid of e.clubs) {
    const club = CLUBS.find((c) => c.id === cid);
    if (club) practice(p, club.skill, 0.04);
  }
  if (e.clubs.length) p.education.extracurricular = clamp(p.education.extracurricular + 0.03 * e.clubs.length);
}

/** End of a term (mid-December and mid-June): record a grade from performance + exam. */
export function endOfTerm(g: GameState) {
  const p = player(g);
  const e = p.education.current;
  if (!e || e.kind === 'kindergarten' || e.kind === 'course') return;
  const prep = (g.flags.examPrep as number | undefined) ?? 0;
  g.flags.examPrep = 0;
  const grade = Math.round(clamp(e.performance + prep + gaussian(g, 0, 4)));
  e.termGrades.push(grade);
  log(g, `Term report: ${letterGrade(grade)} (${grade}%) at ${e.institution}.`, 'school', 1);
  if (grade >= 90) moodlet(g, 'great_grades', 'Top of the class', 8, 30);
  else if (grade < 55) moodlet(g, 'bad_grades', 'Bad grades', -8, 30);
  // Parents react to the report card for minors.
  if (ageOf(g, p) < 18) {
    for (const pid of [p.fatherId, p.motherId]) {
      const par = pid ? g.people[pid] : null;
      if (!par?.alive) continue;
      const r = ensureRel(g, p.id, par.id);
      if (grade >= 88) remember(g, r, 'Proud of your report card', 3);
      else if (grade < 55) remember(g, r, 'Disappointed by your grades', -4);
    }
  }
  const { m } = dateOf(g.day);
  if (m === 6) endOfAcademicYear(g);
}

function termGpa(e: Enrollment) {
  return e.termGrades.length ? avg(e.termGrades.map(toGpa)) : toGpa(e.performance);
}

function endOfAcademicYear(g: GameState) {
  const p = player(g);
  const e = p.education.current!;
  const yearAvg = avg(e.termGrades.slice(-2));
  if (e.kind === 'highschool' && e.year >= 12) {
    if (yearAvg >= 50 && e.attendance >= 60) {
      p.education.level = 'highschool';
      p.education.hsGpa = Math.round(termGpa(e) * 100) / 100;
      p.education.current = null;
      stat(g, 'graduations');
      log(g, `🎓 Graduated from ${e.institution} with a GPA of ${p.education.hsGpa.toFixed(2)}.`, 'school', 3);
      moodlet(g, 'graduated', 'Graduated high school', 18, 60);
      g.scheduled.push({ day: g.day + 1, defId: 'hs_graduation', params: { gpa: p.education.hsGpa } });
    } else {
      log(g, 'You failed your final year of high school and must repeat it.', 'school', 3);
      moodlet(g, 'failed_year', 'Failed senior year', -18, 90);
    }
    return;
  }
  if (e.kind === 'university' || e.kind === 'college' || e.kind === 'graduate') {
    if (yearAvg < 45) {
      g.flags.probation = (g.flags.probation ?? 0) + 1;
      if (g.flags.probation >= 2) {
        p.education.current = null;
        p.education.droppedOut = true;
        log(g, `You were dismissed from ${e.institution} for poor academic performance.`, 'school', 3);
        moodlet(g, 'expelled', 'Kicked out of university', -25, 120);
        return;
      }
      log(g, `You were placed on academic probation at ${e.institution}.`, 'school', 2);
      moodlet(g, 'probation', 'Academic probation', -10, 60);
    } else g.flags.probation = 0;
    if (e.year >= e.totalYears) {
      graduateHigherEd(g, p, e);
      return;
    }
    e.year += 1;
  }
}

function graduateHigherEd(g: GameState, p: Person, e: Enrollment) {
  const major = e.majorId ? getMajor(e.majorId) : undefined;
  const level: EduLevel = e.awards ?? 'bachelor';
  const gpa = Math.round(termGpa(e) * 100) / 100;
  const prefix = { associate: 'Associate of', bachelor: 'Bachelor of', master: 'Master of', doctorate: 'PhD in', professional: 'Doctor of' } as Record<string, string>;
  const name = `${prefix[level] ?? ''} ${major?.name ?? 'Arts'}`.trim();
  p.education.degrees.push({ level, majorId: e.majorId, name, institution: e.institution, tier: e.tier, gpa, year: yearOf(g.day) });
  if (EDU_RANK[level] > EDU_RANK[p.education.level]) p.education.level = level;
  p.education.current = null;
  for (const l of g.finances.loans) if (l.kind === 'student' && l.deferredUntil) l.deferredUntil = g.day + 180;
  g.finances.parentSupport = 0;
  stat(g, 'graduations');
  log(g, `🎓 Graduated from ${e.institution} with a ${name} (GPA ${gpa.toFixed(2)}).`, 'school', 3);
  moodlet(g, 'graduated', `Earned a ${level} degree`, 20, 90);
  g.scheduled.push({ day: g.day + 1, defId: 'uni_graduation', params: { name, gpa } });
}

// ── Admissions ───────────────────────────────────────────────────────────────

export function admissionChance(g: GameState, inst: Institution, majorId: string, program: UniApplication['program']): number {
  const p = player(g);
  const major = getMajor(majorId);
  if (inst.kind === 'college' || program === 'associate') return 0.97;
  const gpa = program === 'master' || program === 'doctorate'
    ? Math.max(...p.education.degrees.map((d) => d.gpa), 0)
    : p.education.hsGpa ?? toGpa(p.education.current?.performance ?? 60);
  const test = p.education.testScore ?? 900;
  let score = (gpa - 2.0) * 0.95 + (test - 1000) / 420 + p.education.extracurricular / 90 + skill(p, 'writing') / 160 + (p.traits.includes('lucky') ? 0.2 : 0);
  if (program === 'master' || program === 'doctorate') score = (gpa - 2.5) * 1.1 + skill(p, 'academic') / 60 + (major ? skill(p, major.skills[0]) / 70 : 0);
  const needed = [0, -1, 0.55, 1.3, 2.05][inst.tier] + (major?.difficulty ?? 0.5) * 0.7 + (program === 'doctorate' ? 0.6 : 0);
  return clamp(sigmoid((score - needed) * 2.3), 0.01, 0.97);
}

export function tuitionFor(g: GameState, inst: Institution, program: UniApplication['program']): number {
  const country = getCountry(getCity(inst.cityId).countryId);
  const base = inst.privateInst ? country.tuition.private : country.tuition.public;
  const mult = program === 'associate' ? 0.4 : program === 'master' ? 1.15 : program === 'doctorate' ? 0.3 : program === 'professional' ? 1.4 : 1;
  const tierMult = inst.tier === 4 ? 1.25 : inst.tier === 1 ? 0.5 : 1;
  const intl = player(g).citizenships.includes(country.id) || (country.bloc === 'EU' && player(g).citizenships.some((c) => getCountry(c).bloc === 'EU')) ? 1 : 2.2;
  return Math.round(((base / country.fx) * g.economy.priceIndex) * mult * tierMult * intl);
}

export function canApplyToUni(g: GameState): { ok: boolean; reason?: string } {
  const p = player(g);
  const age = ageOf(g, p);
  const cur = p.education.current;
  if (age < 16) return { ok: false, reason: 'Too young to apply.' };
  const inFinalYear = cur?.kind === 'highschool' && cur.year === 12;
  if (!inFinalYear && EDU_RANK[p.education.level] < EDU_RANK.highschool) return { ok: false, reason: 'You need a high-school diploma (or be in your final year).' };
  if (g.uniApplications.filter((a) => a.status === 'pending').length >= 6) return { ok: false, reason: 'You can have at most 6 pending applications.' };
  if (cur && ['university', 'college', 'graduate'].includes(cur.kind)) return { ok: false, reason: 'You are already enrolled in higher education.' };
  return { ok: true };
}

export function applyToUniversity(g: GameState, instId: string, majorId: string, program: UniApplication['program']): ActionResult {
  const check = canApplyToUni(g);
  if (!check.ok) return { ok: false, message: check.reason! };
  const city = getCity(instId.split('-')[0]);
  const inst = institutionsIn(city).find((i) => i.id === instId);
  if (!inst) return { ok: false, message: 'Institution not found.' };
  const p = player(g);
  if ((program === 'master' || program === 'doctorate') && !p.education.degrees.some((d) => d.level === 'bachelor' || d.level === 'master')) return { ok: false, message: 'Graduate programmes require a bachelor’s degree.' };
  if (program === 'doctorate' && !p.education.degrees.some((d) => d.level === 'master') && !p.education.degrees.some((d) => d.gpa >= 3.5)) return { ok: false, message: 'A PhD requires a master’s degree or an outstanding bachelor’s GPA (3.5+).' };
  if (g.uniApplications.some((a) => a.institution === inst.name && a.majorId === majorId && a.status === 'pending')) return { ok: false, message: 'Already applied.' };
  const fee = cost(g, inst.kind === 'college' ? 25 : 75);
  if (!canAfford(g, fee)) return { ok: false, message: 'You cannot afford the application fee.' };
  charge(g, fee, 'University application fee', 'education');
  const { m } = dateOf(g.day);
  const inCycle = m >= 9 || m <= 1;
  const decisionDay = playerAge(g) < 19 && inCycle ? nextDate(g.day, 4, 1) : g.day + randInt(g, 35, 55);
  const app: UniApplication = {
    id: newId(g, 'u'), institution: inst.name, tier: inst.tier, cityId: inst.cityId, majorId, program, tuitionPerYear: tuitionFor(g, inst, program),
    status: 'pending', scholarship: 0, appliedDay: g.day, decisionDay,
  };
  g.uniApplications.unshift(app);
  g.scheduled.push({ day: decisionDay, defId: 'uni_decision', params: { appId: app.id, instId } });
  stat(g, 'uniApplications');
  return { ok: true, message: `Applied to ${inst.name} (${getMajor(majorId)?.name}). Decision expected around ${dateOf(decisionDay).d}/${dateOf(decisionDay).m}/${dateOf(decisionDay).y}.`, tone: 'neutral' };
}

export function programYears(majorId: string, program: UniApplication['program']) {
  const major = getMajor(majorId);
  if (program === 'associate') return 2;
  if (program === 'master') return 2;
  if (program === 'doctorate') return 4;
  return major?.years ?? 3;
}

/** Enrol in an accepted programme. Tuition is charged per semester. */
export function enrollUniversity(g: GameState, app: UniApplication): ActionResult {
  const p = player(g);
  const major = getMajor(app.majorId);
  const awards: EduLevel = app.program === 'associate' ? 'associate' : app.program === 'master' ? 'master' : app.program === 'doctorate' ? 'doctorate' : major?.awards ?? 'bachelor';
  const startDay = nextDate(g.day, 9, 1);
  p.education.current = {
    kind: app.program === 'master' || app.program === 'doctorate' ? 'graduate' : app.program === 'associate' ? 'college' : 'university',
    institution: app.institution, tier: app.tier, cityId: app.cityId, year: 1, totalYears: programYears(app.majorId, app.program), majorId: app.majorId,
    awards, performance: clamp(50 + p.attributes.intelligence * 0.2), termGrades: [], attendance: 100, absences: 0, startDay, tuitionPerYear: app.tuitionPerYear,
    weeklyHours: app.program === 'doctorate' ? 35 : 18, clubs: [], scholarship: app.scholarship,
  };
  app.status = 'enrolled';
  for (const other of g.uniApplications) if (other !== app && other.status === 'accepted') other.status = 'declined';
  stat(g, 'uniEnrollments');
  log(g, `Enrolled at ${app.institution} to study ${major?.name ?? app.majorId}${app.scholarship ? ` with a ${(app.scholarship * 100).toFixed(0)}% scholarship` : ''}.`, 'school', 3);
  g.flags.probation = 0;
  if (p.cityId !== app.cityId) g.scheduled.push({ day: Math.max(g.day + 1, startDay - 14), defId: 'move_for_study', params: { cityId: app.cityId } });
  return { ok: true, message: `You enrolled at ${app.institution}. Classes start in September.`, tone: 'good' };
}

/** Semester tuition (1 Sep & 15 Jan). Shortfalls are covered by student loans. */
export function chargeTuition(g: GameState) {
  const p = player(g);
  const e = p.education.current;
  if (!e || !['university', 'college', 'graduate'].includes(e.kind) || g.day < e.startDay) return;
  const sem = (e.tuitionPerYear * (1 - e.scholarship)) / 2;
  if (sem <= 1) return;
  const parentsShare = (g.flags.parentsTuitionShare as number | undefined) ?? 0;
  const parentsPay = sem * parentsShare;
  const own = sem - parentsPay;
  if (parentsPay > 0) log(g, `Your parents paid ${fmtMoney(g, Math.round(parentsPay))} towards tuition.`, 'school', 0);
  const avail = Math.max(0, g.finances.checking + g.finances.savings - cost(g, 1500));
  const fromCash = Math.min(own, avail);
  if (fromCash > 0) charge(g, fromCash, `Tuition – ${e.institution}`, 'education');
  const shortfall = own - fromCash;
  if (shortfall > 1) {
    const existing = g.finances.loans.find((l) => l.kind === 'student' && l.deferredUntil);
    if (existing) {
      existing.balance += shortfall;
      existing.principal += shortfall;
      existing.monthlyPayment = Math.max(existing.monthlyPayment, existing.balance / 120 * 1.2);
    } else {
      takeLoan(g, 'student', shortfall, 120, { label: 'Student loan', disburse: false, deferredUntil: g.day + 365 * 6 });
    }
    log(g, `A student loan covered ${Math.round(shortfall)} of your tuition.`, 'money', 1);
  }
}

export function dropOut(g: GameState): ActionResult {
  const p = player(g);
  const e = p.education.current;
  if (!e) return { ok: false, message: 'You are not enrolled anywhere.' };
  const age = ageOf(g, p);
  if (['primary', 'secondary', 'kindergarten'].includes(e.kind) || (e.kind === 'highschool' && age < 16)) return { ok: false, message: 'School is compulsory at your age.' };
  p.education.current = null;
  p.education.droppedOut = true;
  stat(g, 'dropouts');
  g.finances.parentSupport = 0;
  for (const pid of [p.fatherId, p.motherId]) {
    const par = pid ? g.people[pid] : null;
    if (par?.alive) remember(g, ensureRel(g, p.id, par.id), 'You dropped out of school', -10);
  }
  for (const l of g.finances.loans) if (l.kind === 'student' && l.deferredUntil) l.deferredUntil = g.day + 180;
  log(g, `You dropped out of ${e.institution}.`, 'school', 3);
  moodlet(g, 'dropout', 'Dropped out', -5, 60);
  return { ok: true, message: `You left ${e.institution}. You can still earn a GED or apply again later.`, tone: 'bad' };
}

export function skipSchool(g: GameState): ActionResult {
  const p = player(g);
  const e = p.education.current;
  if (!e || e.kind === 'course') return { ok: false, message: 'You are not enrolled.' };
  if (!isSchoolDay(g.day)) return { ok: false, message: 'There are no classes today.' };
  if (g.flags.skippedDay === g.day) return { ok: false, message: 'You already skipped today.' };
  g.flags.skippedDay = g.day;
  e.absences += 1;
  e.attendance = clamp(e.attendance - 4);
  e.performance = clamp(e.performance - 1.2);
  moodlet(g, 'skipped', 'Day off school', 5, 3);
  stat(g, 'daysSkipped');
  const age = ageOf(g, p);
  if (age < 18 && chance(g, 0.25 + e.absences * 0.04)) {
    for (const pid of [p.fatherId, p.motherId]) {
      const par = pid ? g.people[pid] : null;
      if (par?.alive) remember(g, ensureRel(g, p.id, par.id), 'The school called about your truancy', -6);
    }
    moodlet(g, 'caught_skipping', 'Grounded for skipping', -10, 14);
    return { ok: true, title: 'Caught!', message: 'The school called your parents. You are grounded for two weeks.', tone: 'bad' };
  }
  return { ok: true, title: 'Free day', message: 'You spent the day hanging out instead of in class. Nobody noticed… this time.', tone: 'neutral' };
}

export function joinClub(g: GameState, clubId: string): ActionResult {
  const e = player(g).education.current;
  if (!e || e.kind === 'kindergarten' || e.kind === 'course') return { ok: false, message: 'You need to be at school or university to join a club.' };
  if (e.clubs.includes(clubId)) return { ok: false, message: 'Already a member.' };
  if (e.clubs.length >= 3) return { ok: false, message: 'You can be in at most three clubs.' };
  const club = CLUBS.find((c) => c.id === clubId);
  if (!club) return { ok: false, message: 'Unknown club.' };
  if (['football', 'basketball', 'swimming'].includes(clubId) && skill(player(g), 'athletics') < 20 && chance(g, 0.5)) return { ok: false, title: 'Cut from tryouts', message: `You didn’t make the ${club.name}. Train more and try again next term.`, tone: 'bad' };
  e.clubs.push(clubId);
  g.scheduled.push({ day: g.day + randInt(g, 5, 25), defId: 'club_friend', params: { clubId } });
  return { ok: true, message: `You joined the ${club.name}.`, tone: 'good' };
}
export function leaveClub(g: GameState, clubId: string): ActionResult {
  const e = player(g).education.current;
  if (!e) return { ok: false, message: 'Not enrolled.' };
  e.clubs = e.clubs.filter((c) => c !== clubId);
  return { ok: true, message: 'You left the club.' };
}

export function takeAdmissionsTest(g: GameState): ActionResult {
  const p = player(g);
  if (ageOf(g, p) < 15) return { ok: false, message: 'You are too young to sit the admissions test.' };
  if ((g.cooldowns.admissionsTest ?? 0) > g.day) return { ok: false, message: 'The next test date is a few months away.' };
  const fee = cost(g, 60);
  if (!canAfford(g, fee)) return { ok: false, message: 'You cannot afford the test fee.' };
  charge(g, fee, 'Admissions test fee', 'education');
  g.cooldowns.admissionsTest = g.day + 120;
  const prep = Math.min(g.habits.studyHours, 25) * 6;
  const raw = 450 + (skill(p, 'academic') + skill(p, 'math') + skill(p, 'writing')) * 2.6 + p.attributes.intelligence * 3 + prep + gaussian(g, 0, 60) - Math.max(0, p.health.stress - 60) * 2;
  const score = Math.round(clamp(raw, 400, 1600) / 10) * 10;
  const best = Math.max(score, p.education.testScore ?? 0);
  p.education.testScore = best;
  log(g, `Scored ${score} on the university admissions test.`, 'school', 2);
  return { ok: true, title: 'Test results', message: `You scored ${score}/1600${best > score ? ` (your best remains ${best})` : ''}. ${score >= 1400 ? 'Outstanding — elite universities are within reach.' : score >= 1150 ? 'A solid score.' : 'Consider studying more and retaking it.'}`, tone: score >= 1150 ? 'good' : 'neutral' };
}

// ── Courses ──────────────────────────────────────────────────────────────────

export function courseAvailability(g: GameState, courseId: string): string | null {
  const c = getCourse(courseId);
  const p = player(g);
  if (!c) return 'Unknown course.';
  if (ageOf(g, p) < c.minAge) return `Minimum age ${c.minAge}.`;
  if (p.education.courses.some((x) => x.courseId === courseId)) return 'Already enrolled.';
  if (c.grantsCert && p.education.certs.includes(c.grantsCert)) return 'You already hold this qualification.';
  if (c.grantsLevel && EDU_RANK[p.education.level] >= EDU_RANK[c.grantsLevel]) return 'You already have this level of education.';
  if (courseId === 'driving_lessons' && g.flags.driversLicense) return 'You already have a driving licence.';
  if (courseId === 'driving_lessons' && ageOf(g, p) < getCountry(getCity(p.cityId).countryId).drivingAge) return `The driving age here is ${getCountry(getCity(p.cityId).countryId).drivingAge}.`;
  const r = c.req;
  if (r?.edu && EDU_RANK[p.education.level] < EDU_RANK[r.edu]) return `Requires ${r.edu === 'highschool' ? 'a high-school diploma' : `a ${r.edu} degree`}.`;
  if (r?.skill && skill(p, r.skill[0]) < r.skill[1]) return `Requires ${r.skill[0]} skill ${r.skill[1]}+.`;
  if (r?.fitness && p.health.fitness < r.fitness) return `Requires fitness ${r.fitness}+.`;
  if (r?.license && !g.flags.driversLicense) return 'Requires a driving licence.';
  if (r?.noRecord && p.criminalRecord > 0) return 'Requires a clean criminal record.';
  if (p.education.courses.length >= 3) return 'You are already taking three courses.';
  return null;
}

export function enrollCourse(g: GameState, courseId: string, finance: 'cash' | 'loan' = 'cash'): ActionResult {
  const reason = courseAvailability(g, courseId);
  if (reason) return { ok: false, message: reason };
  const c = getCourse(courseId)!;
  const price = cost(g, c.cost);
  if (price > 0) {
    if (finance === 'loan') {
      const r = takeLoan(g, 'personal', price, 36, { label: `Loan – ${c.name}`, disburse: false });
      if (!r.ok) return r;
    } else {
      if (!canAfford(g, price)) return { ok: false, message: `You need ${fmtMoney(g, price)} to enrol.` };
      charge(g, price, `Course – ${c.name}`, 'education');
    }
  }
  const p = player(g);
  p.education.courses.push({ courseId, startDay: g.day, endDay: g.day + c.weeks * 7, hoursPerWeek: c.hoursPerWeek });
  log(g, `Enrolled in ${c.name} (${c.weeks} weeks).`, 'school', 1);
  return { ok: true, message: `You started ${c.name}. It runs for ${c.weeks} weeks at ${c.hoursPerWeek} h/week.`, tone: 'good' };
}

export function quitCourse(g: GameState, courseId: string): ActionResult {
  const p = player(g);
  p.education.courses = p.education.courses.filter((c) => c.courseId !== courseId);
  return { ok: true, message: 'You withdrew from the course. Fees are non-refundable.' };
}

export function dailyCourses(g: GameState) {
  const p = player(g);
  for (const ce of p.education.courses.slice()) {
    const c = getCourse(ce.courseId);
    if (!c) continue;
    if (g.day >= ce.endDay) {
      p.education.courses = p.education.courses.filter((x) => x !== ce);
      for (const [s, v] of Object.entries(c.skills)) practice(p, s as any, v as number * 0.35);
      if (ce.courseId === 'driving_lessons') {
        g.scheduled.push({ day: g.day, defId: 'driving_test', params: {} });
        continue;
      }
      // Completion is not guaranteed for demanding programmes.
      const passP = clamp(0.55 + (p.attributes.intelligence - 50) / 150 + (p.personality.conscientiousness - 50) / 200 - (c.kind === 'academy' ? 0.05 : 0) + (p.health.stress < 70 ? 0.15 : -0.1), 0.25, 0.97);
      if (c.kind === 'online' && !c.grantsCert && !c.grantsLevel ? true : chance(g, passP)) {
        if (c.grantsCert && !p.education.certs.includes(c.grantsCert)) p.education.certs.push(c.grantsCert);
        if (c.grantsLevel && EDU_RANK[c.grantsLevel] > EDU_RANK[p.education.level]) p.education.level = c.grantsLevel;
        stat(g, 'coursesCompleted');
        log(g, `Completed ${c.name}${c.grantsCert || c.grantsLevel ? ' — qualification earned' : ''}.`, 'school', 2);
        moodlet(g, `course_${c.id}`, `Finished ${c.name}`, 8, 30);
      } else {
        log(g, `You failed the final assessment of ${c.name}. You can re-enrol.`, 'school', 2);
        moodlet(g, `course_fail_${c.id}`, 'Failed a course', -8, 30);
      }
    } else {
      // Gradual learning while enrolled.
      for (const [s, v] of Object.entries(c.skills)) practice(p, s as any, (v as number * 0.65) / (c.weeks * 7));
    }
  }
}

export function chooseTrack(g: GameState, trackId: string) {
  const e = player(g).education.current;
  if (e) e.track = trackId;
}

export function schoolSummary(g: GameState) {
  const e = player(g).education.current;
  if (!e) return null;
  return { ...e, gpa: e.termGrades.length ? termGpa(e) : null, letter: letterGrade(e.performance), tierLabel: TIER_LABEL[e.tier] };
}

export { MAJORS, getMajor, dayFrom, getRel, pick };
