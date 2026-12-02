import type { SkillId } from '../types';
import type { Ctx } from './engine';
import { charge, earn, ensureRel, moodlet, practice, remember } from '../systems/core';
import { clamp } from '../util';

export function bond(c: Ctx, npcId: string | undefined, delta: number, memory?: string) {
  if (!npcId || !c.g.people[npcId]) return;
  const r = ensureRel(c.g, c.p.id, npcId);
  if (memory) remember(c.g, r, memory, delta);
  else r.bond = clamp(r.bond + delta, -100, 100);
  r.lastInteractionDay = c.g.day;
}
export function romance(c: Ctx, npcId: string | undefined, delta: number) {
  if (!npcId) return;
  const r = ensureRel(c.g, c.p.id, npcId);
  r.romance = clamp(r.romance + delta);
}
export const mood = (c: Ctx, id: string, label: string, value: number, days: number) => moodlet(c.g, id, label, value, days);
export const stress = (c: Ctx, d: number) => { c.p.health.stress = clamp(c.p.health.stress + d); };
export const health = (c: Ctx, d: number) => { c.p.health.health = clamp(c.p.health.health + d); };
export const pay = (c: Ctx, usd: number, label: string, cat = 'expense') => charge(c.g, Math.round(usd), label, cat);
export const gain = (c: Ctx, usd: number, label: string, cat = 'income') => earn(c.g, Math.round(usd), label, cat);
export const learn = (c: Ctx, s: SkillId, amt: number) => practice(c.p, s, amt);
export const he = (c: Ctx) => { const g = c.npc?.gender; return g === 'male' ? 'he' : g === 'female' ? 'she' : 'they'; };
export const his = (c: Ctx) => { const g = c.npc?.gender; return g === 'male' ? 'his' : g === 'female' ? 'her' : 'their'; };
export const him = (c: Ctx) => { const g = c.npc?.gender; return g === 'male' ? 'him' : g === 'female' ? 'her' : 'them'; };
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
