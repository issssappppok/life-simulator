import { useMemo, useState } from 'react';
import { Heart, Search, MessageCircle, Users, PartyPopper, MapPin, Briefcase, Brain, Star } from 'lucide-react';
import { Core, Relationships, Routine, Activities, formatDate, fmtMoney, type Person } from '../engineExtras';
import { useGame, useUI, act } from '../store';
import { PersonAvatar } from '../components/Avatar';
import { BondBar, Card, Chip, Empty, Meter, PageHead, Tabs } from '../components/ui';
import { getCity } from '../../engine/data/world';
import { EDU_LABEL } from '../../engine/data/careers';

const STRUCTURAL = /^(Not with family|Too young|Not appropriate|You need to be|You need a committed|You need to live|You must both be adults|You are not|Only|Not applicable|Not trying|There is nothing|You don’t owe|They are a child|Visits are for family|You live nearby|You are too young|Not in a relationship|You are already in a relationship|You already live together|You are already together|You are already engaged|Break up first|Only while dating|Only for friends|You are already more than)/;

type Cat = 'all' | 'family' | 'romance' | 'friends' | 'work' | 'school' | 'other';
const GROUPS: { id: string; label: string }[] = [{ id: 'social', label: 'Social' }, { id: 'romance', label: 'Romance' }, { id: 'family', label: 'Family' }, { id: 'money', label: 'Money' }, { id: 'conflict', label: 'Conflict' }];

