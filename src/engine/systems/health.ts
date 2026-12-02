// Health: fitness, weight, stress, illness onset/progression, medical care,
// addiction and mortality — for the player and (simplified) for NPCs.
import { fmtMoney } from '../format';
import type { ActionResult, Condition, GameState, Person } from '../types';
import { chance, gaussian, rand, weightedPick } from '../rng';
import { clamp } from '../util';
import { dateOf } from '../time';
import { CONDITIONS, getCondition, type ConditionDef } from '../data/people';
import { getCareer } from '../data/careers';
import { getCity, getCountry } from '../data/world';
import { ageExactOf, ageOf, canAfford, charge, childrenOf, cost, log, moodlet, player, practice, stat } from './core';
import { bmi, healthyWeight } from './person';
import { weeklyTime } from './schedule';

// ── Daily player physiology ──────────────────────────────────────────────────

export function stressTarget(g: GameState, p: Person): { target: number; parts: { label: string; value: number }[] } {
  const parts: { label: string; value: number }[] = [];
  const add = (label: string, value: number) => { if (Math.abs(value) >= 0.5) parts.push({ label, value }); };
  const age = ageOf(g, p);
  const h = g.habits;
  add('Temperament', p.personality.neuroticism * 0.22 + 5);
  if (p.job && !p.job.businessId) {
    const career = getCareer(p.job.careerId);
    const effort = { minimal: 0.6, normal: 1, hard: 1.25, overtime: 1.5 }[h.workEffort];
    add('Work pressure', ((career?.stress ?? 40) * 0.32 * (p.job.hoursPerWeek / 40)) * effort + (p.job.onPIP ? 10 : 0));
  }
  for (const b of Object.values(g.businesses)) if (b.status === 'active') add(`Running ${b.name}`, 6 + b.ownerHours * 0.25 + (b.cash < 0 ? 12 : 0));
  const e = p.education.current;
  if (e && e.kind !== 'kindergarten') add('School/studies', 6 + (e.kind === 'university' || e.kind === 'graduate' ? 6 : 0) + Math.max(0, 55 - e.performance) * 0.2);
  if (age >= 18 && g.finances.checking < 0) add('Overdrawn account', 14);
  const debt = g.finances.loans.reduce((s, l) => s + l.monthlyPayment, 0) + (g.finances.creditCard?.balance ?? 0) / 20;
  const income = (p.job?.salary ?? 0) / 12 + g.finances.pension;
  if (age >= 18 && debt > 0) add('Debt payments', Math.min(15, (debt / Math.max(500, income)) * 18));
  if (age >= 18 && !p.job && !p.retired && !e && (g.finances.checking + g.finances.savings) < cost(g, 3000)) add('Money worries', 10);
  const kids = childrenOf(g, p).filter((c) => c.alive && c.householdWithPlayer && ageOf(g, c) < 13).length;
  if (kids) add('Young children', kids * 5);
  const time = weeklyTime(g);
  if (time.free < 0) add('Over-committed schedule', Math.min(25, -time.free * 0.7));
  add('Exercise', -Math.min(12, h.exerciseHours * 1.4));
  add('Socialising', -Math.min(8, h.socialHours * 0.6));
  add('Hobbies', -Math.min(6, h.hobbyHours * 0.6));
  add('Sleep', h.sleepHours < 6 ? 12 : h.sleepHours < 7 ? 5 : h.sleepHours >= 8 ? -4 : 0);
  if (p.health.addiction.nicotine > 50 && h.smoking === 'none') add('Nicotine withdrawal', 10);
  if (p.health.addiction.alcohol > 50 && h.drinking === 'none') add('Alcohol withdrawal', 12);
  if (g.travel.currentTrip) add('On holiday', -20);
  if (p.retired) add('Retired life', -8);
  if (p.traits.includes('anxious')) add('Anxious nature', 10);
  if (p.traits.includes('resilient')) add('Resilience', -10);
  for (const c of p.health.conditions) { const d = getCondition(c.id); if (!d.silent || c.diagnosed) add(d.name, d.happiness * 0.3 * (c.severity / 100)); }
  const target = clamp(parts.reduce((s, x) => s + x.value, 0));
  return { target, parts };
}

