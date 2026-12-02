// Achievements — milestones recognised across a life (and a dynasty).
import type { GameState } from '../types';
import { EDU_RANK } from '../data/careers';
import { ageOf, childrenOf, cost, log, player, playerRels } from './core';
import { netWorth } from './finance';
import { getCity } from '../data/world';

export interface AchievementDef { id: string; label: string; description: string; icon: string; test: (g: GameState) => boolean; }

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_job', label: 'Working Life', description: 'Get your first job.', icon: 'briefcase', test: (g) => (g.stats.jobsHeld ?? 0) >= 1 },
  { id: 'graduate_hs', label: 'Diploma', description: 'Graduate from high school.', icon: 'graduation', test: (g) => EDU_RANK[player(g).education.level] >= EDU_RANK.highschool },
  { id: 'degree', label: 'Graduate', description: 'Earn a university degree.', icon: 'graduation', test: (g) => player(g).education.degrees.length > 0 },
  { id: 'doctorate', label: 'Doctor', description: 'Earn a doctorate or professional degree.', icon: 'award', test: (g) => player(g).education.degrees.some((d) => d.level === 'doctorate' || d.level === 'professional') },
  { id: 'moved_out', label: 'Independence', description: 'Move out of your parents’ home.', icon: 'home', test: (g) => (g.stats.movedOut ?? 0) >= 1 },
  { id: 'homeowner', label: 'Homeowner', description: 'Buy your first property.', icon: 'home', test: (g) => (g.stats.propertiesBought ?? 0) >= 1 },
  { id: 'landlord', label: 'Landlord', description: 'Rent a property out to a tenant.', icon: 'key', test: (g) => (g.stats.tenancies ?? 0) >= 1 },
  { id: 'married', label: 'Happily Married', description: 'Get married.', icon: 'heart', test: (g) => (g.stats.weddings ?? 0) >= 1 },
  { id: 'parent', label: 'Parenthood', description: 'Have or adopt a child.', icon: 'baby', test: (g) => childrenOf(g, player(g)).length >= 1 },
  { id: 'big_family', label: 'Big Family', description: 'Have four or more children.', icon: 'users', test: (g) => childrenOf(g, player(g)).length >= 4 },
  { id: 'grandparent', label: 'Grandparent', description: 'Become a grandparent.', icon: 'users', test: (g) => childrenOf(g, player(g)).some((c) => c.childrenIds.length > 0) },
  { id: 'popular', label: 'Social Butterfly', description: 'Have 10 friends at once.', icon: 'smile', test: (g) => playerRels(g).filter((r) => r.type === 'friend' || r.type === 'bestFriend').length >= 10 },
  { id: 'promoted', label: 'Climbing the Ladder', description: 'Get promoted three times.', icon: 'trending', test: (g) => (g.stats.promotions ?? 0) >= 3 },
  { id: 'ceo', label: 'Corner Office', description: 'Become a chief executive or equivalent.', icon: 'crown', test: (g) => /Chief|CEO|Managing Director|Head of Government|Senior Partner|Supreme Court/.test(player(g).job?.title ?? '') },
  { id: 'founder', label: 'Founder', description: 'Start a business.', icon: 'rocket', test: (g) => (g.stats.businessesStarted ?? 0) >= 1 },
  { id: 'exit', label: 'Successful Exit', description: 'Sell a business.', icon: 'dollar', test: (g) => (g.stats.businessesSold ?? 0) >= 1 },
  { id: 'hundred_k', label: 'Six Figures', description: 'Reach a net worth of 100,000 (in today’s money).', icon: 'dollar', test: (g) => netWorth(g) >= cost(g, 100000, undefined, false) },
  { id: 'millionaire', label: 'Millionaire', description: 'Reach a net worth of 1,000,000 (in today’s money).', icon: 'gem', test: (g) => netWorth(g) >= cost(g, 1000000, undefined, false) },
  { id: 'debt_free', label: 'Debt Free', description: 'Pay off every loan after borrowing.', icon: 'check', test: (g) => (g.stats.monthsOfCredit ?? 0) > 12 && g.finances.loans.length === 0 && !(g.finances.creditCard?.balance) },
  { id: 'globetrotter', label: 'Globetrotter', description: 'Visit 10 different cities.', icon: 'globe', test: (g) => g.travel.visitedCities.length >= 10 },
  { id: 'expat', label: 'Expat', description: 'Live in a country other than the one you were born in.', icon: 'plane', test: (g) => getCountryId(g) !== player(g).nationality },
  { id: 'fit', label: 'Peak Fitness', description: 'Reach 90 fitness.', icon: 'activity', test: (g) => player(g).health.fitness >= 90 },
  { id: 'famous', label: 'Famous', description: 'Reach 80 fame.', icon: 'star', test: (g) => player(g).fame >= 80 },
  { id: 'retired', label: 'Golden Years', description: 'Retire.', icon: 'sun', test: (g) => player(g).retired },
  { id: 'ninety', label: 'Nonagenarian', description: 'Live to 90.', icon: 'cake', test: (g) => ageOf(g, player(g)) >= 90 },
  { id: 'centenarian', label: 'Centenarian', description: 'Live to 100.', icon: 'cake', test: (g) => ageOf(g, player(g)) >= 100 },
  { id: 'dynasty', label: 'Dynasty', description: 'Play three generations of a family.', icon: 'crown', test: (g) => g.meta.generation >= 3 },
];

function getCountryId(g: GameState) { return getCity(player(g).cityId).countryId; }

export function checkAchievements(g: GameState): string[] {
  const unlocked: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (g.achievements[a.id]) continue;
    try {
      if (a.test(g)) {
        g.achievements[a.id] = g.day;
        unlocked.push(a.id);
        log(g, `🏆 Achievement unlocked: ${a.label} — ${a.description}`, 'life', 2);
      }
    } catch { /* ignore */ }
  }
  return unlocked;
}
