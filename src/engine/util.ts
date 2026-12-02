import type { GameState } from './types';

export const clamp = (v: number, lo = 0, hi = 100) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
export const round = (v: number, d = 0) => {
  const f = 10 ** d;
  return Math.round(v * f) / f;
};
export const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
export const avg = (arr: number[]) => (arr.length ? sum(arr) / arr.length : 0);

/** Deterministic id generator stored in the game state. */
export function newId(g: GameState, prefix: string): string {
  g.nextId += 1;
  return `${prefix}${g.nextId.toString(36)}`;
}

/** Drift a value toward a target with the given rate per step (0-1). */
export const approach = (value: number, target: number, rate: number) => value + (target - value) * rate;

export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Monthly payment of an amortising loan. */
export function amortizedPayment(principal: number, annualRate: number, months: number): number {
  if (months <= 0) return principal;
  const r = annualRate / 12;
  if (r <= 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

export function pctText(v: number, d = 0) {
  return `${(v * 100).toFixed(d)}%`;
}