export function healthTarget(g: GameState, p: Person): number {
  const age = ageExactOf(g, p);
  const h = g.habits;
  let t = 98;
  if (age > 35) t -= (age - 35) * 0.45;
  if (age > 70) t -= (age - 70) * 0.9;
  t += (p.health.fitness - 50) * 0.12;
  t -= { none: 0, occasional: 3, regular: 10, heavy: 18 }[h.smoking];
  t -= { none: 0, social: 0, regular: 5, heavy: 14 }[h.drinking];
  t -= { junk: 10, cheap: 4, balanced: 0, healthy: -3, premium: -2 }[h.diet];
  const b = bmi(p, age);
  if (age >= 18) { if (b > 30) t -= (b - 30) * 1.5; else if (b > 27) t -= 2; if (b < 18) t -= 8; }
  if (h.sleepHours < 6) t -= 8; else if (h.sleepHours > 9.5) t -= 3;
  if (p.health.stress > 70) t -= (p.health.stress - 70) * 0.3;
  if (p.traits.includes('healthy_genes')) t += 5;
  if (p.traits.includes('frail')) t -= 5;
  return clamp(t, 1, 100);
}

export function dailyHealth(g: GameState) {
  const p = player(g);
  const H = p.health;
  const age = ageExactOf(g, p);
  const h = g.habits;
  const kid = age < 13;
  // Fitness.
  let fitT = 20 + Math.min(65, h.exerciseHours * 7) + p.attributes.athleticism * 0.15 - Math.max(0, age - 35) * 0.45;
  if (kid) fitT += 22;
  if (h.smoking === 'regular' || h.smoking === 'heavy') fitT -= 8;
  if (p.job && getCareer(p.job.careerId)?.fitness) fitT += 8;
  if (p.education.current?.clubs.some((c) => ['football', 'basketball', 'swimming'].includes(c))) fitT += 10;
  H.fitness = clamp(H.fitness + (clamp(fitT) - H.fitness) * 0.005);
  if (h.exerciseHours > 0) practice(p, 'athletics', h.exerciseHours * 0.004);
  // Weight.
  const hw = healthyWeight(p, age);
  if (age < 18) {
    const kidFactor = { junk: 0.15, cheap: 0.06, balanced: 0.02, healthy: -0.02, premium: 0 }[h.diet] - Math.min(0.08, h.exerciseHours * 0.01);
    H.weightKg += (hw * (1.02 + kidFactor) - H.weightKg) * 0.01;
  } else {
    const dietF = { junk: 0.26, cheap: 0.1, balanced: 0.03, healthy: -0.03, premium: 0.0 }[h.diet];
    const ex = Math.min(0.16, h.exerciseHours * 0.016);
    const aging = clamp((age - 30) * 0.003, 0, 0.1);
    const drink = h.drinking === 'heavy' ? 0.05 : h.drinking === 'regular' ? 0.02 : 0;
    const genetic = (p.attributes.athleticism - 50) / -1000;
    const target = hw * (1 + dietF - ex + aging + drink + genetic + (p.health.stress > 70 ? 0.03 : 0));
    H.weightKg += (target - H.weightKg) * 0.0035;
  }
  // Stress, health.
  const st = stressTarget(g, p).target;
  H.stress = clamp(H.stress + (st - H.stress) * 0.035);
  H.health = clamp(H.health + (healthTarget(g, p) - H.health) * 0.004);
  // Hobbies and self-study build skills even outside school.
  if (h.hobby && h.hobbyHours > 0) practice(p, h.hobby, h.hobbyHours * 0.03);
  if (!p.education.current && h.studyHours > 0 && age >= 6) { practice(p, 'academic', h.studyHours * 0.01); practice(p, 'writing', h.studyHours * 0.005); }
  // Addiction dynamics.
  const add = p.traits.includes('addictive') ? 2 : 1;
  const A = H.addiction;
  const smokeDose = { none: 0, occasional: 0.05, regular: 0.25, heavy: 0.45 }[h.smoking];
  const drinkDose = { none: 0, social: 0, regular: 0.06, heavy: 0.28 }[h.drinking];
  A.nicotine = clamp(A.nicotine + (smokeDose > 0 ? smokeDose * add : -0.12));
  A.alcohol = clamp(A.alcohol + (drinkDose > 0 ? drinkDose * add : -0.1));
  A.gambling = clamp(A.gambling - 0.05);
}

// ── Monthly: illness onset & progression ─────────────────────────────────────

