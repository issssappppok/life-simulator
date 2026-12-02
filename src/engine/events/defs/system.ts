// Scheduled "system" events raised by the career, education, health, housing,
// vehicle, business and world systems.
import { register, type Ctx } from '../engine';
import { bond, cap, gain, health, learn, mood, pay, stress } from '../helpers';
import { chance, pick, rand, randInt } from '../../rng';
import { clamp, sigmoid } from '../../util';
import { getCareer, PART_TIME_JOBS } from '../../data/careers';
import { getCity, getCountry, hasRightToWork, institutionsIn } from '../../data/index';
import { getCondition } from '../../data/people';
import { getMajor } from '../../data/education';
import { HOUSE_PLANS } from '../../data/assets';
import { ageOf, canAfford, cost, fullName, liquid, log, player, skill, stat, wage } from '../../systems/core';
import { applyReview, computeReview, electionChance, leaveJob, qualification, screeningChance, startJob } from '../../systems/career';
import { admissionChance, enrollUniversity, chooseTrack, endOfTerm } from '../../systems/education';
import { HS_TRACKS } from '../../data/education';
import { treatmentQuote, visitCost } from '../../systems/health';
import { relocate } from '../../systems/world';
import { marketRent, temporaryHousing } from '../../systems/housing';
import { closeBusiness, injectCash, sellBusiness, updateBusiness } from '../../systems/business';
import { takeLoan } from '../../systems/finance';
import { meetPerson } from '../../systems/relationships';
import { spawnClassmates } from '../../systems/npc';
import { getRel } from '../../systems/core';

const app = (c: Ctx) => c.g.applications.find((a) => a.id === c.params.appId);

