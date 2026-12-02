// Happiness is not a free-floating number: it drifts toward a target computed
// from every other system (health, money, relationships, work, home, time…).
// The breakdown is shown to the player so consequences are transparent.
import type { GameState } from '../types';
import { clamp } from '../util';
import { FURNITURE_TIERS } from '../data/assets';
import { getCondition } from '../data/people';
import { ageOf, childrenOf, getRel, liquid, livesWithParents, otherId, partnerOf, player, playerRels } from './core';
import { projectedExpenses } from './finance';
import { weeklyTime } from './schedule';

export interface Factor { label: string; value: number; }

export function homeComfort(g: GameState): number {
  const res = g.residenceId ? g.properties[g.residenceId] : null;
  if (!res) return 40;
  const furniture = res.furniture.reduce((s, f) => s + (FURNITURE_TIERS.find((t) => t.tier === f.tier)?.comfort ?? 0), 0);
  return clamp(res.quality * 0.45 + res.condition * 0.25 + Math.min(40, furniture) * 0.75);
}

export function happinessBreakdown(g: GameState): { factors: Factor[]; target: number } {
  const p = player(g);
  const age = ageOf(g, p);
  const f: Factor[] = [];
  const add = (label: string, value: number) => { if (Math.abs(value) >= 0.5) f.push({ label, value: Math.round(value * 10) / 10 }); };

  add('Baseline temperament', 52 + (50 - p.personality.neuroticism) * 0.2 + (p.personality.extraversion - 50) * 0.05);
  if (p.traits.includes('optimist')) add('Optimist', 8);
  if (p.traits.includes('pessimist')) add('Pessimist', -8);
  add('Physical health', (p.health.health - 70) * 0.2);
  add('Stress', -Math.max(0, p.health.stress - 40) * 0.35);
  for (const c of p.health.conditions) {
    const d = getCondition(c.id);
    if (!d.silent || c.diagnosed || c.severity > 70) add(d.name, -d.happiness * (c.severity / 100) * (c.treated ? 0.5 : 1));
  }
  // Money.
  if (age >= 18 && !livesWithParents(g)) {
    const monthly = -projectedExpenses(g).reduce((s, l) => s + l.amount, 0);
    const months = monthly > 0 ? liquid(g) / monthly : 12;
    add('Financial security', g.finances.checking < 0 ? -15 : months < 1 ? -8 : months < 3 ? -2 : months < 6 ? 2 : months < 12 ? 5 : 8);
    const debt = g.finances.loans.filter((l) => l.kind !== 'mortgage').reduce((s, l) => s + l.balance, 0) + (g.finances.creditCard?.balance ?? 0);
    const income = Math.max(1, (p.job?.salary ?? 0) + g.finances.pension * 12);
    if (debt > 0) add('Debt', -Math.min(12, (debt / income) * 5));
  } else if (age >= 18) {
    add('Living with parents', age > 25 ? -6 : -1);
  }
  // Relationships.
  const rels = playerRels(g).filter((r) => g.people[otherId(r, p.id)]?.alive);
  const top = rels.map((r) => r.bond).sort((a, b) => b - a).slice(0, 5);
  const avgTop = top.length ? top.reduce((s, x) => s + x, 0) / top.length : 0;
  add('Close relationships', (avgTop - 30) * 0.22);
  if (!rels.some((r) => r.bond > 40) && age >= 6) add('Loneliness', -10);
  const partner = partnerOf(g, p);
  if (partner && partner.alive) {
    const r = getRel(g, p.id, partner.id);
    if (r) add(`Relationship with ${partner.firstName}`, (r.romance - 45) * 0.15 + (r.bond > 60 ? 3 : 0));
  } else if (age >= 25 && p.goals.includes('family')) add('Longing for a partner', -4);
  const kids = childrenOf(g, p).filter((c) => c.alive);
  if (kids.length) {
    const kb = kids.reduce((s, c) => s + (getRel(g, p.id, c.id)?.bond ?? 50), 0) / kids.length;
    add('Children', (kb - 40) * 0.12 + 3);
  }
  // Work / school.
  if (p.job) {
    add('Job performance', (p.job.performance - 55) * 0.08);
    if (p.job.onPIP) add('Job insecurity', -6);
  } else if (age >= 18 && !p.retired && !p.education.current) add('Unemployed', -10);
  if (p.retired) add('Retirement', 4);
  if (p.education.current && p.education.current.kind !== 'kindergarten') add('Studies', (p.education.current.performance - 55) * 0.06);
  // Home.
  if (!livesWithParents(g)) {
    add('Home comfort', (homeComfort(g) - 45) * 0.12);
    const res = g.residenceId ? g.properties[g.residenceId] : null;
    if (res) {
      const people = 1 + (partner && getRel(g, p.id, partner.id)?.livingTogether ? 1 : 0) + kids.filter((k) => k.householdWithPlayer).length;
      const space = res.sizeSqm / people;
      add('Living space', space < 15 ? -8 : space < 25 ? -3 : space > 60 ? 4 : 0);
    }
  }
  // Time & lifestyle.
  const t = weeklyTime(g);
  add('Free time', t.free < 5 ? -10 : t.free < 15 ? -4 : t.free > 30 ? 3 : 0);
  if (g.habits.socialHours >= 4) add('Social life', 3);
  if (g.habits.hobbyHours >= 3) add('Hobbies', 3);
  add('Exercise endorphins', Math.min(6, g.habits.exerciseHours * 0.8));
  if (g.habits.sleepHours < 6) add('Sleep deprivation', -7);
  if (age >= 18) add('Lifestyle spending', { frugal: -3, moderate: 0, comfortable: 3, lavish: 6 }[g.habits.spending]);
  if (g.travel.currentTrip) add('On holiday', 12);
  for (const m of g.moodlets) add(m.label, m.value);
  const target = clamp(f.reduce((s, x) => s + x.value, 0));
  return { factors: f.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)), target };
}

export function dailyHappiness(g: GameState) {
  const p = player(g);
  g.moodlets = g.moodlets.filter((m) => m.expiresDay > g.day);
  const { target } = happinessBreakdown(g);
  p.happiness = clamp(p.happiness + (target - p.happiness) * 0.07);
}
