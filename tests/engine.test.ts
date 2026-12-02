import { describe, expect, it } from 'vitest';
import {
  newGame, advance, tickDay, resolveEvent, type GameState, type NewGameOptions, Finance, Career, Education, Housing, Relationships, Core, Activities, Data, Legacy, fmtMoney,
} from '../src/engine';
import { rand } from '../src/engine/rng';
import { amortizedPayment } from '../src/engine/util';

function opts(over: Partial<NewGameOptions> = {}): NewGameOptions {
  return {
    mode: 'normal', firstName: 'Test', lastName: 'Player', gender: 'female', orientation: 'straight',
    birthDate: { y: 2000, m: 3, d: 14 }, nationality: 'fr', birthCityId: 'lyon',
    appearance: { skinTone: 3, hairColor: '#3B2A20', hairStyle: 'long', eyeColor: '#5B3A21', heightCm: 165, facialHair: 'none', glasses: false },
    personality: { openness: 60, conscientiousness: 65, extraversion: 55, agreeableness: 60, neuroticism: 40 },
    attributes: { intelligence: 70, creativity: 55, athleticism: 50, social: 60, looks: 60 },
    traits: ['quick_learner'], interests: ['reading', 'travel', 'music'], familyTier: 2, seed: 12345, ...over,
  };
}

/** Resolve every pending decision by picking a random enabled choice. */
function autoResolve(g: GameState) {
  let guard = 0;
  while (g.pendingEvents.length && guard++ < 50) {
    const e = g.pendingEvents[0];
    const options = e.choices.filter((c) => !c.disabled);
    const choice = options[Math.floor(rand(g) * options.length)] ?? e.choices[0];
    resolveEvent(g, e.uid, choice.id, e.input?.default);
  }
}

function assertSane(g: GameState) {
  const f = g.finances;
  for (const v of [f.checking, f.savings, f.retirement, g.economy.priceIndex]) expect(Number.isFinite(v)).toBe(true);
  for (const p of Object.values(g.people)) {
    expect(Number.isFinite(p.happiness)).toBe(true);
    expect(Number.isFinite(p.health.health)).toBe(true);
    expect(Number.isFinite(p.wealth)).toBe(true);
  }
  const p = g.people[g.playerId];
  expect(p).toBeTruthy();
}

describe('new game', () => {
  it('creates a newborn with a family and a home', () => {
    const g = newGame(opts());
    const p = Core.player(g);
    expect(Core.ageOf(g, p)).toBe(0);
    expect(p.fatherId && p.motherId).toBeTruthy();
    expect(g.residenceId).toBeTruthy();
    expect(Object.keys(g.people).length).toBeGreaterThan(3);
    expect(g.jobMarket.listings.length).toBeGreaterThan(0);
  });

  it('is deterministic for a given seed', () => {
    const a = newGame(opts());
    const b = newGame(opts());
    advance(a, 400); autoResolve(a); advance(a, 400);
    advance(b, 400); autoResolve(b); advance(b, 400);
    expect(a.day).toBe(b.day);
    expect(Object.keys(a.people)).toEqual(Object.keys(b.people));
  });

  it('sandbox mode starts as an adult with money and education', () => {
    const g = newGame(opts({ mode: 'sandbox', sandbox: { startAge: 25, startingMoney: 50000, education: 'bachelor', majorId: 'cs', cityId: 'paris' } }));
    const p = Core.player(g);
    expect(Core.ageOf(g, p)).toBe(25);
    expect(g.finances.checking).toBe(50000);
    expect(p.education.degrees[0]?.majorId).toBe('cs');
    expect(p.cityId).toBe('paris');
  });
});

