import { useState } from 'react';
import { MapPin, Briefcase, GraduationCap, Heart, Wallet, CalendarClock, Trophy, Sparkles, TrendingUp, Cake, HeartPulse, Clock, Newspaper, Activity, Users } from 'lucide-react';
import { Core, Finance, Happiness, Schedule, Relationships, Career, Economy, formatDate, fmtMoney, LIFE_STAGE_LABEL_SAFE, nextDate, dateOf, Routine } from '../engineExtras';
import { useGame, useUI } from '../store';
import { Avatar, PersonAvatar } from '../components/Avatar';
import { Card, Meter, BondBar, Chip, Stat, Empty } from '../components/ui';
import { Sparkline } from '../components/charts';
import { goTo } from '../controls';
import { getCity, getCountry } from '../../engine/data/world';
import { EDU_LABEL } from '../../engine/data/careers';
import { ACHIEVEMENTS } from '../../engine/systems/achievements';

const CAT_COLORS: Record<string, string> = { career: 'info', money: 'warn', love: 'bad', family: 'good', health: 'bad', school: 'info', world: '', life: 'accent', social: '', event: '' };

export function LifePage() {
  const g = useGame();
  const set = useUI((s) => s.set);
  const [logFilter, setLogFilter] = useState<'all' | 'milestones'>('all');
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  const city = getCity(p.cityId);
  const country = getCountry(city.countryId);
  const nw = Finance.netWorth(g);
  const hist = g.finances.netWorthHistory.map((x) => x.value);
  const lastSt = g.finances.statements[0];
  const time = Schedule.weeklyTime(g);
  const hb = Happiness.happinessBreakdown(g);
  const rels = Core.playerRels(g).map((r) => ({ r, n: g.people[Core.otherId(r, p.id)] })).filter((x) => x.n?.alive).sort((a, b) => b.r.bond - a.r.bond).slice(0, 6);
  const partner = Core.partnerOf(g, p);
  const log = g.log.filter((l) => (logFilter === 'milestones' ? l.importance >= 3 : l.importance >= 1)).slice(0, 40);
  const nextBirthday = nextDate(g.day + 1, dateOf(p.birthDay).m, dateOf(p.birthDay).d);

  const upcoming: { day: number; label: string; icon: any }[] = [{ day: nextBirthday, label: `${age + 1}th birthday`, icon: Cake }];
  if (p.job && !p.job.businessId && !p.job.partTime) upcoming.push({ day: p.job.nextReviewDay, label: 'Performance review', icon: Briefcase });
  for (const c of p.education.courses) upcoming.push({ day: c.endDay, label: 'Course ends', icon: GraduationCap });
  const res = g.residenceId ? g.properties[g.residenceId] : null;
  if (res?.leaseEndDay && res.ownership === 'rented') upcoming.push({ day: res.leaseEndDay, label: 'Lease ends', icon: MapPin });
  for (const who of [p, partner]) if (who?.pregnancy) upcoming.push({ day: who.pregnancy.dueDay, label: 'Baby due', icon: Heart });
  if (g.travel.currentTrip) upcoming.push({ day: g.travel.currentTrip.endDay, label: `Return from ${getCity(g.travel.currentTrip.cityId).name}`, icon: MapPin });
  for (const a of g.uniApplications.filter((x) => x.status === 'pending')) upcoming.push({ day: a.decisionDay, label: `Decision: ${a.institution}`, icon: GraduationCap });
  upcoming.sort((a, b) => a.day - b.day);

  const occupation = p.job ? Career.jobTitleLine(p) : p.education.current ? `Student at ${p.education.current.institution}` : age < 3 ? 'Baby' : age < 18 ? 'Child' : p.retired ? 'Retired' : 'Unemployed';
  const notices: { tone: string; text: string; page?: any }[] = [];
  if (g.finances.checking < 0) notices.push({ tone: 'bad', text: 'Your account is overdrawn — you are paying fees and hurting your credit score.', page: 'finances' });
  if (time.free < 0) notices.push({ tone: 'warn', text: `You are over-committed by ${Math.round(-time.free)} hours a week. Stress is building — reduce habits on the Character page.`, page: 'character' });
  if (age >= 18 && !p.job && !p.education.current && !p.retired && !Object.values(g.businesses).some((b) => b.status === 'active')) notices.push({ tone: 'warn', text: 'You are not working or studying. Find a job or enrol somewhere.', page: 'career' });
  if (p.health.conditions.some((c) => c.diagnosed && !c.treated && c.severity > 40)) notices.push({ tone: 'bad', text: 'You have an untreated medical condition.', page: 'character' });
  if (p.health.stress > 75) notices.push({ tone: 'warn', text: 'Your stress is dangerously high. Burnout and illness become likely.', page: 'character' });

  return (
    <div className="page">
      <div className="grid" style={{ gridTemplateColumns: '1.35fr 1fr', marginBottom: 16 }}>
        <div className="card hero">
          <div className="row" style={{ gap: 22, alignItems: 'flex-start' }}>
            <div className="avatar-ring" style={{ padding: 4 }}><Avatar appearance={p.appearance} gender={p.gender} age={age} happiness={p.happiness} size={120} seed={p.id} /></div>
            <div className="grow stack-sm">
              <div className="tiny bold faint" style={{ letterSpacing: '.1em' }}>{LIFE_STAGE_LABEL_SAFE(age).toUpperCase()} · GENERATION {g.meta.generation}</div>
              <h1>{p.firstName} {p.lastName}</h1>
              <div className="muted">{age} years old · born {formatDate(p.birthDay, 'short')}</div>
              <div className="row wrap" style={{ marginTop: 8 }}>
                <Chip><MapPin size={12} />{city.name}, {country.name}</Chip>
                <Chip tone="info"><Briefcase size={12} />{occupation}</Chip>
                <Chip><GraduationCap size={12} />{EDU_LABEL[p.education.level]}</Chip>
                {partner && <Chip tone="bad"><Heart size={12} />{Relationships.relationLabel(g, p, partner)}: {partner.firstName}</Chip>}
                {g.travel.currentTrip && <Chip tone="good">✈️ In {getCity(g.travel.currentTrip.cityId).name}</Chip>}
              </div>
            </div>
          </div>
          <div className="grid g4" style={{ marginTop: 20 }}>
            <Stat label="Net worth" value={<span className={nw < 0 ? 'bad' : ''}>{fmtMoney(g, nw, true)}</span>} />
            <Stat label="Cash" value={fmtMoney(g, Core.liquid(g), true)} />
            <Stat label="Last month" value={lastSt ? <span className={lastSt.net >= 0 ? 'good' : 'bad'}>{lastSt.net >= 0 ? '+' : '−'}{fmtMoney(g, Math.abs(lastSt.net), true)}</span> : '—'} />
            <Stat label="Free time" value={<span className={time.free < 0 ? 'bad' : ''}>{Math.round(time.free)} h/wk</span>} />
          </div>
        </div>
        <Card title="Wellbeing" icon={<HeartPulse size={16} />} iconTone="bad" actions={<button className="btn sm ghost" onClick={() => goTo('character')}>Details</button>}>
          <div className="stack">
            <Meter label="Health" value={p.health.health} />
            <Meter label="Happiness" value={p.happiness} hint={hb.factors.slice(0, 4).map((f) => `${f.label} ${f.value > 0 ? '+' : ''}${f.value}`).join(' · ')} />
            <Meter label="Stress" value={p.health.stress} invert />
            <Meter label="Fitness" value={p.health.fitness} />
            <div className="small muted">Mood drivers: {hb.factors.filter((f) => f.label !== 'Baseline temperament').slice(0, 3).map((f) => <span key={f.label} className={f.value >= 0 ? 'good' : 'bad'}>{f.label} ({f.value > 0 ? '+' : ''}{f.value}) </span>)}</div>
          </div>
        </Card>
      </div>

      {notices.length > 0 && <div className="col" style={{ marginBottom: 16 }}>{notices.map((n) => <div key={n.text} className={`notice ${n.tone}`} style={{ cursor: n.page ? 'pointer' : undefined }} onClick={() => n.page && goTo(n.page)}>{n.text}</div>)}</div>}

      <div className="grid" style={{ gridTemplateColumns: '1.35fr 1fr' }}>
        <div className="stack">
          <Card title="Life story" icon={<Sparkles size={16} />} actions={<div className="seg"><button className={logFilter === 'all' ? 'on' : ''} onClick={() => setLogFilter('all')}>All</button><button className={logFilter === 'milestones' ? 'on' : ''} onClick={() => setLogFilter('milestones')}>Milestones</button></div>}>
            {log.length === 0 ? <Empty>Your story is just beginning.</Empty> : (
              <div className="timeline" style={{ maxHeight: 520, overflowY: 'auto' }}>
                {log.map((l, i) => (
                  <div key={i} className={`timeline-item imp${l.importance}`}>
                    <div className="row between"><span className="tiny faint">{formatDate(l.day, 'short')} · age {Core.ageOf(g, { ...p, alive: false, deathDay: l.day } as any)}</span><span className={`chip ${CAT_COLORS[l.category] ?? ''}`}>{l.category}</span></div>
                    <div style={{ marginTop: 2 }} className={l.importance >= 3 ? 'bold' : ''}>{l.text}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
        <div className="stack">
          <Card title="Your people" icon={<Users size={16} />} iconTone="good" actions={<button className="btn sm ghost" onClick={() => goTo('relationships')}>All</button>}>
            {rels.length === 0 ? <Empty>No one close yet. Get out there!</Empty> : rels.map(({ r, n }) => (
              <div key={n.id} className="list-item click" onClick={() => { set({ page: 'relationships', focusNpc: n.id }); }}>
                <PersonAvatar person={n} age={Core.ageOf(g, n)} size={38} />
                <div className="grow"><div className="row between"><span className="bold">{n.firstName} {n.lastName}</span><span className="tiny muted">{Relationships.relationLabel(g, p, n)}</span></div><div className="tiny faint ellipsis">{Routine.currentActivity(g, n)}</div><BondBar value={r.bond} /></div>
              </div>
            ))}
          </Card>
          <Card title="Coming up" icon={<CalendarClock size={16} />} iconTone="info">
            {upcoming.slice(0, 6).map((u, i) => <div key={i} className="list-item"><u.icon size={15} className="faint" /><span className="grow">{u.label}</span><span className="small muted">{formatDate(u.day, 'short')}</span></div>)}
          </Card>
          <Card title="Money" icon={<Wallet size={16} />} iconTone="warn" actions={<button className="btn sm ghost" onClick={() => goTo('finances')}>Finances</button>}>
            <div className="row between"><Stat label="Net worth trend" value={fmtMoney(g, nw, true)} /><Sparkline data={hist.slice(-36)} width={150} height={44} /></div>
            <div className="kv" style={{ marginTop: 10 }}>
              <dt>Credit score</dt><dd>{age >= 18 ? g.finances.creditScore : '—'}</dd>
              <dt>Debt</dt><dd className={Finance.totalDebt(g) > 0 ? 'bad' : ''}>{fmtMoney(g, Finance.totalDebt(g))}</dd>
              <dt>Economy</dt><dd>{Economy.economyLabel(g)} · inflation {(g.economy.inflation * 100).toFixed(1)}%</dd>
            </div>
          </Card>
          <Card title="Achievements" icon={<Trophy size={16} />} iconTone="warn">
            <div className="row between small"><span className="muted">{Object.keys(g.achievements).length} of {ACHIEVEMENTS.length} unlocked</span><TrendingUp size={14} className="faint" /></div>
            <div className="bar" style={{ margin: '8px 0 12px' }}><i style={{ width: `${(Object.keys(g.achievements).length / ACHIEVEMENTS.length) * 100}%`, background: 'var(--grad-accent)' }} /></div>
            <div className="row wrap">{ACHIEVEMENTS.map((a) => <span key={a.id} className={`chip ${g.achievements[a.id] ? 'good' : ''}`} title={a.description} style={{ opacity: g.achievements[a.id] ? 1 : 0.45 }}>{a.label}</span>)}</div>
          </Card>
          {(g.flags.notifications ?? []).length > 0 && (
            <Card title="News" icon={<Newspaper size={16} />}>
              {(g.flags.notifications as any[]).slice(0, 5).map((n, i) => <div key={i} className="list-item small"><Clock size={13} className="faint" /><div className="grow"><b>{n.title}</b> <span className="muted">{n.text}</span></div></div>)}
            </Card>
          )}
          <div className="row wrap"><button className="btn" onClick={() => goTo('activities')}><Activity size={15} /> Things to do</button><button className="btn" onClick={() => goTo('career')}><Briefcase size={15} /> Jobs</button></div>
        </div>
      </div>
    </div>
  );
}