register([
  // ── Jobs ───────────────────────────────────────────────────────────────────
  {
    id: 'job_response', category: 'career', title: (c) => `Reply from ${app(c)?.listing.employer ?? 'an employer'}`,
    valid: (c) => app(c)?.status === 'pending',
    prepare: (c) => { const a = app(c)!; c.params.invited = chance(c.g, screeningChance(c.g, a.listing)); },
    auto: (c) => {
      const a = app(c)!;
      if (c.params.invited) return null;
      a.status = 'rejected';
      return `${a.listing.employer} rejected your application for ${a.listing.title}.`;
    },
    body: (c) => { const a = app(c)!; return `${a.listing.employer} wants to interview you for the ${a.listing.title} position${a.listing.partTime ? ' (part-time)' : ''}. How do you approach the interview?`; },
    choices: [
      { id: 'confident', label: 'Project confidence', hint: 'Rewards charisma.', resolve: (c) => interview(c, 0.08 + skill(c.p, 'charisma') / 250) },
      { id: 'honest', label: 'Be honest and modest', hint: 'Steady, low-risk.', resolve: (c) => interview(c, 0.05) },
      { id: 'exaggerate', label: 'Exaggerate your experience', hint: 'High risk, high reward.', tone: 'risky', resolve: (c) => interview(c, chance(c.g, 0.55) ? 0.22 : -0.3) },
      { id: 'prepare', label: 'Research the company thoroughly', hint: 'Costs time; rewards preparation.', resolve: (c) => { c.g.week.usedHours += 4; return interview(c, 0.1 + c.p.personality.conscientiousness / 600); } },
      { id: 'decline', label: 'Withdraw your application', tone: 'neutral', resolve: (c) => { app(c)!.status = 'withdrawn'; return 'You withdrew politely.'; } },
    ],
  },
  {
    id: 'job_offer', category: 'career', title: (c) => `Job offer: ${app(c)?.listing.title}`,
    valid: (c) => !!app(c) && ['interview', 'offer'].includes(app(c)!.status),
    body: (c) => {
      const a = app(c)!;
      const l = a.listing;
      const city = getCity(l.cityId);
      const moving = l.cityId !== c.p.cityId && !c.params.remote;
      const visa = !hasRightToWork(c.p.citizenships, city.countryId);
      return `${l.employer} offers you the role of ${l.title} at ${c.money(c.params.salary)} per year, ${l.hoursPerWeek} hours a week, with ${c.params.vacation} days of paid holiday${l.benefits ? ' and benefits (health plan & pension match)' : ''}${c.params.remote ? ', working remotely' : ''}.${moving ? ` The job is in ${city.name}, ${getCountry(city.countryId).name} — accepting means relocating.` : ''}${visa && moving ? ' They will sponsor your work visa.' : ''}${c.p.job ? ` (You currently earn ${c.money(c.p.job.salary)} as ${c.p.job.title}.)` : ''}`;
    },
    choices: (c) => {
      const a = app(c);
      const career = a ? getCareer(a.listing.careerId) : undefined;
      return [
        { id: 'accept', label: 'Accept the offer', tone: 'good', resolve: (cc) => acceptOffer(cc) },
        { id: 'negotiate', label: 'Negotiate a higher salary', hint: 'Could raise it 5–15%… or cost you the offer.', tone: 'risky', available: (cc) => (cc.params.negotiated ? 'You already negotiated.' : null), resolve: (cc) => negotiate(cc, 'salary') },
        { id: 'vacation', label: 'Ask for more holiday', hint: '+5 days if they agree.', available: (cc) => (cc.params.askedVacation ? 'Already asked.' : null), resolve: (cc) => negotiate(cc, 'vacation') },
        ...(career?.remote && !c.params.remote ? [{ id: 'remote', label: 'Ask to work remotely', hint: 'No commute; slightly lower visibility.', available: (cc: Ctx) => (cc.params.askedRemote ? 'Already asked.' : null), resolve: (cc: Ctx) => negotiate(cc, 'remote') }] : []),
        { id: 'decline', label: 'Decline', tone: 'neutral', resolve: (cc) => { app(cc)!.status = 'declined'; return 'You declined the offer and keep looking.'; } },
      ];
    },
  },
  {
    id: 'layoff', category: 'career', title: 'Restructuring announcement',
    valid: (c) => !!c.p.job && !c.p.job.businessId,
    prepare: (c) => { const j = c.p.job!; c.params.weeks = clamp(Math.round((c.g.day - j.startDay) / 365) * 2 + 2, 2, 26); c.params.severance = Math.round((j.salary / 52) * c.params.weeks); },
    body: (c) => `${c.p.job!.employer} is cutting costs${c.g.economy.phase === 'recession' ? ' in the recession' : ''}. HR calls you in: your position as ${c.p.job!.title} is being eliminated. They offer ${c.params.weeks} weeks’ severance (${c.money(c.params.severance)}).`,
    choices: [
      { id: 'accept', label: 'Accept the severance package', resolve: (c) => { gain(c, c.params.severance, 'Severance pay'); leaveJob(c.g, 'Laid off', true); mood(c, 'laidoff', 'Laid off', -18, 90); stat(c.g, 'layoffs'); return 'You signed the papers and cleared your desk.'; } },
      { id: 'negotiate', label: 'Negotiate a better package', tone: 'risky', resolve: (c) => {
        const ok = chance(c.g, 0.3 + skill(c.p, 'charisma') / 200);
        const amt = ok ? c.params.severance * 1.6 : c.params.severance;
        gain(c, amt, 'Severance pay'); leaveJob(c.g, 'Laid off', true); mood(c, 'laidoff', 'Laid off', -16, 90); stat(c.g, 'layoffs');
        return ok ? `You negotiated a bigger package: ${c.money(amt)}.` : 'They wouldn’t budge. You took the standard package.';
      } },
      { id: 'plead', label: 'Plead to keep your job', tone: 'risky', resolve: (c) => {
        if (chance(c.g, c.p.job!.performance > 75 ? 0.35 : 0.08)) { c.p.job!.salary = Math.round(c.p.job!.salary * 0.9); return 'Your manager fought for you. You keep your job — with a 10% pay cut.'; }
        gain(c, c.params.severance, 'Severance pay'); leaveJob(c.g, 'Laid off', true); mood(c, 'laidoff', 'Laid off (humiliated)', -22, 90); stat(c.g, 'layoffs');
        return 'It didn’t work. You leave with the standard package.';
      } },
    ],
  },
  {
    id: 'performance_review', category: 'career', title: 'Annual performance review',
    valid: (c) => !!c.p.job && !c.p.job.businessId,
    prepare: (c) => { c.params.o = computeReview(c.g, c.p); },
    body: (c) => {
      const o = c.params.o; const j = c.p.job!;
      const career = getCareer(j.careerId);
      let s = `Your manager rates you: **${o.text}** (${o.rating}/5).`;
      if (o.fired) s += ' After two poor reviews, they are letting you go.';
      else if (o.promote) s += ` Great news: you’re being promoted to ${career?.levels[j.level + 1]?.title}!`;
      else if (o.raisePct > 0) s += ` They offer a ${(o.raisePct * 100).toFixed(1)}% raise (to ${c.money(j.salary * (1 + o.raisePct))}).`;
      else s += ' No raise this year.';
      if (o.pip && !o.fired) s += ' You’re being placed on a performance improvement plan.';
      return s;
    },
    choices: (c) => {
      const o = c.params.o;
      if (o.fired) return [{ id: 'ok', label: 'Clear your desk', resolve: (cc) => { applyReview(cc.g, o); return 'You were fired. Time to look for something new.'; } }];
      const list = [
        { id: 'accept', label: o.promote ? 'Accept the promotion' : 'Thank your manager', tone: 'good' as const, resolve: (cc: Ctx) => { applyReview(cc.g, o); return o.promote ? 'You celebrate your new title.' : 'You leave the meeting in good spirits.'; } },
      ];
      if (!o.promote && o.rating >= 3) list.push({ id: 'push', label: 'Push for a bigger raise', tone: 'risky' as any, resolve: (cc: Ctx) => {
        const ok = chance(cc.g, sigmoid((cc.p.job!.performance - 70) / 8 + skill(cc.p, 'charisma') / 60 - 0.5));
        applyReview(cc.g, o, ok ? 0.02 + rand(cc.g) * 0.03 : -o.raisePct * 0.3);
        return ok ? 'You made a strong case and got a bigger raise.' : 'Your manager was irritated and trimmed the raise.';
      } } as any);
      if (o.pip) list.push({ id: 'commit', label: 'Commit to improving (work harder)', resolve: (cc: Ctx) => { applyReview(cc.g, o); cc.g.habits.workEffort = cc.g.habits.workEffort === 'minimal' ? 'normal' : 'hard'; cc.p.job!.performance = clamp(cc.p.job!.performance + 6); return 'You promise to turn things around. Your work effort is now higher.'; } } as any);
      list.push({ id: 'quit', label: 'Resign on the spot', tone: 'bad' as any, resolve: (cc: Ctx) => { leaveJob(cc.g, 'Resigned after review', false); return 'You walked out. Bold.'; } } as any);
      return list;
    },
  },
  {
    id: 'election', category: 'career', title: 'Election day approaches',
    valid: (c) => c.age >= 21,
    body: (c) => `Your campaign for ${getCareer('politician')!.levels[c.params.level].title} enters the final stretch. How much do you invest in the campaign?`,
    choices: [
      { id: 'grassroots', label: 'Grassroots: door-knocking', hint: 'Cheap, time-intensive.', resolve: (c) => election(c, cost(c.g, 1500)) },
      { id: 'standard', label: 'Run ads and events', available: (c) => (canAfford(c.g, cost(c.g, 15000)) ? null : `Costs ${c.money(cost(c.g, 15000))}.`), resolve: (c) => election(c, cost(c.g, 15000)) },
      { id: 'allin', label: 'Go all-in', available: (c) => (canAfford(c.g, cost(c.g, 80000)) ? null : `Costs ${c.money(cost(c.g, 80000))}.`), tone: 'risky', resolve: (c) => election(c, cost(c.g, 80000)) },
      { id: 'withdraw', label: 'Withdraw from the race', tone: 'neutral', resolve: () => 'You withdrew. Maybe another time.' },
    ],
  },
  // ── Education ──────────────────────────────────────────────────────────────
  {
    id: 'uni_decision', category: 'school', title: (c) => `Admissions decision: ${c.g.uniApplications.find((a) => a.id === c.params.appId)?.institution}`,
    valid: (c) => c.g.uniApplications.find((a) => a.id === c.params.appId)?.status === 'pending',
    prepare: (c) => {
      const a = c.g.uniApplications.find((x) => x.id === c.params.appId)!;
      const inst = institutionsIn(getCity(a.cityId)).find((i) => i.id === c.params.instId)!;
      const pAcc = admissionChance(c.g, inst, a.majorId, a.program);
      const r = rand(c.g);
      a.status = r < pAcc ? 'accepted' : r < pAcc + 0.08 ? 'waitlisted' : 'rejected';
      if (a.status === 'waitlisted' && chance(c.g, 0.4)) a.status = 'accepted';
      if (a.status === 'accepted') {
        const margin = pAcc - 0.5;
        const need = (c.g.flags.familyTier ?? 2) <= 1 ? 0.3 : 0;
        a.scholarship = clamp(Math.round(((margin > 0.3 ? 0.5 : margin > 0.15 ? 0.25 : 0) + need) * 4) / 4, 0, 1);
      }
    },
    auto: (c) => {
      const a = c.g.uniApplications.find((x) => x.id === c.params.appId)!;
      if (a.status === 'accepted') return null;
      if (a.status === 'waitlisted') a.status = 'rejected';
      mood(c, 'uni_reject', 'University rejection', -6, 20);
      return `${a.institution} rejected your application for ${getMajor(a.majorId)?.name}.`;
    },
    body: (c) => { const a = c.g.uniApplications.find((x) => x.id === c.params.appId)!; return `🎉 You’ve been accepted to study ${getMajor(a.majorId)?.name} (${a.program}) at ${a.institution}! Tuition: ${c.money(a.tuitionPerYear)} per year${a.scholarship ? `, with a ${(a.scholarship * 100).toFixed(0)}% scholarship` : ''}.`; },
    choices: [
      { id: 'enroll', label: 'Accept and enrol', tone: 'good', resolve: (c) => { const a = c.g.uniApplications.find((x) => x.id === c.params.appId)!; const r = enrollUniversity(c.g, a); mood(c, 'accepted', 'Got into university', 14, 45); if ((c.p.fatherId || c.p.motherId) && c.age < 26 && a.tuitionPerYear * (1 - a.scholarship) > 0) c.g.scheduled.push({ day: c.g.day + 2, defId: 'tuition_talk', params: { appId: a.id } }); return r.message; } },
      { id: 'wait', label: 'Hold the offer and wait for other replies', tone: 'neutral', resolve: () => 'You can enrol later from the Education page while the offer stands.' },
      { id: 'decline', label: 'Decline the offer', resolve: (c) => { c.g.uniApplications.find((x) => x.id === c.params.appId)!.status = 'declined'; return 'You declined.'; } },
    ],
  },
  {
    id: 'tuition_talk', category: 'school', title: 'Paying for university',
    body: (c) => { const a = c.g.uniApplications.find((x) => x.id === c.params.appId); return `Tuition will be ${c.money((a?.tuitionPerYear ?? 0) * (1 - (a?.scholarship ?? 0)))} per year, plus living costs. How will you pay?`; },
    choices: [
      { id: 'parents', label: 'Ask your parents for help', resolve: (c) => {
        const tier = c.g.flags.familyTier ?? 2;
        const parents = [c.p.fatherId, c.p.motherId].map((id) => (id ? c.g.people[id] : null)).filter((x) => x?.alive);
        const wealth = parents.reduce((s, x) => s + x!.wealth, 0);
        const bondAvg = parents.reduce((s, x) => s + (getRel(c.g, c.p.id, x!.id)?.bond ?? 30), 0) / Math.max(1, parents.length);
        const share = wealth < cost(c.g, 5000) ? 0 : tier >= 3 ? 1 : tier === 2 ? (bondAvg > 40 ? 0.75 : 0.5) : bondAvg > 50 ? 0.25 : 0;
        c.g.flags.parentsTuitionShare = share;
        c.g.finances.parentSupport = share > 0 ? cost(c.g, [0, 150, 350, 700, 1500][tier]) : 0;
        for (const par of parents) bond(c, par!.id, share > 0 ? 3 : -1);
        return share >= 1 ? 'Your parents will pay your tuition in full and send a monthly allowance.' : share > 0 ? `Your parents will cover ${(share * 100).toFixed(0)}% of tuition and help a little each month. Student loans will cover the rest.` : 'Your parents can’t afford to help. Student loans it is.';
      } },
      { id: 'loans', label: 'Take student loans', resolve: (c) => { c.g.flags.parentsTuitionShare = 0; return 'Student loans will cover tuition. Repayments start after graduation.'; } },
      { id: 'work', label: 'Work part-time and pay as you go', resolve: (c) => { c.g.flags.parentsTuitionShare = 0; c.g.habits.studyHours = Math.max(2, c.g.habits.studyHours - 3); return 'You’ll juggle work and study. Check the Career page for part-time jobs; loans cover any shortfall.'; } },
    ],
  },
  {
    id: 'move_for_study', category: 'school', title: 'Moving for university',
    valid: (c) => c.p.cityId !== c.params.cityId && c.age >= 17,
    body: (c) => `Your university is in ${getCity(c.params.cityId).name}. Time to move!`,
    choices: [
      { id: 'move', label: 'Move into student accommodation', resolve: (c) => {
        c.g.flags.relocatingForJob = true;
        const r = relocate(c.g, c.params.cityId);
        if (!r.ok) { temporaryHousing(c.g, c.params.cityId); c.p.cityId = c.params.cityId; }
        const res = c.g.residenceId ? c.g.properties[c.g.residenceId] : null;
        if (res) { res.name = `Student residence, ${res.neighborhood}`; res.rent = Math.round(res.rent * 0.65); res.leaseEndDay = c.g.day + 365; }
        return `You moved to ${getCity(c.params.cityId).name}. Freedom!`;
      } },
    ],
  },
  {
    id: 'choose_track', category: 'school', title: 'Choose your high-school track',
    valid: (c) => c.p.education.current?.kind === 'highschool',
    body: () => 'High school lets you specialise. Your track shapes which skills you build and how ready you are for different university courses.',
    choices: HS_TRACKS.map((t) => ({ id: t.id, label: t.name, hint: `Builds ${t.skills.join(' & ')}`, resolve: (c: Ctx) => { chooseTrack(c.g, t.id); return `You chose the ${t.name} track.`; } })),
  },
  {
    id: 'new_classmates', category: 'school', title: 'New classmates',
    valid: (c) => !!c.p.education.current,
    body: (c) => `It’s the start of a new school year at ${c.p.education.current!.institution}. The room is full of unfamiliar faces.`,
    choices: [
      { id: 'outgoing', label: 'Introduce yourself to everyone', resolve: (c) => {
        const ok = chance(c.g, 0.5 + c.p.personality.extraversion / 200 - (c.p.traits.includes('shy') ? 0.2 : 0));
        const kids = spawnClassmates(c.g, ok ? 3 : 2, `Classmate at ${c.p.education.current!.institution}`);
        for (const k of kids) bond(c, k.id, ok ? 12 : 3);
        learn(c, 'charisma', 1);
        return ok ? `You hit it off with ${kids.map((k) => k.firstName).join(', ')}.` : `It was awkward, but you learned some names: ${kids.map((k) => k.firstName).join(', ')}.`;
      } },
      { id: 'one', label: 'Find one person who seems nice', resolve: (c) => { const [k] = spawnClassmates(c.g, 1, `Classmate at ${c.p.education.current!.institution}`); bond(c, k.id, 15); return `You sat next to ${k.firstName}. You talked all lunch.`; } },
      { id: 'alone', label: 'Keep to yourself', resolve: (c) => { spawnClassmates(c.g, 2, `Classmate at ${c.p.education.current!.institution}`); mood(c, 'lonely_school', 'A bit lonely at school', -3, 20); return 'You kept your head down.'; } },
    ],
  },
  {
    id: 'club_friend', category: 'school', title: 'Club life',
    auto: (c) => { const n = meetPerson(c.g, 'Met through a club', { minAge: Math.max(5, c.age - 1), maxAge: c.age + 1 }); bond(c, n.id, 10); return `You became friendly with ${n.firstName} through your club.`; },
    body: () => '', choices: [],
  },
  {
    id: 'exams', category: 'school', title: 'Exams next week',
    valid: (c) => !!c.p.education.current && c.p.education.current.kind !== 'kindergarten' && c.age >= 9,
    body: (c) => `Final exams at ${c.p.education.current!.institution} start next week. Your current standing is ${Math.round(c.p.education.current!.performance)}%. How do you prepare?`,
    choices: [
      { id: 'hard', label: 'Study hard all week', hint: 'Big boost; stressful.', resolve: (c) => { c.g.flags.examPrep = 6 + c.p.personality.conscientiousness / 25; stress(c, 10); c.g.week.usedHours += 15; learn(c, 'academic', 1); return 'You studied every evening. You feel prepared.'; } },
      { id: 'normal', label: 'Revise normally', resolve: (c) => { c.g.flags.examPrep = 2; stress(c, 3); return 'You did a reasonable amount of revision.'; } },
      { id: 'cram', label: 'Cram the night before', tone: 'risky', resolve: (c) => { c.g.flags.examPrep = randInt(c.g, -3, 5) - (c.p.traits.includes('procrastinator') ? 2 : 0); stress(c, 8); return 'An all-nighter fuelled by caffeine.'; } },
      { id: 'skip', label: 'Don’t bother revising', tone: 'bad', resolve: (c) => { c.g.flags.examPrep = -7; stress(c, -4); mood(c, 'no_revision', 'Relaxed instead of revising', 3, 7); return 'You spent the week having fun instead.'; } },
      { id: 'cheat', label: 'Cheat', hint: 'If caught, serious consequences.', tone: 'risky', resolve: (c) => {
        if (chance(c.g, 0.3)) {
          c.g.flags.examPrep = -25; mood(c, 'caught_cheating', 'Caught cheating', -15, 60); stat(c.g, 'caughtCheating');
          const parents = [c.p.fatherId, c.p.motherId].filter(Boolean) as string[];
          for (const id of parents) bond(c, id, -8, 'Caught cheating on exams');
          return 'You were caught cheating. You got a zero and a disciplinary note on your record.';
        }
        c.g.flags.examPrep = 10; mood(c, 'guilt', 'Guilty conscience', -3, 14); return 'You got away with it… this time.';
      } },
    ],
  },
  {
    id: 'term_end', category: 'school', title: 'End of term',
    auto: (c) => { endOfTerm(c.g); return ''; }, body: () => '', choices: [],
  },
  {
    id: 'hs_graduation', category: 'school', title: 'High-school graduation 🎓',
    body: (c) => `You graduated with a GPA of ${Number(c.params.gpa).toFixed(2)}. Your family is proud. How do you celebrate?`,
    choices: [
      { id: 'party', label: 'Throw a big party', resolve: (c) => { pay(c, cost(c.g, 150), 'Graduation party'); for (let i = 0; i < 2; i++) { const n = meetPerson(c.g, 'Graduation party'); bond(c, n.id, 8); } mood(c, 'grad_party', 'Epic graduation party', 10, 20); return 'The party was legendary.'; } },
      { id: 'family', label: 'Celebrate with family', resolve: (c) => { for (const id of [c.p.fatherId, c.p.motherId]) bond(c, id ?? undefined, 6, 'Celebrated your graduation together'); mood(c, 'grad_family', 'Family celebration', 6, 20); return 'A warm dinner with the people who got you here.'; } },
      { id: 'trip', label: 'Take a graduation trip', available: (c) => (canAfford(c.g, cost(c.g, 900)) ? null : 'You can’t afford it.'), resolve: (c) => { pay(c, cost(c.g, 900), 'Graduation trip', 'travel'); stress(c, -15); mood(c, 'grad_trip', 'Graduation trip with friends', 12, 30); return 'A week of sun and freedom with friends.'; } },
    ],
  },
  {
    id: 'uni_graduation', category: 'school', title: 'Graduation day 🎓',
    body: (c) => `You earned your ${c.params.name} (GPA ${Number(c.params.gpa).toFixed(2)}). A new chapter begins.`,
    choices: [
      { id: 'celebrate', label: 'Celebrate with family and friends', resolve: (c) => { for (const id of [c.p.fatherId, c.p.motherId]) bond(c, id ?? undefined, 6, 'Came to your graduation'); mood(c, 'grad', 'Graduated!', 10, 30); return 'Caps in the air!'; } },
      { id: 'jobhunt', label: 'Skip the ceremony and start job-hunting', resolve: (c) => { learn(c, 'business', 1); c.g.jobMarket.refreshedDay = 0; return 'Straight to business. Check the Career page for openings.'; } },
    ],
  },
  {
    id: 'driving_test', category: 'school', title: 'Driving test',
    body: (c) => `Your driving test is today. Your driving skill is ${Math.round(skill(c.p, 'driving'))}/100.`,
    choices: [
      { id: 'take', label: 'Take the test', resolve: (c) => {
        const pass = chance(c.g, clamp(0.25 + skill(c.p, 'driving') / 80 - c.p.personality.neuroticism / 500, 0.1, 0.95));
        if (pass) { c.g.flags.driversLicense = true; mood(c, 'license', 'Passed my driving test', 10, 30); stat(c.g, 'licenses'); return '🚗 You passed! You can now drive.'; }
        mood(c, 'license_fail', 'Failed driving test', -6, 14);
        c.g.scheduled.push({ day: c.g.day + 30, defId: 'driving_test', params: {} });
        pay(c, cost(c.g, 60), 'Driving test retake fee', 'education');
        return 'You failed — a missed mirror check. You can retake it next month.';
      } },
      { id: 'later', label: 'Postpone it a month', tone: 'neutral', resolve: (c) => { c.g.scheduled.push({ day: c.g.day + 30, defId: 'driving_test', params: {} }); return 'You rescheduled.'; } },
    ],
  },
  // ── Health ─────────────────────────────────────────────────────────────────
  {
    id: 'symptoms', category: 'health', title: (c) => (c.params.severe ? 'Something is seriously wrong' : 'You don’t feel well'),
    valid: (c) => c.p.health.conditions.some((x) => x.id === c.params.conditionId && !x.diagnosed),
    body: (c) => {
      const d = getCondition(c.params.conditionId);
      const txt: Record<string, string> = {
        cold: 'Sore throat, sneezing and a runny nose.', flu: 'You’re burning up with fever and every muscle aches.', back_pain: 'Your lower back has been aching for weeks.',
        depression: 'You’ve felt empty and exhausted for weeks. Nothing seems to matter.', anxiety: 'Your heart races and you can’t stop worrying.', burnout: 'You’re completely drained. Even small tasks feel impossible.',
        hypertension: 'You’ve had headaches and nosebleeds.', diabetes: 'You’re always thirsty and tired, and you’ve lost weight without trying.', heart_disease: 'You felt a crushing pain in your chest climbing the stairs.',
        cancer: 'You found a lump and have been losing weight.', broken_bone: 'You fell badly. Something definitely snapped.', sports_injury: 'Your knee buckled and swelled up.',
        liver_disease: 'Your skin looks yellowish and your abdomen is swollen.', lung_disease: 'You’re short of breath and can’t stop coughing.', arthritis: 'Your joints are stiff and painful every morning.', dementia: 'You keep forgetting things — names, appointments, where you parked.',
      };
      return `${txt[d.id] ?? d.description} What do you do?`;
    },
    choices: (c) => {
      const d = getCondition(c.params.conditionId);
      const q = treatmentQuote(c.g, d.id);
      const visit = visitCost(c.g, 160);
      return [
        { id: 'treat', label: 'See a doctor and follow the treatment plan', hint: `Visit ${c.money(visit)}; treatment ${c.money(q.upfront)}${q.monthly ? ` + ${c.money(q.monthly)}/month` : ''}`, resolve: (cc) => {
          pay(cc, visit + q.upfront, `Medical care – ${d.name}`, 'health');
          const cond = cc.p.health.conditions.find((x) => x.id === d.id)!;
          cond.diagnosed = true; cond.treated = true; cond.severity = clamp(cond.severity - 15);
          stat(cc.g, 'doctorVisits');
          return `Diagnosis: ${d.name}. Treatment has started.`;
        } },
        { id: 'diagnose', label: 'See a doctor for a diagnosis only', hint: c.money(visit), resolve: (cc) => { pay(cc, visit, 'Doctor visit', 'health'); cc.p.health.conditions.find((x) => x.id === d.id)!.diagnosed = true; return `The doctor diagnosed ${d.name.toLowerCase()}. You can start treatment from the Character page.`; } },
        { id: 'rest', label: 'Rest at home', resolve: (cc) => { const cond = cc.p.health.conditions.find((x) => x.id === d.id)!; if (!d.chronic && chance(cc.g, 0.6)) { cc.p.health.conditions = cc.p.health.conditions.filter((x) => x !== cond); return 'After a few days in bed, you feel better.'; } cond.severity = clamp(cond.severity + 5); return 'Resting didn’t help much.'; } },
        { id: 'ignore', label: 'Ignore it', tone: 'risky', resolve: (cc) => { const cond = cc.p.health.conditions.find((x) => x.id === d.id)!; cond.severity = clamp(cond.severity + (d.chronic ? 12 : 4)); return d.mortality > 0.02 ? 'You pushed it out of your mind. It may come back worse.' : 'You soldiered on.'; } },
      ];
    },
  },
  // ── Housing ────────────────────────────────────────────────────────────────
  {
    id: 'lease_renewal', category: 'money', title: 'Your lease is ending',
    valid: (c) => c.g.residenceId === c.params.propId,
    prepare: (c) => { const prop = c.g.properties[c.params.propId]; c.params.newRent = Math.round(Math.max(prop.rent * (1 + c.g.economy.inflation), marketRent(c.g, prop)) * (1 + rand(c.g) * 0.04)); },
    body: (c) => { const prop = c.g.properties[c.params.propId]; return `Your landlord offers a new 12-month lease on ${prop.name} at ${c.money(c.params.newRent)}/month (currently ${c.money(prop.rent)}).`; },
    choices: [
      { id: 'renew', label: 'Renew at the new rent', resolve: (c) => { const prop = c.g.properties[c.params.propId]; prop.rent = c.params.newRent; prop.leaseEndDay = c.g.day + 365; return 'Lease renewed for another year.'; } },
      { id: 'negotiate', label: 'Negotiate', tone: 'risky', resolve: (c) => { const prop = c.g.properties[c.params.propId]; const ok = chance(c.g, 0.35 + skill(c.p, 'charisma') / 250); prop.rent = ok ? Math.round((prop.rent + c.params.newRent) / 2) : c.params.newRent; prop.leaseEndDay = c.g.day + 365; return ok ? `The landlord met you halfway: ${c.money(prop.rent)}/month.` : 'The landlord wouldn’t budge.'; } },
      { id: 'monthly', label: 'Go month-to-month while you look elsewhere', resolve: (c) => { const prop = c.g.properties[c.params.propId]; prop.rent = Math.round(c.params.newRent * 1.1); prop.leaseEndDay = c.g.day + 60; return 'You can stay month-to-month (at a premium) while you search on the Properties page.'; } },
    ],
  },
  {
    id: 'tenant_problem', category: 'money', title: 'Trouble with your tenant',
    valid: (c) => !!c.g.properties[c.params.propId]?.tenant,
    prepare: (c) => { c.params.kind = pick(c.g, ['arrears', 'damage']); c.params.amount = Math.round(c.g.properties[c.params.propId].tenant!.rent * (c.params.kind === 'arrears' ? 2 : 1.5)); },
    body: (c) => { const prop = c.g.properties[c.params.propId]; return c.params.kind === 'arrears' ? `Your tenant at ${prop.name} has stopped paying rent. They owe ${c.money(c.params.amount)}.` : `Your tenant at ${prop.name} caused damage that will cost ${c.money(c.params.amount)} to repair.`; },
    choices: [
      { id: 'evict', label: 'Start eviction proceedings', resolve: (c) => { const prop = c.g.properties[c.params.propId]; pay(c, cost(c.g, 1500), 'Eviction legal fees', 'housing'); prop.tenant = null; stress(c, 6); return 'After weeks of paperwork, the property is empty again.'; } },
      { id: 'patience', label: 'Give them time', resolve: (c) => { const prop = c.g.properties[c.params.propId]; if (chance(c.g, (prop.tenant!.reliability) / 100)) { prop.tenant!.reliability += 10; return 'They caught up. Your patience paid off.'; } pay(c, c.params.amount, 'Lost rent / repairs', 'housing'); prop.tenant = null; return 'They skipped out without paying. Lesson learned.'; } },
      { id: 'pay', label: 'Absorb the cost', resolve: (c) => { pay(c, c.params.amount, 'Tenant repairs / arrears', 'housing'); return 'You absorbed the cost to keep things simple.'; } },
    ],
  },
  // ── Vehicles ───────────────────────────────────────────────────────────────
  {
    id: 'car_accident', category: 'money', title: 'Car accident!',
    valid: (c) => !!c.g.vehicles[c.params.vehicleId],
    prepare: (c) => { const v = c.g.vehicles[c.params.vehicleId]; c.params.damage = Math.round(Math.max(cost(c.g, 800), v.value * (0.15 + rand(c.g) * 0.5))); c.params.injured = chance(c.g, 0.25); c.params.fault = chance(c.g, 0.55); },
    body: (c) => { const v = c.g.vehicles[c.params.vehicleId]; return `${c.params.fault ? 'You misjudged a junction and' : 'Another driver ran a red light and'} crashed into ${c.params.fault ? 'another car' : 'your car'}. Your ${v.name} needs ${c.money(c.params.damage)} of repairs.${c.params.injured ? ' You were hurt.' : ''}${v.insured ? '' : ' You are not insured.'}`; },
    choices: (c) => {
      const v = c.g.vehicles[c.params.vehicleId];
      const excess = cost(c.g, 500);
      return [
        { id: 'claim', label: 'Claim on your insurance', hint: `Excess ${c.money(excess)}; premiums rise`, available: () => (v.insured ? null : 'You are not insured.'), resolve: (cc) => { pay(cc, c.params.fault ? excess : 0, 'Insurance excess', 'transport'); stat(cc.g, 'accidents'); v.condition = clamp(v.condition - 10); if (c.params.injured) injure(cc); return 'Insurance covered the repairs.'; } },
        { id: 'pay', label: 'Pay for repairs yourself', hint: c.money(c.params.damage * (c.params.fault ? 1.6 : 0.4)), resolve: (cc) => { pay(cc, c.params.damage * (c.params.fault ? 1.6 : 0.4), 'Accident repairs', 'transport'); if (c.params.fault && !v.insured) { cc.p.criminalRecord += 0; pay(cc, cost(cc.g, 1000), 'Fine for driving uninsured', 'legal'); } if (c.params.injured) injure(cc); return c.params.fault ? 'You covered the damage to both cars.' : 'You paid what the other driver’s insurer didn’t.'; } },
        { id: 'scrap', label: 'Write the car off and sell it for scrap', resolve: (cc) => { const val = Math.round(v.value * 0.15); gain(cc, val, 'Scrap value'); delete cc.g.vehicles[v.id]; if (c.params.injured) injure(cc); return `You scrapped the ${v.name} for ${c.money(val)}.`; } },
      ];
    },
  },
  {
    id: 'breakdown', category: 'money', title: 'Breakdown',
    valid: (c) => !!c.g.vehicles[c.params.vehicleId],
    body: (c) => { const v = c.g.vehicles[c.params.vehicleId]; return `Your ${v.name} broke down on the way to work. The mechanic quotes ${c.money(cost(c.g, 400 + (100 - v.condition) * 15))}.`; },
    choices: [
      { id: 'fix', label: 'Fix it properly', resolve: (c) => { const v = c.g.vehicles[c.params.vehicleId]; pay(c, cost(c.g, 400 + (100 - v.condition) * 15), 'Car repair', 'transport'); v.condition = clamp(v.condition + 35); return 'Running like new (almost).'; } },
      { id: 'cheap', label: 'Cheap patch job', tone: 'risky', resolve: (c) => { const v = c.g.vehicles[c.params.vehicleId]; pay(c, cost(c.g, 150), 'Quick car fix', 'transport'); v.condition = clamp(v.condition + 8); return 'It runs. For now.'; } },
      { id: 'sell', label: 'Sell it as-is', resolve: (c) => { const v = c.g.vehicles[c.params.vehicleId]; const val = Math.round(v.value * 0.45); gain(c, val, `Sold ${v.name} as-is`); delete c.g.vehicles[v.id]; return `You sold it for ${c.money(val)}.`; } },
    ],
  },
  {
    id: 'uninsured_stop', category: 'life', title: 'Pulled over',
    auto: (c) => { pay(c, cost(c.g, 1000), 'Fine: driving uninsured', 'legal'); stat(c.g, 'fines'); return `Police stopped you and discovered you had no insurance. Fine: ${c.money(cost(c.g, 1000))}.`; },
    body: () => '', choices: [],
  },
  {
    id: 'unlicensed_stop', category: 'life', title: 'Pulled over',
    auto: (c) => { pay(c, cost(c.g, 1500), 'Fine: driving without a licence', 'legal'); if (c.age >= 18) c.p.criminalRecord += 1; c.g.habits.commute = 'transit'; mood(c, 'arrested', 'Caught driving unlicensed', -12, 60); return `Police caught you driving without a licence. Fine: ${c.money(cost(c.g, 1500))}${c.age >= 18 ? ' and a criminal record' : ''}. You now take public transport.`; },
    body: () => '', choices: [],
  },
  // ── Business ───────────────────────────────────────────────────────────────
  {
    id: 'business_crunch', category: 'career', title: (c) => `${c.g.businesses[c.params.businessId]?.name}: cash crunch`,
    valid: (c) => c.g.businesses[c.params.businessId]?.status === 'active' && c.g.businesses[c.params.businessId].cash < 0,
    body: (c) => { const b = c.g.businesses[c.params.businessId]; return `${b.name} is ${c.money(-b.cash)} in the red and can’t pay its bills. What do you do?`; },
    choices: (c) => {
      const b = c.g.businesses[c.params.businessId];
      const need = Math.round(-b.cash + cost(c.g, 2000));
      return [
        { id: 'inject', label: `Inject ${c.money(need)} of your own money`, available: (cc) => (canAfford(cc.g, need) ? null : 'You don’t have enough cash.'), resolve: (cc) => injectCash(cc.g, b.id, need).message },
        { id: 'loan', label: 'Take a business loan', resolve: (cc) => { const r = takeLoan(cc.g, 'business', need, 60, { label: `Business loan – ${b.name}`, disburse: false }); if (r.ok) b.cash += need; return r.message; } },
        { id: 'cut', label: 'Lay off half the staff', resolve: (cc) => { updateBusiness(cc.g, b.id, { employees: Math.floor(b.employees / 2), marketing: b.marketing / 2 }); b.cash = 0; b.reputation = clamp(b.reputation - 8); return 'Painful cuts. The business limps on.'; } },
        { id: 'close', label: 'Close the business', tone: 'bad', resolve: (cc) => closeBusiness(cc.g, b.id).message },
      ];
    },
  },
  {
    id: 'business_event', category: 'career', title: (c) => c.g.businesses[c.params.businessId]?.name ?? 'Your business',
    valid: (c) => c.g.businesses[c.params.businessId]?.status === 'active',
    prepare: (c) => { c.params.kind = pick(c.g, ['client', 'review', 'lawsuit', 'quit', 'competitor', 'viral']); },
    body: (c) => ({
      client: 'A large client wants a big contract — but needs it delivered fast, which means overtime for you and your team.',
      review: 'An influential critic wrote a scathing review of your business.',
      lawsuit: `A customer is suing your business for ${c.money(cost(c.g, 25000))}.`,
      quit: 'Your best employee just handed in their notice. They have a competing offer.',
      competitor: 'A well-funded competitor opened right across the street.',
      viral: 'A video about your business went viral overnight!',
    } as Record<string, string>)[c.params.kind],
    choices: (c) => {
      const b = c.g.businesses[c.params.businessId];
      switch (c.params.kind) {
        case 'client': return [
          { id: 'take', label: 'Take the contract', resolve: (cc) => { b.cash += cost(cc.g, 30000); b.reputation = clamp(b.reputation + 4); stress(cc, 12); return 'You delivered — exhausted but richer.'; } },
          { id: 'pass', label: 'Politely decline', resolve: () => 'You kept your sanity and your team happy.' },
        ];
        case 'review': return [
          { id: 'respond', label: 'Respond graciously and improve', resolve: (cc) => { b.quality = clamp(b.quality + 4); b.reputation = clamp(b.reputation - 3); return 'Your measured response won some goodwill.'; } },
          { id: 'fight', label: 'Fire back publicly', tone: 'risky', resolve: (cc) => { b.reputation = clamp(b.reputation - (chance(cc.g, 0.6) ? 12 : -4)); return 'The internet had opinions about your reply.'; } },
          { id: 'ignore', label: 'Ignore it', resolve: () => { b.reputation = clamp(b.reputation - 6); return 'The review lingered at the top of search results.'; } },
        ];
        case 'lawsuit': return [
          { id: 'settle', label: 'Settle out of court', resolve: (cc) => { b.cash -= cost(cc.g, 12000); return 'You settled quietly.'; } },
          { id: 'fight', label: 'Fight it in court', tone: 'risky', resolve: (cc) => { b.cash -= cost(cc.g, 6000); if (chance(cc.g, 0.55)) return 'You won the case.'; b.cash -= cost(cc.g, 25000); b.reputation = clamp(b.reputation - 6); return 'You lost and must pay damages.'; } },
        ];
        case 'quit': return [
          { id: 'counter', label: 'Counter-offer with a raise', resolve: (cc) => { b.cash -= cost(cc.g, 6000); return 'They stayed — for now.'; } },
          { id: 'let', label: 'Let them go', resolve: () => { b.quality = clamp(b.quality - 8); return 'Quality dipped while you hired a replacement.'; } },
        ];
        case 'competitor': return [
          { id: 'compete', label: 'Double your marketing for a while', resolve: (cc) => { b.cash -= b.marketing * 3; b.reputation = clamp(b.reputation + 3); return 'You held your ground.'; } },
          { id: 'premium', label: 'Move upmarket (premium pricing)', resolve: () => { b.pricing = 'premium'; return 'You repositioned as the premium option.'; } },
          { id: 'nothing', label: 'Do nothing', resolve: () => { b.reputation = clamp(b.reputation - 5); return 'Some customers drifted away.'; } },
        ];
        default: return [
          { id: 'ride', label: 'Ride the wave', resolve: (cc) => { b.reputation = clamp(b.reputation + 12); cc.p.fame = clamp(cc.p.fame + 3); mood(cc, 'viral', 'Business went viral', 8, 20); return 'Customers queued around the block.'; } },
        ];
      }
    },
  },
  {
    id: 'acquisition_offer', category: 'career', title: 'Acquisition offer',
    valid: (c) => c.g.businesses[c.params.businessId]?.status === 'active',
    prepare: (c) => { const b = c.g.businesses[c.params.businessId]; c.params.offer = Math.round(b.valuation * (0.9 + rand(c.g) * 0.5)); },
    body: (c) => { const b = c.g.businesses[c.params.businessId]; return `A larger company offers to buy ${b.name} for ${c.money(c.params.offer)} (current valuation ${c.money(b.valuation)}).`; },
    choices: [
      { id: 'accept', label: 'Accept and cash out', tone: 'good', resolve: (c) => sellBusiness(c.g, c.params.businessId, c.params.offer).message },
      { id: 'counter', label: 'Counter-offer 30% higher', tone: 'risky', resolve: (c) => (chance(c.g, 0.4) ? sellBusiness(c.g, c.params.businessId, c.params.offer * 1.3).message : 'They walked away from the table.') },
      { id: 'decline', label: 'Decline — you’re building something bigger', resolve: () => 'You turned them down.' },
    ],
  },
  // ── World ──────────────────────────────────────────────────────────────────
  {
    id: 'travel_event', category: 'life', title: (c) => `In ${getCity(c.params.cityId).name}`,
    valid: (c) => !!c.g.travel.currentTrip,
    prepare: (c) => { c.params.kind = pick(c.g, ['local', 'food', 'luggage', 'adventure', 'pickpocket']); },
    body: (c) => ({
      local: 'At a café you get talking with a charming local who offers to show you around.',
      food: 'Something you ate at a street stall is not agreeing with you.',
      luggage: 'The airline lost your luggage.',
      adventure: 'A tour guide offers an unforgettable (and pricey) excursion.',
      pickpocket: 'In a crowded market, someone bumps into you. Your wallet is gone!',
    } as Record<string, string>)[c.params.kind],
    choices: (c) => {
      switch (c.params.kind) {
        case 'local': return [
          { id: 'yes', label: 'Accept the offer', resolve: (cc) => { const n = meetPerson(cc.g, `Met while travelling in ${getCity(c.params.cityId).name}`, { cityId: c.params.cityId, romantic: !cc.p.partnerId && cc.age >= 18 }); bond(cc, n.id, 15); mood(cc, 'travel_friend', 'A magical day with a local', 8, 20); return `${n.firstName} showed you the real ${getCity(c.params.cityId).name}. You swapped numbers.`; } },
          { id: 'no', label: 'Politely decline', resolve: () => 'You continued exploring alone.' },
        ];
        case 'food': return [
          { id: 'pharmacy', label: 'Find a pharmacy', resolve: (cc) => { pay(cc, cost(cc.g, 30), 'Medicine abroad', 'health'); health(cc, -1); return 'A day lost, but you recovered.'; } },
          { id: 'tough', label: 'Tough it out', resolve: (cc) => { health(cc, -3); mood(cc, 'sick_trip', 'Sick on holiday', -6, 7); return 'Two miserable days in the hotel.'; } },
        ];
        case 'luggage': return [
          { id: 'buy', label: 'Buy new clothes and claim later', resolve: (cc) => { pay(cc, cost(cc.g, 250), 'Emergency clothes', 'travel'); if (chance(cc.g, 0.7)) { gain(cc, cost(cc.g, 250), 'Airline compensation'); return 'The airline reimbursed you.'; } return 'The airline’s claims process is a nightmare.'; } },
          { id: 'wait', label: 'Wait for it to arrive', resolve: (cc) => { mood(cc, 'luggage', 'Lost luggage', -4, 5); return 'Your bag turned up three days later.'; } },
        ];
        case 'adventure': return [
          { id: 'go', label: 'Book the excursion', available: (cc) => (canAfford(cc.g, cost(cc.g, 300)) ? null : 'Too expensive.'), resolve: (cc) => { pay(cc, cost(cc.g, 300), 'Excursion', 'travel'); mood(cc, 'adventure', 'Once-in-a-lifetime excursion', 12, 60); return 'Absolutely worth it.'; } },
          { id: 'skip', label: 'Skip it', resolve: () => 'You saved the money.' },
        ];
        default: return [
          { id: 'police', label: 'Report it to the police', resolve: (cc) => { const lost = Math.min(liquid(cc.g), cost(cc.g, 150)); pay(cc, lost, 'Stolen wallet', 'travel'); mood(cc, 'robbed', 'Pickpocketed abroad', -6, 10); return `You lost ${c.money(lost)} and spent an afternoon at the police station.`; } },
          { id: 'chase', label: 'Chase the thief', tone: 'risky', resolve: (cc) => { if (chance(cc.g, 0.2 + cc.p.health.fitness / 300)) return 'You caught up and got your wallet back!'; const lost = Math.min(liquid(cc.g), cost(cc.g, 150)); pay(cc, lost, 'Stolen wallet', 'travel'); return 'They vanished into the crowd.'; } },
        ];
      }
    },
  },
  {
    id: 'naturalisation', category: 'life', title: (c) => `Citizenship of ${getCountry(c.params.countryId).name}`,
    body: (c) => `After more than five years living in ${getCountry(c.params.countryId).name}, you are eligible to apply for citizenship (fee ${c.money(cost(c.g, 1500))}).`,
    choices: [
      { id: 'apply', label: 'Apply for citizenship', resolve: (c) => { pay(c, cost(c.g, 1500), 'Citizenship application', 'legal'); if (chance(c.g, c.p.criminalRecord > 0 ? 0.3 : 0.92)) { c.p.citizenships.push(c.params.countryId); mood(c, 'citizen', 'Became a citizen', 10, 60); return `You are now a citizen of ${getCountry(c.params.countryId).name}!`; } return 'Your application was refused.'; } },
      { id: 'no', label: 'Not now', resolve: () => 'You may apply later.' },
    ],
  },
]);

