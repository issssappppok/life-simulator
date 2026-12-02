// Activities the player can do in their free time. Each costs hours from the
// weekly time budget and (often) money, and has real effects on the simulation.
import { fmtMoney } from '../format';
import type { ActionResult, GameState, SkillId } from '../types';
import { chance, gaussian, pick, rand, randInt } from '../rng';
import { clamp } from '../util';
import { getCity, getCountry, type PlaceId } from '../data/world';
import { ageOf, canAfford, charge, cost, earn, ensureRel, getRel, log, moodlet, otherId, player, playerRels, practice, skill, stat } from './core';
import { spendHours } from './schedule';
import { seeDoctor, therapySession } from './health';
import { meetPerson } from './relationships';
import { isSchoolDay } from './education';

export interface ActivityDef {
  id: string;
  label: string;
  category: 'Health & Fitness' | 'Learning & Creativity' | 'Social & Nightlife' | 'Leisure' | 'Money & Career' | 'Self-care & Style' | 'Risky';
  place: PlaceId | 'home';
  hours: number;
  cost: number;           // USD baseline (0 = free)
  minAge: number;
  maxAge?: number;
  adult?: 'drinking' | 'gambling';
  description: string;
  perWeek?: number;
}

export const ACTIVITIES: ActivityDef[] = [
  { id: 'gym', label: 'Work out at the gym', category: 'Health & Fitness', place: 'gym', hours: 1.5, cost: 15, minAge: 14, description: 'Builds fitness and strength. Free with a membership.' },
  { id: 'run', label: 'Go for a run', category: 'Health & Fitness', place: 'park', hours: 1, cost: 0, minAge: 8, description: 'Cardio, fresh air, stress relief.' },
  { id: 'yoga', label: 'Yoga class', category: 'Health & Fitness', place: 'gym', hours: 1.5, cost: 20, minAge: 12, description: 'Flexibility and calm.' },
  { id: 'swim', label: 'Go swimming', category: 'Health & Fitness', place: 'gym', hours: 1.5, cost: 8, minAge: 5, description: 'Low-impact full-body exercise.' },
  { id: 'hike', label: 'Go hiking', category: 'Health & Fitness', place: 'trailhead', hours: 5, cost: 0, minAge: 8, description: 'A long day outdoors. Great for body and mind.' },
  { id: 'pickup', label: 'Play pickup sports', category: 'Health & Fitness', place: 'park', hours: 2, cost: 0, minAge: 8, description: 'Football, basketball — and new faces.' },
  { id: 'meditate', label: 'Meditate', category: 'Health & Fitness', place: 'home', hours: 0.5, cost: 0, minAge: 10, description: 'Quiet the mind. Reduces stress.', perWeek: 7 },
  { id: 'doctor', label: 'See a doctor', category: 'Health & Fitness', place: 'clinic', hours: 2, cost: 0, minAge: 0, description: 'Get symptoms checked and diagnosed.' },
  { id: 'checkup', label: 'Full health check-up', category: 'Health & Fitness', place: 'clinic', hours: 3, cost: 0, minAge: 16, description: 'Screens for silent conditions like hypertension and cancer.', perWeek: 1 },
  { id: 'therapy', label: 'Therapy session', category: 'Health & Fitness', place: 'clinic', hours: 1, cost: 0, minAge: 12, description: 'Work through stress, anxiety and depression.' },
  { id: 'read', label: 'Read a book', category: 'Learning & Creativity', place: 'home', hours: 2, cost: 15, minAge: 5, description: 'Knowledge, vocabulary and calm.' },
  { id: 'library', label: 'Study at the library', category: 'Learning & Creativity', place: 'library', hours: 3, cost: 0, minAge: 8, description: 'Focused study. Boosts school performance.' },
  { id: 'instrument', label: 'Practise an instrument', category: 'Learning & Creativity', place: 'home', hours: 1.5, cost: 0, minAge: 5, description: 'Music skill improves with practice.' },
  { id: 'paint', label: 'Paint or draw', category: 'Learning & Creativity', place: 'home', hours: 2, cost: 10, minAge: 3, description: 'Develop your art skill.' },
  { id: 'write', label: 'Write stories or a blog', category: 'Learning & Creativity', place: 'home', hours: 2, cost: 0, minAge: 8, description: 'Develop your writing skill.' },
  { id: 'code', label: 'Code a side project', category: 'Learning & Creativity', place: 'home', hours: 3, cost: 0, minAge: 10, description: 'Programming practice.' },
  { id: 'cook', label: 'Cook something ambitious', category: 'Learning & Creativity', place: 'home', hours: 2, cost: 25, minAge: 10, description: 'Cooking skill — and dinner.' },
  { id: 'museum', label: 'Visit a museum', category: 'Learning & Creativity', place: 'museum', hours: 3, cost: 20, minAge: 5, description: 'Culture and curiosity.' },
  { id: 'volunteer', label: 'Volunteer in the community', category: 'Learning & Creativity', place: 'park', hours: 4, cost: 0, minAge: 12, description: 'Meaningful work, new friends, a better CV.' },
  { id: 'party', label: 'Go to a party', category: 'Social & Nightlife', place: 'home', hours: 4, cost: 20, minAge: 14, description: 'Meet people. Things can get wild.' },
  { id: 'bar', label: 'Go to a bar', category: 'Social & Nightlife', place: 'bar', hours: 3, cost: 40, minAge: 18, adult: 'drinking', description: 'Drinks, conversation, maybe romance.' },
  { id: 'club', label: 'Go clubbing', category: 'Social & Nightlife', place: 'nightclub', hours: 5, cost: 60, minAge: 18, adult: 'drinking', description: 'Dance all night. Tired tomorrow.' },
  { id: 'concert', label: 'See a concert', category: 'Social & Nightlife', place: 'theater', hours: 4, cost: 80, minAge: 10, description: 'Live music lifts the spirit.' },
  { id: 'meetup', label: 'Join a hobby meetup', category: 'Social & Nightlife', place: 'cafe', hours: 2, cost: 10, minAge: 14, description: 'Meet people who share your interests.' },
  { id: 'speed_dating', label: 'Try speed dating', category: 'Social & Nightlife', place: 'bar', hours: 3, cost: 35, minAge: 18, description: 'Ten dates in an evening.' },
  { id: 'dating_app', label: 'Browse a dating app', category: 'Social & Nightlife', place: 'home', hours: 1, cost: 0, minAge: 18, description: 'Swipe for potential matches.' },
  { id: 'host_dinner', label: 'Host a dinner party', category: 'Social & Nightlife', place: 'home', hours: 5, cost: 120, minAge: 18, description: 'Strengthen several friendships at once.' },
  { id: 'restaurant', label: 'Eat at a nice restaurant', category: 'Leisure', place: 'restaurant', hours: 2, cost: 60, minAge: 12, description: 'Treat yourself.' },
  { id: 'movies', label: 'Go to the movies', category: 'Leisure', place: 'mall', hours: 3, cost: 15, minAge: 5, description: 'Popcorn and a story.' },
  { id: 'games', label: 'Play video games', category: 'Leisure', place: 'home', hours: 3, cost: 0, minAge: 5, description: 'Relaxing — in moderation.' },
  { id: 'tv', label: 'Binge a TV series', category: 'Leisure', place: 'home', hours: 3, cost: 0, minAge: 5, description: 'Switch off.' },
  { id: 'park', label: 'Relax in the park', category: 'Leisure', place: 'park', hours: 2, cost: 0, minAge: 3, description: 'Fresh air and people-watching.' },
  { id: 'beach', label: 'Day at the beach', category: 'Leisure', place: 'beach', hours: 5, cost: 10, minAge: 3, description: 'Sun, sea and serious relaxation.' },
  { id: 'garden', label: 'Work in the garden', category: 'Leisure', place: 'home', hours: 2, cost: 15, minAge: 10, description: 'Requires a home with a garden.' },
  { id: 'shopping', label: 'Go shopping for clothes', category: 'Self-care & Style', place: 'mall', hours: 3, cost: 150, minAge: 12, description: 'Look good, feel good.' },
  { id: 'spa', label: 'Spa day', category: 'Self-care & Style', place: 'mall', hours: 4, cost: 150, minAge: 16, description: 'Massage, sauna, bliss.' },
  { id: 'cosmetic', label: 'Cosmetic surgery', category: 'Self-care & Style', place: 'clinic', hours: 8, cost: 8000, minAge: 18, description: 'Improve your looks — with some risk.', perWeek: 1 },
  { id: 'network', label: 'Attend a networking event', category: 'Money & Career', place: 'office', hours: 3, cost: 30, minAge: 18, description: 'Contacts, charisma and job leads.' },
  { id: 'side_gig', label: 'Do a freelance gig', category: 'Money & Career', place: 'home', hours: 4, cost: 0, minAge: 13, description: 'Earn money with your best skill.' },
  { id: 'casino', label: 'Gamble at the casino', category: 'Risky', place: 'casino', hours: 4, cost: 0, minAge: 18, adult: 'gambling', description: 'The house always wins… eventually.' },
  { id: 'lottery', label: 'Buy a lottery ticket', category: 'Risky', place: 'market', hours: 0.1, cost: 2, minAge: 18, description: '1 in 10 million odds.', perWeek: 7 },
  { id: 'shoplift', label: 'Shoplift', category: 'Risky', place: 'mall', hours: 1, cost: 0, minAge: 10, maxAge: 40, description: 'A cheap thrill with expensive consequences.' },
];

