// Relationships: family labels, compatibility, attraction, interactions,
// dating, marriage, break-ups and weekly upkeep/decay.
import { fmtMoney } from '../format';
import type { ActionResult, GameState, Person, Relationship, RelType } from '../types';
import { chance, gaussian, pick, rand, randInt } from '../rng';
import { clamp, sigmoid } from '../util';
import {
  ageOf, canAfford, charge, cost, earn, ensureRel, fullName, getRel, livesWithParents, log, moodlet, otherId, partnerOf, player,
  playerRels, practice, pronoun, remember, skill, stat,
} from './core';
import { createAdultNpc, cultureOf, randomName } from './person';
import { spendHours } from './schedule';

// ── Family structure ─────────────────────────────────────────────────────────

const g3 = (p: Person, m: string, f: string, n: string) => (p.gender === 'male' ? m : p.gender === 'female' ? f : n);

export function parentsOf(g: GameState, p: Person): Person[] {
  return [p.fatherId, p.motherId].map((id) => (id ? g.people[id] : undefined)).filter(Boolean) as Person[];
}
export function siblingsOf(g: GameState, p: Person): Person[] {
  const ids = new Set<string>();
  for (const par of parentsOf(g, p)) for (const c of par.childrenIds) if (c !== p.id) ids.add(c);
  return [...ids].map((id) => g.people[id]).filter(Boolean);
}

/** Human-readable relationship of `other` to `self` (e.g. "Mother", "Brother-in-law"). */
export function relationLabel(g: GameState, self: Person, other: Person): string {
  if (self.fatherId === other.id || self.motherId === other.id) return g3(other, 'Father', 'Mother', 'Parent');
  if (self.childrenIds.includes(other.id)) return g3(other, 'Son', 'Daughter', 'Child');
  if (siblingsOf(g, self).some((s) => s.id === other.id)) return g3(other, 'Brother', 'Sister', 'Sibling');
  const parents = parentsOf(g, self);
  if (parents.some((par) => par.fatherId === other.id || par.motherId === other.id)) return g3(other, 'Grandfather', 'Grandmother', 'Grandparent');
  if (self.childrenIds.some((cid) => g.people[cid]?.childrenIds.includes(other.id))) return g3(other, 'Grandson', 'Granddaughter', 'Grandchild');
  if (siblingsOf(g, self).some((s) => s.childrenIds.includes(other.id))) return g3(other, 'Nephew', 'Niece', 'Nibling');
  if (parents.some((par) => siblingsOf(g, par).some((s) => s.id === other.id))) return g3(other, 'Uncle', 'Aunt', 'Pibling');
  const r = getRel(g, self.id, other.id);
  if (self.partnerId === other.id && self.married) return g3(other, 'Husband', 'Wife', 'Spouse');
  if (r?.type === 'engaged') return g3(other, 'Fiancé', 'Fiancée', 'Fiancé(e)');
  if (r?.type === 'partner' || r?.type === 'dating') return r.type === 'dating' ? 'Dating' : g3(other, 'Boyfriend', 'Girlfriend', 'Partner');
  const spouse = self.partnerId ? g.people[self.partnerId] : undefined;
  if (spouse && self.married) {
    if (spouse.fatherId === other.id || spouse.motherId === other.id) return g3(other, 'Father-in-law', 'Mother-in-law', 'Parent-in-law');
    if (siblingsOf(g, spouse).some((s) => s.id === other.id)) return g3(other, 'Brother-in-law', 'Sister-in-law', 'Sibling-in-law');
  }
  if (self.childrenIds.some((cid) => g.people[cid]?.partnerId === other.id)) return g3(other, 'Son-in-law', 'Daughter-in-law', 'Child-in-law');
  if (r?.type === 'exSpouse') return g3(other, 'Ex-husband', 'Ex-wife', 'Ex-spouse');
  if (r?.type === 'ex') return 'Ex-partner';
  if (r?.type === 'bestFriend') return 'Best friend';
  if (r?.type === 'friend') return 'Friend';
  if (r?.type === 'enemy') return 'Enemy';
  if (other.tags.includes('manager') && player(g).job?.managerId === other.id) return 'Manager';
  if (other.tags.includes('colleague')) return 'Colleague';
  if (other.tags.includes('classmate')) return 'Classmate';
  if (other.tags.includes('neighbor')) return 'Neighbour';
  return 'Acquaintance';
}

export function isFamily(g: GameState, self: Person, other: Person): boolean {
  const l = relationLabel(g, self, other);
  return ['Father', 'Mother', 'Parent', 'Son', 'Daughter', 'Child', 'Brother', 'Sister', 'Sibling', 'Grandfather', 'Grandmother', 'Grandparent', 'Grandson', 'Granddaughter', 'Grandchild', 'Nephew', 'Niece', 'Nibling', 'Uncle', 'Aunt', 'Pibling'].includes(l);
}
export function isInLaw(label: string) { return label.includes('-in-law'); }

export function relCategory(g: GameState, self: Person, other: Person): 'family' | 'romance' | 'friends' | 'work' | 'school' | 'other' {
  const label = relationLabel(g, self, other);
  if (isFamily(g, self, other) || isInLaw(label) || ['Husband', 'Wife', 'Spouse'].includes(label)) return label.match(/Husband|Wife|Spouse/) ? 'romance' : 'family';
  const r = getRel(g, self.id, other.id);
  if (r && ['dating', 'partner', 'engaged', 'spouse', 'ex', 'exSpouse'].includes(r.type)) return 'romance';
  if (r && ['friend', 'bestFriend'].includes(r.type)) return 'friends';
  if (other.tags.includes('colleague')) return 'work';
  if (other.tags.includes('classmate')) return 'school';
  return 'other';
}