function interview(c: Ctx, bonus: number): string {
  const a = app(c)!;
  a.status = 'interview';
  const career = getCareer(a.listing.careerId);
  const base = a.listing.partTime ? 0.55 : qualification(c.g, c.p, career!, a.listing.level, a.listing.cityId).score;
  const nerves = c.p.personality.neuroticism / 400;
  const score = clamp(base + bonus - nerves + (rand(c.g) - 0.5) * 0.3);
  a.interviewScore = score;
  learn(c, 'charisma', 0.5);
  const pOffer = clamp(score * 1.1 - a.listing.competition * 0.25 + 0.15, 0.05, 0.95);
  if (chance(c.g, pOffer)) {
    const salary = Math.round(a.listing.salary * (0.95 + score * 0.1));
    c.g.scheduled.push({ day: c.g.day + randInt(c.g, 2, 7), defId: 'job_offer', params: { appId: a.id, salary, vacation: a.listing.partTime ? 0 : 20 + Math.round(rand(c.g) * 6), remote: a.listing.remote } });
    a.status = 'offer';
    return 'The interview went well. They said they’d be in touch soon…';
  }
  a.status = 'rejected';
  mood(c, 'interview_fail', 'Didn’t get the job', -4, 10);
  return 'They called to say they went with another candidate.';
}

