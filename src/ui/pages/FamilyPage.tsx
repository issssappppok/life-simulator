import { Users, Baby, Heart, Scroll, Crown, Home, Sparkles, HandHeart } from 'lucide-react';
import { Core, Relationships, Family, Legacy, formatDate, fmtMoney, type Person } from '../engineExtras';
import { useGame, useUI, act } from '../store';
import { PersonAvatar } from '../components/Avatar';
import { Card, Chip, Segmented, Slider, PageHead, Empty, Meter } from '../components/ui';
import { goTo } from '../controls';

function Node({ person, me, label }: { person: Person; me?: boolean; label?: string }) {
  const g = useGame();
  const set = useUI((s) => s.set);
  const p = Core.player(g);
  const age = Core.ageOf(g, person);
  return (
    <div className={`tree-node ${me ? 'me' : ''} ${person.alive ? '' : 'dead'}`} onClick={() => !me && set({ page: 'relationships', focusNpc: person.id })} title={person.alive ? '' : `Died ${person.deathDay ? formatDate(person.deathDay, 'short') : ''}`}>
      <PersonAvatar person={person} age={age} size={52} />
      <div className="small bold ellipsis" style={{ maxWidth: 100 }}>{person.firstName}</div>
      <div className="tiny faint">{me ? 'You' : label ?? Relationships.relationLabel(g, p, person)} · {person.alive ? age : '†'}</div>
    </div>
  );
}

