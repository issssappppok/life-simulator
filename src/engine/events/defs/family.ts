// Love, family and social-circle events.
import { register, type Ctx } from '../engine';
import { bond, cap, gain, he, him, his, mood, pay, romance, stress } from '../helpers';
import { chance, pick, rand, randInt } from '../../rng';
import { clamp } from '../../util';
import { getCity } from '../../data/world';
import {
  ageOf, canAfford, childrenOf, cost, ensureRel, fullName, getRel, liquid, livesWithParents, log, partnerOf, remember, stat,
} from '../../systems/core';
import { adoptChild, birthCost, conceive, createBaby, sendChildToUniversity } from '../../systems/family';
import { endRomance, relationLabel } from '../../systems/relationships';
import { leaveJob } from '../../systems/career';
import { netWorth } from '../../systems/finance';
import { getCountry } from '../../data/world';

const npcName = (c: Ctx) => c.npc?.firstName ?? 'They';

register([
  {
    id: 'pregnancy_news', category: 'family', title: 'Pregnancy test',
    valid: (c) => !!c.g.people[c.params.carrierId]?.pregnancy,
    body: (c) => {
      const carrier = c.g.people[c.params.carrierId];
      return carrier.id === c.p.id ? 'Two lines. You’re pregnant! The baby is due in about seven months.' : `${carrier.firstName} is pregnant! The baby is due in about seven months.`;
    },
    choices: [
      { id: 'celebrate', label: 'Celebrate and tell the family', tone: 'good', resolve: (c) => { mood(c, 'expecting', 'Expecting a baby', 15, 120); for (const id of [c.p.fatherId, c.p.motherId]) bond(c, id ?? undefined, 6, 'Thrilled about the pregnancy news'); if (c.p.partnerId) romance(c, c.p.partnerId, 8); return 'Everyone is overjoyed.'; } },
      { id: 'quiet', label: 'Keep it quiet for now', resolve: (c) => { mood(c, 'expecting', 'Expecting a baby', 10, 120); return 'You keep the secret between the two of you for now.'; } },
      { id: 'nursery', label: 'Start preparing a nursery', available: (c) => (canAfford(c.g, cost(c.g, 1500)) ? null : 'You can’t afford it.'), resolve: (c) => { pay(c, cost(c.g, 1500), 'Nursery & baby gear', 'family'); mood(c, 'nesting', 'Getting ready for the baby', 12, 120); return 'A crib, a pram and far too many tiny socks.'; } },
    ],
  },
  {
    id: 'surprise_pregnancy', category: 'family', title: 'An unexpected surprise',
    valid: (c) => !!c.g.people[c.params.carrierId] && !c.g.people[c.params.carrierId].pregnancy,
    body: (c) => {
      const carrier = c.g.people[c.params.carrierId];
      return `${carrier.id === c.p.id ? 'You are' : `${carrier.firstName} is`} pregnant — and it wasn’t planned. You need to talk about what happens next.`;
    },
    choices: [
      { id: 'keep', label: 'Keep the baby', resolve: (c) => { conceive(c.g, c.g.people[c.params.carrierId], c.g.people[c.params.otherId], false); stress(c, 10); return 'Ready or not, you’re going to be a parent.'; } },
      { id: 'notready', label: 'Decide together you’re not ready', resolve: (c) => { const other = c.params.carrierId === c.p.id ? c.params.otherId : c.params.carrierId; romance(c, other, -6); mood(c, 'hard_decision', 'A hard decision', -8, 45); return 'It was a difficult conversation, but you made the choice together.'; } },
    ],
  },
  {
    id: 'birth', category: 'family', title: (c) => (c.params.twins ? 'Twins are born!' : 'A baby is born!'),
    valid: (c) => !!c.g.people[c.params.carrierId]?.pregnancy,
    prepare: (c) => { c.params.gender = chance(c.g, 0.51) ? 'male' : 'female'; c.params.gender2 = chance(c.g, 0.51) ? 'male' : 'female'; },
    body: (c) => `After a long night at the hospital, ${c.params.twins ? 'your twins have' : `your baby ${c.params.gender === 'male' ? 'boy' : 'girl'} has`} arrived healthy and loud. What will you name ${c.params.twins ? 'the first one' : 'them'}?`,
    input: (c) => ({ label: 'Baby’s name', default: c.params.gender === 'male' ? pick(c.g, ['Noah', 'Adam', 'Leo', 'Elias', 'Yanis', 'Omar', 'Lucas', 'Sami']) : pick(c.g, ['Lina', 'Sofia', 'Amira', 'Emma', 'Nour', 'Maya', 'Ines', 'Lea']) }),
    choices: [
      { id: 'welcome', label: 'Welcome to the world', tone: 'good', resolve: (c, input) => {
        const name = (input ?? '').trim() || 'Baby';
        const baby = createBaby(c.g, c.params.carrierId, c.params.otherId, name, c.params.gender);
        let twinText = '';
        if (c.params.twins) {
          c.g.people[c.params.carrierId].pregnancy = { dueDay: c.g.day, otherParentId: c.params.otherId, conceivedDay: c.g.day };
          const twin = createBaby(c.g, c.params.carrierId, c.params.otherId, c.params.gender2 === 'male' ? 'Sami' : 'Sara', c.params.gender2);
          twinText = ` and ${twin.firstName}`;
        }
        pay(c, birthCost(c.g), 'Hospital birth costs', 'health');
        mood(c, 'newborn', 'New baby!', 20, 90);
        stress(c, 10);
        const country = getCountry(getCity(c.p.cityId).countryId);
        if (c.p.job && !c.p.job.businessId) c.g.flags.parentalLeaveUntil = c.g.day + Math.min(country.parentalLeaveWeeks, 26) * 7;
        c.g.scheduled.push({ day: c.g.day + 21, defId: 'childcare_plan', params: { childId: baby.id } });
        log(c.g, `👶 ${baby.firstName}${twinText} ${twinText ? 'were' : 'was'} born!`, 'family', 3);
        return `${baby.firstName}${twinText} — welcome to the family.${country.parentalLeaveWeeks ? ` You have ${Math.min(country.parentalLeaveWeeks, 26)} weeks of parental leave.` : ''}`;
      } },
    ],
  },
  {
    id: 'childcare_plan', category: 'family', title: 'Who will look after the baby?',
    body: (c) => `${c.npc?.firstName ?? 'The baby'} needs care while you work. Each option has trade-offs in money, time and career.`,
    choices: (c) => {
      const partner = partnerOf(c.g, c.p);
      const gp = [c.p.fatherId, c.p.motherId].map((id) => (id ? c.g.people[id] : null)).find((x) => x?.alive && x.cityId === c.p.cityId && ageOf(c.g, x) < 78);
      return [
        { id: 'daycare', label: 'Daycare', hint: `${c.money(cost(c.g, 1100))}/month per child`, resolve: (cc) => { cc.g.flags.childcare = 'daycare'; return 'You found a daycare with a waiting list… and a spot opened up.'; } },
        { id: 'nanny', label: 'Hire a nanny', hint: `${c.money(cost(c.g, 900))}/month per child + more flexibility`, resolve: (cc) => { cc.g.flags.childcare = 'nanny'; return 'A warm, experienced nanny joins the household.'; } },
        { id: 'grandparents', label: `Ask ${gp ? gp.firstName : 'grandparents'} to help`, available: () => (gp ? null : 'No grandparents nearby.'), hint: 'Free — if they agree.', resolve: (cc) => { const r = getRel(cc.g, cc.p.id, gp!.id); if ((r?.bond ?? 0) > 30 && chance(cc.g, 0.75)) { cc.g.flags.childcare = 'grandparents'; bond(cc, gp!.id, 6, 'Helping with the baby'); return `${gp!.firstName} is delighted to help.`; } cc.g.flags.childcare = 'daycare'; return `${gp!.firstName} said no. You signed up for daycare instead.`; } },
        { id: 'me', label: 'Stay home yourself', hint: 'Leave your job; bond deeply with your child.', resolve: (cc) => { if (cc.p.job && !cc.p.job.businessId) leaveJob(cc.g, 'Became a stay-at-home parent', false); cc.g.flags.childcare = 'home'; cc.g.parenting.hoursPerWeek = Math.max(cc.g.parenting.hoursPerWeek, 30); return 'You’re now a full-time parent.'; } },
        { id: 'partner', label: `${partner?.firstName ?? 'Your partner'} stays home`, available: () => (partner && getRel(c.g, c.p.id, partner.id)?.livingTogether ? null : 'You don’t live with a partner.'), resolve: (cc) => { if (partner!.job) { partner!.job = null; } cc.g.flags.childcare = 'partnerHome'; romance(cc, partner!.id, 2); return `${partner!.firstName} will stay home with the baby. Your household now runs on one income.`; } },
      ];
    },
  },
  {
    id: 'adoption_match', category: 'family', title: 'Adoption match',
    prepare: (c) => { c.params.childAge = randInt(c.g, 0, 7); c.params.gender = chance(c.g, 0.5) ? 'boy' : 'girl'; },
    body: (c) => `The agency has matched you with a ${c.params.childAge === 0 ? 'baby' : `${c.params.childAge}-year-old`} ${c.params.gender}. You can give ${c.params.gender === 'boy' ? 'him' : 'her'} a new name or keep the one ${c.params.gender === 'boy' ? 'he' : 'she'} has.`,
    input: (c) => ({ label: 'Child’s name', default: c.params.gender === 'boy' ? pick(c.g, ['Daniel', 'Malik', 'Theo', 'Jamal']) : pick(c.g, ['Aya', 'Grace', 'Zoe', 'Mila']) }),
    choices: [
      { id: 'welcome', label: 'Welcome them home', tone: 'good', resolve: (c, input) => { const ch = adoptChild(c.g, c.params.childAge, (input ?? '').trim() || 'Sam'); ch.gender = c.params.gender === 'boy' ? 'male' : 'female'; return `${ch.firstName} is part of your family now.`; } },
      { id: 'wait', label: 'Wait for another match', resolve: (c) => { c.g.scheduled.push({ day: c.g.day + randInt(c.g, 90, 240), defId: 'adoption_match', params: {} }); return 'The agency will keep looking.'; } },
      { id: 'withdraw', label: 'Withdraw your application', resolve: (c) => { c.g.flags.adoptionPending = false; return 'You withdrew from the adoption process.'; } },
    ],
  },
  {
    id: 'wedding', category: 'love', title: 'Planning the wedding',
    valid: (c) => getRel(c.g, c.p.id, c.params.npcId)?.type === 'engaged',
    body: (c) => `You and ${npcName(c)} are ready to get married. What kind of wedding do you want? (A prenuptial agreement protects your assets if you ever divorce — but ${npcName(c)} may be hurt that you asked.)`,
    choices: (c) => {
      const opts: [string, string, number, number][] = [['courthouse', 'Courthouse ceremony', 600, 4], ['small', 'Small wedding with close family', 9000, 10], ['traditional', 'Traditional wedding', 28000, 15], ['lavish', 'Lavish destination wedding', 90000, 20]];
      const list = opts.map(([id, label, price, joy]) => ({
        id, label, hint: c.money(cost(c.g, price)), available: (cc: Ctx) => (canAfford(cc.g, cost(cc.g, price), true) ? null : 'You can’t afford it.'),
        resolve: (cc: Ctx) => marry(cc, cost(cc.g, price), joy, false),
      }));
      list.push({ id: 'prenup', label: 'Small wedding + ask for a prenup', hint: c.money(cost(c.g, 9000) + cost(c.g, 2500)), available: (cc: Ctx) => (canAfford(cc.g, cost(cc.g, 11500), true) ? null : 'You can’t afford it.'), resolve: (cc: Ctx) => marry(cc, cost(cc.g, 11500), 8, true) } as any);
      return list;
    },
  },
  {
    id: 'divorce', category: 'love', title: 'Divorce',
    valid: (c) => getRel(c.g, c.p.id, c.params.npcId)?.type === 'spouse',
    prepare: (c) => {
      const r = getRel(c.g, c.p.id, c.params.npcId)!;
      const myNw = Math.max(0, netWorth(c.g));
      const theirNw = Math.max(0, c.npc!.wealth);
      c.params.settlement = r.prenup ? 0 : Math.round(Math.max(0, (myNw - theirNw) / 2) * 0.8);
      c.params.kids = childrenOf(c.g, c.p).filter((k) => k.alive && ageOf(c.g, k) < 18 && c.npc!.childrenIds.includes(k.id)).map((k) => k.id);
    },
    body: (c) => `${c.params.initiator === 'player' ? 'You have decided to end your marriage' : `${npcName(c)} wants a divorce`}. ${c.params.settlement > 0 ? `Without a prenup, ${npcName(c)} is entitled to roughly ${c.money(c.params.settlement)}.` : 'A prenuptial agreement protects your assets.'}${c.params.kids.length ? ` You have ${c.params.kids.length} child${c.params.kids.length > 1 ? 'ren' : ''} together.` : ''}`,
    choices: [
      { id: 'mediate', label: 'Amicable mediation (shared custody)', resolve: (c) => divorce(c, 1, cost(c.g, 3000), 'shared') },
      { id: 'court', label: 'Fight for everything in court', tone: 'risky', resolve: (c) => divorce(c, chance(c.g, 0.45) ? 0.5 : 1.3, cost(c.g, 25000), chance(c.g, 0.5) ? 'me' : 'them') },
      { id: 'quick', label: 'Give them what they want and move on', resolve: (c) => divorce(c, 1.2, cost(c.g, 1500), 'them') },
    ],
  },
  {
    id: 'partner_leaves', category: 'love', title: (c) => `${npcName(c)} wants to talk`,
    valid: (c) => c.p.partnerId === c.params.npcId && !!c.npc?.alive,
    body: (c) => `${npcName(c)} sits you down: “I don’t think this is working anymore.”`,
    choices: (c) => {
      const married = getRel(c.g, c.p.id, c.params.npcId)?.type === 'spouse';
      return [
        { id: 'fight', label: 'Fight for the relationship', resolve: (cc) => { if (chance(cc.g, 0.3 + (getRel(cc.g, cc.p.id, cc.params.npcId)!.bond / 200))) { romance(cc, cc.params.npcId, 20); bond(cc, cc.params.npcId, 5, 'Agreed to give it another try'); return `${npcName(cc)} agreed to try again — but things need to change.`; } return endIt(cc, married); } },
        { id: 'counselling', label: married ? 'Suggest couples counselling' : 'Suggest taking a break', hint: married ? c.money(cost(c.g, 1200)) : undefined, resolve: (cc) => { if (married) pay(cc, cost(cc.g, 1200), 'Couples counselling', 'family'); if (chance(cc.g, married ? 0.55 : 0.3)) { romance(cc, cc.params.npcId, 25); return 'It helped. You’re rebuilding.'; } return endIt(cc, married); } },
        { id: 'accept', label: 'Accept it and let go', resolve: (cc) => endIt(cc, married) },
      ];
    },
  },
  {
    id: 'cheating', category: 'love', title: 'A message you weren’t meant to see',
    valid: (c) => c.p.partnerId === c.params.npcId && !!c.npc?.alive,
    body: (c) => `You find messages on ${npcName(c)}’s phone. ${cap(he(c))} has been seeing someone else.`,
    choices: (c) => {
      const married = getRel(c.g, c.p.id, c.params.npcId)?.type === 'spouse';
      return [
        { id: 'forgive', label: 'Forgive them', resolve: (cc) => { romance(cc, cc.params.npcId, -15); bond(cc, cc.params.npcId, -15, 'Cheated on you'); mood(cc, 'betrayed', 'Betrayed', -15, 120); return `You chose to forgive ${npcName(cc)}. The trust will take time to rebuild.`; } },
        { id: 'confront', label: 'Confront them furiously', resolve: (cc) => { bond(cc, cc.params.npcId, -30, 'A furious confrontation about the affair'); mood(cc, 'betrayed', 'Betrayed', -18, 120); if (chance(cc.g, 0.5)) return endIt(cc, married, 'After the confrontation, it was over.'); romance(cc, cc.params.npcId, -25); return `${npcName(cc)} begged for forgiveness. You haven’t decided.`; } },
        { id: 'leave', label: married ? 'File for divorce' : 'Break up', tone: 'bad', resolve: (cc) => { mood(cc, 'betrayed', 'Betrayed', -15, 120); if (married) { cc.g.scheduled.push({ day: cc.g.day, defId: 'divorce', params: { npcId: cc.params.npcId, initiator: 'player' } }); return 'You called a lawyer.'; } return endIt(cc, false, 'You ended it.'); } },
      ];
    },
  },
  {
    id: 'partner_proposes', category: 'love', title: (c) => `${npcName(c)} gets down on one knee`,
    valid: (c) => getRel(c.g, c.p.id, c.params.npcId)?.type === 'partner',
    body: (c) => `During a romantic dinner, ${npcName(c)} pulls out a ring and asks you to marry ${him(c)}.`,
    choices: [
      { id: 'yes', label: 'Yes!', tone: 'good', resolve: (c) => { const r = getRel(c.g, c.p.id, c.params.npcId)!; r.type = 'engaged'; remember(c.g, r, 'Got engaged', 12); mood(c, 'engaged', 'Engaged!', 18, 60); stat(c.g, 'engagements'); log(c.g, `💍 You and ${fullName(c.npc!)} got engaged.`, 'love', 3); return 'You’re engaged! Plan the wedding from the Relationships page.'; } },
      { id: 'time', label: 'I need more time', resolve: (c) => { romance(c, c.params.npcId, -8); return `${npcName(c)} looked crushed but said ${he(c)} understands.`; } },
      { id: 'no', label: 'No', tone: 'bad', resolve: (c) => { romance(c, c.params.npcId, -30); if (chance(c.g, 0.45)) return endIt(c, false, `${npcName(c)} left that night.`); return 'An awful silence. You’re still together — for now.'; } },
    ],
  },
  {
    id: 'partner_dtr', category: 'love', title: (c) => `${npcName(c)} asks where this is going`,
    valid: (c) => getRel(c.g, c.p.id, c.params.npcId)?.type === 'dating',
    body: (c) => `You’ve been seeing each other for a while. ${npcName(c)} wants to know if you’re serious.`,
    choices: [
      { id: 'official', label: 'Make it official', tone: 'good', resolve: (c) => { const r = getRel(c.g, c.p.id, c.params.npcId)!; r.type = 'partner'; remember(c.g, r, 'Made it official', 8); return 'You’re officially a couple.'; } },
      { id: 'casual', label: 'Keep it casual', resolve: (c) => { romance(c, c.params.npcId, -12); return `${npcName(c)} is disappointed.`; } },
      { id: 'end', label: 'End things', resolve: (c) => endIt(c, false, 'You ended it gently.') },
    ],
  },
  {
    id: 'partner_wants_baby', category: 'family', title: (c) => `${npcName(c)} wants a baby`,
    valid: (c) => c.p.partnerId === c.params.npcId,
    body: (c) => `${npcName(c)} says ${he(c)} is ready to start a family. Children change everything: your time, money, career — and your life.`,
    choices: [
      { id: 'yes', label: 'Start trying', tone: 'good', resolve: (c) => { c.g.flags.tryingForBaby = true; romance(c, c.params.npcId, 8); return 'You decided to start a family.'; } },
      { id: 'later', label: 'Not yet', resolve: (c) => { romance(c, c.params.npcId, -8); return `${npcName(c)} agreed to wait, but it’s clearly important to ${him(c)}.`; } },
      { id: 'never', label: 'You don’t want children', tone: 'risky', resolve: (c) => { romance(c, c.params.npcId, -22); if (chance(c.g, 0.3)) return endIt(c, getRel(c.g, c.p.id, c.params.npcId)?.type === 'spouse', 'It was a deal-breaker.'); return `${npcName(c)} is heartbroken, but staying.`; } },
    ],
  },
  {
    id: 'death_of_loved_one', category: 'family', title: (c) => `${c.npc ? fullName(c.npc) : 'Someone'} has died`,
    valid: (c) => !!c.npc,
    body: (c) => {
      const label = relationLabel(c.g, c.p, c.npc!);
      return `Your ${label.toLowerCase()} ${c.npc!.firstName} died of ${c.npc!.causeOfDeath} at ${ageOf(c.g, c.npc!)}.${c.params.inherited > 0 ? ` You inherited ${c.money(c.params.inherited)}.` : ''}`;
    },
    prepare: (c) => {
      const r = getRel(c.g, c.p.id, c.params.npcId);
      const closeness = clamp((r?.bond ?? 30) / 3, 5, 30);
      mood(c, `grief_${c.params.npcId}`, `Grieving ${c.npc?.firstName}`, -closeness, 120 + closeness * 6);
      stat(c.g, 'bereavements');
    },
    choices: (c) => {
      const label = relationLabel(c.g, c.p, c.npc!);
      const closest = ['Father', 'Mother', 'Parent', 'Husband', 'Wife', 'Spouse', 'Son', 'Daughter', 'Child'].includes(label) || c.p.partnerId === c.params.npcId;
      return [
        { id: 'funeral', label: closest ? 'Organise the funeral' : 'Attend the funeral', hint: closest ? c.money(cost(c.g, 6000)) : undefined, resolve: (cc) => { if (closest) pay(cc, cost(cc.g, 6000), 'Funeral costs', 'family'); for (const sib of childrenOf(cc.g, cc.g.people[cc.params.npcId]).filter((x) => x.alive && x.id !== cc.p.id)) bond(cc, sib.id, 4, 'Grieved together'); return 'A moving farewell. Family drew closer.'; } },
        { id: 'private', label: 'Grieve privately', resolve: (cc) => { stress(cc, 6); return 'You needed time alone.'; } },
        ...(closest ? [] : [{ id: 'skip', label: 'Skip the funeral', resolve: (cc: Ctx) => { for (const id of [cc.p.fatherId, cc.p.motherId]) bond(cc, id ?? undefined, -4, 'Missed a family funeral'); return 'Some relatives noticed your absence.'; } }]),
      ];
    },
  },
  {
    id: 'npc_invite', category: 'social', title: (c) => `Invitation from ${npcName(c)}`,
    valid: (c) => !!c.npc?.alive && c.npc.cityId === c.p.cityId,
    prepare: (c) => { c.params.kind = pick(c.g, c.age < 13 ? ['birthday party', 'sleepover', 'trip to the zoo'] : c.age < 18 ? ['birthday party', 'movie night', 'gaming session', 'beach day'] : ['birthday dinner', 'house party', 'weekend away', 'concert', 'barbecue']); },
    body: (c) => `${npcName(c)} (${relationLabel(c.g, c.p, c.npc!).toLowerCase()}) invites you to a ${c.params.kind}.`,
    choices: [
      { id: 'go', label: 'Go', resolve: (c) => { const price = c.params.kind === 'weekend away' ? cost(c.g, 300) : cost(c.g, 30); pay(c, price, c.params.kind, 'social'); c.g.week.usedHours += c.params.kind === 'weekend away' ? 20 : 4; bond(c, c.params.npcId, 8, `Came to my ${c.params.kind}`); mood(c, 'fun_time', 'Fun with friends', 5, 5); if (chance(c.g, 0.3)) { const n = (require_meet())(c); return `You had a great time and met ${n}.`; } return 'You had a great time.'; } },
      { id: 'decline', label: 'Decline politely', resolve: (c) => { bond(c, c.params.npcId, -2); return 'Maybe next time.'; } },
      { id: 'ignore', label: 'Ignore the invitation', resolve: (c) => { bond(c, c.params.npcId, -6, 'Ignored my invitation'); return `${npcName(c)} noticed.`; } },
    ],
  },
  {
    id: 'npc_needs_money', category: 'social', title: (c) => `${npcName(c)} needs help`,
    valid: (c) => !!c.npc?.alive && c.age >= 16,
    prepare: (c) => { c.params.amount = cost(c.g, pick(c.g, [500, 1000, 2000, 4000])); },
    body: (c) => `${npcName(c)} is in financial trouble and asks to borrow ${c.money(c.params.amount)}.`,
    choices: [
      { id: 'lend', label: 'Lend it', available: (c) => (liquid(c.g) >= c.params.amount ? null : 'You don’t have it.'), resolve: (c) => { pay(c, c.params.amount, `Loan to ${npcName(c)}`, 'family'); c.npc!.wealth += c.params.amount; bond(c, c.params.npcId, 10, 'Lent me money when I needed it'); if (chance(c.g, 0.6)) c.g.scheduled.push({ day: c.g.day + randInt(c.g, 60, 300), defId: 'npc_repays', params: { npcId: c.params.npcId, amount: c.params.amount } }); return `You lent ${npcName(c)} the money.`; } },
      { id: 'gift', label: 'Give it as a gift', available: (c) => (liquid(c.g) >= c.params.amount ? null : 'You don’t have it.'), resolve: (c) => { pay(c, c.params.amount, `Gift to ${npcName(c)}`, 'family'); c.npc!.wealth += c.params.amount; bond(c, c.params.npcId, 18, 'Gave me money and wouldn’t take it back'); mood(c, 'generous', 'Helped someone I love', 5, 14); return `${npcName(c)} is moved to tears.`; } },
      { id: 'no', label: 'Say no', resolve: (c) => { bond(c, c.params.npcId, -8, 'Refused to help me'); return 'You explained you can’t help right now.'; } },
    ],
  },
  {
    id: 'npc_repays', category: 'social', title: 'Paid back',
    auto: (c) => { if (!c.npc?.alive) return ''; gain(c, c.params.amount, `${npcName(c)} repaid you`); return `${npcName(c)} paid back the ${c.money(c.params.amount)} you lent.`; },
    body: () => '', choices: [],
  },
  {
    id: 'parent_needs_care', category: 'family', title: (c) => `${npcName(c)} needs care`,
    valid: (c) => !!c.npc?.alive,
    body: (c) => `Your ${relationLabel(c.g, c.p, c.npc!).toLowerCase()} ${npcName(c)} (${ageOf(c.g, c.npc!)}) can no longer live independently.`,
    choices: [
      { id: 'movein', label: 'Move them in with you', available: (c) => (livesWithParents(c.g) ? 'You live with your parents already.' : null), resolve: (c) => { c.npc!.householdWithPlayer = true; c.npc!.cityId = c.p.cityId; c.g.parenting.hoursPerWeek += 6; bond(c, c.params.npcId, 15, 'You took me into your home'); stress(c, 10); return `${npcName(c)} moved in. It’s demanding but meaningful.`; } },
      { id: 'carehome', label: 'Pay for a care home', hint: (c) => `${c.money(cost(c.g, 2800))}/month`, resolve: (c) => { c.g.flags.elderCare = cost(c.g, 2800); bond(c, c.params.npcId, 2); return 'A good care home — at a price.'; } },
      { id: 'homehelp', label: 'Arrange part-time home help', hint: 'Cheaper', resolve: (c) => { c.g.flags.elderCare = cost(c.g, 900); bond(c, c.params.npcId, 6, 'Arranged help at home'); return 'A carer will visit daily.'; } },
      { id: 'siblings', label: 'Leave it to your siblings', resolve: (c) => { bond(c, c.params.npcId, -10, 'Didn’t help when I needed it'); return 'Your siblings are not pleased.'; } },
    ],
  },
  {
    id: 'npc_confrontation', category: 'social', title: (c) => `${npcName(c)} confronts you`,
    valid: (c) => !!c.npc?.alive,
    body: (c) => `${npcName(c)} corners you, still angry about what happened between you.`,
    choices: [
      { id: 'apologise', label: 'Apologise', resolve: (c) => { if (chance(c.g, 0.55)) { bond(c, c.params.npcId, 20, 'Apologised'); return 'The tension eased.'; } return `${npcName(c)} wasn’t ready to hear it.`; } },
      { id: 'stand', label: 'Stand your ground', tone: 'risky', resolve: (c) => { bond(c, c.params.npcId, -10, 'Another argument'); stress(c, 6); return 'Voices were raised. Nobody backed down.'; } },
      { id: 'walk', label: 'Walk away', resolve: () => 'You left before it escalated.' },
    ],
  },
  {
    id: 'wedding_invite', category: 'social', title: (c) => `${npcName(c)} is getting married!`,
    valid: (c) => !!c.npc?.alive,
    body: (c) => `${npcName(c)} invites you to the wedding${c.npc!.cityId !== c.p.cityId ? ` in ${getCity(c.npc!.cityId).name}` : ''}.`,
    choices: [
      { id: 'attend', label: 'Attend and bring a gift', hint: (c) => c.money(cost(c.g, 250)), resolve: (c) => { pay(c, cost(c.g, c.npc!.cityId !== c.p.cityId ? 600 : 250), 'Wedding gift & travel', 'social'); bond(c, c.params.npcId, 12, 'Came to my wedding'); mood(c, 'wedding_guest', 'Lovely wedding', 5, 7); if (!c.p.partnerId && c.age >= 18 && chance(c.g, 0.35)) { return `A beautiful day — and you danced with someone special. (${(require_meet())(c, true)})`; } return 'A beautiful day.'; } },
      { id: 'gift', label: 'Send a gift instead', resolve: (c) => { pay(c, cost(c.g, 100), 'Wedding gift', 'social'); bond(c, c.params.npcId, 3); return 'You sent your best wishes.'; } },
      { id: 'no', label: 'Decline', resolve: (c) => { bond(c, c.params.npcId, -6, 'Didn’t come to my wedding'); return 'You declined.'; } },
    ],
  },
  {
    id: 'grandchild_born', category: 'family', title: (c) => `A grandchild: ${npcName(c)}`,
    body: (c) => `Your grandchild ${npcName(c)} was born! The family is growing.`,
    choices: [
      { id: 'visit', label: 'Visit with gifts', resolve: (c) => { pay(c, cost(c.g, 150), 'Gifts for the grandchild', 'family'); bond(c, c.params.npcId, 15); const parent = [c.npc!.fatherId, c.npc!.motherId].map((id) => (id ? c.g.people[id] : null)).find((x) => x && c.p.childrenIds.includes(x.id)); if (parent) bond(c, parent.id, 8, 'Came to meet the baby'); mood(c, 'grandparent', 'Became a grandparent', 15, 90); return 'You held the baby and cried happy tears.'; } },
      { id: 'call', label: 'Send your love', resolve: (c) => { mood(c, 'grandparent', 'Became a grandparent', 10, 60); return 'You called to congratulate them.'; } },
    ],
  },
  {
    id: 'sibling_born', category: 'family', title: 'A new sibling!',
    body: (c) => `Your parents had a baby: ${npcName(c)}. You’re ${c.age < 6 ? 'not sure how you feel about sharing attention' : 'a big sibling now'}.`,
    choices: [
      { id: 'love', label: 'Help look after the baby', resolve: (c) => { bond(c, c.params.npcId, 15); for (const id of [c.p.fatherId, c.p.motherId]) bond(c, id ?? undefined, 4); return 'You’re a natural.'; } },
      { id: 'jealous', label: 'Feel a bit jealous', resolve: (c) => { mood(c, 'jealous_sibling', 'Less attention at home', -6, 60); return 'Everyone fusses over the baby now.'; } },
    ],
  },
  {
    id: 'child_college', category: 'family', title: (c) => `${npcName(c)} and university`,
    valid: (c) => !!c.npc?.alive,
    body: (c) => `${npcName(c)} graduated from high school (GPA ${c.npc!.education.hsGpa?.toFixed(2)}) and ${c.npc!.education.hsGpa && c.npc!.education.hsGpa >= 2.6 ? 'got into university' : 'is unsure what to do next'}. University will cost around ${c.money(cost(c.g, 18000))} a year in tuition and living costs. How will you support ${him(c)}?`,
    choices: [
      { id: 'full', label: 'Pay for everything', hint: 'Lump sum for the first year; repeated yearly', available: (c) => (liquid(c.g) >= cost(c.g, 18000) ? null : 'You can’t afford it right now.'), resolve: (c) => { pay(c, cost(c.g, 18000), `University – ${npcName(c)}`, 'family'); sendChildToUniversity(c.g, c.npc!, 1); bond(c, c.params.npcId, 15, 'Paid for my university'); c.g.flags[`payUni_${c.params.npcId}`] = 1; return `${npcName(c)} is off to university, debt-free.`; } },
      { id: 'half', label: 'Pay half', available: (c) => (liquid(c.g) >= cost(c.g, 9000) ? null : 'You can’t afford it.'), resolve: (c) => { pay(c, cost(c.g, 9000), `University – ${npcName(c)}`, 'family'); sendChildToUniversity(c.g, c.npc!, 0.5); bond(c, c.params.npcId, 7, 'Helped with university'); c.g.flags[`payUni_${c.params.npcId}`] = 0.5; return `${npcName(c)} will take loans for the rest.`; } },
      { id: 'loans', label: (c) => `${cap(he(c))} should take student loans`, resolve: (c) => { sendChildToUniversity(c.g, c.npc!, 0); bond(c, c.params.npcId, -4, 'Left me to take on debt'); c.npc!.wealth -= cost(c.g, 40000); return `${npcName(c)} will graduate with debt.`; } },
      { id: 'work', label: 'Encourage them to start working', resolve: (c) => { c.npc!.goals = Array.from(new Set([...c.npc!.goals, 'wealth'])); return `${npcName(c)} will look for a job.`; } },
    ],
  },
  {
    id: 'trust_fund', category: 'money', title: 'Trust fund released',
    auto: (c) => { const amt = c.g.flags.trustFund ?? 0; if (amt > 0) { gain(c, amt, 'Trust fund released', 'inheritance'); c.g.flags.trustFund = 0; return `You turned 18: your inheritance of ${c.money(amt)} has been released from trust.`; } return ''; },
    body: () => '', choices: [],
  },
]);