function negotiate(c: Ctx, kind: 'salary' | 'vacation' | 'remote'): string {
  const charisma = skill(c.p, 'charisma');
  const econ = c.g.economy.phase === 'recession' ? -0.2 : 0.05;
  const pOk = clamp(0.45 + charisma / 250 + econ + ((app(c)!.interviewScore ?? 0.5) - 0.5), 0.1, 0.9);
  const next = { ...c.params };
  if (kind === 'salary') next.negotiated = true;
  if (kind === 'vacation') next.askedVacation = true;
  if (kind === 'remote') next.askedRemote = true;
  let msg: string;
  if (chance(c.g, pOk)) {
    if (kind === 'salary') { const pct = 0.05 + rand(c.g) * 0.1; next.salary = Math.round(c.params.salary * (1 + pct)); msg = `They agreed to ${c.money(next.salary)} (+${(pct * 100).toFixed(0)}%).`; }
    else if (kind === 'vacation') { next.vacation = c.params.vacation + 5; msg = `They agreed to ${next.vacation} days of holiday.`; }
    else { next.remote = true; msg = 'They agreed you can work remotely.'; }
  } else if (kind === 'salary' && chance(c.g, 0.15)) {
    app(c)!.status = 'rejected';
    mood(c, 'offer_rescinded', 'Offer withdrawn', -8, 20);
    return 'They withdrew the offer. Ouch.';
  } else msg = 'They said no, but the original offer still stands.';
  c.g.scheduled.push({ day: c.g.day, defId: 'job_offer', params: next });
  return msg;
}

