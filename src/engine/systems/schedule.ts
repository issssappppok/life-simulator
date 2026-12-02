// Weekly time budget. Every hour of the week is accounted for: sleep, work,
// school, commuting, chores, childcare, habits. Activities spend free hours.
import type { GameState } from '../types';
import { getCity } from '../data/world';
import { getCourse } from '../data/education';
import { CLUBS } from '../data/education';
import { ageOf, childrenOf, getRel, livesWithParents, partnerOf, player } from './core';
import { dateOf } from '../time';

export interface TimeLine { label: string; hours: number; }

export function weeklyTime(g: GameState): { lines: TimeLine[]; committed: number; free: number; available: number } {
  const p = player(g);
  const h = g.habits;
  const age = ageOf(g, p);
  const lines: TimeLine[] = [];
  const add = (label: string, hours: number) => { if (hours > 0.1) lines.push({ label, hours: Math.round(hours * 10) / 10 }); };
  add('Sleep', h.sleepHours * 7);
  const e = p.education.current;
  const summer = [7, 8].includes(dateOf(g.day).m);
  if (e && !summer) add(e.kind === 'kindergarten' ? 'Kindergarten' : e.kind === 'university' || e.kind === 'graduate' || e.kind === 'college' ? 'Lectures & seminars' : 'School', e.weeklyHours);
  if (e && !summer) for (const c of e.clubs) add(CLUBS.find((x) => x.id === c)?.name ?? 'Club', CLUBS.find((x) => x.id === c)?.hours ?? 3);
  if (p.job && !p.job.businessId) {
    const mult = { minimal: 0.92, normal: 1, hard: 1.12, overtime: 1.3 }[h.workEffort];
    add('Work', p.job.hoursPerWeek * mult);
  }
  for (const b of Object.values(g.businesses)) if (b.status === 'active' && b.ownerHours > 0) add(`Running ${b.name}`, b.ownerHours);
  const commuting = (p.job && !p.job.remote && !p.job.businessId) || (e && !summer);
  if (commuting && age >= 6) {
    const res = g.residenceId ? g.properties[g.residenceId] : null;
    const city = getCity(p.cityId);
    const hood = city.neighborhoods.find((n) => n.name === res?.neighborhood) ?? city.neighborhoods[0];
    const modeMult = { walk: 1.6, bike: 1.1, transit: 1.25, car: 1 }[h.commute];
    add('Commuting', (hood.commuteMin * modeMult * 2 * 5) / 60);
  }
  for (const ce of p.education.courses) add(getCourse(ce.courseId)?.name ?? 'Course', ce.hoursPerWeek);
  if (age >= 14) add('Chores, errands & self-care', livesWithParents(g) ? 7 : 14);
  else add('Meals, play & self-care', 14);
  // Childcare shared with a cohabiting partner, reduced by daycare / nanny.
  const kids = childrenOf(g, p).filter((c) => c.alive && c.householdWithPlayer);
  let care = 0;
  for (const c of kids) {
    const a = ageOf(g, c);
    care += a < 5 ? 20 : a < 13 ? 10 : a < 18 ? 4 : 0;
  }
  if (care > 0) {
    if (g.flags.childcare === 'daycare' || g.flags.childcare === 'nanny') care *= 0.55;
    if (g.flags.childcare === 'grandparents') care *= 0.7;
    const partner = partnerOf(g, p);
    if (partner && getRel(g, p.id, partner.id)?.livingTogether) care *= g.flags.childcare === 'partnerHome' ? 0.25 : 0.5;
    add('Childcare & parenting', Math.max(care, g.parenting.hoursPerWeek));
  }
  add('Exercise', h.exerciseHours);
  if (age >= 6) add('Extra study', h.studyHours);
  add('Social life', h.socialHours);
  add('Hobby', h.hobbyHours);
  const committed = lines.reduce((s, l) => s + l.hours, 0);
  const free = 168 - committed;
  const available = Math.max(0, free - g.week.usedHours);
  return { lines, committed, free, available };
}

export function spendHours(g: GameState, hours: number): boolean {
  const t = weeklyTime(g);
  if (t.available < hours) return false;
  g.week.usedHours += hours;
  return true;
}