function marry(c: Ctx, price: number, joy: number, prenup: boolean): string {
  const r = getRel(c.g, c.p.id, c.params.npcId)!;
  pay(c, price, 'Wedding', 'family');
  r.type = 'spouse';
  r.prenup = prenup;
  c.p.married = true;
  c.npc!.married = true;
  c.p.partnerId = c.npc!.id;
  c.npc!.partnerId = c.p.id;
  if (prenup) { romance(c, c.params.npcId, -10); remember(c.g, r, 'Asked for a prenup', -5); }
  remember(c.g, r, 'Our wedding day', joy);
  mood(c, 'married', 'Just married!', joy + 8, 120);
  for (const id of [c.p.fatherId, c.p.motherId]) bond(c, id ?? undefined, 5);
  for (const pid of [c.npc!.fatherId, c.npc!.motherId]) if (pid && c.g.people[pid]) ensureRel(c.g, c.p.id, pid, { bond: 25, metAt: 'Your in-law' });
  stat(c.g, 'weddings');
  log(c.g, `💒 You married ${fullName(c.npc!)}.`, 'love', 3);
  if (!r.livingTogether && !livesWithParents(c.g)) { r.livingTogether = true; c.npc!.householdWithPlayer = true; c.npc!.cityId = c.p.cityId; }
  return `You and ${c.npc!.firstName} are married!${prenup ? ' (With a prenup.)' : ''}${!r.livingTogether ? ' Find a home together to move in.' : ''}`;
}

