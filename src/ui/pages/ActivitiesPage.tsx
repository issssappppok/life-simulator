import { useState } from 'react';
import { Dumbbell, BookOpen, PartyPopper, Tv, Briefcase, Sparkles, Dices, Clock, MapPin } from 'lucide-react';
import { Core, Activities, Schedule, fmtMoney } from '../engineExtras';
import { useGame, act } from '../store';
import { Chip, PageHead, MoneyInput } from '../components/ui';
import { getCity } from '../../engine/data/world';

const CAT_ICON: Record<string, any> = { 'Health & Fitness': Dumbbell, 'Learning & Creativity': BookOpen, 'Social & Nightlife': PartyPopper, Leisure: Tv, 'Money & Career': Briefcase, 'Self-care & Style': Sparkles, Risky: Dices };
const CAT_TONE: Record<string, string> = { 'Health & Fitness': 'good', 'Learning & Creativity': 'info', 'Social & Nightlife': 'pink', Leisure: '', 'Money & Career': 'warn', 'Self-care & Style': 'pink', Risky: 'bad' };

export function ActivitiesPage() {
  const g = useGame();
  const p = Core.player(g);
  const time = Schedule.weeklyTime(g);
  const city = getCity(p.cityId);
  const [bet, setBet] = useState(Core.cost(g, 100));
  const cats = Array.from(new Set(Activities.ACTIVITIES.map((a) => a.category)));
  return (
    <div className="page">
      <PageHead title="Activities" sub={`Things to do in ${city.name}. Each uses free hours from your week.`} actions={<Chip tone={time.available < 3 ? 'bad' : 'good'}><Clock size={13} />{Math.round(time.available)} free hours left this week</Chip>} />
      <div className="stack-lg">
        {cats.map((cat) => {
          const Icon = CAT_ICON[cat] ?? Sparkles;
          return (
            <div key={cat}>
              <h3 className="row" style={{ marginBottom: 10 }}><span className={`icon-chip ${CAT_TONE[cat]}`} style={{ width: 28, height: 28 }}><Icon size={15} /></span>{cat}</h3>
              <div className="grid g-auto">
                {Activities.ACTIVITIES.filter((a) => a.category === cat).map((a) => {
                  const blocked = Activities.activityBlocked(g, a);
                  const price = a.id === 'gym' && g.finances.subscriptions.includes('gym') ? 0 : a.cost ? Core.cost(g, a.cost) : 0;
                  return (
                    <div key={a.id} className="card tight" style={{ opacity: blocked ? 0.6 : 1 }}>
                      <div className="row between"><b>{a.label}</b>{a.place !== 'home' && <Chip><MapPin size={11} />{a.place}</Chip>}</div>
                      <div className="small muted" style={{ margin: '4px 0 10px', minHeight: 36 }}>{a.description}</div>
                      {a.id === 'casino' && !blocked && <div style={{ marginBottom: 8 }}><MoneyInput g={g} value={bet} onChange={setBet} placeholder="Bet" /></div>}
                      <div className="row between">
                        <span className="small faint">{a.hours >= 1 ? `${a.hours}h` : `${Math.round(a.hours * 60)} min`} · {price ? fmtMoney(g, price) : 'free'}</span>
                        <button className="btn sm primary tooltip" data-tip={blocked ?? undefined} disabled={!!blocked} onClick={() => act(() => Activities.performActivity(g, a.id, bet), { modal: ['doctor', 'checkup'].includes(a.id) })}>Do it</button>
                      </div>
                      {blocked && <div className="tiny bad" style={{ marginTop: 6 }}>{blocked}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