function acceptOffer(c: Ctx): string {
  const a = app(c)!;
  a.status = 'accepted';
  const l = a.listing;
  const remote = !!c.params.remote;
  if (l.cityId !== c.p.cityId && !remote) {
    c.g.flags.workVisa = getCity(l.cityId).countryId;
    c.g.flags.relocatingForJob = true;
    if (c.p.job) leaveJob(c.g, `Left for a new job at ${l.employer}`, false);
    const r = relocate(c.g, l.cityId);
    if (!r.ok) return `You accepted, but the move failed: ${r.message}`;
  }
  startJob(c.g, l, c.params.salary, c.params.vacation, remote);
  for (const other of c.g.applications) if (other !== a && ['pending', 'interview', 'offer'].includes(other.status)) other.status = 'withdrawn';
  const pt = PART_TIME_JOBS.find((x) => x.id === l.careerId);
  return `You start as ${l.title} at ${l.employer}${pt ? ' alongside your studies' : ''}.`;
}

function election(c: Ctx, spend: number): string {
  pay(c, spend, 'Campaign spending', 'career');
  const level = c.params.level as number;
  const pWin = electionChance(c.g, level, spend);
  learn(c, 'charisma', 2);
  if (chance(c.g, pWin)) {
    const career = getCareer('politician')!;
    const lv = career.levels[level];
    if (c.p.job && c.p.job.careerId !== 'politician') leaveJob(c.g, 'Elected to public office', false);
    if (c.p.job?.careerId === 'politician') {
      c.p.job.level = level; c.p.job.title = lv.title; c.p.job.salary = wage(c.g, lv.salary, c.p.cityId); c.p.job.levelStartDay = c.g.day;
    } else {
      startJob(c.g, { id: 'elect', careerId: 'politician', level, title: lv.title, employer: `${getCity(c.p.cityId).name} government`, cityId: c.p.cityId, salary: wage(c.g, lv.salary, c.p.cityId), hoursPerWeek: career.hours, remote: false, partTime: false, postedDay: c.g.day, expiresDay: c.g.day, benefits: true, competition: 0 }, wage(c.g, lv.salary, c.p.cityId), 25, false);
    }
    c.p.fame = clamp(c.p.fame + 10 + level * 6);
    mood(c, 'elected', 'Won the election!', 18, 90);
    log(c.g, `🗳️ You won the election and became ${lv.title}!`, 'career', 3);
    return `Victory! You are now ${lv.title}.`;
  }
  mood(c, 'lost_election', 'Lost the election', -12, 60);
  return `You lost with ${(pWin * 100 * (0.6 + rand(c.g) * 0.5)).toFixed(0)}% of the vote.`;
}

function injure(c: Ctx) {
  c.p.health.conditions.push({ id: 'broken_bone', onsetDay: c.g.day, severity: 50, diagnosed: true, treated: true, treatmentCost: 0 });
  pay(c, visitCost(c.g, 3500), 'Hospital treatment', 'health');
  health(c, -8);
}

export { cap, fullName, player, ageOf, HOUSE_PLANS };