function onsetRisk(g: GameState, p: Person, d: ConditionDef): number {
  const age = ageExactOf(g, p);
  if (age < d.minAge) return 0;
  const isPlayer = p.id === g.playerId;
  const smoke = isPlayer ? { none: 1, occasional: 1.2, regular: 2, heavy: 2.8 }[g.habits.smoking] : 1.2;
  const b = bmi(p, age);
  const has = (id: string) => p.health.conditions.some((c) => c.id === id);
  const winter = [12, 1, 2].includes(dateOf(g.day).m) ? 2 : 1;
  const stress = p.health.stress;
  let r = 0;
  switch (d.id) {
    case 'cold': r = 0.05 * winter; break;
    case 'flu': r = 0.01 * winter * (age > 65 ? 1.5 : 1); break;
    case 'back_pain': r = 0.0015 * (b > 28 ? 1.8 : 1) * (p.health.fitness < 35 ? 1.6 : 1); break;
    case 'depression': r = 0.0012 + (p.happiness < 35 ? 0.012 : 0) + (p.personality.neuroticism > 70 ? 0.002 : 0); break;
    case 'anxiety': r = (stress > 70 ? 0.008 : 0.0008) * (p.personality.neuroticism / 50); break;
    case 'burnout': r = stress > 82 && age >= 18 ? 0.045 : 0; break;
    case 'hypertension': r = 0.0012 * Math.max(0, age - 28) / 10 * (b > 30 ? 2 : 1) * (stress > 70 ? 1.5 : 1) * Math.sqrt(smoke); break;
    case 'diabetes': r = b > 29 ? 0.0018 * (b - 25) / 5 * (age > 45 ? 1.6 : 1) : 0.00015; break;
    case 'heart_disease': r = 0.00045 * Math.max(0, age - 38) / 5 * smoke * (b > 30 ? 1.6 : 1) * (has('hypertension') ? 2 : 1) * (has('diabetes') ? 1.8 : 1) * (p.health.fitness > 60 ? 0.6 : 1); break;
    case 'cancer': r = 0.00022 * Math.exp((age - 30) / 16) * (smoke > 1.5 ? 2.3 : 1); break;
    case 'broken_bone': r = 0.0015 * (age < 18 ? 2 : age > 70 ? 2.5 : 1) * (p.traits.includes('clumsy') ? 2 : 1); break;
    case 'sports_injury': r = isPlayer ? Math.max(0, g.habits.exerciseHours - 3) * 0.0008 : 0.0005; break;
    case 'liver_disease': r = p.health.addiction.alcohol > 60 ? 0.006 : 0; break;
    case 'lung_disease': r = smoke >= 2 && age > 40 ? 0.0025 * smoke : 0; break;
    case 'arthritis': r = 0.0015 * Math.max(0, age - 45) / 10 * (b > 30 ? 1.5 : 1); break;
    case 'dementia': r = age > 65 ? 0.00025 * Math.exp((age - 65) / 6.5) : 0; break;
  }
  if (d.chronic && p.traits.includes('healthy_genes')) r *= 0.6;
  if (!d.chronic && p.traits.includes('frail')) r *= 1.5;
  return r * (g.meta.mode === 'realistic' ? 1.15 : 1);
}

export function monthlyHealth(g: GameState, p: Person) {
  const isPlayer = p.id === g.playerId;
  for (const d of CONDITIONS) {
    if (p.health.conditions.some((c) => c.id === d.id)) continue;
    if (!chance(g, onsetRisk(g, p, d))) continue;
    const c: Condition = { id: d.id, onsetDay: g.day, severity: d.chronic ? 25 + rand(g) * 20 : 40 + rand(g) * 30, diagnosed: false, treated: false, treatmentCost: d.treatmentCost };
    p.health.conditions.push(c);
    if (d.id === 'broken_bone' || d.id === 'sports_injury') p.health.injuries += 1;
    if (isPlayer && !d.silent) g.scheduled.push({ day: g.day + 1, defId: 'symptoms', params: { conditionId: d.id } });
  }
  for (const c of p.health.conditions.slice()) {
    const d = getCondition(c.id);
    const cured = c.treated ? chance(g, d.cureChance) : chance(g, d.naturalRecovery);
    if (cured) {
      p.health.conditions = p.health.conditions.filter((x) => x !== c);
      if (isPlayer && (c.diagnosed || !d.silent)) { log(g, `You recovered from ${d.name.toLowerCase()}.`, 'health', 1); moodlet(g, 'recovered', 'Feeling better', 6, 14); }
      continue;
    }
    const progression = c.treated ? -6 : d.chronic ? (d.id === 'cancer' ? 6 : 2.5) : 3;
    c.severity = clamp(c.severity + progression + gaussian(g, 0, 2), 5, 100);
    p.health.health = clamp(p.health.health - d.healthDrain * (c.severity / 100) * (c.treated ? 0.3 : 1));
    // Silent conditions eventually become symptomatic.
    if (isPlayer && d.silent && !c.diagnosed && c.severity > 70 && !g.scheduled.some((s) => s.defId === 'symptoms' && s.params.conditionId === c.id)) {
      g.scheduled.push({ day: g.day + 1, defId: 'symptoms', params: { conditionId: c.id, severe: true } });
    }
  }
}