export function activityBlocked(g: GameState, a: ActivityDef): string | null {
  const p = player(g);
  const age = ageOf(g, p);
  const city = getCity(p.cityId);
  const country = getCountry(city.countryId);
  if (age < a.minAge) return `Minimum age ${a.minAge}.`;
  if (a.maxAge && age > a.maxAge) return 'Not at your age.';
  if (a.adult === 'drinking' && age < country.drinkingAge) return `Drinking age here is ${country.drinkingAge}.`;
  if (a.adult === 'gambling' && age < Math.max(18, country.drinkingAge)) return 'Too young to gamble.';
  if (a.place !== 'home' && !city.places.includes(a.place)) return `There is no ${a.place === 'trailhead' ? 'hiking trail' : a.place} in ${city.name}.`;
  if (a.id === 'garden') {
    const res = g.residenceId ? g.properties[g.residenceId] : null;
    if (!res || !['house', 'cottage', 'farmhouse', 'villa', 'townhouse'].includes(res.kind)) return 'Your home has no garden.';
  }
  if (a.id === 'host_dinner' && (!g.residenceId || g.properties[g.residenceId]?.ownership === 'family')) return 'You need your own place.';
  if (a.id === 'side_gig' && age < 16 && !['academic', 'music', 'art'].some((s) => skill(p, s as SkillId) > 20)) return 'Teens can babysit or tutor once they have some skills.';
  if (age < 12 && ['party', 'concert', 'museum', 'movies', 'beach', 'swim', 'hike'].includes(a.id) && false) return null;
  if (g.travel.currentTrip && a.place !== 'home') return 'You are travelling.';
  const count = (g.flags.weekActivities?.[a.id] ?? 0) as number;
  if (count >= (a.perWeek ?? 4)) return 'You have done this enough this week.';
  const c = a.cost ? cost(g, a.cost) : 0;
  if (a.id === 'gym' && g.finances.subscriptions.includes('gym')) return null;
  if (c > 0 && !canAfford(g, c)) return `Costs ${c}.`;
  return null;
}

