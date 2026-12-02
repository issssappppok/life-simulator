// What is an NPC doing right now? Derived from their age, job, schooling,
// personality and the time of day, so the world feels alive between interactions.
import type { GameState, Person } from '../types';
import { hash01 } from '../rng';
import { dateOf } from '../time';
import { ageOf } from './core';
import { isSchoolDay } from './education';

export function currentActivity(g: GameState, n: Person): string {
  if (!n.alive) return 'Passed away';
  const age = ageOf(g, n);
  const h = g.hour;
  const { wd } = dateOf(g.day);
  const weekend = wd === 0 || wd === 6;
  const r = hash01(`${n.id}|${g.day}`);
  const night = n.personality.extraversion > 65 ? 1 : 0;
  if (h < 6.5 || h >= 23 + night) return 'Sleeping';
  if (age < 3) return h >= 12.5 && h < 15 ? 'Napping' : r < 0.5 ? 'Playing with toys' : 'Being looked after';
  if (n.health.conditions.some((c) => c.severity > 75)) return 'Resting at home (unwell)';
  const e = n.education.current;
  if (e && isSchoolDay(g.day) && h >= 8 && h < (e.kind === 'university' ? 14 : 15.5)) return e.kind === 'university' ? `In lectures at ${e.institution}` : `At school (${e.institution})`;
  if (n.job && !weekend && h >= 9 && h < 9 + n.job.hoursPerWeek / 5) return `At work — ${n.job.title}${n.job.employer && n.job.employer !== 'Self-employed' ? `, ${n.job.employer}` : ''}`;
  if (h >= 7 && h < 8.5) return r < 0.5 ? 'Having breakfast' : 'Getting ready for the day';
  if (h >= 18.5 && h < 20) return n.partnerId || n.householdWithPlayer ? 'Having dinner with family' : 'Cooking dinner';
  const leisure = n.interests[Math.floor(r * n.interests.length)] ?? 'reading';
  const map: Record<string, string> = {
    sports: 'Watching the match', music: 'Listening to music', reading: 'Reading a book', gaming: 'Playing video games', travel: 'Planning a trip', cooking: 'Trying a new recipe',
    art: 'Sketching', technology: 'Tinkering with gadgets', nature: 'Walking in the park', fashion: 'Shopping', film: 'Watching a film', fitness: 'At the gym',
    politics: 'Reading the news', science: 'Watching a documentary', cars: 'Washing the car', animals: 'Walking the dog', dancing: 'At a dance class', history: 'Visiting a museum',
  };
  if (age >= 18 && n.personality.extraversion > 60 && h >= 20 && (weekend || wd === 5)) return r < 0.5 ? 'Out with friends' : 'At a bar';
  if (n.retired && h >= 10 && h < 12) return r < 0.5 ? 'Gardening' : 'Having coffee with friends';
  if (age >= 18 && !n.job && !e && !n.retired && h >= 10 && h < 16 && !weekend) return 'Job hunting';
  return map[leisure] ?? 'Relaxing at home';
}