export function RelationshipsPage() {
  const g = useGame();
  const focus = useUI((s) => s.focusNpc);
  const set = useUI((s) => s.set);
  const [cat, setCat] = useState<Cat>('all');
  const [q, setQ] = useState('');
  const [showDead, setShowDead] = useState(false);
  const p = Core.player(g);
  const all = useMemo(() => Core.playerRels(g).map((r) => ({ r, n: g.people[Core.otherId(r, p.id)] })).filter((x) => x.n), [g, g.day, Object.keys(g.rels).length]);
  const items = all.filter(({ n }) => (showDead || n.alive))
    .map((x) => ({ ...x, cat: Relationships.relCategory(g, p, x.n) as Cat }))
    .filter((x) => (cat === 'all' || x.cat === cat) && (!q || `${x.n.firstName} ${x.n.lastName}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (Number(b.n.alive) - Number(a.n.alive)) || b.r.bond - a.r.bond);
  const count = (c: Cat) => all.filter(({ n }) => n.alive && (c === 'all' || Relationships.relCategory(g, p, n) === c)).length;
  const selected = (focus && g.people[focus]) || items[0]?.n;

  return (
    <div className="page">
      <PageHead title="Relationships" sub="Everyone in your life — and what they think of you." actions={<>
        <button className="btn" onClick={() => act(() => Activities.performActivity(g, 'dating_app'))}><Heart size={15} /> Dating app</button>
        <button className="btn" onClick={() => set({ page: 'activities' })}><PartyPopper size={15} /> Meet people</button>
      </>} />
      <div className="row between wrap" style={{ marginBottom: 14 }}>
        <Tabs value={cat} onChange={setCat} items={(['all', 'family', 'romance', 'friends', 'work', 'school', 'other'] as Cat[]).map((c) => ({ id: c, label: c[0].toUpperCase() + c.slice(1), count: count(c) }))} />
        <div className="row"><Chip on={showDead} onClick={() => setShowDead(!showDead)}>Show deceased</Chip><div className="row" style={{ width: 220 }}><Search size={15} className="faint" /><input className="input" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: '360px 1fr', alignItems: 'start' }}>
        <div className="card flush" style={{ maxHeight: 'calc(100vh - 230px)', overflowY: 'auto' }}>
          {items.length === 0 ? <Empty icon={<Users size={26} />}>No one here yet.</Empty> : (
            <div className="list" style={{ padding: 6 }}>
              {items.map(({ r, n }) => (
                <div key={n.id} className={`list-item click ${selected?.id === n.id ? 'on' : ''}`} onClick={() => set({ focusNpc: n.id })}>
                  <PersonAvatar person={n} age={Core.ageOf(g, n)} size={40} />
                  <div className="grow">
                    <div className="row between"><span className="bold ellipsis">{n.firstName} {n.lastName}</span><span className="tiny muted">{n.alive ? Core.ageOf(g, n) : '†'}</span></div>
                    <div className="tiny muted ellipsis">{Relationships.relationLabel(g, p, n)}{n.cityId !== p.cityId ? ` · ${getCity(n.cityId).name}` : ''}</div>
                    <BondBar value={r.bond} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {selected ? <PersonDetail npc={selected} /> : <Card><Empty>Select someone.</Empty></Card>}
      </div>
    </div>
  );
}

function PersonDetail({ npc }: { npc: Person }) {
  const g = useGame();
  const p = Core.player(g);
  const r = Core.getRel(g, p.id, npc.id);
  const age = Core.ageOf(g, npc);
  const label = Relationships.relationLabel(g, p, npc);
  const compat = Relationships.compatibility(p, npc);
  const romanticPossible = !Relationships.isFamily(g, p, npc) && age >= 16 && Core.ageOf(g, p) >= 16;
  const att = romanticPossible ? Relationships.attraction(g, npc, p) : 0;
  const shared = npc.interests.filter((i) => p.interests.includes(i));
  const owe = g.flags[`owe_${npc.id}`] ?? 0;
  return (
    <div className="stack">
      <Card className="hero">
        <div className="row" style={{ gap: 18, alignItems: 'flex-start' }}>
          <PersonAvatar person={npc} age={age} size={104} />
          <div className="grow">
            <div className="tiny faint bold" style={{ letterSpacing: '.1em' }}>{label.toUpperCase()}</div>
            <h2>{npc.firstName} {npc.lastName}</h2>
            <div className="muted small">{npc.alive ? `${age} years old` : `Died ${npc.deathDay ? formatDate(npc.deathDay, 'short') : ''} of ${npc.causeOfDeath}`} · {npc.gender === 'male' ? 'Male' : npc.gender === 'female' ? 'Female' : 'Non-binary'}</div>
            <div className="row wrap" style={{ marginTop: 8 }}>
              <Chip><MapPin size={12} />{getCity(npc.cityId).name}</Chip>
              <Chip tone="info"><Briefcase size={12} />{npc.job ? `${npc.job.title}` : npc.education.current ? `Student` : npc.retired ? 'Retired' : age < 6 ? 'Child' : 'Not working'}</Chip>
              <Chip>{EDU_LABEL[npc.education.level]}</Chip>
              {npc.partnerId && npc.partnerId !== p.id && g.people[npc.partnerId] && <Chip tone="bad"><Heart size={12} />{npc.married ? 'Married to' : 'With'} {g.people[npc.partnerId].firstName}</Chip>}
              {npc.offscreenPartner && <Chip tone="bad"><Heart size={12} />{npc.married ? 'Married' : 'In a relationship'}</Chip>}
              {npc.childrenIds.length + npc.offscreenChildren > 0 && <Chip>{npc.childrenIds.length + npc.offscreenChildren} kid(s)</Chip>}
            </div>
            {npc.alive && <div className="small" style={{ marginTop: 10 }}><span className="faint">Right now:</span> {Routine.currentActivity(g, npc)}</div>}
          </div>
        </div>
        {r && (
          <div className="grid g3" style={{ marginTop: 16 }}>
            <div><div className="row between small"><span className="muted">Relationship</span><b className={r.bond >= 0 ? '' : 'bad'}>{Math.round(r.bond)}</b></div><BondBar value={r.bond} /></div>
            {['dating', 'partner', 'engaged', 'spouse'].includes(r.type) ? <Meter label="Romance" value={r.romance} color="var(--pink)" /> : <Meter label="Compatibility" value={compat * 100} color="var(--accent-2)" />}
            {romanticPossible && !['dating', 'partner', 'engaged', 'spouse'].includes(r.type) ? <Meter label="Their attraction to you" value={att} color="var(--pink)" hint="Based on looks, charm, compatibility and age" /> : <div className="small"><div className="muted">Known since</div><b>{formatDate(r.startedDay, 'short')}</b><div className="tiny faint">{r.metAt}</div></div>}
          </div>
        )}
      </Card>

      {npc.alive && (
        <Card title="Interact" icon={<MessageCircle size={16} />} actions={<span className="small faint">{r ? `${r.interactionsThisWeek} interaction(s) this week — repeated ones have less effect` : ''}</span>}>
          {GROUPS.map((grp) => {
            const list = Relationships.INTERACTIONS.filter((i) => i.group === grp.id).map((i) => ({ i, blocked: Relationships.interactionBlocked(g, npc, i.id) }));
            const visible = list.filter((x) => !x.blocked || !STRUCTURAL.test(x.blocked));
            if (!visible.length) return null;
            return (
              <div key={grp.id} style={{ marginBottom: 12 }}>
                <h4 style={{ marginBottom: 6 }}>{grp.label}</h4>
                <div className="row wrap">
                  {visible.map(({ i, blocked }) => (
                    <button key={i.id} className={`btn sm ${grp.id === 'conflict' && ['argue', 'insult', 'cut_off', 'divorce', 'break_up'].includes(i.id) ? 'danger' : grp.id === 'romance' ? '' : ''} tooltip`} data-tip={blocked ?? `${i.hint}${i.hours ? ` (${i.hours}h)` : ''}`} disabled={!!blocked} onClick={() => act(() => Relationships.interact(g, npc.id, i.id))}>
                      {i.label}{i.id === 'repay' && owe ? ` (${fmtMoney(g, owe)})` : ''}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </Card>
      )}

      <div className="grid g2">
        <Card title="Personality" icon={<Brain size={16} />}>
          <div className="stack-sm">
            {([['openness', 'Open-minded'], ['conscientiousness', 'Disciplined'], ['extraversion', 'Outgoing'], ['agreeableness', 'Kind'], ['neuroticism', 'Sensitive']] as const).map(([k, l]) => <Meter key={k} label={l} value={npc.personality[k]} thin color="var(--accent)" />)}
          </div>
          <div className="row wrap" style={{ marginTop: 10 }}>{npc.interests.map((i) => <Chip key={i} tone={shared.includes(i) ? 'good' : ''}>{i}{shared.includes(i) ? ' ✓' : ''}</Chip>)}</div>
          <div className="row wrap" style={{ marginTop: 6 }}>{npc.goals.map((x) => <Chip key={x} tone="accent"><Star size={11} />{x}</Chip>)}</div>
        </Card>
        <Card title="Memories" icon={<Heart size={16} />} iconTone="pink">
          {!r || r.memories.length === 0 ? <Empty>No shared memories yet.</Empty> : (
            <div className="stack-sm" style={{ maxHeight: 280, overflowY: 'auto' }}>
              {r.memories.map((m, i) => <div key={i} className="row small"><span className={`chip ${m.impact >= 0 ? 'good' : 'bad'}`}>{m.impact > 0 ? '+' : ''}{Math.round(m.impact)}</span><span className="grow">{m.text}</span><span className="tiny faint">{formatDate(m.day, 'short')}</span></div>)}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
