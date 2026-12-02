// Shared helpers used by every simulation system.
import type { GameState, LifeStage, Person, Relationship, SkillId, StatementLine } from '../types';
import { ageOn, ageExact } from '../time';
import { cityCol, cityWage, getCity, getCountry, type City, type Country } from '../data/world';
import { clamp } from '../util';

export const player = (g: GameState): Person => g.people[g.playerId];
export const person = (g: GameState, id: string | null | undefined): Person | undefined => (id ? g.people[id] : undefined);
export const ageOf = (g: GameState, p: Person): number => ageOn(p.birthDay, p.alive ? g.day : p.deathDay ?? g.day);
export const ageExactOf = (g: GameState, p: Person): number => ageExact(p.birthDay, g.day);
export const playerAge = (g: GameState) => ageOf(g, player(g));
export const fullName = (p: Person) => `${p.firstName} ${p.lastName}`;
export const playerCity = (g: GameState): City => getCity(player(g).cityId);
export const playerCountry = (g: GameState): Country => getCountry(playerCity(g).countryId);

export function lifeStage(age: number): LifeStage {
  if (age < 3) return 'infant';
  if (age < 13) return 'child';
  if (age < 18) return 'teen';
  if (age < 30) return 'youngAdult';
  if (age < 45) return 'adult';
  if (age < 65) return 'middleAge';
  if (age < 80) return 'senior';
  return 'elderly';
}
export const LIFE_STAGE_LABEL: Record<LifeStage, string> = {
  infant: 'Infancy', child: 'Childhood', teen: 'Teenage years', youngAdult: 'Young adulthood',
  adult: 'Adulthood', middleAge: 'Middle age', senior: 'Retirement age', elderly: 'Old age',
};

export const pronoun = (p: Person, kind: 'subj' | 'obj' | 'poss' = 'subj') => {
  const map = { male: ['he', 'him', 'his'], female: ['she', 'her', 'her'], nonbinary: ['they', 'them', 'their'] }[p.gender];
  return map[kind === 'subj' ? 0 : kind === 'obj' ? 1 : 2];
};

// ── Money helpers (all amounts in USD-equivalent) ────────────────────────────

/** Scale a 2026 US-baseline cost to the player's current city & price level. */
export function cost(g: GameState, baseUsd: number, cityId?: string, useCol = true): number {
  const col = useCol ? cityCol(cityId ?? player(g).cityId) : 1;
  return Math.round(baseUsd * g.economy.priceIndex * col * g.settings.difficulty);
}
/** Scale a 2026 US-baseline wage to a city & price level. */
export function wage(g: GameState, baseUsd: number, cityId: string): number {
  return Math.round(baseUsd * g.economy.priceIndex * cityWage(cityId));
}

export const liquid = (g: GameState) => g.finances.checking + g.finances.savings;

export function addLine(g: GameState, label: string, amount: number, category: string) {
  const existing = g.finances.pendingLines.find((l) => l.label === label);
  if (existing) existing.amount += amount;
  else g.finances.pendingLines.push({ label, amount, category } as StatementLine);
}

function txn(g: GameState, amount: number, label: string, category: string) {
  g.finances.transactions.unshift({ day: g.day, amount, label, category });
  if (g.finances.transactions.length > 400) g.finances.transactions.length = 400;
}

/** Add money to the checking account. */
export function earn(g: GameState, amount: number, label: string, category = 'income') {
  if (amount === 0) return;
  g.finances.checking += amount;
  addLine(g, label, amount, category);
  txn(g, amount, label, category);
}

/**
 * Take money out. Falls back to savings, then the credit card; anything left
 * becomes an overdraft (negative checking), which costs fees and credit score.
 */
export function charge(g: GameState, amount: number, label: string, category = 'expense') {
  if (amount <= 0) return;
  const f = g.finances;
  f.checking -= amount;
  addLine(g, label, -amount, category);
  txn(g, -amount, label, category);
  if (f.checking < 0 && f.savings > 0) {
    const move = Math.min(f.savings, -f.checking);
    f.savings -= move;
    f.checking += move;
  }
  if (f.checking < 0 && f.creditCard) {
    const room = f.creditCard.limit - f.creditCard.balance;
    const move = Math.min(room, -f.checking);
    if (move > 0) {
      f.creditCard.balance += move;
      f.checking += move;
    }
  }
}

/** Can the player pay from cash (checking + savings), optionally including credit. */
export function canAfford(g: GameState, amount: number, includeCredit = false) {
  let avail = liquid(g);
  if (includeCredit && g.finances.creditCard) avail += g.finances.creditCard.limit - g.finances.creditCard.balance;
  return avail >= amount;
}

// ── Logging & mood ───────────────────────────────────────────────────────────

