// Dynamic event & decision engine.
// Events are defined declaratively (see ./defs). They can be random (weighted by
// the player's circumstances) or scheduled by other systems. Every choice runs
// real code against the simulation; the resulting changes are diffed and shown.
import type { ChoiceView, EventInstance, GameState, Person } from '../types';
import { chance, weightedPick } from '../rng';
import { newId } from '../util';
import { ageOf, getRel, log, player } from '../systems/core';
import { fmtMoney } from '../format';
import { liquid } from '../systems/core';

export interface Ctx {
  g: GameState;
  p: Person;
  age: number;
  params: Record<string, any>;
  npc?: Person;
  money: (usd: number) => string;
}

export interface ChoiceDef {
  id: string;
  label: string | ((c: Ctx) => string);
  hint?: string | ((c: Ctx) => string);
  tone?: ChoiceView['tone'];
  available?: (c: Ctx) => string | null | undefined;
  resolve: (c: Ctx, input?: string) => string;
}

export interface EventDef {
  id: string;
  category: string;
  /** Random events: relative weight given circumstances (0 = ineligible). */
  random?: { minAge?: number; maxAge?: number; cooldownDays?: number; once?: boolean; weight: (c: Ctx) => number };
  /** Scheduled events can be cancelled if no longer relevant. */
  valid?: (c: Ctx) => boolean;
  /** Compute and store parameters once when the event fires. */
  prepare?: (c: Ctx) => void;
  /** Notification-only path: return text to auto-resolve without a decision. */
  auto?: (c: Ctx) => string | null;
  title: string | ((c: Ctx) => string);
  body: (c: Ctx) => string;
  input?: (c: Ctx) => { label: string; default: string } | null;
  choices: ChoiceDef[] | ((c: Ctx) => ChoiceDef[]);
}

const REGISTRY = new Map<string, EventDef>();
export function register(defs: EventDef[]) { for (const d of defs) REGISTRY.set(d.id, d); }
export function getEventDef(id: string) { return REGISTRY.get(id); }
export function allEventDefs() { return [...REGISTRY.values()]; }

export function makeCtx(g: GameState, params: Record<string, any>): Ctx {
  const p = player(g);
  const npcId = params.npcId ?? params.childId;
  return { g, p, age: ageOf(g, p), params, npc: npcId ? g.people[npcId] : undefined, money: (v: number) => fmtMoney(g, v) };
}

const val = <T,>(v: T | ((c: Ctx) => T), c: Ctx): T => (typeof v === 'function' ? (v as (c: Ctx) => T)(c) : v);
const choicesOf = (def: EventDef, c: Ctx) => (typeof def.choices === 'function' ? def.choices(c) : def.choices);

/** Create (or auto-resolve) an event. Returns the instance if it needs a decision. */
export function fireEvent(g: GameState, defId: string, params: Record<string, any> = {}): EventInstance | null {
  const def = REGISTRY.get(defId);
  if (!def || g.dead) return null;
  const c = makeCtx(g, { ...params });
  if (def.valid && !def.valid(c)) return null;
  if (def.prepare) def.prepare(c);
  if (def.auto) {
    const text = def.auto(c);
    if (text !== null && text !== undefined) {
      if (text) log(g, text, def.category, 1);
      g.flags.lastNotification = { day: g.day, title: val(def.title, c), text };
      (g.flags.notifications ??= []).unshift({ day: g.day, title: val(def.title, c), text, category: def.category });
      if (g.flags.notifications.length > 30) g.flags.notifications.length = 30;
      return null;
    }
  }
  const choices: ChoiceView[] = choicesOf(def, c).map((ch) => ({
    id: ch.id, label: val(ch.label, c), hint: ch.hint ? val(ch.hint, c) : undefined, tone: ch.tone, disabled: ch.available ? ch.available(c) ?? null : null,
  }));
  if (!choices.some((x) => !x.disabled)) choices.push({ id: '__dismiss', label: 'Move on', tone: 'neutral' });
  const inst: EventInstance = {
    uid: newId(g, 'e'), defId, day: g.day, title: val(def.title, c), body: def.body(c), category: def.category,
    npcId: c.params.npcId ?? c.params.childId, params: c.params, choices, input: def.input ? def.input(c) : null,
  };
  g.pendingEvents.push(inst);
  return inst;
}

export interface Snapshot { money: number; health: number; happiness: number; stress: number; fitness: number; bond: number | null; romance: number | null; job: string; }
export function snapshot(g: GameState, npcId?: string): Snapshot {
  const p = player(g);
  const r = npcId ? getRel(g, p.id, npcId) : undefined;
  return {
    money: liquid(g) - (g.finances.creditCard?.balance ?? 0), health: p.health.health, happiness: p.happiness, stress: p.health.stress, fitness: p.health.fitness,
    bond: r ? r.bond : null, romance: r ? r.romance : null, job: p.job ? `${p.job.title}|${p.job.salary}` : '',
  };
}