/** Perform an activity. `param` is used for amounts/choices (e.g. casino bet). */
export function performActivity(g: GameState, id: string, param?: number): ActionResult {
  const a = ACTIVITIES.find((x) => x.id === id);
  if (!a) return { ok: false, message: 'Unknown activity.' };
  const blocked = activityBlocked(g, a);
  if (blocked) return { ok: false, message: blocked };
  if (!spendHours(g, a.hours)) return { ok: false, message: 'You don’t have enough free time left this week. Reduce your habits or wait for next week.' };
  const p = player(g);
  const age = ageOf(g, p);
  const H = p.health;
  let price = a.cost ? cost(g, a.cost) : 0;
  if (a.id === 'gym' && g.finances.subscriptions.includes('gym')) price = 0;
  if (price > 0) charge(g, price, a.label, 'lifestyle');
  g.flags.weekActivities = g.flags.weekActivities ?? {};
  g.flags.weekActivities[a.id] = (g.flags.weekActivities[a.id] ?? 0) + 1;
  stat(g, 'activities');
  const stress = (v: number) => { H.stress = clamp(H.stress - v); };
  const fit = (v: number) => { H.fitness = clamp(H.fitness + v); };
  const ok = (message: string, tone: ActionResult['tone'] = 'good'): ActionResult => ({ ok: true, message, tone, title: a.label });
  switch (id) {
    case 'gym': fit(1.4); practice(p, 'athletics', 1); stress(3); if (chance(g, 0.008)) { H.conditions.push({ id: 'sports_injury', onsetDay: g.day, severity: 40, diagnosed: true, treated: false, treatmentCost: 200 }); return ok('You pulled something lifting too heavy. Ouch — torn ligament.', 'bad'); } return ok('Solid workout. You feel strong.');
    case 'run': fit(1.1); practice(p, 'athletics', 0.6); stress(4); return ok('A good run clears the head.');
    case 'yoga': fit(0.5); stress(7); return ok('You leave the class calm and stretched.');
    case 'swim': fit(1.2); practice(p, 'athletics', 0.7); stress(4); return ok('Lengths done. Refreshing.');
    case 'hike': fit(1.8); stress(10); moodlet(g, 'nature', 'Time in nature', 6, 5); if (chance(g, 0.25)) { const n = meetPerson(g, 'Met on a hiking trail'); return ok(`A beautiful hike. You got chatting with ${n.firstName} on the trail.`); } return ok('Breathtaking views. You feel renewed.');
    case 'pickup': fit(1); practice(p, 'athletics', 1); stress(4); if (chance(g, 0.35)) { const n = meetPerson(g, 'Played sports together'); return ok(`Great game! You hit it off with ${n.firstName}.`); } return ok('A fun, sweaty game.');
    case 'meditate': stress(5); return ok('Ten minutes of breath. Calmer already.');
    case 'doctor': return seeDoctor(g, false);
    case 'checkup': return seeDoctor(g, true);
    case 'therapy': return therapySession(g);
    case 'read': practice(p, 'academic', 0.8); practice(p, 'writing', 0.5); stress(3); return ok('You lose yourself in a good book.');
    case 'library': {
      practice(p, 'academic', 1.3); practice(p, 'math', 0.5); practice(p, 'science', 0.5);
      const e = p.education.current;
      if (e && e.kind !== 'course') e.performance = clamp(e.performance + 1.2);
      return ok(e ? 'Productive session — your coursework is better for it.' : 'You learned a lot.');
    }
    case 'instrument': practice(p, 'music', 1.4); stress(2); return ok(skill(p, 'music') > 60 ? 'You play beautifully now.' : 'Practice makes progress.');
    case 'paint': practice(p, 'art', 1.4); stress(3); return ok('You made something you’re proud of.');
    case 'write': practice(p, 'writing', 1.4); return ok('Words on the page.');
    case 'code': practice(p, 'programming', 1.6); practice(p, 'math', 0.3); return ok('Your project compiles. Mostly.');
    case 'cook': practice(p, 'cooking', 1.4); moodlet(g, 'cooked', 'Delicious home cooking', 3, 2); return ok(skill(p, 'cooking') > 50 ? 'Restaurant-quality!' : 'Edible. Getting better.');
    case 'museum': practice(p, 'academic', 0.5); practice(p, 'art', 0.4); stress(3); return ok('Fascinating exhibitions.');
    case 'volunteer': {
      practice(p, 'charisma', 0.6); practice(p, 'leadership', 0.4); p.education.extracurricular = clamp(p.education.extracurricular + 2);
      moodlet(g, 'volunteer', 'Helping others', 7, 10); stat(g, 'volunteerHours', 4);
      if (chance(g, 0.3)) { const n = meetPerson(g, 'Volunteered together'); return ok(`Rewarding work. You met ${n.firstName}, a fellow volunteer.`); }
      return ok('It feels good to give back.');
    }
    case 'party': case 'bar': case 'club': case 'speed_dating': {
      stress(id === 'club' ? 6 : 4);
      moodlet(g, 'night_out', 'Fun night out', 6, 3);
      practice(p, 'charisma', 0.5);
      if ((id === 'bar' || id === 'club' || id === 'party') && age >= 16) {
        H.addiction.alcohol = clamp(H.addiction.alcohol + (g.habits.drinking === 'heavy' ? 2 : 0.6) * (p.traits.includes('addictive') ? 2 : 1));
        if (chance(g, id === 'club' ? 0.12 : 0.05)) { moodlet(g, 'hangover', 'Hangover', -6, 2); }
      }
      if (id === 'party' && age < 18 && chance(g, 0.12)) {
        const par = [p.fatherId, p.motherId].map((x) => (x ? g.people[x] : null)).find((x) => x?.alive);
        if (par) { const r = ensureRel(g, p.id, par.id); r.bond -= 6; return ok(`The party got out of hand and the police showed up. ${par.firstName} had to pick you up. You’re grounded.`, 'bad'); }
      }
      const pMeet = id === 'speed_dating' ? 1 : id === 'club' ? 0.45 : 0.4;
      const romantic = id === 'speed_dating' || (age >= 16 && !p.partnerId && chance(g, 0.6));
      if (chance(g, pMeet * (p.traits.includes('shy') ? 0.6 : 1))) {
        const n = meetPerson(g, id === 'speed_dating' ? 'Met at speed dating' : `Met at a ${id === 'club' ? 'nightclub' : id}`, { romantic });
        const r = ensureRel(g, p.id, n.id);
        if (romantic) r.romance = randInt(g, 8, 25);
        return ok(`You met ${n.firstName} (${ageOf(g, n)})${romantic ? ' and there was definitely chemistry' : ''}. Find them under Relationships.`);
      }
      return ok('A fun night, though you didn’t meet anyone new.', 'neutral');
    }
    case 'dating_app': {
      if (p.partnerId && chance(g, 0.15)) {
        const partner = g.people[p.partnerId];
        const r = getRel(g, p.id, p.partnerId);
        if (partner && r) { r.romance = clamp(r.romance - 20); r.bond -= 15; r.memories.unshift({ day: g.day, text: 'Caught you on a dating app', impact: -15 }); return ok(`${partner.firstName} saw you on the dating app. That did not go well.`, 'bad'); }
      }
      const matches = randInt(g, 0, g.finances.subscriptions.includes('dating') ? 3 : 2) + (p.attributes.looks > 70 ? 1 : 0);
      const names: string[] = [];
      for (let i = 0; i < matches; i++) {
        const n = meetPerson(g, 'Matched on a dating app', { romantic: true });
        ensureRel(g, p.id, n.id).romance = randInt(g, 12, 28);
        names.push(n.firstName);
      }
      return ok(matches ? `You matched with ${names.join(', ')}. Message them in Relationships.` : 'No matches this time. Try a better profile picture (or premium).', matches ? 'good' : 'neutral');
    }
    case 'host_dinner': {
      practice(p, 'cooking', 0.6);
      const friends = playerRels(g).filter((r) => ['friend', 'bestFriend'].includes(r.type)).sort((a, b) => b.bond - a.bond).slice(0, 4);
      for (const r of friends) { r.bond = clamp(r.bond + 4 + rand(g) * 4, -100, 100); r.lastInteractionDay = g.day; }
      moodlet(g, 'hosted', 'Hosted friends', 7, 7);
      return ok(friends.length ? `A lovely evening with ${friends.map((r) => g.people[otherId(r, p.id)]?.firstName).join(', ')}.` : 'You cooked for… yourself. Make some friends first.', friends.length ? 'good' : 'neutral');
    }
    case 'meetup': {
      practice(p, 'charisma', 0.4);
      if (chance(g, 0.6)) { const n = meetPerson(g, 'Met at a hobby meetup'); n.interests[0] = p.interests[0]; return ok(`You bonded with ${n.firstName} over ${p.interests[0]}.`); }
      return ok('Interesting people, but no real connections yet.', 'neutral');
    }
    case 'concert': stress(5); moodlet(g, 'concert', 'Amazing concert', 9, 7); return ok('The crowd, the music — unforgettable.');
    case 'restaurant': moodlet(g, 'restaurant', 'Delicious meal out', 5, 3); return ok('Every bite was worth it.');
    case 'movies': stress(3); moodlet(g, 'movie', 'Good film', 3, 2); return ok('A great film.');
    case 'games': stress(4); if (age < 18 && p.education.current && isSchoolDay(g.day)) p.education.current.performance = clamp(p.education.current.performance - 0.4); return ok('Just one more level…', 'neutral');
    case 'tv': stress(3); return ok('Three episodes later…', 'neutral');
    case 'park': stress(4); return ok('A peaceful afternoon.');
    case 'beach': stress(10); moodlet(g, 'beach', 'Beach day', 7, 4); return ok('Sun, sand and salt water.');
    case 'garden': stress(5); moodlet(g, 'garden', 'Gardening', 3, 4); return ok('Your plants are thriving.');
    case 'shopping': p.attributes.looks = clamp(p.attributes.looks + 0.25); moodlet(g, 'shopping', 'New clothes', 5, 10); return ok('You look sharp in your new outfit.');
    case 'spa': stress(15); moodlet(g, 'spa', 'Pampered', 8, 5); return ok('Utterly relaxed.');
    case 'cosmetic': {
      if (chance(g, 0.08)) { H.health = clamp(H.health - 12); moodlet(g, 'surgery_bad', 'Botched surgery', -20, 120); p.attributes.looks = clamp(p.attributes.looks - 3); return ok('There were complications. Recovery will be long, and the result isn’t what you hoped.', 'bad'); }
      const gain = randInt(g, 5, 12); p.attributes.looks = clamp(p.attributes.looks + gain); moodlet(g, 'surgery', 'New look', 10, 60); stat(g, 'cosmeticSurgeries');
      return ok(`The surgery went well. Looks +${gain}.`);
    }
    case 'network': {
      practice(p, 'charisma', 0.6); practice(p, 'business', 0.4);
      if (chance(g, 0.3)) { const n = meetPerson(g, 'Met at a networking event', { minAge: Math.max(22, age - 10), maxAge: age + 15 }); n.tags.push('contact'); return ok(`You swapped details with ${n.firstName}, a ${n.job?.title ?? 'professional'}.`); }
      return ok('You collected a stack of business cards.', 'neutral');
    }
    case 'side_gig': {
      const skills: [SkillId, string][] = [['programming', 'freelance coding'], ['writing', 'copywriting'], ['art', 'design work'], ['music', 'playing a gig'], ['cooking', 'catering'], ['academic', 'tutoring'], ['charisma', 'babysitting'], ['driving', 'delivery driving']];
      const best = skills.filter(([s]) => !(s === 'driving' && !g.flags.driversLicense)).sort((x, y) => skill(p, y[0]) - skill(p, x[0]))[0];
      const sk = skill(p, best[0]);
      const pay = cost(g, (12 + sk * 0.9) * a.hours * (0.8 + rand(g) * 0.4));
      earn(g, pay, `Side gig – ${best[1]}`, 'income');
      practice(p, best[0], 0.8);
      stat(g, 'sideGigs');
      return ok(`You earned ${fmtMoney(g, pay)} ${best[1]}.`);
    }
    case 'casino': {
      const bet = Math.max(cost(g, 20), Math.min(param ?? cost(g, 100), g.finances.checking));
      if (bet <= 0 || g.finances.checking < bet) return { ok: false, message: 'You have no cash to gamble.' };
      H.addiction.gambling = clamp(H.addiction.gambling + (p.traits.includes('addictive') ? 6 : 3));
      const r = rand(g);
      const luck = p.traits.includes('lucky') ? 0.04 : 0;
      const mult = r < 0.012 + luck / 4 ? 10 : r < 0.1 + luck ? 2.5 : r < 0.42 + luck ? 1.6 : r < 0.6 ? 0.6 : 0;
      const net = Math.round(bet * mult - bet);
      if (net >= 0) earn(g, net, 'Casino winnings', 'gambling'); else charge(g, -net, 'Casino losses', 'gambling');
      stat(g, 'gamblingNet', net);
      if (net > bet * 3) moodlet(g, 'jackpot', 'Hit it big at the casino', 12, 10);
      else if (net < 0) moodlet(g, 'gambling_loss', 'Lost at the casino', -4, 5);
      if (H.addiction.gambling > 60 && !g.flags.gamblingWarned) { g.flags.gamblingWarned = true; log(g, 'You find yourself thinking about the casino constantly…', 'health', 2); }
      return ok(net >= 0 ? `You won ${fmtMoney(g, net)}!` : `You lost ${fmtMoney(g, -net)}.`, net >= 0 ? 'good' : 'bad');
    }
    case 'lottery': {
      const r = rand(g);
      if (r < 1e-7 * (p.traits.includes('lucky') ? 3 : 1)) { const prize = cost(g, 8_000_000, undefined, false); earn(g, prize, 'LOTTERY JACKPOT', 'gambling'); moodlet(g, 'lottery', 'WON THE LOTTERY', 30, 365); log(g, `🎰 You won the lottery jackpot: ${fmtMoney(g, prize)}!`, 'money', 3); stat(g, 'lotteryWins'); return ok(`JACKPOT!!! You won ${fmtMoney(g, prize)}!`); }
      if (r < 0.02) { const prize = cost(g, 50, undefined, false); earn(g, prize, 'Lottery prize', 'gambling'); return ok(`Three numbers! You won ${fmtMoney(g, prize)}.`); }
      return ok('No luck this time.', 'neutral');
    }
    case 'shoplift': {
      const caughtP = 0.22 + (p.traits.includes('clumsy') ? 0.1 : 0) - skill(p, 'athletics') / 500;
      if (chance(g, caughtP)) {
        if (age >= 18) {
          p.criminalRecord += 1; charge(g, cost(g, 500), 'Shoplifting fine', 'legal'); moodlet(g, 'arrested', 'Arrested for shoplifting', -18, 60);
          log(g, 'You were arrested for shoplifting and now have a criminal record.', 'life', 3); stat(g, 'arrests');
          return ok('Security caught you. The police were called — you now have a criminal record and a fine.', 'bad');
        }
        const par = [p.fatherId, p.motherId].map((x) => (x ? g.people[x] : null)).find((x) => x?.alive);
        if (par) ensureRel(g, p.id, par.id).bond -= 12;
        moodlet(g, 'caught', 'Caught stealing', -12, 30);
        return ok('Security caught you and called your parents. You’ve never seen them so disappointed.', 'bad');
      }
      moodlet(g, 'thrill', 'Got away with it', 3, 3);
      return ok('You walked out with it. Your heart is pounding.', 'neutral');
    }
  }
  void gaussian; void pick; void log;
  return ok('Done.');
}