// ── Mortality ────────────────────────────────────────────────────────────────

export function annualMortality(g: GameState, p: Person): number {
  const age = ageExactOf(g, p);
  let q = age < 1 ? 0.004 : age < 15 ? 0.00018 : 0.000028 * Math.exp(0.0935 * age);
  q *= Math.exp((72 - p.health.health) / 22);
  for (const c of p.health.conditions) {
    const d = getCondition(c.id);
    q += d.mortality * (c.severity / 100) * (c.treated ? 0.35 : 1);
  }
  q += 0.00035; // accidents
  if (p.id === g.playerId) {
    if (p.traits.includes('impulsive')) q += 0.0004;
    if (Object.values(g.vehicles).some((v) => v.category === 'motorcycle')) q += 0.0008;
    if (g.habits.drinking === 'heavy') q += 0.002;
  }
  if (p.health.health <= 2) q = 1;
  return clamp(q, 0, 1);
}

export function deathCause(g: GameState, p: Person): string {
  const age = ageExactOf(g, p);
  const weighted = p.health.conditions.map((c) => ({ c, w: getCondition(c.id).mortality * (c.severity / 100) + 0.0001 }));
  const pick = weightedPick(g, weighted, (x) => x.w);
  if (pick && pick.w > 0.01 && chance(g, 0.85)) {
    const map: Record<string, string> = { heart_disease: 'a heart attack', cancer: 'cancer', liver_disease: 'liver failure', lung_disease: 'respiratory failure', dementia: 'complications of dementia', diabetes: 'diabetic complications', hypertension: 'a stroke', flu: 'complications of influenza', depression: 'suicide' };
    return map[pick.c.id] ?? getCondition(pick.c.id).name.toLowerCase();
  }
  if (age > 80) return 'natural causes';
  if (age < 1) return 'sudden infant death';
  return weightedPick(g, ['a car accident', 'a stroke', 'a heart attack', 'an accident at home', 'an aneurysm'], (x) => (x.includes('accident') ? 2 : 1))!;
}

// ── Medical care ─────────────────────────────────────────────────────────────

export function visitCost(g: GameState, base: number): number {
  const p = player(g);
  // Children's medical care is covered by their parents' insurance / household.
  if (ageOf(g, p) < 18 && [p.fatherId, p.motherId].some((id) => id && g.people[id]?.alive)) return 0;
  const c = getCountry(getCity(p.cityId).countryId);
  const sys = c.healthcare === 'public' ? 0.05 : c.healthcare === 'mixed' ? 0.3 : 1;
  const ins = g.finances.healthInsurance === 'premium' || p.job?.benefits ? 0.15 : g.finances.healthInsurance === 'basic' ? 0.4 : 1;
  return cost(g, base * sys * (c.healthcare === 'private' ? ins : g.finances.healthInsurance !== 'none' ? 0.6 : 1));
}

