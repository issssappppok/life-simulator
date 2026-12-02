// Random life events. Each has an age window and a weight computed from the
// player's circumstances, so a struggling teen, a wealthy executive and a
// retired widow experience very different lives.
import { register, type Ctx } from '../engine';
import { bond, gain, health, learn, mood, pay, romance, stress } from '../helpers';
import { chance, pick, rand, randInt } from '../../rng';
import { clamp } from '../../util';
import { getCity } from '../../data/world';
import { getCareer } from '../../data/careers';
import {
  ageOf, canAfford, childrenOf, cost, ensureRel, fullName, getRel, liquid, livesWithParents, log, otherId, playerRels, skill, stat,
} from '../../systems/core';
import { meetPerson, siblingsOf } from '../../systems/relationships';
import { applyCreditCard, buyStock, portfolioValue, sellStock } from '../../systems/finance';
import { careerSalary, startJob } from '../../systems/career';
import { createPerson, birthDayForAge, employerName } from '../../systems/person';
import { enrollCourse } from '../../systems/education';
import { primaryCar } from '../../systems/vehicles';
import { startBusiness } from '../../systems/business';

const parents = (c: Ctx) => [c.p.fatherId, c.p.motherId].map((id) => (id ? c.g.people[id] : undefined)).filter((x) => x?.alive) as NonNullable<ReturnType<typeof getP>>[];
function getP(c: Ctx, id: string) { return c.g.people[id]; }
const parentIds = (c: Ctx) => parents(c).map((x) => x.id);
const ownsHome = (c: Ctx) => { const r = c.g.residenceId ? c.g.properties[c.g.residenceId] : null; return !!r && r.ownership === 'owned'; };
const employed = (c: Ctx) => !!c.p.job && !c.p.job.businessId;

