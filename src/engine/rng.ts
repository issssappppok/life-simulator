// Seeded, serialisable pseudo-random generator (mulberry32).
// The generator state lives inside GameState so that a save file reproduces
// exactly the same future when reloaded.

export interface RngHolder { rng: number; }

export function rand(s: RngHolder): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(s: RngHolder, lo: number, hi: number): number {
  return lo + Math.floor(rand(s) * (hi - lo + 1));
}

export function randRange(s: RngHolder, lo: number, hi: number): number {
  return lo + rand(s) * (hi - lo);
}

export function chance(s: RngHolder, p: number): boolean {
  return rand(s) < p;
}

export function pick<T>(s: RngHolder, arr: readonly T[]): T {
  return arr[Math.floor(rand(s) * arr.length)];
}

export function pickN<T>(s: RngHolder, arr: readonly T[], n: number): T[] {
  const copy = arr.slice();
  shuffle(s, copy);
  return copy.slice(0, Math.min(n, copy.length));
}

export function shuffle<T>(s: RngHolder, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function gaussian(s: RngHolder, mean = 0, sd = 1): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand(s);
  while (v === 0) v = rand(s);
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function weightedPick<T>(s: RngHolder, items: readonly T[], weight: (t: T) => number): T | null {
  let total = 0;
  const ws = items.map((it) => {
    const w = Math.max(0, weight(it));
    total += w;
    return w;
  });
  if (total <= 0) return null;
  let r = rand(s) * total;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

/** Deterministic hash → [0,1) used for stable per-entity variation (e.g. NPC routines). */
export function hash01(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