export function seeDoctor(g: GameState, checkup = false): ActionResult {
  const p = player(g);
  const fee = visitCost(g, checkup ? 250 : 160);
  if (!canAfford(g, fee, true)) return { ok: false, message: `A visit costs ${fmtMoney(g, fee)}. You cannot afford it.` };
  charge(g, fee, checkup ? 'Annual check-up' : 'Doctor visit', 'health');
  p.health.lastCheckupDay = g.day;
  const found: string[] = [];
  for (const c of p.health.conditions) {
    if (c.diagnosed) continue;
    const d = getCondition(c.id);
    if (!d.silent || chance(g, checkup ? 0.9 : 0.35)) { c.diagnosed = true; found.push(d.name); }
  }
  stat(g, 'doctorVisits');
  const age = ageOf(g, p);
  const advice: string[] = [];
  const b = bmi(p, age);
  if (age >= 18 && b > 30) advice.push(`your BMI is ${b.toFixed(1)} — losing weight would lower your risks`);
  if (g.habits.smoking !== 'none') advice.push('quitting smoking is the single best thing you can do for your health');
  if (g.habits.drinking === 'heavy' || g.habits.drinking === 'regular') advice.push('cut down on alcohol');
  if (p.health.stress > 70) advice.push('your stress levels are dangerously high');
  if (g.habits.exerciseHours < 2) advice.push('aim for at least 2–3 hours of exercise a week');
  if (g.habits.sleepHours < 7) advice.push('try to sleep at least 7 hours');
  const msg = found.length
    ? `The doctor diagnosed: ${found.join(', ')}. Review your treatment options on the Character page.`
    : 'The doctor found nothing new.';
  return { ok: true, title: checkup ? 'Check-up results' : 'Doctor’s visit', message: `${msg} Overall health: ${Math.round(p.health.health)}/100.${advice.length ? ` Advice: ${advice.join('; ')}.` : ' Keep up the healthy habits!'}`, tone: found.length ? 'bad' : 'good' };
}

export function treatmentQuote(g: GameState, conditionId: string) {
  const d = getCondition(conditionId);
  return { upfront: visitCost(g, d.oneOffCost), monthly: visitCost(g, d.treatmentCost) };
}

export function startTreatment(g: GameState, conditionId: string): ActionResult {
  const p = player(g);
  const c = p.health.conditions.find((x) => x.id === conditionId);
  if (!c || !c.diagnosed) return { ok: false, message: 'This condition has not been diagnosed.' };
  if (c.treated) return { ok: false, message: 'Already being treated.' };
  const q = treatmentQuote(g, conditionId);
  if (!canAfford(g, q.upfront, true)) return { ok: false, message: `Treatment requires ${q.upfront} up front.` };
  charge(g, q.upfront, `Treatment – ${getCondition(conditionId).name}`, 'health');
  c.treated = true;
  c.severity = clamp(c.severity - 10);
  log(g, `Started treatment for ${getCondition(conditionId).name.toLowerCase()}.`, 'health', 2);
  return { ok: true, message: `Treatment started.${q.monthly > 0 ? ` Ongoing cost: about ${fmtMoney(g, q.monthly)}/month.` : ''}`, tone: 'good' };
}

export function stopTreatment(g: GameState, conditionId: string): ActionResult {
  const c = player(g).health.conditions.find((x) => x.id === conditionId);
  if (!c) return { ok: false, message: 'Not found.' };
  c.treated = false;
  return { ok: true, message: 'Treatment stopped. The condition may worsen.', tone: 'bad' };
}

export function therapySession(g: GameState): ActionResult {
  const p = player(g);
  const fee = visitCost(g, 140);
  if (!canAfford(g, fee)) return { ok: false, message: `Therapy costs ${fmtMoney(g, fee)} per session.` };
  charge(g, fee, 'Therapy session', 'health');
  p.health.stress = clamp(p.health.stress - 8);
  for (const c of p.health.conditions) if (['depression', 'anxiety', 'burnout'].includes(c.id)) { c.severity = clamp(c.severity - 8); c.diagnosed = true; }
  moodlet(g, 'therapy', 'Talked it through', 5, 10);
  return { ok: true, message: 'You talked through what’s weighing on you. You feel lighter.', tone: 'good' };
}

/** Simplified NPC ageing: health declines with age; conditions & mortality as for the player. */
export function npcMonthlyHealth(g: GameState, p: Person) {
  const age = ageExactOf(g, p);
  const target = clamp(97 - Math.max(0, age - 35) * 0.5 - Math.max(0, age - 70) * 0.9 + (p.health.fitness - 50) * 0.08);
  p.health.health = clamp(p.health.health + (target - p.health.health) * 0.08 + gaussian(g, 0, 0.6));
  p.health.fitness = clamp(p.health.fitness - (age > 30 ? 0.04 : -0.05));
  if (age > 18) p.health.weightKg += gaussian(g, 0.01, 0.15);
  else p.health.weightKg = healthyWeight(p, age) * (1 + gaussian(g, 0.02, 0.01));
  if (chance(g, 0.25)) monthlyHealth(g, p); // sample illness less often for performance
}