register([
  // ── Early childhood ────────────────────────────────────────────────────────
  {
    id: 'first_words', category: 'family', title: 'First words', random: { minAge: 1, maxAge: 1, once: true, weight: () => 30 },
    body: () => 'Your parents lean in, waiting. You open your mouth and say…',
    choices: [
      { id: 'mama', label: '“Mama!”', resolve: (c) => { bond(c, c.p.motherId ?? undefined, 8, 'Your first word was for me'); return 'Your mother cried with joy.'; } },
      { id: 'dada', label: '“Dada!”', resolve: (c) => { bond(c, c.p.fatherId ?? undefined, 8, 'Your first word was for me'); return 'Your father told everyone.'; } },
      { id: 'no', label: '“No!”', resolve: (c) => { c.p.personality.agreeableness = clamp(c.p.personality.agreeableness - 2); return 'A sign of things to come.'; } },
      { id: 'book', label: '“Book!”', resolve: (c) => { c.p.attributes.intelligence = clamp(c.p.attributes.intelligence + 1); for (const id of parentIds(c)) bond(c, id, 3); return 'Your parents bought you a mountain of picture books.'; } },
    ],
  },
  {
    id: 'tantrum', category: 'family', title: 'Supermarket meltdown', random: { minAge: 2, maxAge: 5, cooldownDays: 400, weight: () => 10 },
    body: () => 'You REALLY want the chocolate at the checkout. Your parent says no.',
    choices: [
      { id: 'scream', label: 'Scream and throw yourself on the floor', resolve: (c) => { for (const id of parentIds(c)) bond(c, id, -3); c.p.personality.neuroticism = clamp(c.p.personality.neuroticism + 2); return 'Everyone stared. No chocolate.'; } },
      { id: 'pout', label: 'Pout silently', resolve: () => 'You sulked all the way home.' },
      { id: 'accept', label: 'Accept it', resolve: (c) => { c.p.personality.conscientiousness = clamp(c.p.personality.conscientiousness + 2); for (const id of parentIds(c)) bond(c, id, 3); return 'Your parent was so proud they bought you a sticker.'; } },
    ],
  },
  {
    id: 'playground', category: 'social', title: 'Trouble on the playground', random: { minAge: 5, maxAge: 11, cooldownDays: 500, weight: () => 8 },
    body: () => 'An older kid pushes you off the swing and laughs.',
    choices: [
      { id: 'push', label: 'Push them back', tone: 'risky', resolve: (c) => { c.p.personality.agreeableness = clamp(c.p.personality.agreeableness - 2); if (chance(c.g, 0.5)) { mood(c, 'detention', 'Got detention', -5, 7); return 'You both got detention.'; } return 'They never bothered you again.'; } },
      { id: 'teacher', label: 'Tell a teacher', resolve: (c) => { c.p.personality.conscientiousness = clamp(c.p.personality.conscientiousness + 1); return 'The teacher dealt with it.'; } },
      { id: 'walk', label: 'Walk away', resolve: (c) => { c.p.personality.neuroticism = clamp(c.p.personality.neuroticism + 1); return 'You found something else to play.'; } },
      { id: 'friend', label: 'Ask them to play with you', resolve: (c) => { if (chance(c.g, 0.4 + skill(c.p, 'charisma') / 200)) { const n = meetPerson(c.g, 'Playground', { minAge: c.age, maxAge: c.age + 2 }); bond(c, n.id, 15); return `Surprisingly, it worked. ${n.firstName} became your friend.`; } return 'They laughed harder.'; } },
    ],
  },
  {
    id: 'school_play', category: 'school', title: 'The school play', random: { minAge: 6, maxAge: 13, cooldownDays: 700, weight: (c) => (c.p.education.current ? 6 : 0) },
    body: () => 'Auditions are open for the school play.',
    choices: [
      { id: 'lead', label: 'Audition for the lead role', resolve: (c) => { if (chance(c.g, 0.25 + skill(c.p, 'charisma') / 120)) { learn(c, 'charisma', 4); mood(c, 'star', 'Starred in the school play', 10, 30); for (const id of parentIds(c)) bond(c, id, 4, 'Watched you in the school play'); return 'You got the lead — and nailed it.'; } learn(c, 'charisma', 1); return 'You got a small part. Still fun.'; } },
      { id: 'crew', label: 'Join the backstage crew', resolve: (c) => { learn(c, 'art', 2); learn(c, 'mechanical', 1); return 'You built the sets.'; } },
      { id: 'skip', label: 'Not interested', resolve: () => 'You skipped it.' },
    ],
  },
  {
    id: 'pet', category: 'family', title: 'Can we get a pet?', random: { minAge: 6, maxAge: 15, once: true, weight: (c) => (livesWithParents(c.g) ? 5 : 0) },
    body: () => 'You’ve been dreaming about having a dog.',
    choices: [
      { id: 'beg', label: 'Beg your parents', resolve: (c) => { const ok = chance(c.g, 0.25 + (c.g.flags.familyTier ?? 2) * 0.1); if (ok) { c.g.flags.pet = 'dog'; mood(c, 'pet', 'Got a puppy!', 15, 120); return 'They said yes! Meet your new puppy.'; } return 'Absolutely not.'; } },
      { id: 'promise', label: 'Promise to walk it every day', resolve: (c) => { const ok = chance(c.g, 0.5 + (c.g.flags.familyTier ?? 2) * 0.08); if (ok) { c.g.flags.pet = 'dog'; c.g.habits.exerciseHours += 1; mood(c, 'pet', 'Got a puppy!', 15, 120); return 'They agreed — on condition you keep your promise. Daily walks added to your routine.'; } return 'They want to see more responsibility first.'; } },
      { id: 'drop', label: 'Drop it', resolve: () => 'Maybe when you’re older.' },
    ],
  },
  {
    id: 'science_fair', category: 'school', title: 'Science fair', random: { minAge: 8, maxAge: 15, cooldownDays: 500, weight: (c) => (c.p.education.current ? 5 : 0) },
    body: () => 'The annual science fair is coming up.',
    choices: [
      { id: 'ambitious', label: 'Build something ambitious', resolve: (c) => { c.g.week.usedHours += 10; learn(c, 'science', 3); learn(c, 'engineering', 2); if (chance(c.g, 0.2 + skill(c.p, 'science') / 150)) { c.p.education.extracurricular = clamp(c.p.education.extracurricular + 8); mood(c, 'science_win', 'Won the science fair', 12, 30); return '🏆 You won first prize!'; } return 'It half-worked. You learned a lot.'; } },
      { id: 'simple', label: 'Do a simple volcano', resolve: (c) => { learn(c, 'science', 1); return 'Baking soda and vinegar. A classic.'; } },
      { id: 'copy', label: 'Copy a project from the internet', tone: 'risky', resolve: (c) => { if (chance(c.g, 0.35)) { mood(c, 'caught_copy', 'Caught plagiarising', -8, 20); if (c.p.education.current) c.p.education.current.performance -= 4; return 'The judge recognised it. Embarrassing.'; } return 'Nobody noticed.'; } },
    ],
  },
  {
    id: 'bullied', category: 'social', title: 'Bullied', random: { minAge: 7, maxAge: 16, cooldownDays: 600, weight: (c) => (c.p.education.current ? 4 + (60 - c.p.attributes.social) / 10 + (c.p.traits.includes('shy') ? 4 : 0) : 0) },
    body: () => 'A group of kids has been picking on you every day — names, shoving, mean messages.',
    choices: [
      { id: 'parents', label: 'Tell your parents', resolve: (c) => { for (const id of parentIds(c)) bond(c, id, 4, 'You trusted me with something hard'); mood(c, 'bullied', 'Being bullied', -6, 30); return 'Your parents spoke to the school. Things got better.'; } },
      { id: 'fight', label: 'Fight back', tone: 'risky', resolve: (c) => { if (chance(c.g, 0.3 + skill(c.p, 'athletics') / 200)) { c.p.personality.neuroticism = clamp(c.p.personality.neuroticism - 3); return 'You stood up for yourself. They backed off.'; } health(c, -3); mood(c, 'bullied', 'Bullied and beaten', -12, 45); return 'It went badly. You came home with a black eye.'; } },
      { id: 'ignore', label: 'Ignore them', resolve: (c) => { mood(c, 'bullied', 'Being bullied', -10, 60); c.p.personality.neuroticism = clamp(c.p.personality.neuroticism + 3); return 'It went on for months.'; } },
      { id: 'befriend', label: 'Try to win them over', resolve: (c) => { if (chance(c.g, 0.25 + skill(c.p, 'charisma') / 150)) { const n = meetPerson(c.g, 'Former bully', { minAge: c.age, maxAge: c.age + 1 }); bond(c, n.id, 8); return `Against all odds, ${n.firstName} — the ringleader — is now sort of your friend.`; } mood(c, 'bullied', 'Being bullied', -8, 40); return 'They mocked you even more.'; } },
    ],
  },
  {
    id: 'sibling_rivalry', category: 'family', title: 'Sibling squabble', random: { minAge: 5, maxAge: 17, cooldownDays: 365, weight: (c) => (siblingsOf(c.g, c.p).some((s) => s.alive && s.householdWithPlayer) ? 6 : 0) },
    prepare: (c) => { const s = siblingsOf(c.g, c.p).filter((x) => x.alive && x.householdWithPlayer); c.params.npcId = pick(c.g, s).id; c.npc = c.g.people[c.params.npcId]; },
    body: (c) => `${c.npc!.firstName} took your things without asking — again.`,
    choices: [
      { id: 'yell', label: 'Yell at them', resolve: (c) => { bond(c, c.params.npcId, -8, 'Screaming match'); return 'The whole house heard it.'; } },
      { id: 'parents', label: 'Tell your parents', resolve: (c) => { bond(c, c.params.npcId, -4, 'Told on me'); return 'They got in trouble. They’re sulking.'; } },
      { id: 'share', label: 'Let it go — share', resolve: (c) => { bond(c, c.params.npcId, 6, 'You were generous'); return 'You’re the bigger person.'; } },
    ],
  },
  {
    id: 'parents_split', category: 'family', title: 'Family news', random: { minAge: 4, maxAge: 17, once: true, weight: (c) => { const [f, m] = [c.g.people[c.p.fatherId ?? ''], c.g.people[c.p.motherId ?? '']]; return f?.alive && m?.alive && f.partnerId === m.id ? 0.6 : 0; } },
    body: () => 'Your parents sit you down. They’re getting divorced. Who do you want to live with?',
    choices: [
      { id: 'mom', label: 'Mum', resolve: (c) => split(c, 'mother') },
      { id: 'dad', label: 'Dad', resolve: (c) => split(c, 'father') },
      { id: 'both', label: 'Split time between both', resolve: (c) => split(c, 'both') },
    ],
  },
  {
    id: 'family_vacation', category: 'family', title: 'Family holiday', random: { minAge: 4, maxAge: 16, cooldownDays: 300, weight: (c) => (livesWithParents(c.g) && parents(c).length ? 2 + (c.g.flags.familyTier ?? 2) * 2 : 0) },
    prepare: (c) => { c.params.place = pick(c.g, ['the seaside', 'the mountains', 'a theme park', 'your grandparents’ village', 'a foreign capital']); },
    body: (c) => `Your parents are planning a trip to ${c.params.place}.`,
    choices: [
      { id: 'excited', label: 'Be excited and help plan', resolve: (c) => { for (const id of parentIds(c)) bond(c, id, 6, `Holiday at ${c.params.place}`); mood(c, 'family_trip', 'Family holiday', 10, 30); stress(c, -10); return 'Wonderful memories.'; } },
      { id: 'sulk', label: 'Complain the whole time', resolve: (c) => { for (const id of parentIds(c)) bond(c, id, -4); return 'You spent the trip on your phone.'; } },
      { id: 'friend', label: 'Ask to bring a friend', resolve: (c) => { const f = playerRels(c.g).filter((r) => ['friend', 'bestFriend'].includes(r.type))[0]; if (f) { bond(c, otherId(f, c.p.id), 12, 'Holiday together'); mood(c, 'family_trip', 'Holiday with my best friend', 12, 30); return 'Best holiday ever.'; } mood(c, 'family_trip', 'Family holiday', 8, 30); return 'You didn’t have anyone to bring, but it was still fun.'; } },
    ],
  },
  {
    id: 'talent_spotted', category: 'school', title: 'A coach notices you', random: { minAge: 8, maxAge: 16, once: true, weight: (c) => (Math.max(skill(c.p, 'athletics'), skill(c.p, 'music'), skill(c.p, 'art')) > 35 ? 4 : 0) },
    prepare: (c) => { const best = (['athletics', 'music', 'art'] as const).slice().sort((a, b) => skill(c.p, b) - skill(c.p, a))[0]; c.params.skill = best; },
    body: (c) => `A ${c.params.skill === 'athletics' ? 'sports coach' : c.params.skill === 'music' ? 'music teacher' : 'art teacher'} thinks you have real talent and invites you to an elite youth academy. It’s demanding and costs your parents money.`,
    choices: [
      { id: 'join', label: 'Join the academy', resolve: (c) => { learn(c, c.params.skill, 10); c.g.habits.hobbyHours += 4; c.g.habits.hobby = c.params.skill; c.p.education.extracurricular = clamp(c.p.education.extracurricular + 10); for (const id of parentIds(c)) { const par = c.g.people[id]; par.wealth -= cost(c.g, 2000); } return 'Gruelling training — and real progress.'; } },
      { id: 'decline', label: 'Just do it for fun', resolve: () => 'You kept it a hobby.' },
    ],
  },
  // ── Teen years ─────────────────────────────────────────────────────────────
  {
    id: 'crush', category: 'love', title: 'A crush', random: { minAge: 12, maxAge: 17, cooldownDays: 500, weight: (c) => (c.p.partnerId ? 0 : 6) },
    prepare: (c) => { const n = meetPerson(c.g, 'Your crush from school', { romantic: true, minAge: c.age, maxAge: c.age + 1, tags: ['classmate'] }); c.params.npcId = n.id; c.npc = n; },
    body: (c) => `You can’t stop thinking about ${c.npc!.firstName} from school.`,
    choices: [
      { id: 'confess', label: 'Tell them how you feel', tone: 'risky', resolve: (c) => { const r = ensureRel(c.g, c.p.id, c.params.npcId); if (chance(c.g, 0.25 + c.p.attributes.looks / 250 + skill(c.p, 'charisma') / 250)) { r.type = 'dating'; r.romance = 40; c.p.partnerId = c.params.npcId; c.npc!.partnerId = c.p.id; mood(c, 'first_love', 'First love', 15, 60); stat(c.g, 'relationships'); return `${c.npc!.firstName} likes you too! 💕`; } mood(c, 'rejected', 'Rejected by my crush', -10, 30); return 'They said they just want to be friends.'; } },
      { id: 'secret', label: 'Keep it secret', resolve: (c) => { bond(c, c.params.npcId, 5); return 'You admire from afar.'; } },
      { id: 'friend', label: 'Tell your best friend', resolve: (c) => { const f = playerRels(c.g).find((r) => r.type === 'bestFriend' || r.type === 'friend'); if (f) { bond(c, otherId(f, c.p.id), 5, 'Shared a secret'); if (chance(c.g, 0.25)) { mood(c, 'secret_out', 'Everyone knows my secret', -8, 14); return 'Somehow the whole school found out.'; } } return 'It felt good to talk about it.'; } },
    ],
  },
  {
    id: 'peer_pressure_smoke', category: 'health', title: 'Peer pressure', random: { minAge: 13, maxAge: 19, cooldownDays: 700, weight: (c) => (c.g.habits.smoking === 'none' ? 5 : 0) },
    body: () => 'Some older kids behind the school offer you a cigarette.',
    choices: [
      { id: 'try', label: 'Try it', tone: 'risky', resolve: (c) => { c.p.health.addiction.nicotine = clamp(c.p.health.addiction.nicotine + 15 * (c.p.traits.includes('addictive') ? 2 : 1)); if (chance(c.g, 0.35)) { c.g.habits.smoking = 'occasional'; return 'You coughed — but you started smoking now and then. (Lifestyle updated.)'; } return 'Disgusting. Once was enough.'; } },
      { id: 'refuse', label: 'Say no thanks', resolve: (c) => { c.p.personality.conscientiousness = clamp(c.p.personality.conscientiousness + 1); return 'They shrugged.'; } },
      { id: 'lecture', label: 'Tell them smoking is stupid', resolve: (c) => { mood(c, 'uncool', 'Called uncool', -4, 10); return 'They laughed at you, but you meant it.'; } },
    ],
  },
  {
    id: 'teen_party', category: 'social', title: 'The party of the year', random: { minAge: 14, maxAge: 17, cooldownDays: 300, weight: () => 6 },
    body: () => 'Everyone is going to a party tonight. Your parents would never allow it.',
    choices: [
      { id: 'sneak', label: 'Sneak out', tone: 'risky', resolve: (c) => { if (chance(c.g, 0.35)) { for (const id of parentIds(c)) bond(c, id, -10, 'Snuck out at night'); mood(c, 'grounded', 'Grounded for a month', -10, 30); return 'You got caught climbing back in. Grounded.'; } const n = meetPerson(c.g, 'Met at a party', { minAge: c.age - 1, maxAge: c.age + 2 }); bond(c, n.id, 10); mood(c, 'party', 'Legendary party', 8, 14); return `Best night ever. You met ${n.firstName}.`; } },
      { id: 'ask', label: 'Ask permission', resolve: (c) => { if (chance(c.g, c.g.parenting.style === 'permissive' ? 0.8 : 0.4)) { mood(c, 'party', 'Went to the party', 6, 14); return 'They said yes — home by midnight.'; } return 'They said no.'; } },
      { id: 'stay', label: 'Stay home', resolve: (c) => { learn(c, 'academic', 1); return 'You heard all about it on Monday.'; } },
    ],
  },
  {
    id: 'exam_cheat_offer', category: 'school', title: 'Leaked answers', random: { minAge: 14, maxAge: 23, cooldownDays: 500, weight: (c) => (c.p.education.current ? 4 : 0) },
    body: () => 'A classmate is selling the answers to next week’s exam.',
    choices: [
      { id: 'buy', label: 'Buy them', tone: 'risky', resolve: (c) => { pay(c, cost(c.g, 40), 'Exam answers', 'school'); if (chance(c.g, 0.3)) { if (c.p.education.current) c.p.education.current.performance -= 10; mood(c, 'caught_cheating', 'Caught cheating', -15, 60); return 'The school found out. You were suspended.'; } if (c.p.education.current) c.p.education.current.performance += 3; return 'You aced it. You feel a bit dirty.'; } },
      { id: 'refuse', label: 'Refuse', resolve: () => 'You’ll pass on your own merits.' },
      { id: 'report', label: 'Report it to a teacher', resolve: (c) => { mood(c, 'snitch', 'Called a snitch', -6, 20); c.p.personality.conscientiousness = clamp(c.p.personality.conscientiousness + 2); return 'The exam was rewritten. Some classmates aren’t happy with you.'; } },
    ],
  },
  {
    id: 'learner_driver', category: 'school', title: 'Learning to drive', random: { minAge: 16, maxAge: 19, once: true, weight: (c) => (!c.g.flags.driversLicense ? 8 : 0) },
    body: () => 'Your friends are all learning to drive. Driving lessons cost real money.',
    choices: [
      { id: 'parents', label: 'Ask your parents to pay', resolve: (c) => { if (parents(c).length && chance(c.g, 0.3 + (c.g.flags.familyTier ?? 2) * 0.15)) { const r = enrollCourse(c.g, 'driving_lessons', 'cash'); if (!r.ok) gain(c, cost(c.g, 1200), 'Driving lessons money from parents'); else gain(c, cost(c.g, 1200), 'Parents paid for lessons'); return 'Your parents paid for driving lessons!'; } return 'They said you’ll have to pay for it yourself.'; } },
      { id: 'self', label: 'Pay for lessons yourself', available: (c) => (canAfford(c.g, cost(c.g, 1200)) ? null : 'You can’t afford them yet.'), resolve: (c) => enrollCourse(c.g, 'driving_lessons', 'cash').message },
      { id: 'later', label: 'Not interested yet', resolve: () => 'You’ll take the bus.' },
    ],
  },
  {
    id: 'prom', category: 'love', title: 'Prom night', random: { minAge: 17, maxAge: 18, once: true, weight: (c) => (c.p.education.current?.kind === 'highschool' ? 20 : 0) },
    body: () => 'Prom is coming up. Who will you go with?',
    choices: [
      { id: 'partner', label: 'Go with your date', available: (c) => (c.p.partnerId ? null : 'You’re single.'), resolve: (c) => { romance(c, c.p.partnerId!, 12); mood(c, 'prom', 'Magical prom night', 10, 30); return 'A perfect night.'; } },
      { id: 'ask', label: 'Ask someone special', tone: 'risky', available: (c) => (c.p.partnerId ? 'You already have a date.' : null), resolve: (c) => { const n = meetPerson(c.g, 'Prom date', { romantic: true, minAge: 17, maxAge: 18, tags: ['classmate'] }); if (chance(c.g, 0.3 + c.p.attributes.looks / 200)) { const r = ensureRel(c.g, c.p.id, n.id); r.romance = 35; mood(c, 'prom', 'Prom with a date', 10, 30); return `${n.firstName} said yes! You danced all night.`; } mood(c, 'prom_reject', 'Turned down for prom', -6, 14); return `${n.firstName} already had a date.`; } },
      { id: 'friends', label: 'Go with friends', resolve: (c) => { for (const r of playerRels(c.g).filter((x) => ['friend', 'bestFriend'].includes(x.type)).slice(0, 3)) bond(c, otherId(r, c.p.id), 5, 'Prom together'); mood(c, 'prom', 'Prom with friends', 7, 30); return 'More fun than any date.'; } },
      { id: 'skip', label: 'Skip it', resolve: () => 'Not your thing.' },
    ],
  },
  // ── Adult life ─────────────────────────────────────────────────────────────
  {
    id: 'credit_card_offer', category: 'money', title: 'Pre-approved!', random: { minAge: 18, maxAge: 30, once: true, weight: (c) => (c.g.finances.creditCard ? 0 : 6) },
    body: () => 'A bank mails you a pre-approved credit card offer with “0% for 3 months!”',
    choices: [
      { id: 'apply', label: 'Apply', resolve: (c) => applyCreditCard(c.g).message },
      { id: 'bin', label: 'Throw it away', resolve: () => 'Into the recycling.' },
    ],
  },
  {
    id: 'crypto_tip', category: 'money', title: 'Hot crypto tip', random: { minAge: 18, maxAge: 65, cooldownDays: 900, weight: (c) => (liquid(c.g) > cost(c.g, 2000) ? 3 : 0) },
    body: (c) => `A friend swears Coinbit (CBT) is about to “go to the moon”. They’ve doubled their money. Invest ${c.money(cost(c.g, 2000))}?`,
    choices: [
      { id: 'invest', label: 'Invest', tone: 'risky', resolve: (c) => buyStock(c.g, 'CBT', cost(c.g, 2000)).message + ' Track it under Finances → Investments.' },
      { id: 'small', label: 'Invest a small amount', resolve: (c) => buyStock(c.g, 'CBT', cost(c.g, 300)).message },
      { id: 'no', label: 'Pass', resolve: () => 'You’ll stick with boring index funds.' },
    ],
  },
  {
    id: 'mlm', category: 'money', title: 'An “amazing opportunity”', random: { minAge: 19, maxAge: 60, cooldownDays: 1500, weight: () => 2 },
    body: (c) => `An old acquaintance invites you to join their “wellness business”. You just need to buy ${c.money(cost(c.g, 1500))} of starter stock and recruit friends.`,
    choices: [
      { id: 'join', label: 'Join', tone: 'risky', resolve: (c) => { pay(c, cost(c.g, 1500), 'MLM starter kit', 'lifestyle'); for (const r of playerRels(c.g).filter((x) => x.type === 'friend').slice(0, 3)) bond(c, otherId(r, c.p.id), -4, 'Tried to sell me supplements'); mood(c, 'mlm', 'Scammed by an MLM', -6, 60); return 'You sold almost nothing and annoyed your friends.'; } },
      { id: 'no', label: 'Politely decline', resolve: () => 'You recognised a pyramid scheme.' },
    ],
  },
  {
    id: 'headhunter', category: 'career', title: 'A recruiter calls', random: { minAge: 22, maxAge: 62, cooldownDays: 400, weight: (c) => (employed(c) && !c.p.job!.partTime && c.p.job!.performance > 65 && getCareer(c.p.job!.careerId) ? 5 : 0) },
    prepare: (c) => { const j = c.p.job!; const career = getCareer(j.careerId)!; const level = Math.min(career.levels.length - 1, j.level + (chance(c.g, 0.35) ? 1 : 0)); c.params.level = level; c.params.salary = Math.round(Math.max(j.salary * (1.12 + rand(c.g) * 0.15), careerSalary(c.g, career, level, c.p.cityId))); c.params.employer = employerName(c.g, career.industry, c.p.cityId); },
    body: (c) => { const career = getCareer(c.p.job!.careerId)!; return `A headhunter wants you for a ${career.levels[c.params.level].title} role at ${c.params.employer}, paying ${c.money(c.params.salary)} (you earn ${c.money(c.p.job!.salary)}).`; },
    choices: [
      { id: 'take', label: 'Take the new job', resolve: (c) => { const career = getCareer(c.p.job!.careerId)!; startJob(c.g, { id: 'hh', careerId: career.id, level: c.params.level, title: career.levels[c.params.level].title, employer: c.params.employer, cityId: c.p.cityId, salary: c.params.salary, hoursPerWeek: career.hours, remote: false, partTime: false, postedDay: c.g.day, expiresDay: c.g.day, benefits: true, competition: 0 }, c.params.salary, 25, false); return `You joined ${c.params.employer}.`; } },
      { id: 'leverage', label: 'Use it to negotiate a raise', tone: 'risky', resolve: (c) => { if (chance(c.g, 0.5)) { c.p.job!.salary = Math.round((c.p.job!.salary + c.params.salary) / 2); return `Your employer matched part of it: ${c.money(c.p.job!.salary)}.`; } if (c.p.job!.managerId) bond(c, c.p.job!.managerId, -8, 'Threatened to leave'); return 'Your manager called your bluff.'; } },
      { id: 'no', label: 'Stay loyal', resolve: (c) => { if (c.p.job!.managerId) bond(c, c.p.job!.managerId, 3); return 'You stayed put.'; } },
    ],
  },
  {
    id: 'cofounder', category: 'career', title: 'Start-up pitch', random: { minAge: 22, maxAge: 45, cooldownDays: 1500, weight: (c) => (skill(c.p, 'programming') > 40 || skill(c.p, 'business') > 40 ? 2.5 : 0) },
    body: (c) => `A talented friend wants you as co-founder of a tech start-up. You’d need to quit your job and invest ${c.money(cost(c.g, 15000))}.`,
    choices: [
      { id: 'join', label: 'Go all in', tone: 'risky', available: (c) => (canAfford(c.g, cost(c.g, 15000)) ? null : 'You don’t have the money.'), resolve: (c) => { if (employed(c)) { c.p.job = null; } const r = startBusiness(c.g, 'startup', `${pick(c.g, ['Nimbus', 'Quanta', 'Lattice', 'Kite', 'Orbital'])} Labs`, 'cash'); return r.ok ? 'You quit your job. Ramen for dinner, dreams for dessert.' : r.message; } },
      { id: 'angel', label: 'Invest a little, keep your job', available: (c) => (canAfford(c.g, cost(c.g, 3000)) ? null : 'You can’t spare it.'), resolve: (c) => { pay(c, cost(c.g, 3000), 'Angel investment', 'investments'); if (chance(c.g, 0.12)) c.g.scheduled.push({ day: c.g.day + randInt(c.g, 700, 2000), defId: 'angel_exit', params: {} }); return 'You wrote a small cheque. Most start-ups fail… but who knows?'; } },
      { id: 'no', label: 'Wish them luck', resolve: () => 'You stayed on the safe path.' },
    ],
  },
  {
    id: 'angel_exit', category: 'money', title: 'Your angel investment paid off!',
    auto: (c) => { const amt = cost(c.g, 3000) * randInt(c.g, 8, 40); gain(c, amt, 'Start-up acquisition payout', 'investments'); mood(c, 'angel', 'Investment jackpot', 12, 60); return `The start-up you backed was acquired. Your stake is worth ${c.money(amt)}!`; },
    body: () => '', choices: [],
  },
  {
    id: 'home_repair', category: 'money', title: 'Something broke at home', random: { minAge: 20, cooldownDays: 300, weight: (c) => (ownsHome(c) ? 6 : 0) },
    prepare: (c) => { c.params.what = pick(c.g, ['The roof is leaking', 'The boiler died', 'There’s damp in the walls', 'A pipe burst under the kitchen']); c.params.price = cost(c.g, randInt(c.g, 1200, 6000)); },
    body: (c) => `${c.params.what}. A proper repair costs ${c.money(c.params.price)}.`,
    choices: [
      { id: 'proper', label: 'Fix it properly', resolve: (c) => { pay(c, c.params.price, 'Home repair', 'housing'); const r = c.g.properties[c.g.residenceId!]; r.condition = clamp(r.condition + 4); return 'Fixed properly.'; } },
      { id: 'cheap', label: 'Cheap patch', tone: 'risky', resolve: (c) => { pay(c, c.params.price * 0.3, 'Quick home fix', 'housing'); const r = c.g.properties[c.g.residenceId!]; r.condition = clamp(r.condition - 4); return 'It’ll hold. Probably.'; } },
      { id: 'diy', label: 'DIY it', resolve: (c) => { const r = c.g.properties[c.g.residenceId!]; pay(c, c.params.price * 0.15, 'DIY materials', 'housing'); learn(c, 'mechanical', 3); c.g.week.usedHours += 10; if (chance(c.g, 0.3 + skill(c.p, 'mechanical') / 150)) { r.condition = clamp(r.condition + 2); return 'YouTube tutorials for the win.'; } r.condition = clamp(r.condition - 6); return 'You made it worse.'; } },
    ],
  },
  {
    id: 'unexpected_bill', category: 'money', title: 'Unexpected expense', random: { minAge: 18, cooldownDays: 200, weight: () => 7 },
    prepare: (c) => { c.params.what = pick(c.g, ['You cracked a tooth and need a crown', 'Your phone died beyond repair', 'Your laptop gave up', 'Your washing machine flooded the floor', 'You need new glasses']); c.params.price = cost(c.g, randInt(c.g, 300, 1500)); },
    body: (c) => `${c.params.what}. It will cost ${c.money(c.params.price)}.`,
    choices: [
      { id: 'pay', label: 'Pay it', resolve: (c) => { pay(c, c.params.price, 'Unexpected expense', 'expense'); return 'Sorted.'; } },
      { id: 'card', label: 'Put it on the credit card', available: (c) => (c.g.finances.creditCard && c.g.finances.creditCard.limit - c.g.finances.creditCard.balance > c.params.price ? null : 'No credit available.'), resolve: (c) => { c.g.finances.creditCard!.balance += c.params.price; return 'Charged to your card. Interest will follow.'; } },
      { id: 'skip', label: 'Go without', resolve: (c) => { mood(c, 'going_without', 'Making do', -5, 30); if (/tooth/.test(c.params.what)) health(c, -2); return 'You’ll make do.'; } },
    ],
  },
  {
    id: 'jury_duty', category: 'life', title: 'Jury summons', random: { minAge: 18, maxAge: 75, cooldownDays: 2000, weight: () => 1.5 },
    body: () => 'You’ve been summoned for jury duty — two weeks in court.',
    choices: [
      { id: 'serve', label: 'Serve', resolve: (c) => { c.g.week.usedHours += 30; learn(c, 'law', 3); mood(c, 'civic', 'Did my civic duty', 4, 30); return 'A fascinating, exhausting fraud trial.'; } },
      { id: 'dodge', label: 'Try to get out of it', tone: 'risky', resolve: (c) => { if (chance(c.g, 0.4)) return 'You were excused.'; pay(c, cost(c.g, 500), 'Fine for skipping jury duty', 'legal'); return 'The judge fined you.'; } },
    ],
  },
  {
    id: 'charity', category: 'life', title: 'A worthy cause', random: { minAge: 20, cooldownDays: 400, weight: (c) => (liquid(c.g) > cost(c.g, 5000) ? 4 : 0) },
    body: () => 'A local children’s hospital is fundraising for new equipment.',
    choices: [
      { id: 'big', label: 'Donate generously', resolve: (c) => { const amt = Math.round(Math.max(cost(c.g, 500), liquid(c.g) * 0.02)); pay(c, amt, 'Charity donation', 'charity'); mood(c, 'donated', 'Generous donation', 9, 45); stat(c.g, 'charity', amt); return `You gave ${c.money(amt)}. Your name is on the donor wall.`; } },
      { id: 'small', label: 'Give a little', resolve: (c) => { pay(c, cost(c.g, 50), 'Charity donation', 'charity'); mood(c, 'donated', 'Did my bit', 3, 14); return 'Every bit helps.'; } },
      { id: 'volunteer', label: 'Volunteer your time instead', resolve: (c) => { c.g.week.usedHours += 6; learn(c, 'charisma', 1); mood(c, 'volunteered', 'Volunteered', 6, 21); return 'You spent a Saturday helping.'; } },
      { id: 'no', label: 'Not this time', resolve: () => 'You walked past.' },
    ],
  },
  {
    id: 'midlife', category: 'life', title: 'Midlife reflection', random: { minAge: 40, maxAge: 55, once: true, weight: (c) => (c.p.happiness < 60 ? 6 : 2) },
    body: () => 'You look in the mirror and wonder: is this it?',
    choices: [
      { id: 'car', label: 'Buy something fast and shiny', available: (c) => (canAfford(c.g, cost(c.g, 40000), true) ? null : 'You can’t afford a sports car.'), resolve: (c) => { pay(c, cost(c.g, 40000), 'Midlife crisis purchase', 'lifestyle'); mood(c, 'midlife_car', 'Feeling young again', 12, 120); return 'You bought a convertible. Your family rolled their eyes.'; } },
      { id: 'sabbatical', label: 'Take a sabbatical to travel', available: (c) => (canAfford(c.g, cost(c.g, 8000)) ? null : 'You can’t afford it.'), resolve: (c) => { pay(c, cost(c.g, 8000), 'Sabbatical travels', 'travel'); stress(c, -30); mood(c, 'sabbatical', 'Life-changing sabbatical', 15, 180); if (employed(c) && chance(c.g, 0.4)) { c.p.job!.performance -= 10; } return 'Three months of perspective.'; } },
      { id: 'hobby', label: 'Start a meaningful new hobby', resolve: (c) => { c.g.habits.hobbyHours += 3; c.g.habits.hobby = pick(c.g, ['music', 'art', 'cooking', 'writing'] as const); mood(c, 'new_hobby', 'Rediscovered passion', 8, 120); return `You took up ${c.g.habits.hobby}.`; } },
      { id: 'therapy', label: 'Talk to a therapist', resolve: (c) => { pay(c, cost(c.g, 600), 'Therapy sessions', 'health'); stress(c, -15); c.p.personality.neuroticism = clamp(c.p.personality.neuroticism - 4); return 'You found a new sense of purpose.'; } },
    ],
  },
  {
    id: 'tax_audit', category: 'money', title: 'Tax audit', random: { minAge: 22, cooldownDays: 2500, weight: (c) => (Object.keys(c.g.businesses).length ? 3 : (c.p.job?.salary ?? 0) > cost(c.g, 150000) ? 2 : 0.4) },
    body: () => 'The tax authority has selected your returns for an audit.',
    choices: [
      { id: 'cooperate', label: 'Cooperate fully', resolve: (c) => { if (chance(c.g, 0.6)) return 'Everything checked out.'; const amt = cost(c.g, randInt(c.g, 500, 4000)); pay(c, amt, 'Back taxes', 'tax'); return `You owed ${c.money(amt)} in back taxes.`; } },
      { id: 'accountant', label: 'Hire a tax accountant', resolve: (c) => { pay(c, cost(c.g, 1200), 'Tax accountant', 'tax'); return 'Your accountant handled it. No penalties.'; } },
      { id: 'ignore', label: 'Ignore the letters', tone: 'bad', resolve: (c) => { const amt = cost(c.g, randInt(c.g, 3000, 10000)); pay(c, amt, 'Tax penalties', 'tax'); stress(c, 10); return `Penalties piled up: ${c.money(amt)}.`; } },
    ],
  },
  {
    id: 'burglary', category: 'life', title: 'Break-in!', random: { minAge: 18, cooldownDays: 1500, weight: (c) => { const r = c.g.residenceId ? c.g.properties[c.g.residenceId] : null; if (!r || r.ownership === 'family') return 0; const hood = getCity(r.cityId).neighborhoods.find((n) => n.name === r.neighborhood); return (100 - (hood?.safety ?? 70)) / 15; } },
    prepare: (c) => { c.params.loss = cost(c.g, randInt(c.g, 800, 4000)); },
    body: (c) => `You come home to a smashed window. Electronics and valuables worth ${c.money(c.params.loss)} are gone.`,
    choices: [
      { id: 'police', label: 'Report it and claim insurance', resolve: (c) => { const insured = c.g.properties[c.g.residenceId!].ownership === 'owned'; mood(c, 'burgled', 'Home was burgled', -10, 60); if (insured) { pay(c, cost(c.g, 250), 'Insurance excess', 'insurance'); return 'Insurance covered most of it.'; } pay(c, c.params.loss, 'Replacing stolen items', 'expense'); return 'Renters don’t have contents insurance here. You replaced the essentials.'; } },
      { id: 'alarm', label: 'Install an alarm system', resolve: (c) => { pay(c, cost(c.g, 900) + c.params.loss * 0.5, 'Alarm system & replacements', 'housing'); mood(c, 'burgled', 'Home was burgled', -6, 45); c.g.cooldowns['ev_burglary'] = c.g.day + 5000; return 'You feel safer now.'; } },
    ],
  },
  {
    id: 'old_friend', category: 'social', title: 'A voice from the past', random: { minAge: 22, cooldownDays: 900, weight: (c) => (playerRels(c.g).some((r) => r.type === 'acquaintance' && r.bond < 20 && c.g.day - r.lastInteractionDay > 700) ? 4 : 0) },
    prepare: (c) => { const r = playerRels(c.g).filter((x) => x.type === 'acquaintance' && x.bond < 20 && c.g.day - x.lastInteractionDay > 700)[0]; c.params.npcId = otherId(r, c.p.id); c.npc = c.g.people[c.params.npcId]; },
    body: (c) => `${c.npc!.firstName}, whom you haven’t spoken to in years, messages you out of the blue: “Coffee sometime?”`,
    choices: [
      { id: 'meet', label: 'Meet up', resolve: (c) => { bond(c, c.params.npcId, 15, 'Reconnected after years'); mood(c, 'reconnect', 'Reconnected with an old friend', 6, 20); return 'Like no time had passed.'; } },
      { id: 'ignore', label: 'Leave them on read', resolve: (c) => { bond(c, c.params.npcId, -5); return 'Some doors stay closed.'; } },
    ],
  },
  {
    id: 'market_crash', category: 'money', title: 'Markets are crashing', random: { minAge: 18, cooldownDays: 365, weight: (c) => (c.g.economy.phase === 'recession' && portfolioValue(c.g) > cost(c.g, 2000) ? 25 : 0) },
    body: (c) => `Stocks are in free-fall. Your portfolio is worth ${c.money(portfolioValue(c.g))} and dropping daily.`,
    choices: [
      { id: 'panic', label: 'Sell everything now', tone: 'risky', resolve: (c) => { for (const sym of Object.keys(c.g.finances.holdings)) sellStock(c.g, sym, 1); mood(c, 'panic_sold', 'Panic-sold investments', -5, 30); return 'You sold at the bottom. At least you can sleep.'; } },
      { id: 'hold', label: 'Hold and wait it out', resolve: (c) => { stress(c, 5); return 'You stopped checking the app.'; } },
      { id: 'buy', label: 'Buy the dip', available: (c) => (liquid(c.g) > cost(c.g, 3000) ? null : 'No spare cash.'), tone: 'risky', resolve: (c) => buyStock(c.g, 'WIDX', Math.round(liquid(c.g) * 0.2)).message + ' Fortune favours the brave… usually.' },
    ],
  },
  {
    id: 'scam_call', category: 'money', title: 'An urgent phone call', random: { minAge: 60, cooldownDays: 700, weight: () => 4 },
    body: () => '“This is your bank’s fraud department. Your account is compromised — please confirm your details to secure your money.”',
    choices: [
      { id: 'give', label: 'Give them your details', tone: 'bad', resolve: (c) => { const loss = Math.min(liquid(c.g), cost(c.g, randInt(c.g, 1500, 8000))); pay(c, loss, 'Lost to phone scam', 'expense'); mood(c, 'scammed', 'Scammed', -15, 90); return `It was a scam. You lost ${c.money(loss)}.`; } },
      { id: 'hangup', label: 'Hang up and call your bank', resolve: () => 'The bank confirmed it was a scam. Well done.' },
    ],
  },
  {
    id: 'fall', category: 'health', title: 'A bad fall', random: { minAge: 70, cooldownDays: 600, weight: (c) => (c.p.health.fitness < 40 ? 6 : 2) },
    body: () => 'You slipped on the stairs and landed badly on your hip.',
    choices: [
      { id: 'hospital', label: 'Go to hospital', resolve: (c) => { c.p.health.conditions.push({ id: 'broken_bone', onsetDay: c.g.day, severity: 60, diagnosed: true, treated: true, treatmentCost: 0 }); health(c, -6); pay(c, cost(c.g, 2500) * (c.g.finances.healthInsurance === 'none' ? 1 : 0.3), 'Hospital treatment', 'health'); return 'A fractured hip. Weeks of rehabilitation.'; } },
      { id: 'tough', label: 'Tough it out', tone: 'risky', resolve: (c) => { health(c, -12); return 'The pain didn’t go away. You should have gone.'; } },
    ],
  },
  {
    id: 'grandkids_visit', category: 'family', title: 'The grandchildren are visiting', random: { minAge: 55, cooldownDays: 200, weight: (c) => (childrenOf(c.g, c.p).some((k) => k.childrenIds.length) ? 6 : 0) },
    body: () => 'Your grandchildren are coming for the weekend.',
    choices: [
      { id: 'spoil', label: 'Spoil them rotten', resolve: (c) => { pay(c, cost(c.g, 200), 'Treats for the grandkids', 'family'); for (const k of childrenOf(c.g, c.p).flatMap((x) => x.childrenIds)) bond(c, k, 8, 'Best weekend at grandma & grandpa’s'); mood(c, 'grandkids', 'Weekend with grandchildren', 10, 14); return 'Ice cream for breakfast. Don’t tell their parents.'; } },
      { id: 'teach', label: 'Teach them something you love', resolve: (c) => { for (const k of childrenOf(c.g, c.p).flatMap((x) => x.childrenIds)) bond(c, k, 6, 'Taught me something special'); mood(c, 'grandkids', 'Passing on wisdom', 9, 14); return 'They hung on your every word.'; } },
    ],
  },
  {
    id: 'found_wallet', category: 'life', title: 'A lost wallet', random: { minAge: 8, cooldownDays: 2000, weight: () => 2 },
    prepare: (c) => { c.params.cash = cost(c.g, randInt(c.g, 40, 300)); },
    body: (c) => `You find a wallet on the pavement with ${c.money(c.params.cash)} in cash and an ID card.`,
    choices: [
      { id: 'return', label: 'Return it to the owner', resolve: (c) => { mood(c, 'good_deed', 'Did the right thing', 6, 14); if (chance(c.g, 0.4)) { const n = meetPerson(c.g, 'You returned their wallet', { minAge: 20, maxAge: 70 }); bond(c, n.id, 20); return `${n.firstName} was so grateful they insisted on buying you dinner.`; } return 'The owner was very grateful.'; } },
      { id: 'keep', label: 'Keep the cash', tone: 'bad', resolve: (c) => { gain(c, c.params.cash, 'Found cash'); mood(c, 'guilty', 'Guilty conscience', -4, 21); return 'Easy money. Your conscience disagrees.'; } },
      { id: 'police', label: 'Hand it to the police', resolve: (c) => { mood(c, 'good_deed', 'Did the right thing', 4, 10); return 'Job done.'; } },
    ],
  },
  {
    id: 'stranger_help', category: 'life', title: 'Someone needs help', random: { minAge: 12, cooldownDays: 900, weight: () => 2 },
    body: () => 'An elderly man collapses in the street in front of you.',
    choices: [
      { id: 'help', label: 'Help him and call an ambulance', resolve: (c) => { mood(c, 'hero', 'Helped a stranger', 8, 30); learn(c, 'medicine', 1); if (chance(c.g, 0.15)) { c.p.fame = clamp(c.p.fame + 3); return 'He survived — and the local news called you a hero.'; } return 'Paramedics said you made a difference.'; } },
      { id: 'walk', label: 'Assume someone else will help', resolve: (c) => { mood(c, 'bystander', 'Walked past', -6, 21); return 'You think about it for days.'; } },
    ],
  },
  {
    id: 'viral_project', category: 'career', title: 'Your work goes viral', random: { minAge: 14, cooldownDays: 1200, weight: (c) => { const best = Math.max(skill(c.p, 'programming'), skill(c.p, 'writing'), skill(c.p, 'art'), skill(c.p, 'music')); return best > 55 ? (best - 50) / 10 : 0; } },
    body: () => 'Something you made and shared online has exploded — millions of views overnight.',
    choices: [
      { id: 'monetise', label: 'Monetise it', resolve: (c) => { const amt = cost(c.g, randInt(c.g, 2000, 15000)); gain(c, amt, 'Viral content income', 'income'); c.p.fame = clamp(c.p.fame + 8); mood(c, 'viral', 'Went viral', 10, 30); return `You earned ${c.money(amt)} and gained a following.`; } },
      { id: 'enjoy', label: 'Enjoy the moment', resolve: (c) => { c.p.fame = clamp(c.p.fame + 5); mood(c, 'viral', 'Went viral', 12, 30); return 'Your fifteen minutes of fame.'; } },
    ],
  },
  {
    id: 'award', category: 'career', title: 'Industry award', random: { minAge: 25, cooldownDays: 1500, weight: (c) => (employed(c) && c.p.job!.performance > 85 ? 4 : 0) },
    body: (c) => `You’ve been nominated for an industry award for your work as ${c.p.job!.title}.`,
    choices: [
      { id: 'attend', label: 'Attend the ceremony', resolve: (c) => { if (chance(c.g, 0.45)) { c.p.job!.salary = Math.round(c.p.job!.salary * 1.05); c.p.fame = clamp(c.p.fame + 4); mood(c, 'award', 'Won an award', 14, 60); stat(c.g, 'awards'); log(c.g, '🏆 You won an industry award!', 'career', 3); return 'You WON! Your employer gave you a bonus raise.'; } mood(c, 'nominated', 'Nominated for an award', 5, 30); return 'You didn’t win, but the nomination raised your profile.'; } },
      { id: 'skip', label: 'Skip it — awards are vanity', resolve: () => 'You stayed home.' },
    ],
  },
  {
    id: 'neighbour_noise', category: 'life', title: 'Noisy neighbours', random: { minAge: 18, cooldownDays: 700, weight: (c) => { const r = c.g.residenceId ? c.g.properties[c.g.residenceId] : null; return r && ['apartment', 'studio', 'condo'].includes(r.kind) ? 4 : 0; } },
    prepare: (c) => { const n = meetPerson(c.g, 'Your neighbour', { minAge: 20, maxAge: 70, tags: ['neighbor'] }); c.params.npcId = n.id; c.npc = n; },
    body: (c) => `Your neighbour ${c.npc!.firstName} has been playing loud music until 3am every night.`,
    choices: [
      { id: 'talk', label: 'Knock and talk nicely', resolve: (c) => { if (chance(c.g, 0.6)) { bond(c, c.params.npcId, 10, 'Talked it out nicely'); return 'They apologised. You might even become friends.'; } bond(c, c.params.npcId, -5); return 'They slammed the door.'; } },
      { id: 'complain', label: 'Complain to the landlord', resolve: (c) => { bond(c, c.params.npcId, -15, 'Reported me to the landlord'); return 'It stopped. They glare at you in the hallway.'; } },
      { id: 'earplugs', label: 'Buy earplugs', resolve: (c) => { pay(c, cost(c.g, 15), 'Earplugs', 'expense'); mood(c, 'bad_sleep', 'Sleeping badly', -4, 30); return 'You adapted. Sort of.'; } },
    ],
  },
  {
    id: 'reunion', category: 'social', title: 'Class reunion', random: { minAge: 28, maxAge: 65, cooldownDays: 3000, weight: () => 2 },
    body: () => 'Your old school is holding a reunion.',
    choices: [
      { id: 'go', label: 'Go', resolve: (c) => { const n = meetPerson(c.g, 'Old classmate (reunion)', { minAge: c.age - 1, maxAge: c.age + 1, romantic: !c.p.partnerId && chance(c.g, 0.4) }); bond(c, n.id, 12); mood(c, 'reunion', 'Class reunion', 5, 14); return `You reconnected with ${n.firstName}, who now works as ${n.job ? n.job.title.toLowerCase() : 'between jobs'}.`; } },
      { id: 'skip', label: 'Skip it', resolve: () => 'Some things are better left in the past.' },
    ],
  },
  {
    id: 'health_scare', category: 'health', title: 'Screening invitation', random: { minAge: 40, cooldownDays: 1500, weight: () => 3 },
    body: () => 'Your doctor’s office invites you for a free screening.',
    choices: [
      { id: 'go', label: 'Go to the screening', resolve: (c) => { const found = c.p.health.conditions.filter((x) => !x.diagnosed); for (const x of found) x.diagnosed = true; return found.length ? `The screening found: ${found.map((x) => x.id.replace('_', ' ')).join(', ')}. Early detection matters — treat it on the Character page.` : 'All clear!'; } },
      { id: 'skip', label: 'Skip it', resolve: () => 'You’re sure you’re fine.' },
    ],
  },
  {
    id: 'lottery_win_small', category: 'money', title: 'Lucky day', random: { minAge: 18, cooldownDays: 3000, weight: (c) => (c.p.traits.includes('lucky') ? 3 : 0.5) },
    prepare: (c) => { c.params.amount = cost(c.g, randInt(c.g, 200, 2500)); },
    body: (c) => `A scratch card your friend gave you as a joke wins ${c.money(c.params.amount)}!`,
    choices: [
      { id: 'save', label: 'Save it', resolve: (c) => { gain(c, c.params.amount, 'Scratch card win'); c.g.finances.savings += Math.min(c.g.finances.checking, c.params.amount); c.g.finances.checking -= Math.min(c.g.finances.checking, c.params.amount); return 'Straight into savings.'; } },
      { id: 'splurge', label: 'Treat yourself', resolve: (c) => { mood(c, 'splurge', 'Treated myself', 8, 14); return 'You blew it on something fun.'; } },
      { id: 'share', label: 'Share with your friend', resolve: (c) => { gain(c, c.params.amount / 2, 'Half a scratch card win'); const f = playerRels(c.g).find((r) => ['friend', 'bestFriend'].includes(r.type)); if (f) bond(c, otherId(f, c.p.id), 10, 'Shared a lucky win'); return 'Fair is fair.'; } },
    ],
  },
  {
    id: 'storm', category: 'life', title: 'Severe storm', random: { minAge: 18, cooldownDays: 2500, weight: (c) => (ownsHome(c) ? 1.5 : 0) },
    prepare: (c) => { c.params.damage = cost(c.g, randInt(c.g, 3000, 20000)); },
    body: (c) => `A violent storm tore through ${getCity(c.p.cityId).name}. Your home suffered ${c.money(c.params.damage)} of damage.`,
    choices: [
      { id: 'insurance', label: 'Claim on home insurance', resolve: (c) => { pay(c, cost(c.g, 500), 'Insurance excess', 'insurance'); mood(c, 'storm', 'Storm damage', -6, 30); return 'Your insurer paid for the repairs.'; } },
      { id: 'self', label: 'Pay for premium repairs and upgrades', resolve: (c) => { pay(c, c.params.damage * 1.3, 'Storm repairs & upgrades', 'housing'); const r = c.g.properties[c.g.residenceId!]; r.condition = clamp(r.condition + 10); return 'Rebuilt better than before.'; } },
    ],
  },
  {
    id: 'car_stolen', category: 'life', title: 'Your car is gone', random: { minAge: 18, cooldownDays: 3000, weight: (c) => (primaryCar(c.g) ? 1 : 0) },
    body: (c) => `You walk outside and your ${primaryCar(c.g)!.name} has been stolen.`,
    choices: [
      { id: 'report', label: 'Report it and claim', resolve: (c) => { const v = primaryCar(c.g)!; if (v.insured) { gain(c, v.value * 0.85, 'Insurance payout for stolen car'); delete c.g.vehicles[v.id]; return 'Insurance paid out the market value.'; } delete c.g.vehicles[v.id]; mood(c, 'car_stolen', 'Car stolen (uninsured)', -15, 60); return 'Without insurance, it’s simply gone.'; } },
    ],
  },
  {
    id: 'promotion_rival', category: 'career', title: 'Office politics', random: { minAge: 22, maxAge: 65, cooldownDays: 600, weight: (c) => (employed(c) && (c.p.job!.colleagueIds.length > 0) ? 4 : 0) },
    prepare: (c) => { c.params.npcId = pick(c.g, c.p.job!.colleagueIds.filter((id) => c.g.people[id])) ?? c.p.job!.colleagueIds[0]; c.npc = c.g.people[c.params.npcId]; },
    valid: (c) => !!c.p.job && !!c.g.people[c.params.npcId ?? ''] || true,
    body: (c) => `Your colleague ${c.npc?.firstName ?? 'a coworker'} presented your idea to the boss as their own.`,
    choices: [
      { id: 'confront', label: 'Confront them privately', resolve: (c) => { bond(c, c.params.npcId, -10, 'Confronted about stealing credit'); if (chance(c.g, 0.5)) return 'They grudgingly admitted it and credited you in the next meeting.'; return 'They denied everything.'; } },
      { id: 'boss', label: 'Tell your manager', tone: 'risky', resolve: (c) => { bond(c, c.params.npcId, -20, 'Went to the boss about me'); if (chance(c.g, 0.55)) { c.p.job!.performance = clamp(c.p.job!.performance + 5); return 'Your manager believed you.'; } c.p.job!.performance = clamp(c.p.job!.performance - 3); return 'Your manager thought you were being petty.'; } },
      { id: 'let', label: 'Let it go', resolve: (c) => { mood(c, 'credit_stolen', 'Someone took credit for my work', -5, 21); return 'You’ll be more careful next time.'; } },
    ],
  },
  {
    id: 'office_romance', category: 'love', title: 'Chemistry at work', random: { minAge: 20, maxAge: 55, cooldownDays: 1500, weight: (c) => (employed(c) && !c.p.partnerId ? 2 : 0) },
    prepare: (c) => { const n = meetPerson(c.g, 'Colleague', { romantic: true, tags: ['colleague'] }); c.params.npcId = n.id; c.npc = n; c.p.job!.colleagueIds.push(n.id); },
    body: (c) => `There’s undeniable chemistry between you and ${c.npc!.firstName} from the office.`,
    choices: [
      { id: 'ask', label: 'Ask them out', tone: 'risky', resolve: (c) => { const r = ensureRel(c.g, c.p.id, c.params.npcId); if (chance(c.g, 0.55)) { r.type = 'dating'; r.romance = 35; c.p.partnerId = c.params.npcId; c.npc!.partnerId = c.p.id; mood(c, 'new_romance', 'Office romance', 10, 30); stat(c.g, 'relationships'); return 'They said yes. Keep it professional at work…'; } r.bond -= 5; mood(c, 'awkward', 'Awkward at work', -6, 30); return 'They declined. Mondays are awkward now.'; } },
      { id: 'professional', label: 'Keep it professional', resolve: (c) => { bond(c, c.params.npcId, 6); return 'A good working relationship.'; } },
    ],
  },
  {
    id: 'retirement_hobby', category: 'life', title: 'Retirement plans', random: { minAge: 60, once: true, weight: (c) => (c.p.retired ? 15 : 0) },
    body: () => 'With so much free time, what will you do with your retirement?',
    choices: [
      { id: 'travel', label: 'See the world', resolve: (c) => { c.g.flags.retirementPlan = 'travel'; mood(c, 'retire_plan', 'Excited about retirement travels', 6, 120); return 'Check the World Map — the planet awaits.'; } },
      { id: 'garden', label: 'Garden and grandchildren', resolve: (c) => { c.g.habits.hobbyHours += 6; mood(c, 'retire_plan', 'Peaceful retirement', 8, 120); return 'A quiet, contented life.'; } },
      { id: 'volunteer', label: 'Volunteer in the community', resolve: (c) => { c.g.habits.socialHours += 4; mood(c, 'retire_plan', 'Purposeful retirement', 9, 180); return 'You found a new purpose.'; } },
      { id: 'learn', label: 'Go back to school', resolve: (c) => { c.g.habits.studyHours += 4; c.p.attributes.intelligence = clamp(c.p.attributes.intelligence + 1); return 'Never too old to learn.'; } },
    ],
  },
  {
    id: 'stranger_romance', category: 'love', title: 'A chance encounter', random: { minAge: 18, maxAge: 70, cooldownDays: 500, weight: (c) => (!c.p.partnerId ? 3 + c.g.habits.socialHours / 4 : 0) },
    prepare: (c) => { const n = meetPerson(c.g, pick(c.g, ['Met in a bookshop', 'Met on the train', 'Met at a café', 'Met at a friend’s barbecue']), { romantic: true }); c.params.npcId = n.id; c.npc = n; },
    body: (c) => `You strike up a conversation with ${c.npc!.firstName} (${ageOf(c.g, c.npc!)}, ${c.npc!.job?.title.toLowerCase() ?? 'between jobs'}). There’s a spark.`,
    choices: [
      { id: 'number', label: 'Ask for their number', resolve: (c) => { const r = ensureRel(c.g, c.p.id, c.params.npcId); r.romance = 25; r.bond = 20; return `${c.npc!.firstName} gave you their number. Ask them on a date from Relationships.`; } },
      { id: 'wave', label: 'Smile and move on', resolve: () => 'Some moments are just moments.' },
    ],
  },
]);

function split(c: Ctx, livesWith: 'mother' | 'father' | 'both'): string {
  const f = c.g.people[c.p.fatherId!];
  const m = c.g.people[c.p.motherId!];
  f.partnerId = null; m.partnerId = null; f.married = false; m.married = false;
  c.g.flags.parentsSeparated = true;
  if (livesWith === 'mother') { f.householdWithPlayer = false; bond(c, f.id, -10, 'You chose to live with your mother'); bond(c, m.id, 5); }
  else if (livesWith === 'father') { m.householdWithPlayer = false; bond(c, m.id, -10, 'You chose to live with your father'); bond(c, f.id, 5); }
  else { f.householdWithPlayer = false; }
  mood(c, 'parents_divorce', 'Parents divorced', -15, 240);
  log(c.g, 'Your parents divorced.', 'family', 3);
  return livesWith === 'both' ? 'You split your time between two homes.' : `You live with your ${livesWith}.`;
}

void fullName; void getRel; void createPerson; void birthDayForAge; void stress;
