// Life-stage prompts triggered by the calendar.
import { register } from '../engine';
import { bond, mood, pay } from '../helpers';
import { cost, liquid } from '../../systems/core';
import { retire } from '../../systems/career';

register([
  {
    id: 'parents_rent', category: 'family', title: 'A talk with your parents',
    valid: (c) => !!c.g.residenceId && c.g.properties[c.g.residenceId]?.ownership === 'family',
    body: () => 'Your parents sit you down: you’re an adult now, and they think it’s time you contributed to the household — or started thinking about moving out.',
    choices: [
      { id: 'pay', label: 'Agree to pay rent', hint: (c) => `${c.money(cost(c.g, 400))}/month`, resolve: (c) => { c.g.flags.rentToParents = cost(c.g, 400); for (const id of [c.p.fatherId, c.p.motherId]) bond(c, id ?? undefined, 6, 'Started contributing at home'); return 'You’ll pay a modest rent. Your parents appreciate it.'; } },
      { id: 'move', label: 'Promise to move out soon', resolve: (c) => { mood(c, 'move_out_pressure', 'Pressure to move out', -4, 90); return 'Check the Properties page for rentals.'; } },
      { id: 'refuse', label: 'Refuse — family should help family', tone: 'risky', resolve: (c) => { for (const id of [c.p.fatherId, c.p.motherId]) bond(c, id ?? undefined, -10, 'Refused to contribute'); return 'The atmosphere at home is tense.'; } },
    ],
  },
  {
    id: 'retirement_age', category: 'career', title: 'Retirement age',
    valid: (c) => !!c.p.job && !c.p.retired,
    body: (c) => `You’ve reached the state retirement age. You could retire now and draw your pension, or keep working.${c.g.finances.retirement > 0 ? ` Your retirement account holds ${c.money(c.g.finances.retirement)}.` : ''}`,
    choices: [
      { id: 'retire', label: 'Retire', tone: 'good', resolve: (c) => retire(c.g).message },
      { id: 'work', label: 'Keep working a few more years', resolve: (c) => { mood(c, 'still_working', 'Still going strong', 3, 60); return 'You’re not ready to stop yet. You can retire any time from the Career page.'; } },
      { id: 'party', label: 'Retire with a big farewell party', available: (c) => (liquid(c.g) > cost(c.g, 1000) ? null : 'You can’t afford a party.'), resolve: (c) => { pay(c, cost(c.g, 1000), 'Retirement party', 'social'); mood(c, 'farewell', 'Wonderful farewell party', 10, 30); return retire(c.g).message; } },
    ],
  },
]);