describe('systems', () => {
  it('computes progressive taxes', () => {
    const g = newGame(opts());
    const low = Finance.annualTax(g, 'us', 30000);
    const high = Finance.annualTax(g, 'us', 300000);
    expect(high.effective).toBeGreaterThan(low.effective);
    expect(Finance.annualTax(g, 'ae', 100000).income).toBe(0);
  });

  it('amortises loans correctly', () => {
    const pmt = amortizedPayment(200000, 0.06, 360);
    expect(pmt).toBeGreaterThan(1199);
    expect(pmt).toBeLessThan(1200);
  });

  it('runs the job application → interview → offer pipeline', () => {
    const g = newGame(opts({ mode: 'sandbox', sandbox: { startAge: 24, startingMoney: 20000, education: 'bachelor', majorId: 'cs', cityId: 'lyon' } }));
    const p = Core.player(g);
    p.skills.programming = 70; p.skills.charisma = 60;
    const career = Data.CAREERS.find((c) => c.id === 'software')!;
    const q = Career.qualification(g, p, career, 0);
    expect(q.ok).toBe(true);
    let hired = false;
    for (let attempt = 0; attempt < 40 && !hired; attempt++) {
      g.jobMarket.listings.push({ id: `t${attempt}`, careerId: 'software', level: 0, title: 'Junior Developer', employer: 'Test Co', cityId: 'lyon', salary: 50000, hoursPerWeek: 40, remote: false, partTime: false, postedDay: g.day, expiresDay: g.day + 30, benefits: true, competition: 0.2 });
      Career.applyForJob(g, `t${attempt}`);
      for (let d = 0; d < 30 && !p.job; d++) {
        advance(g, 1);
        while (g.pendingEvents.length) {
          const e = g.pendingEvents[0];
          const pickId = e.defId === 'job_response' ? 'honest' : e.defId === 'job_offer' ? 'accept' : (e.choices.find((c) => !c.disabled)?.id ?? e.choices[0].id);
          resolveEvent(g, e.uid, pickId, e.input?.default);
        }
      }
      hired = !!p.job;
    }
    expect(hired).toBe(true);
    expect(p.job!.employer).toBe('Test Co');
  });

  it('pays salary and bills monthly with statements', () => {
    const g = newGame(opts({ mode: 'sandbox', sandbox: { startAge: 30, startingMoney: 5000, education: 'bachelor', majorId: 'finance', cityId: 'lyon' } }));
    const p = Core.player(g);
    p.job = { careerId: 'accountant', level: 1, title: 'Accountant', employer: 'X', industry: 'finance', salary: 60000, hoursPerWeek: 40, vacationDays: 25, vacationUsed: 0, remote: false, partTime: false, startDay: g.day, levelStartDay: g.day, performance: 60, nextReviewDay: g.day + 365, poorReviews: 0, onPIP: false, managerId: null, colleagueIds: [], benefits: true };
    for (let i = 0; i < 70; i++) { advance(g, 1); autoResolve(g); }
    expect(g.finances.statements.length).toBeGreaterThan(0);
    const st = g.finances.statements[0];
    expect(st.income.some((l) => l.label.startsWith('Salary'))).toBe(true);
    expect(st.expenses.some((l) => l.category === 'housing')).toBe(true);
  });

  it('can rent and then buy property with a mortgage', () => {
    const g = newGame(opts({ mode: 'sandbox', sandbox: { startAge: 32, startingMoney: 400000, education: 'bachelor', majorId: 'cs', cityId: 'lyon' } }));
    const p = Core.player(g);
    p.job = { careerId: 'software', level: 2, title: 'Senior Software Engineer', employer: 'X', industry: 'tech', salary: 150000, hoursPerWeek: 40, vacationDays: 25, vacationUsed: 0, remote: false, partTime: false, startDay: g.day - 2000, levelStartDay: g.day, performance: 70, nextReviewDay: g.day + 365, poorReviews: 0, onPIP: false, managerId: null, colleagueIds: [], benefits: true };
    g.finances.creditScore = 760;
    Housing.generatePropertyListings(g, 'lyon');
    const sale = g.propertyMarket.listings.filter((l) => l.ownership === 'owned' && l.kind !== 'land').sort((a, b) => a.value - b.value)[0];
    const r = Housing.buyProperty(g, sale.id, { downPct: 0.2, years: 25, mortgage: true, moveIn: true });
    expect(r.ok).toBe(true);
    expect(g.residenceId).toBe(sale.id);
    expect(g.finances.loans.some((l) => l.kind === 'mortgage')).toBe(true);
  });

  it('dating can progress to marriage', () => {
    const g = newGame(opts({ mode: 'sandbox', sandbox: { startAge: 28, startingMoney: 100000 } }));
    const p = Core.player(g);
    p.attributes.looks = 95; p.skills.charisma = 90;
    let npc = Relationships.meetPerson(g, 'test', { romantic: true });
    const r = Core.ensureRel(g, p.id, npc.id);
    r.bond = 60; r.romance = 70;
    for (let i = 0; i < 10 && !p.partnerId; i++) { g.week.usedHours = 0; Relationships.interact(g, npc.id, 'ask_out'); if (!p.partnerId) { npc = Relationships.meetPerson(g, 'test', { romantic: true }); } }
    const rel = Core.getRel(g, p.id, p.partnerId!)!;
    expect(rel).toBeTruthy();
    rel.type = 'engaged';
    Core.player(g);
    g.scheduled.push({ day: g.day, defId: 'wedding', params: { npcId: p.partnerId } });
    advance(g, 1);
    const ev = g.pendingEvents.find((e) => e.defId === 'wedding')!;
    resolveEvent(g, ev.uid, 'courthouse');
    expect(p.married).toBe(true);
  });

  it('activities spend time and money', () => {
    const g = newGame(opts({ mode: 'sandbox', sandbox: { startAge: 25, startingMoney: 1000 } }));
    const before = Core.player(g).health.fitness;
    const r = Activities.performActivity(g, 'run');
    expect(r.ok).toBe(true);
    expect(Core.player(g).health.fitness).toBeGreaterThan(before);
    expect(g.week.usedHours).toBeGreaterThan(0);
  });

  it('formats money in local currency', () => {
    const g = newGame(opts());
    expect(fmtMoney(g, 1000)).toMatch(/€/);
  });
});