// ── Compatibility & attraction ───────────────────────────────────────────────

export function compatibility(a: Person, b: Person): number {
  const keys = ['openness', 'conscientiousness', 'extraversion', 'agreeableness'] as const;
  const dist = keys.reduce((s, k) => s + Math.abs(a.personality[k] - b.personality[k]), 0) / (keys.length * 100);
  const shared = a.interests.filter((i) => b.interests.includes(i)).length;
  const neuro = (a.personality.neuroticism + b.personality.neuroticism) / 200;
  const agree = (a.personality.agreeableness + b.personality.agreeableness) / 200;
  return clamp(0.55 - dist * 0.7 + shared * 0.12 + agree * 0.25 - neuro * 0.2, 0, 1);
}

export function orientationMatch(a: Person, b: Person): boolean {
  const likes = (x: Person, y: Person) => {
    if (x.orientation === 'bi') return true;
    if (x.gender === 'nonbinary' || y.gender === 'nonbinary') return x.orientation !== 'straight' || chance({ rng: hashSeed(x.id + y.id) } as any, 0.5);
    return x.orientation === 'straight' ? x.gender !== y.gender : x.gender === y.gender;
  };
  return likes(a, b) && likes(b, a);
}
function hashSeed(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

/** How attracted `npc` is to `target` (0-100). */
export function attraction(g: GameState, npc: Person, target: Person): number {
  if (!orientationMatch(npc, target)) return 0;
  const a1 = ageOf(g, npc);
  const a2 = ageOf(g, target);
  if (a1 < 16 || a2 < 16 || (a1 < 18) !== (a2 < 18)) return 0;
  const gap = Math.abs(a1 - a2);
  const gapPenalty = gap <= 4 ? 0 : (gap - 4) * (Math.min(a1, a2) < 25 ? 4 : 2);
  const compat = compatibility(npc, target);
  const status = npc.goals.includes('wealth') ? Math.min(12, ((target.job?.salary ?? 0) / 100000) * 8) : 0;
  const fit = target.health.fitness * 0.08;
  const confidence = (100 - target.personality.neuroticism) * 0.08;
  const charm = skill(target, 'charisma') * 0.18 + (target.traits.includes('charming') ? 6 : 0) - (target.traits.includes('shy') ? 5 : 0);
  return clamp(target.attributes.looks * 0.38 + charm + compat * 28 + status + fit + confidence - gapPenalty - 12 + gaussian({ rng: hashSeed(npc.id + target.id) } as any, 0, 6));
}

// ── Meeting people ───────────────────────────────────────────────────────────

/** Generate a new NPC the player meets, optionally a potential romantic match. */
export function meetPerson(g: GameState, metAt: string, opts: { romantic?: boolean; minAge?: number; maxAge?: number; cityId?: string; tags?: string[] } = {}): Person {
  const p = player(g);
  const age = ageOf(g, p);
  const lo = opts.minAge ?? Math.max(age < 18 ? age - 1 : 18, age - 6);
  const hi = opts.maxAge ?? (age < 18 ? age + 1 : age + 6);
  let gender: Person['gender'] | undefined;
  let orientation: Person['orientation'] | undefined;
  if (opts.romantic) {
    if (p.orientation === 'straight') gender = p.gender === 'male' ? 'female' : p.gender === 'female' ? 'male' : pick(g, ['male', 'female'] as const);
    else if (p.orientation === 'gay') gender = p.gender === 'nonbinary' ? pick(g, ['male', 'female'] as const) : p.gender;
    else gender = pick(g, ['male', 'female', 'male', 'female', 'nonbinary'] as const);
    orientation = gender === p.gender ? (chance(g, 0.6) ? 'gay' : 'bi') : p.gender === 'nonbinary' ? 'bi' : chance(g, 0.85) ? 'straight' : 'bi';
  }
  const npc = createAdultNpc(g, opts.cityId ?? p.cityId, Math.max(0, lo), Math.max(lo, hi), { gender, orientation, tags: opts.tags ?? [] });
  if (opts.romantic && npc.married) { npc.married = false; npc.offscreenPartner = null; }
  ensureRel(g, p.id, npc.id, { bond: randInt(g, 3, 15), metAt, romance: 0 });
  stat(g, 'peopleMet');
  return npc;
}

// ── Interactions ─────────────────────────────────────────────────────────────

export interface InteractionDef { id: string; label: string; group: 'social' | 'romance' | 'family' | 'money' | 'conflict'; hours: number; hint: string; }

export const INTERACTIONS: InteractionDef[] = [
  { id: 'chat', label: 'Chat', group: 'social', hours: 0.5, hint: 'Small talk. A small boost.' },
  { id: 'call', label: 'Call / video chat', group: 'social', hours: 0.5, hint: 'Keep in touch across distance.' },
  { id: 'hangout', label: 'Spend time together', group: 'social', hours: 3, hint: 'Quality time strengthens bonds.' },
  { id: 'deep_talk', label: 'Have a deep conversation', group: 'social', hours: 1.5, hint: 'Needs some trust. Big payoff — or awkward.' },
  { id: 'compliment', label: 'Compliment', group: 'social', hours: 0.2, hint: 'Make their day.' },
  { id: 'gift', label: 'Give a gift', group: 'social', hours: 1, hint: 'Costs money; people love being remembered.' },
  { id: 'dinner', label: 'Treat to dinner', group: 'social', hours: 2.5, hint: 'You pay. A memorable evening.' },
  { id: 'advice', label: 'Ask for advice', group: 'social', hours: 0.5, hint: 'People like being asked.' },
  { id: 'befriend', label: 'Suggest being friends', group: 'social', hours: 0.5, hint: 'Turn an acquaintance into a friend.' },
  { id: 'best_friend', label: 'Ask to be best friends', group: 'social', hours: 0.5, hint: 'For your closest friend.' },
  { id: 'play', label: 'Play together', group: 'family', hours: 2, hint: 'Bond with a child.' },
  { id: 'read_story', label: 'Read a bedtime story', group: 'family', hours: 0.5, hint: 'Boosts a young child’s development.' },
  { id: 'help_homework', label: 'Help with homework', group: 'family', hours: 1, hint: 'Improves their grades.' },
  { id: 'praise', label: 'Praise them', group: 'family', hours: 0.2, hint: 'Encouragement builds confidence.' },
  { id: 'discipline', label: 'Discipline', group: 'family', hours: 0.5, hint: 'Sets boundaries; they may resent it.' },
  { id: 'visit', label: 'Visit', group: 'family', hours: 4, hint: 'Travel to see family.' },
  { id: 'flirt', label: 'Flirt', group: 'romance', hours: 0.3, hint: 'Test the waters.' },
  { id: 'ask_out', label: 'Ask on a date', group: 'romance', hours: 0.3, hint: 'Could be the start of something.' },
  { id: 'date', label: 'Go on a date', group: 'romance', hours: 3, hint: 'Keep the spark alive.' },
  { id: 'make_official', label: 'Make it official', group: 'romance', hours: 0.5, hint: 'Become an exclusive couple.' },
  { id: 'move_in', label: 'Ask to move in together', group: 'romance', hours: 1, hint: 'Share a home (and the bills).' },
  { id: 'propose', label: 'Propose', group: 'romance', hours: 2, hint: 'Buy a ring and pop the question.' },
  { id: 'plan_wedding', label: 'Plan the wedding', group: 'romance', hours: 2, hint: 'Choose a wedding and get married.' },
  { id: 'try_baby', label: 'Try for a baby', group: 'romance', hours: 0.5, hint: 'Start a family.' },
  { id: 'stop_baby', label: 'Stop trying for a baby', group: 'romance', hours: 0.2, hint: '' },
  { id: 'break_up', label: 'Break up', group: 'conflict', hours: 1, hint: 'End the relationship.' },
  { id: 'divorce', label: 'File for divorce', group: 'conflict', hours: 2, hint: 'Lawyers, splitting assets, custody.' },
  { id: 'borrow', label: 'Ask to borrow money', group: 'money', hours: 0.5, hint: 'Depends on their means and your bond.' },
  { id: 'repay', label: 'Repay what you owe', group: 'money', hours: 0.2, hint: '' },
  { id: 'give_money', label: 'Give money', group: 'money', hours: 0.2, hint: 'Help them out.' },
  { id: 'apologize', label: 'Apologise', group: 'conflict', hours: 0.5, hint: 'Mend a damaged relationship.' },
  { id: 'reconcile', label: 'Try to reconcile', group: 'conflict', hours: 1.5, hint: 'Bury the hatchet.' },
  { id: 'argue', label: 'Argue', group: 'conflict', hours: 0.5, hint: 'Air a grievance. Damages the relationship.' },
  { id: 'insult', label: 'Insult', group: 'conflict', hours: 0.2, hint: 'Cruel. They will remember.' },
  { id: 'cut_off', label: 'Cut contact', group: 'conflict', hours: 0.2, hint: 'End the relationship entirely.' },
];

const ROMANTIC: RelType[] = ['dating', 'partner', 'engaged', 'spouse'];

export function sameCity(g: GameState, a: Person, b: Person) { return a.cityId === b.cityId; }

/** Returns null if available, or a reason string why not. */
export function interactionBlocked(g: GameState, npc: Person, id: string): string | null {
  const p = player(g);
  const r = getRel(g, p.id, npc.id);
  const myAge = ageOf(g, p);
  const age = ageOf(g, npc);
  const fam = isFamily(g, p, npc);
  const isChild = p.childrenIds.includes(npc.id);
  const romantic = r && ROMANTIC.includes(r.type);
  if (!npc.alive) return `${npc.firstName} has passed away.`;
  if (myAge < 2) return 'You are too young.';
  const local = sameCity(g, p, npc) || r?.livingTogether;
  switch (id) {
    case 'call': return local ? 'You live nearby — meet in person.' : myAge < 8 ? 'Too young to use the phone alone.' : null;
    case 'hangout': case 'dinner': case 'visit': if (!local && id !== 'visit') return `${npc.firstName} lives in another city.`; break;
  }
  switch (id) {
    case 'chat': case 'compliment': case 'advice': return !local && !r?.livingTogether ? 'You can only call — they live elsewhere.' : null;
    case 'hangout': return age < 3 ? 'Too young.' : null;
    case 'deep_talk': return (r?.bond ?? 0) < 25 ? 'You are not close enough yet.' : age < 10 || myAge < 10 ? 'Too young for that.' : null;
    case 'gift': return myAge < 6 ? 'Too young.' : null;
    case 'dinner': return myAge < 16 ? 'You are too young to take someone out.' : null;
    case 'befriend': return fam || romantic ? 'Not applicable.' : r?.type !== 'acquaintance' ? 'You are already more than acquaintances.' : (r?.bond ?? 0) < 25 ? 'Get to know them better first (bond 25+).' : null;
    case 'best_friend': return r?.type !== 'friend' ? 'Only for friends.' : (r?.bond ?? 0) < 70 ? 'You need a very close friendship (bond 70+).' : playerRels(g).some((x) => x.type === 'bestFriend') ? 'You already have a best friend.' : null;
    case 'play': return !isChild || age > 12 ? 'Only with your young children.' : null;
    case 'read_story': return !isChild || age > 8 ? 'Only with your young children.' : null;
    case 'help_homework': return !isChild || age < 6 || age > 18 || !npc.education.current ? 'Only for your school-age children.' : null;
    case 'praise': case 'discipline': return !isChild || age > 17 ? 'Only with your minor children.' : null;
    case 'visit': return !fam ? 'Visits are for family.' : local ? 'They live nearby — just spend time together.' : null;
    case 'flirt': case 'ask_out':
      if (fam) return 'Not with family!';
      if (myAge < 14 || age < 14) return 'Too young for romance.';
      if ((myAge < 18) !== (age < 18)) return 'Not appropriate.';
      if (romantic) return id === 'ask_out' ? 'You are already together.' : null;
      if (id === 'ask_out' && p.partnerId && p.partnerId !== npc.id) return 'You are already in a relationship.';
      return null;
    case 'date': return !romantic ? 'You are not dating.' : myAge < 14 ? 'Too young.' : null;
    case 'make_official': return r?.type !== 'dating' ? 'Only while dating.' : (r?.romance ?? 0) < 45 ? 'It is too early (romance 45+).' : null;
    case 'move_in': return !r || !['partner', 'engaged', 'spouse'].includes(r.type) ? 'You need to be in a committed relationship.' : r.livingTogether ? 'You already live together.' : myAge < 18 || age < 18 ? 'You both must be adults.' : livesWithParents(g) ? 'Get your own place first (Properties).' : (r.romance ?? 0) < 50 ? 'They are not ready (romance 50+).' : null;
    case 'propose': return !r || !['partner'].includes(r.type) ? (r?.type === 'engaged' ? 'You are already engaged.' : 'You need to be in a committed relationship.') : myAge < 18 || age < 18 ? 'You must both be adults.' : null;
    case 'plan_wedding': return r?.type !== 'engaged' ? 'You need to be engaged.' : null;
    case 'try_baby': return !r || !['partner', 'engaged', 'spouse'].includes(r.type) || !r.livingTogether ? 'You need to live with a committed partner.' : g.flags.tryingForBaby ? 'You are already trying.' : null;
    case 'stop_baby': return !g.flags.tryingForBaby || !romantic ? 'Not trying.' : null;
    case 'break_up': return !r || !['dating', 'partner', 'engaged'].includes(r.type) ? 'Not in a relationship with them.' : null;
    case 'divorce': return r?.type !== 'spouse' ? 'You are not married to them.' : null;
    case 'borrow': return myAge < 16 ? 'Too young.' : age < 18 ? 'They are a child.' : null;
    case 'repay': return !(g.flags[`owe_${npc.id}`] > 0) ? 'You don’t owe them anything.' : null;
    case 'give_money': return myAge < 12 ? 'Too young.' : null;
    case 'apologize': return (r?.bond ?? 0) > 40 && !(r?.memories.some((m) => m.impact < -5 && g.day - m.day < 60)) ? 'There is nothing to apologise for.' : null;
    case 'reconcile': return !r || (r.bond > 0 && r.type !== 'ex' && r.type !== 'exSpouse' && r.type !== 'enemy') ? 'There is nothing to reconcile.' : null;
    case 'cut_off': return romantic ? 'Break up first.' : null;
  }
  return null;
}

function fatigue(r: Relationship) { return 1 / (1 + r.interactionsThisWeek * 0.4); }

function amountFor(g: GameState, base: number) { return cost(g, base); }

export function interact(g: GameState, npcId: string, id: string): ActionResult {
  const p = player(g);
  const npc = g.people[npcId];
  if (!npc) return { ok: false, message: 'They are no longer around.' };
  const blocked = interactionBlocked(g, npc, id);
  if (blocked) return { ok: false, message: blocked };
  const def = INTERACTIONS.find((d) => d.id === id)!;
  if (def.hours > 0 && !spendHours(g, def.hours)) return { ok: false, message: 'You don’t have enough free time left this week.' };
  const r = ensureRel(g, p.id, npc.id);
  const f = fatigue(r);
  const compat = compatibility(p, npc);
  const charm = skill(p, 'charisma') / 100 + (p.traits.includes('charming') ? 0.15 : 0) - (p.traits.includes('shy') ? 0.1 : 0);
  const warm = npc.personality.agreeableness / 100;
  const n = npc.firstName;
  const they = pronoun(npc);
  r.interactionsThisWeek += 1;
  r.lastInteractionDay = g.day;
  const empath = p.traits.includes('empathetic') ? 1.25 : 1;
  const bump = (lo: number, hi: number) => Math.round((lo + rand(g) * (hi - lo)) * f * empath * (0.7 + compat * 0.6));
  const res = (ok: boolean, message: string, tone: ActionResult['tone'] = ok ? 'good' : 'bad'): ActionResult => ({ ok, message, tone });
  practice(p, 'charisma', 0.08);

  switch (id) {
    case 'chat': case 'call': {
      if (chance(g, 0.08 + (1 - warm) * 0.1)) { remember(g, r, 'An awkward conversation', -2); return res(true, `The conversation with ${n} was a bit awkward.`, 'neutral'); }
      const b = bump(2, 6); r.bond = clamp(r.bond + b, -100, 100);
      return res(true, `You had a nice ${id === 'call' ? 'call' : 'chat'} with ${n}. (+${b})`);
    }
    case 'hangout': {
      const c = amountFor(g, 20); charge(g, c, `Hanging out with ${n}`, 'social');
      const b = bump(4, 10); remember(g, r, 'Spent quality time together', b);
      moodlet(g, 'social', 'Quality time with others', 4, 5);
      return res(true, `You and ${n} spent the afternoon together. (+${b})`);
    }
    case 'deep_talk': {
      if (chance(g, 0.2 + (1 - compat) * 0.2)) { remember(g, r, 'A deep talk that went wrong', -4); return res(false, `You opened up, but ${n} didn’t seem to get it. It was uncomfortable.`); }
      const b = bump(6, 13); remember(g, r, 'Shared something personal', b);
      if (ROMANTIC.includes(r.type)) r.romance = clamp(r.romance + b * 0.5);
      return res(true, `You and ${n} talked for hours about life. You feel much closer. (+${b})`);
    }
    case 'compliment': {
      const b = bump(1, 5); r.bond = clamp(r.bond + b, -100, 100);
      if (ROMANTIC.includes(r.type)) r.romance = clamp(r.romance + 2 * f);
      return res(true, `${n} smiled. (+${b})`);
    }
    case 'gift': {
      const c = amountFor(g, 50); if (!canAfford(g, c)) return res(false, 'You cannot afford a gift right now.');
      charge(g, c, `Gift for ${n}`, 'social');
      const b = bump(5, 12); remember(g, r, 'You gave a thoughtful gift', b);
      if (ROMANTIC.includes(r.type)) r.romance = clamp(r.romance + 4);
      return res(true, `${n} loved the gift. (+${b})`);
    }
    case 'dinner': {
      const c = amountFor(g, 75); if (!canAfford(g, c)) return res(false, 'You cannot afford dinner out.');
      charge(g, c, `Dinner with ${n}`, 'social');
      const b = bump(6, 12); remember(g, r, 'A lovely dinner together', b);
      moodlet(g, 'dinner', 'Nice dinner out', 4, 4);
      return res(true, `You and ${n} enjoyed a great dinner. (+${b})`);
    }
    case 'advice': {
      const b = bump(1, 4); r.bond = clamp(r.bond + b, -100, 100);
      p.health.stress = clamp(p.health.stress - 3);
      return res(true, `${n} gave you some thoughtful advice. You feel calmer.`);
    }
    case 'befriend': {
      if (chance(g, clamp(0.35 + r.bond / 100 + charm * 0.3 + warm * 0.2, 0, 0.95))) { r.type = 'friend'; remember(g, r, 'Became friends', 5); stat(g, 'friendsMade'); return res(true, `You and ${n} are now friends!`); }
      return res(false, `${n} was friendly but noncommittal.`, 'neutral');
    }
    case 'best_friend': {
      if (chance(g, clamp(0.4 + (r.bond - 70) / 60 + compat * 0.3, 0.1, 0.95))) { r.type = 'bestFriend'; remember(g, r, 'Became best friends', 8); return res(true, `${n} is now your best friend!`); }
      return res(false, `${n} values your friendship but ${they} didn’t want to label it.`, 'neutral');
    }
    case 'play': case 'read_story': {
      const b = bump(4, 9); remember(g, r, id === 'play' ? 'Played together' : 'Bedtime stories', b);
      npc.happiness = clamp(npc.happiness + 3);
      if (id === 'read_story') { practice(npc, 'academic', 0.6); practice(npc, 'writing', 0.4); npc.attributes.intelligence = clamp(npc.attributes.intelligence + 0.05); }
      moodlet(g, 'parent_time', 'Precious time with my child', 5, 5);
      return res(true, id === 'play' ? `${n} giggled the whole time. (+${b})` : `${n} fell asleep halfway through the story. (+${b})`);
    }
    case 'help_homework': {
      const e = npc.education.current!;
      e.performance = clamp(e.performance + 2 + skill(p, 'academic') / 40);
      const b = bump(2, 6); r.bond = clamp(r.bond + b, -100, 100);
      return res(true, `You helped ${n} with ${pronoun(npc, 'poss')} homework. ${they[0].toUpperCase() + they.slice(1)} understood it better.`);
    }
    case 'praise': {
      const b = bump(2, 6); r.bond = clamp(r.bond + b, -100, 100); npc.happiness = clamp(npc.happiness + 3);
      return res(true, `${n} beamed with pride.`);
    }
    case 'discipline': {
      if (npc.education.current) npc.education.current.performance = clamp(npc.education.current.performance + 1.5);
      const age = ageOf(g, npc);
      const resent = age >= 12 ? 8 : 3;
      remember(g, r, 'You were strict with them', -resent * (g.parenting.style === 'strict' ? 1.3 : 1));
      return res(true, `You set firm boundaries with ${n}. ${age >= 12 ? `${they[0].toUpperCase() + they.slice(1)} stormed off to ${pronoun(npc, 'poss')} room.` : 'There were tears, but the lesson landed.'}`, 'neutral');
    }
    case 'visit': {
      const c = amountFor(g, 150); if (!canAfford(g, c)) return res(false, 'You cannot afford the trip.');
      charge(g, c, `Travel to visit ${n}`, 'travel');
      const b = bump(8, 15); remember(g, r, 'You came to visit', b);
      return res(true, `${n} was overjoyed to see you. (+${b})`);
    }
    case 'flirt': {
      const att = attraction(g, npc, p);
      if (npc.partnerId && npc.partnerId !== p.id && chance(g, 0.7)) { remember(g, r, 'Flirted despite my relationship', -3); return res(false, `${n} reminded you ${they} ${they === 'they' ? 'are' : 'is'} in a relationship.`); }
      if (chance(g, sigmoid((att - 45) / 10) * f)) { r.romance = clamp(r.romance + 4 + rand(g) * 6); r.bond = clamp(r.bond + 2, -100, 100); return res(true, `${n} flirted back. 😊`); }
      remember(g, r, 'Unwanted flirting', -3);
      return res(false, `${n} didn’t seem interested.`);
    }
    case 'ask_out': {
      const att = attraction(g, npc, p);
      const pAcc = sigmoid((att + r.romance * 0.6 + r.bond * 0.3 - 60) / 9) * (npc.partnerId ? 0.15 : 1) * (npc.married ? 0.05 : 1);
      stat(g, 'askedOut');
      if (chance(g, pAcc)) {
        r.type = 'dating'; r.romance = clamp(r.romance + 15); p.partnerId = npc.id; npc.partnerId = p.id;
        remember(g, r, 'Started dating', 8);
        moodlet(g, 'new_romance', 'New romance!', 12, 30);
        log(g, `You started dating ${fullName(npc)}.`, 'love', 2);
        stat(g, 'relationships');
        return res(true, `${n} said yes! You’re dating. ❤️`);
      }
      remember(g, r, 'Turned down your date request', -2);
      moodlet(g, 'rejected', 'Rejected', -6, 10);
      return res(false, `${n} politely said no.`);
    }
    case 'date': {
      const c = amountFor(g, 60); if (!canAfford(g, c)) return res(false, 'You cannot afford a date right now.');
      charge(g, c, `Date with ${n}`, 'social');
      if (chance(g, 0.1)) { r.romance = clamp(r.romance - 3); return res(true, 'The date was a bit flat. Maybe next time.', 'neutral'); }
      const b = bump(4, 10); r.romance = clamp(r.romance + b); remember(g, r, 'A wonderful date', Math.round(b / 2));
      moodlet(g, 'date', 'Great date', 6, 6);
      g.flags.lastDate = g.day;
      return res(true, `You had a wonderful date with ${n}. (romance +${b})`);
    }
    case 'make_official': {
      if (chance(g, sigmoid((r.romance - 45) / 8))) { r.type = 'partner'; remember(g, r, 'Made it official', 8); log(g, `You and ${n} are officially a couple.`, 'love', 2); return res(true, `It’s official — you and ${n} are a couple!`); }
      r.romance = clamp(r.romance - 5);
      return res(false, `${n} wants to take things slower.`, 'neutral');
    }
    case 'move_in': {
      if (chance(g, sigmoid((r.romance - 50) / 8) * 0.95)) {
        r.livingTogether = true; npc.cityId = p.cityId; npc.householdWithPlayer = true;
        remember(g, r, 'Moved in together', 8); log(g, `${n} moved in with you.`, 'love', 3); moodlet(g, 'moved_in', 'Moved in with my partner', 10, 45);
        return res(true, `${n} said yes! You’re moving in together.`);
      }
      return res(false, `${n} isn’t ready to live together yet.`, 'neutral');
    }
    case 'propose': {
      const ring = cost(g, { frugal: 1200, moderate: 2800, comfortable: 6000, lavish: 15000 }[g.habits.spending]);
      if (!canAfford(g, ring, true)) return res(false, `You need about ${fmtMoney(g, ring)} for a ring.`);
      charge(g, ring, 'Engagement ring', 'family');
      const months = (g.day - r.startedDay) / 30;
      const pAcc = sigmoid((r.romance - 55) / 8 + (months - 12) / 12 + (npc.goals.includes('family') ? 0.5 : 0));
      if (chance(g, pAcc)) {
        r.type = 'engaged'; remember(g, r, 'Got engaged', 12); moodlet(g, 'engaged', 'Engaged!', 18, 60);
        log(g, `💍 You proposed to ${fullName(npc)} — and ${they} said yes!`, 'love', 3); stat(g, 'engagements');
        return res(true, `${n} said YES! You’re engaged. 💍 Plan the wedding when you’re ready.`);
      }
      r.romance = clamp(r.romance - 12); remember(g, r, 'An unexpected proposal', -6); moodlet(g, 'proposal_no', 'Proposal rejected', -18, 60);
      if (chance(g, 0.3)) { endRomance(g, npc, 'They felt pressured and broke up with you after the proposal.'); return res(false, `${n} said no… and ended the relationship.`); }
      return res(false, `${n} said ${they} ${they === 'they' ? 'aren’t' : 'isn’t'} ready. The ring goes back in the drawer.`);
    }
    case 'plan_wedding': {
      g.scheduled.push({ day: g.day, defId: 'wedding', params: { npcId: npc.id } });
      return res(true, 'Time to decide what kind of wedding you want…', 'neutral');
    }
    case 'try_baby': {
      g.flags.tryingForBaby = true;
      remember(g, r, 'Decided to start a family', 6);
      return res(true, `You and ${n} decided to try for a baby.`);
    }
    case 'stop_baby': { g.flags.tryingForBaby = false; return res(true, 'You stopped trying for a baby.', 'neutral'); }
    case 'break_up': { endRomance(g, npc, 'You ended the relationship.'); moodlet(g, 'breakup', 'Break-up', -15, 60); return res(true, `You broke up with ${n}.`, 'neutral'); }
    case 'divorce': { g.scheduled.push({ day: g.day, defId: 'divorce', params: { npcId: npc.id, initiator: 'player' } }); return res(true, 'You contacted a divorce lawyer…', 'neutral'); }
    case 'borrow': {
      const max = Math.max(0, npc.wealth * clamp((r.bond + 20) / 200, 0, 0.3));
      const want = amountFor(g, 2000);
      const amount = Math.round(Math.min(want, max));
      if (amount < cost(g, 50) || !chance(g, clamp((r.bond + 10) / 100 + warm * 0.3, 0, 0.9))) { remember(g, r, 'Asked to borrow money', -3); return res(false, `${n} couldn’t (or wouldn’t) lend you money.`); }
      npc.wealth -= amount; earn(g, amount, `Loan from ${n}`, 'family');
      g.flags[`owe_${npc.id}`] = (g.flags[`owe_${npc.id}`] ?? 0) + amount;
      remember(g, r, 'Lent you money', -1);
      return res(true, `${n} lent you ${fmtMoney(g, amount)}. Don’t forget to pay it back.`);
    }
    case 'repay': {
      const owed = g.flags[`owe_${npc.id}`] as number;
      const pay = Math.min(owed, Math.max(0, g.finances.checking + g.finances.savings));
      if (pay <= 0) return res(false, 'You have no cash to repay.');
      charge(g, pay, `Repaid ${n}`, 'family'); npc.wealth += pay;
      g.flags[`owe_${npc.id}`] = owed - pay;
      remember(g, r, 'Paid back what you owed', pay >= owed ? 6 : 2);
      return res(true, pay >= owed ? `You repaid ${n} in full.` : `You repaid ${fmtMoney(g, pay)} of ${fmtMoney(g, owed)}.`);
    }
    case 'give_money': {
      const amount = amountFor(g, ageOf(g, npc) < 18 ? 50 : 500);
      if (!canAfford(g, amount)) return res(false, 'You cannot afford that.');
      charge(g, amount, `Gift of money to ${n}`, 'family'); npc.wealth += amount;
      const b = bump(4, 9); remember(g, r, 'You gave them money when they needed it', b);
      return res(true, `You gave ${n} ${fmtMoney(g, amount)}. (+${b})`);
    }
    case 'apologize': {
      if (chance(g, clamp(0.4 + warm * 0.4 + charm * 0.2, 0.1, 0.95))) { const b = bump(6, 14); remember(g, r, 'Apologised sincerely', b); return res(true, `${n} accepted your apology. (+${b})`); }
      return res(false, `${n} isn’t ready to forgive you.`);
    }
    case 'reconcile': {
      if (chance(g, clamp(0.25 + warm * 0.35 + (r.bond + 50) / 200, 0.05, 0.85))) {
        r.bond = Math.max(r.bond, 15) + 5; if (r.type === 'enemy') r.type = 'acquaintance';
        remember(g, r, 'Reconciled', 10);
        return res(true, `You and ${n} talked it out and made peace.`);
      }
      remember(g, r, 'A failed attempt to reconcile', -3);
      return res(false, `${n} wasn’t interested in making up.`);
    }
    case 'argue': {
      const hot = p.traits.includes('hot_headed') ? 1.4 : 1;
      const b = Math.round((8 + rand(g) * 8) * hot);
      remember(g, r, 'A heated argument', -b);
      if (ROMANTIC.includes(r.type)) r.romance = clamp(r.romance - b * 0.6);
      if (r.bond < -50 && !ROMANTIC.includes(r.type)) r.type = 'enemy';
      p.health.stress = clamp(p.health.stress + 4);
      return res(true, `You and ${n} had a heated argument. (−${b})`, 'bad');
    }
    case 'insult': {
      const b = Math.round(15 + rand(g) * 12);
      remember(g, r, 'You insulted them', -b);
      if (ROMANTIC.includes(r.type)) r.romance = clamp(r.romance - b);
      if (r.bond < -40 && !ROMANTIC.includes(r.type)) r.type = 'enemy';
      return res(true, `${n} looked deeply hurt. (−${b})`, 'bad');
    }
    case 'cut_off': {
      r.type = isFamily(g, p, npc) ? r.type : 'enemy'; r.bond = Math.min(r.bond, -60);
      remember(g, r, 'You cut them out of your life', -20);
      return res(true, `You cut contact with ${n}.`, 'neutral');
    }
  }
  return res(false, 'Nothing happened.');
}

/** End a dating/partner/engaged relationship (not marriage). */
export function endRomance(g: GameState, npc: Person, reason: string) {
  const p = player(g);
  const r = ensureRel(g, p.id, npc.id);
  const wasLiving = r.livingTogether;
  r.type = 'ex';
  r.romance = 0;
  r.livingTogether = false;
  remember(g, r, 'Broke up', -15);
  if (p.partnerId === npc.id) p.partnerId = null;
  if (npc.partnerId === p.id) npc.partnerId = null;
  p.exIds.push(npc.id);
  npc.householdWithPlayer = false;
  g.flags.tryingForBaby = false;
  stat(g, 'breakups');
  log(g, `${reason} You and ${fullName(npc)} are no longer together${wasLiving ? ` and ${npc.firstName} moved out` : ''}.`, 'love', 3);
}

// ── Weekly upkeep ────────────────────────────────────────────────────────────

export function weeklySocial(g: GameState) {
  const p = player(g);
  const pid = p.id;
  const rels = playerRels(g);
  // Social-life habit maintains your closest friendships automatically.
  const friends = rels.filter((r) => ['friend', 'bestFriend', 'acquaintance'].includes(r.type)).sort((a, b) => b.bond - a.bond).slice(0, 5);
  const per = friends.length ? (g.habits.socialHours * 0.45) / friends.length : 0;
  for (const r of rels) {
    const other = g.people[otherId(r, pid)];
    if (!other || !other.alive) continue;
    r.interactionsThisWeek = 0;
    const since = g.day - r.lastInteractionDay;
    const fam = isFamily(g, p, other);
    const together = r.livingTogether || (fam && other.householdWithPlayer) || (fam && (p.fatherId === other.id || p.motherId === other.id) && livesWithParents(g));
    const baseline = fam ? (p.fatherId === other.id || p.motherId === other.id || p.childrenIds.includes(other.id) ? 45 : 30) : ROMANTIC.includes(r.type) ? 40 : 0;
    if (together) {
      r.bond = clamp(r.bond + (baseline + 15 - r.bond) * 0.01 + 0.2, -100, 100);
    } else if (since > 14) {
      r.bond = clamp(r.bond + (baseline - r.bond) * (fam ? 0.006 : 0.012), -100, 100);
    }
    if (friends.includes(r)) r.bond = clamp(r.bond + per * (0.6 + compatibility(p, other) * 0.6), -100, 100);
    if (r.type === 'friend' && r.bond < 8) { r.type = 'acquaintance'; log(g, `You and ${other.firstName} have drifted apart.`, 'social', 1); }
    if (r.type === 'bestFriend' && r.bond < 45) r.type = 'friend';
    // Romance needs tending.
    if (ROMANTIC.includes(r.type)) {
      const compat = compatibility(p, other);
      let target = 35 + compat * 35 + (r.livingTogether ? 5 : 0);
      if (g.day - (g.flags.lastDate ?? 0) > 45 && since > 21) target -= 15;
      if (p.happiness < 35) target -= 8;
      if (g.finances.checking < 0) target -= 8;
      if (p.traits.includes('jealous')) target -= 5;
      r.romance = clamp(r.romance + (target - r.romance) * 0.03);
    }
  }
}

/** Monthly romantic dynamics initiated by partners. */
export function monthlyRomance(g: GameState) {
  const p = player(g);
  const partner = partnerOf(g, p);
  if (!partner || !partner.alive) return;
  const r = getRel(g, p.id, partner.id);
  if (!r) return;
  const pending = (id: string) => g.scheduled.some((s) => s.defId === id) || g.pendingEvents.some((e) => e.defId === id);
  if (r.romance < 22 && chance(g, 0.12) && !pending('partner_leaves')) g.scheduled.push({ day: g.day + randInt(g, 1, 20), defId: 'partner_leaves', params: { npcId: partner.id } });
  if (r.romance < 45 && partner.personality.agreeableness < 40 && chance(g, 0.012) && !pending('cheating')) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'cheating', params: { npcId: partner.id } });
  const months = (g.day - r.startedDay) / 30;
  if (r.type === 'partner' && r.romance > 72 && months > 18 && chance(g, 0.04) && !pending('partner_proposes')) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'partner_proposes', params: { npcId: partner.id } });
  if (r.type === 'dating' && months > 4 && r.romance > 55 && chance(g, 0.08) && !pending('partner_dtr')) g.scheduled.push({ day: g.day + randInt(g, 1, 20), defId: 'partner_dtr', params: { npcId: partner.id } });
  if (['spouse', 'engaged', 'partner'].includes(r.type) && r.livingTogether && !g.flags.tryingForBaby && p.childrenIds.length === 0 && partner.goals.includes('family') && months > 18 && chance(g, 0.03) && !pending('partner_wants_baby')) g.scheduled.push({ day: g.day + randInt(g, 1, 25), defId: 'partner_wants_baby', params: { npcId: partner.id } });
}

export function relSummary(g: GameState, npc: Person) {
  const p = player(g);
  return { label: relationLabel(g, p, npc), rel: getRel(g, p.id, npc.id) };
}

export function randomPartnerName(g: GameState, p: Person) {
  return randomName(g, cultureOf(p.nationality), p.gender === 'male' ? 'female' : 'male');
}