export interface Delta { label: string; value: string; good: boolean; }
export function diff(g: GameState, a: Snapshot, b: Snapshot, npcName?: string): Delta[] {
  const out: Delta[] = [];
  const dm = b.money - a.money;
  if (Math.abs(dm) >= 1) out.push({ label: 'Money', value: `${dm > 0 ? '+' : '−'}${fmtMoney(g, Math.abs(dm))}`, good: dm > 0 });
  const num = (label: string, x: number, y: number, invert = false) => {
    const d = y - x;
    if (Math.abs(d) >= 0.5) out.push({ label, value: `${d > 0 ? '+' : ''}${Math.round(d)}`, good: invert ? d < 0 : d > 0 });
  };
  num('Health', a.health, b.health);
  num('Happiness', a.happiness, b.happiness);
  num('Stress', a.stress, b.stress, true);
  num('Fitness', a.fitness, b.fitness);
  if (a.bond !== null && b.bond !== null) num(`Bond${npcName ? ` with ${npcName}` : ''}`, a.bond, b.bond);
  if (a.romance !== null && b.romance !== null) num('Romance', a.romance, b.romance);
  if (a.job !== b.job) out.push({ label: 'Career', value: b.job ? b.job.split('|')[0] : 'Unemployed', good: !!b.job });
  return out;
}

export interface Resolution { title: string; text: string; deltas: Delta[]; }

export function resolveEvent(g: GameState, uid: string, choiceId: string, input?: string): Resolution | null {
  const idx = g.pendingEvents.findIndex((e) => e.uid === uid);
  if (idx < 0) return null;
  const inst = g.pendingEvents[idx];
  const def = REGISTRY.get(inst.defId);
  g.pendingEvents.splice(idx, 1);
  if (!def || choiceId === '__dismiss') return { title: inst.title, text: '', deltas: [] };
  const c = makeCtx(g, inst.params);
  const choice = choicesOf(def, c).find((x) => x.id === choiceId);
  if (!choice) return { title: inst.title, text: '', deltas: [] };
  const reason = choice.available?.(c);
  if (reason) {
    g.pendingEvents.splice(idx, 0, inst);
    return { title: inst.title, text: reason, deltas: [] };
  }
  const before = snapshot(g, inst.npcId);
  // Happiness changes through moodlets; report their immediate effect.
  const moodBefore = g.moodlets.reduce((s, m) => s + m.value, 0);
  const text = choice.resolve(c, input);
  const p = player(g);
  const moodNow = g.moodlets.reduce((s, m) => s + m.value, 0);
  const after = snapshot(g, inst.npcId);
  after.happiness = before.happiness + (moodNow - moodBefore);
  const npc = inst.npcId ? g.people[inst.npcId] : undefined;
  const deltas = diff(g, before, after, npc?.firstName);
  log(g, `${inst.title}: ${text}`, def.category, 1);
  void p;
  return { title: inst.title, text, deltas };
}

/** Process scheduled events that are due today. */
export function processScheduled(g: GameState) {
  if (!g.scheduled.length) return;
  const due = g.scheduled.filter((s) => s.day <= g.day);
  if (!due.length) return;
  g.scheduled = g.scheduled.filter((s) => s.day > g.day);
  for (const s of due) {
    if (g.dead) return;
    fireEvent(g, s.defId, s.params);
  }
}

/** Roll for a random life event today. */
export function rollRandomEvent(g: GameState) {
  const p = player(g);
  if (g.dead || g.pendingEvents.length) return;
  const base = 0.02 * g.settings.eventFrequency * (g.meta.mode === 'realistic' ? 1.15 : 1);
  if (!chance(g, base)) return;
  const age = ageOf(g, p);
  const c = makeCtx(g, {});
  const pool = allEventDefs().filter((d) => {
    const r = d.random;
    if (!r) return false;
    if (r.minAge !== undefined && age < r.minAge) return false;
    if (r.maxAge !== undefined && age > r.maxAge) return false;
    if (r.once && g.flags[`once_${d.id}`]) return false;
    if ((g.cooldowns[`ev_${d.id}`] ?? 0) > g.day) return false;
    return true;
  });
  const def = weightedPick(g, pool, (d) => { try { return d.random!.weight(c); } catch { return 0; } });
  if (!def) return;
  if (def.random!.once) g.flags[`once_${def.id}`] = true;
  g.cooldowns[`ev_${def.id}`] = g.day + (def.random!.cooldownDays ?? 365);
  fireEvent(g, def.id, {});
}