describe('full life simulation', () => {
  for (const [label, o] of [
    ['France, normal mode', opts()],
    ['US, realistic mode, poor family', opts({ mode: 'realistic', nationality: 'us', birthCityId: 'austin', familyTier: 0, seed: 777, gender: 'male' })],
    ['Algeria, wealthy family', opts({ nationality: 'dz', birthCityId: 'algiers', familyTier: 4, seed: 4242 })],
    ['Japan, legacy mode', opts({ mode: 'legacy', nationality: 'jp', birthCityId: 'tokyo', seed: 99, birthDate: { y: 1985, m: 7, d: 1 } })],
  ] as [string, NewGameOptions][]) {
    it(`simulates an entire lifetime without errors: ${label}`, () => {
      const g = newGame(o);
      const t0 = Date.now();
      let years = 0;
      while (!g.dead && years < 115) {
        let days = 0;
        while (days < 365 && !g.dead) {
          days += advance(g, 365 - days);
          autoResolve(g);
          // Occasionally the auto-player takes initiative.
          const p = Core.player(g);
          const age = Core.ageOf(g, p);
          if (!g.dead && age >= 18 && !p.job && !p.education.current && rand(g) < 0.05) {
            const l = g.jobMarket.listings.find((x) => x.cityId === p.cityId && Career.qualification(g, p, Data.CAREERS.find((c) => c.id === x.careerId) ?? Data.CAREERS[0], x.level).ok);
            if (l) Career.applyForJob(g, l.id);
          }
          if (!g.dead && age >= 17 && age <= 19 && !p.education.current && rand(g) < 0.05) {
            const inst = Data.institutionsIn(Data.getCity(p.cityId))[0];
            if (inst) Education.applyToUniversity(g, inst.id, 'business', 'bachelor');
          }
          if (!g.dead && age >= 22 && Core.livesWithParents(g) && rand(g) < 0.03) {
            const rental = g.propertyMarket.listings.find((x) => x.ownership === 'rented');
            if (rental) Housing.rentProperty(g, rental.id);
          }
        }
        years += 1;
        assertSane(g);
      }
      const ms = Date.now() - t0;
      expect(g.dead || years >= 115).toBe(true);
      expect(Core.player(g).careerHistory.length + (Core.player(g).job ? 1 : 0)).toBeGreaterThanOrEqual(0);
      // Save files must round-trip through JSON.
      const json = JSON.stringify(g);
      const restored = JSON.parse(json) as GameState;
      expect(restored.day).toBe(g.day);
      expect(json.length).toBeLessThan(6_000_000);
      // Heirs: continue the family line if possible.
      if (g.dead) {
        const heirs = Legacy.heirs(g);
        if (heirs.length) {
          Legacy.continueAs(g, heirs[0].id);
          expect(g.dead).toBe(false);
          advance(g, 400); autoResolve(g); advance(g, 400);
          assertSane(g);
        }
      }
      console.log(`${label}: lived ${years} years in ${ms}ms, people=${Object.keys(g.people).length}, save=${(json.length / 1024).toFixed(0)}KB, log=${g.log.length}`);
      expect(ms).toBeLessThan(60000);
    });
  }

  it('can tick single days', () => {
    const g = newGame(opts());
    for (let i = 0; i < 30; i++) { tickDay(g); autoResolve(g); }
    assertSane(g);
  });
});

describe('regressions', () => {
  it('children never go into debt (parents cover their costs)', () => {
    for (const seed of [3, 8, 21]) {
      const g = newGame(opts({ seed, familyTier: 0 }));
      for (let y = 0; y < 17; y++) {
        let d = 0;
        while (d < 365 && !g.dead) { d += advance(g, 365 - d); autoResolve(g); }
        if (g.dead) break;
        if (Core.ageOf(g, Core.player(g)) < 18) expect(g.finances.checking).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('sandbox characters start without unrelated certificates', () => {
    const g = newGame(opts({ mode: 'sandbox', seed: 5, sandbox: { startAge: 30, startingMoney: 1000, education: 'bachelor', majorId: 'cs' } }));
    expect(Core.player(g).education.certs).toEqual([]);
  });
});