export function resetWeeklyActivities(g: GameState) { g.flags.weekActivities = {}; }

/** Change hairstyle / colour / glasses at a salon or optician. */
export function changeStyle(g: GameState, patch: Partial<import('../types').Appearance>): ActionResult {
  const p = player(g);
  const age = ageOf(g, p);
  if (age < 6) return { ok: false, message: 'Your parents decide your haircut for now.' };
  let price = 0;
  if (patch.hairStyle && patch.hairStyle !== p.appearance.hairStyle) price += cost(g, 45);
  if (patch.hairColor && patch.hairColor !== p.appearance.hairColor) price += cost(g, 90);
  if (patch.glasses !== undefined && patch.glasses !== p.appearance.glasses) price += cost(g, patch.glasses ? 150 : 300);
  if (patch.facialHair && patch.facialHair !== p.appearance.facialHair) price += 0;
  if (!canAfford(g, price)) return { ok: false, message: `That costs ${fmtMoney(g, price)}.` };
  if (price > 0) charge(g, price, 'Salon / optician', 'lifestyle');
  Object.assign(p.appearance, patch);
  moodlet(g, 'new_look', 'Fresh new look', 4, 14);
  return { ok: true, message: price ? `New look complete (${fmtMoney(g, price)}).` : 'Done.', tone: 'good' };
}

export const SUBSCRIPTIONS = [
  { id: 'gym', label: 'Gym membership', base: 45, note: 'Free gym workouts' },
  { id: 'streaming', label: 'Streaming services', base: 22, note: 'Small happiness boost at home' },
  { id: 'music', label: 'Music subscription', base: 11, note: '' },
  { id: 'news', label: 'News subscription', base: 15, note: 'Stay informed' },
  { id: 'dating', label: 'Dating app premium', base: 30, note: 'More matches' },
];
export function toggleSubscription(g: GameState, id: string): ActionResult {
  const f = g.finances;
  if (ageOf(g, player(g)) < 16) return { ok: false, message: 'Too young for subscriptions.' };
  if (f.subscriptions.includes(id)) { f.subscriptions = f.subscriptions.filter((s) => s !== id); return { ok: true, message: 'Subscription cancelled.', tone: 'neutral' }; }
  f.subscriptions.push(id);
  return { ok: true, message: 'Subscribed. Billed monthly.', tone: 'good' };
}