function endIt(c: Ctx, married: boolean, text?: string): string {
  if (married) {
    c.g.scheduled.push({ day: c.g.day, defId: 'divorce', params: { npcId: c.params.npcId, initiator: 'npc' } });
    return text ?? `${npcName(c)} filed for divorce.`;
  }
  endRomance(c.g, c.npc!, text ?? `${npcName(c)} ended the relationship.`);
  mood(c, 'breakup', 'Heartbroken', -18, 75);
  return text ?? `${npcName(c)} left.`;
}

function divorce(c: Ctx, settlementMult: number, legal: number, custody: 'shared' | 'me' | 'them'): string {
  const r = getRel(c.g, c.p.id, c.params.npcId)!;
  const settlement = Math.round(c.params.settlement * settlementMult);
  pay(c, legal, 'Divorce lawyers', 'legal');
  if (settlement > 0) { pay(c, settlement, 'Divorce settlement', 'family'); c.npc!.wealth += settlement; }
  r.type = 'exSpouse'; r.romance = 0; r.livingTogether = false;
  remember(c.g, r, 'Divorced', -20);
  c.p.married = false; c.npc!.married = false; c.p.partnerId = null; c.npc!.partnerId = null;
  c.p.exIds.push(c.npc!.id);
  c.npc!.householdWithPlayer = false;
  c.g.flags.tryingForBaby = false;
  const kids = (c.params.kids as string[]).map((id) => c.g.people[id]).filter(Boolean);
  if (kids.length) {
    if (custody === 'them') {
      for (const k of kids) { k.householdWithPlayer = false; k.cityId = c.npc!.cityId; bond(c, k.id, -10, 'Moved out after the divorce'); }
      c.g.flags.childSupport = Math.round(((c.p.job?.salary ?? 0) / 12) * Math.min(0.35, 0.15 * kids.length));
    } else if (custody === 'shared') {
      for (const k of kids) bond(c, k.id, -4, 'Parents divorced');
      c.g.flags.childSupport = Math.round(((c.p.job?.salary ?? 0) / 12) * 0.05 * kids.length);
    } else for (const k of kids) bond(c, k.id, -3, 'Parents divorced');
  }
  stat(c.g, 'divorces');
  mood(c, 'divorce', 'Divorced', -20, 180);
  log(c.g, `💔 Divorced ${fullName(c.npc!)}.`, 'love', 3);
  return `The divorce is final.${settlement > 0 ? ` You paid ${c.money(settlement)} in the settlement.` : ''}${kids.length ? ` Custody: ${custody === 'shared' ? 'shared' : custody === 'me' ? 'the children live with you' : `the children live with ${c.npc!.firstName}`}.` : ''}`;
}

// Small helpers used inside choice definitions.
import { meetPerson } from '../../systems/relationships';
function require_meet() { return (c: Ctx, romantic = false) => { const n = meetPerson(c.g, 'Met through a friend', { romantic }); bond(c, n.id, 6); if (romantic) romance(c, n.id, 15); return n.firstName; }; }
void his; void rand;