export function log(g: GameState, text: string, category = 'life', importance = 1) {
  g.log.unshift({ day: g.day, text, category, importance });
  if (g.log.length > 2500) {
    // keep milestones forever, trim trivia
    const keep = g.log.slice(0, 2000);
    const milestones = g.log.slice(2000).filter((l) => l.importance >= 3);
    g.log = keep.concat(milestones);
  }
}

export function moodlet(g: GameState, id: string, label: string, value: number, days: number) {
  const existing = g.moodlets.find((m) => m.id === id);
  if (existing) {
    existing.value = value;
    existing.label = label;
    existing.expiresDay = g.day + days;
  } else {
    g.moodlets.push({ id, label, value, expiresDay: g.day + days });
  }
}

export function stat(g: GameState, key: string, delta = 1) {
  g.stats[key] = (g.stats[key] ?? 0) + delta;
}

// ── Skills ───────────────────────────────────────────────────────────────────

export const skill = (p: Person, s: SkillId) => p.skills[s] ?? 0;

/** Learn a skill with diminishing returns, scaled by aptitude and traits. */
export function practice(p: Person, s: SkillId, amount: number) {
  if (amount <= 0) return;
  const cur = skill(p, s);
  let apt = 1;
  const a = p.attributes;
  if (['academic', 'math', 'science', 'programming', 'medicine', 'law', 'engineering', 'business'].includes(s)) apt = 0.55 + a.intelligence / 110;
  else if (['art', 'music', 'writing', 'cooking'].includes(s)) apt = 0.55 + a.creativity / 110;
  else if (s === 'athletics') apt = 0.55 + a.athleticism / 110;
  else if (s === 'charisma' || s === 'leadership') apt = 0.55 + a.social / 110;
  if (p.traits.includes('quick_learner')) apt *= 1.25;
  if (p.traits.includes('creative_mind') && ['art', 'music', 'writing'].includes(s)) apt *= 1.2;
  if (p.traits.includes('natural_leader') && s === 'leadership') apt *= 1.3;
  const gain = amount * apt * Math.max(0.05, 1 - cur / 105);
  p.skills[s] = clamp(cur + gain, 0, 100);
}

export function decaySkill(p: Person, s: SkillId, amount: number) {
  p.skills[s] = clamp(skill(p, s) - amount, 0, 100);
}

// ── Relationships ────────────────────────────────────────────────────────────

export const relKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const getRel = (g: GameState, a: string, b: string): Relationship | undefined => g.rels[relKey(a, b)];

export function ensureRel(g: GameState, a: string, b: string, init: Partial<Relationship> = {}): Relationship {
  const key = relKey(a, b);
  let r = g.rels[key];
  if (!r) {
    const [x, y] = a < b ? [a, b] : [b, a];
    r = {
      a: x, b: y, type: 'acquaintance', bond: 10, romance: 0, startedDay: g.day, lastInteractionDay: g.day,
      interactionsThisWeek: 0, memories: [], metAt: '', livingTogether: false, prenup: false, ...init,
    };
    g.rels[key] = r;
  }
  return r;
}

export function remember(g: GameState, r: Relationship, text: string, impact: number) {
  r.memories.unshift({ day: g.day, text, impact });
  if (r.memories.length > 24) r.memories.length = 24;
  r.bond = clamp(r.bond + impact, -100, 100);
}

export const otherId = (r: Relationship, id: string) => (r.a === id ? r.b : r.a);

export function playerRels(g: GameState): Relationship[] {
  const pid = g.playerId;
  return Object.values(g.rels).filter((r) => (r.a === pid || r.b === pid) && g.people[otherId(r, pid)]);
}

export function partnerOf(g: GameState, p: Person): Person | undefined {
  return p.partnerId ? g.people[p.partnerId] : undefined;
}

export function childrenOf(g: GameState, p: Person): Person[] {
  return p.childrenIds.map((id) => g.people[id]).filter(Boolean);
}

export function householdSize(g: GameState): { adults: number; children: number } {
  const p = player(g);
  let adults = 1;
  let children = 0;
  const partner = partnerOf(g, p);
  if (partner && partner.alive) {
    const r = getRel(g, p.id, partner.id);
    if (r?.livingTogether) adults += 1;
  }
  for (const c of childrenOf(g, p)) {
    if (!c.alive || !c.householdWithPlayer) continue;
    if (ageOf(g, c) < 18) children += 1;
    else adults += 1;
  }
  return { adults, children };
}

export function livesWithParents(g: GameState) {
  const r = g.residenceId ? g.properties[g.residenceId] : null;
  return !r || r.ownership === 'family';
}

export function hasFlag(g: GameState, f: string) {
  return !!g.flags[f];
}