export function FamilyPage() {
  const g = useGame();
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  const parents = Relationships.parentsOf(g, p);
  const grandparents = parents.flatMap((x) => Relationships.parentsOf(g, x));
  const siblings = Relationships.siblingsOf(g, p);
  const partner = Core.partnerOf(g, p);
  const kids = Core.childrenOf(g, p);
  const grandkids = kids.flatMap((k) => Core.childrenOf(g, k));
  const kidPartners = kids.map((k) => (k.partnerId ? g.people[k.partnerId] : undefined)).filter(Boolean) as Person[];
  const inLaws = partner && p.married ? Relationships.parentsOf(g, partner) : [];
  const nieces = siblings.flatMap((s) => Core.childrenOf(g, s));
  const minors = kids.filter((k) => k.alive && Core.ageOf(g, k) < 18);
  const pregnant = [p, partner].find((x) => x?.pregnancy);
  const hasYoungKids = minors.some((k) => Core.ageOf(g, k) < 12);

  return (
    <div className="page">
      <PageHead title="Family" sub="Your family tree, children and the legacy you’ll leave." actions={<button className="btn" onClick={() => goTo('relationships')}><Heart size={15} /> Relationships</button>} />
      <div className="grid" style={{ gridTemplateColumns: '1.5fr 1fr', alignItems: 'start' }}>
        <Card title="Family tree" icon={<Users size={16} />} iconTone="good">
          <div className="family-tree">
            {grandparents.length > 0 && <><div className="tree-label">Grandparents</div><div className="tree-row">{grandparents.map((x) => <Node key={x.id} person={x} />)}</div></>}
            {(parents.length > 0 || inLaws.length > 0) && <><div className="tree-label">Parents{inLaws.length ? ' & in-laws' : ''}</div><div className="tree-row">{parents.map((x) => <Node key={x.id} person={x} />)}{inLaws.map((x) => <Node key={x.id} person={x} />)}</div></>}
            <div className="tree-label">Your generation</div>
            <div className="tree-row">{siblings.filter((s) => s.birthDay < p.birthDay).map((x) => <Node key={x.id} person={x} />)}<Node person={p} me />{partner && <Node person={partner} />}{siblings.filter((s) => s.birthDay >= p.birthDay).map((x) => <Node key={x.id} person={x} />)}</div>
            {(kids.length > 0 || nieces.length > 0) && <><div className="tree-label">Children{nieces.length ? ', nieces & nephews' : ''}</div><div className="tree-row">{kids.map((x) => <Node key={x.id} person={x} />)}{kidPartners.map((x) => <Node key={x.id} person={x} />)}{nieces.map((x) => <Node key={x.id} person={x} />)}</div></>}
            {grandkids.length > 0 && <><div className="tree-label">Grandchildren</div><div className="tree-row">{grandkids.map((x) => <Node key={x.id} person={x} />)}</div></>}
          </div>
        </Card>
        <div className="stack">
          {pregnant && (
            <Card title="Expecting" icon={<Baby size={16} />} iconTone="pink">
              <div>{pregnant.id === p.id ? 'You are' : `${pregnant.firstName} is`} pregnant. Due {formatDate(pregnant.pregnancy!.dueDay, 'short')}.</div>
              <Meter value={(g.day - pregnant.pregnancy!.conceivedDay) / 2.8} suffix="%" label="Pregnancy progress" color="var(--pink)" />
            </Card>
          )}
          <Card title="Starting a family" icon={<Baby size={16} />} iconTone="pink">
            <div className="small muted" style={{ marginBottom: 10 }}>{g.flags.tryingForBaby ? 'You are trying for a baby.' : partner ? `Talk to ${partner.firstName} on the Relationships page to try for a baby.` : 'You need a committed partner to try for a baby — or consider adoption.'}</div>
            <div className="row wrap">
              <button className="btn" disabled={age < 25} onClick={() => act(() => Family.startAdoption(g))}><HandHeart size={15} /> {g.flags.adoptionPending ? 'Adoption in progress' : 'Start adoption'}</button>
              <button className="btn" disabled={age < 18} onClick={() => act(() => Family.tryIVF(g))}>Try IVF</button>
            </div>
          </Card>
          {minors.length > 0 && (
            <Card title="Parenting" icon={<Sparkles size={16} />} iconTone="info">
              <div className="stack">
                <div className="row between wrap"><div><b className="small">Parenting style</b><div className="tiny faint">Strict → better grades, less closeness. Permissive → closeness, weaker discipline.</div></div>
                  <Segmented value={g.parenting.style} onChange={(v) => act(() => { g.parenting.style = v; }, { silent: true })} items={[{ id: 'strict', label: 'Strict' }, { id: 'balanced', label: 'Balanced' }, { id: 'permissive', label: 'Permissive' }]} /></div>
                <div><div className="row between small"><b>Quality time with kids</b><span className="num bold">{g.parenting.hoursPerWeek} h/week</span></div><Slider value={g.parenting.hoursPerWeek} min={0} max={40} onChange={(v) => act(() => { g.parenting.hoursPerWeek = v; }, { silent: true })} /><div className="tiny faint">Builds bonds and development; uses your free time.</div></div>
                <div><div className="row between small"><b>Spending on children</b><span className="num bold">×{g.parenting.childBudget.toFixed(1)}</span></div><Slider value={g.parenting.childBudget} min={0.6} max={3} step={0.1} onChange={(v) => act(() => { g.parenting.childBudget = v; }, { silent: true })} /><div className="tiny faint">Activities, tutoring, clothes — better development, higher costs.</div></div>
                {hasYoungKids && <div className="row between wrap"><b className="small">Childcare</b><Segmented value={(g.flags.childcare ?? 'none') as string} onChange={(v) => act(() => { g.flags.childcare = v; }, { silent: true })} items={[{ id: 'none', label: 'Ourselves' }, { id: 'daycare', label: 'Daycare' }, { id: 'nanny', label: 'Nanny' }, { id: 'grandparents', label: 'Grandparents' }]} /></div>}
              </div>
            </Card>
          )}
          {kids.length > 0 && (
            <Card title="Your children" icon={<Baby size={16} />}>
              {kids.map((k) => {
                const r = Core.getRel(g, p.id, k.id);
                return (
                  <div key={k.id} className="list-item click" onClick={() => useUI.getState().set({ page: 'relationships', focusNpc: k.id })}>
                    <PersonAvatar person={k} age={Core.ageOf(g, k)} size={40} />
                    <div className="grow">
                      <div className="row between"><b>{k.firstName}</b><span className="small muted">{k.alive ? `${Core.ageOf(g, k)} yrs` : '†'}</span></div>
                      <div className="tiny muted">{k.education.current ? `${k.education.current.institution} · grades ${Math.round(k.education.current.performance)}%` : k.job ? k.job.title : Core.ageOf(g, k) < 3 ? 'Toddler' : k.education.level}</div>
                      <div className="row" style={{ gap: 10 }}><span className="tiny faint">Bond</span><div className="grow"><Meter value={Math.max(0, (r?.bond ?? 0))} thin /></div><span className="tiny faint">Mood {Math.round(k.happiness)}</span></div>
                    </div>
                    {Core.ageOf(g, k) < 18 && k.alive && <Chip tone={g.flags[`privateSchool_${k.id}`] ? 'accent' : ''} onClick={() => act(() => { g.flags[`privateSchool_${k.id}`] = !g.flags[`privateSchool_${k.id}`]; return { ok: true, message: g.flags[`privateSchool_${k.id}`] ? `${k.firstName} will move to private school next school year.` : `${k.firstName} will attend public school.`, tone: 'neutral' }; })}>{g.flags[`privateSchool_${k.id}`] ? 'Private school' : 'Public school'}</Chip>}
                  </div>
                );
              })}
            </Card>
          )}
          <Card title="Family traditions" icon={<Home size={16} />} iconTone="warn">
            <div className="small faint" style={{ marginBottom: 8 }}>Traditions cost a little time and money each month but keep family close.</div>
            {Family.TRADITIONS.map((t) => {
              const on = g.traditions.some((x) => x.id === t.id);
              return <div key={t.id} className="list-item"><div className="grow"><b className="small">{t.label}</b><div className="tiny muted">{t.description} · {fmtMoney(g, Core.cost(g, t.monthlyCost))}/month</div></div><button className={`btn sm ${on ? 'good' : ''}`} onClick={() => act(() => Family.toggleTradition(g, t.id))}>{on ? 'Active' : 'Start'}</button></div>;
            })}
          </Card>
          {age >= 18 && (
            <Card title="Your will" icon={<Scroll size={16} />}>
              <div className="small muted" style={{ marginBottom: 10 }}>Decide how your estate is divided when you die.</div>
              <Segmented value={g.will.split} onChange={(v) => act(() => { g.will.split = v; }, { silent: true })} items={[{ id: 'equal', label: 'Equal shares' }, { id: 'heir', label: 'Mostly to one heir' }, { id: 'charity', label: 'To charity' }]} />
              {g.will.split === 'heir' && kids.length > 0 && <select className="select" style={{ marginTop: 10 }} value={g.will.heirId ?? ''} onChange={(e) => act(() => { g.will.heirId = e.target.value || null; }, { silent: true })}><option value="">Choose at death</option>{kids.filter((k) => k.alive).map((k) => <option key={k.id} value={k.id}>{k.firstName}</option>)}</select>}
              <div className="row between small" style={{ marginTop: 10 }}><span className="muted">Life insurance (pays out to family)</span><button className={`btn sm ${g.finances.lifeInsurance ? 'good' : ''}`} onClick={() => act(() => { g.finances.lifeInsurance = !g.finances.lifeInsurance; return { ok: true, message: g.finances.lifeInsurance ? 'Life insurance policy started.' : 'Life insurance cancelled.', tone: 'neutral' }; })}>{g.finances.lifeInsurance ? 'Insured' : 'Get cover'}</button></div>
            </Card>
          )}
          {(g.meta.mode === 'legacy' || g.lineage.length > 0) && (
            <Card title="Dynasty" icon={<Crown size={16} />} iconTone="warn" actions={<b className="num">{Legacy.dynastyScore(g)} pts</b>}>
              {g.lineage.length === 0 ? <Empty>You are the founder of the {p.lastName} dynasty. Your legacy begins with you.</Empty> : g.lineage.map((l) => <div key={l.personId} className="list-item small"><Crown size={14} className="faint" /><div className="grow"><b>{l.name}</b> <span className="muted">Gen {l.generation} · {formatDate(l.birthDay, 'short').slice(-4)}–{formatDate(l.deathDay, 'short').slice(-4)} · {l.career}</span></div><span className="num">{fmtMoney(g, l.netWorth, true)}</span></div>)}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
