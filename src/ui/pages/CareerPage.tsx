import { Fragment, useMemo, useState } from 'react';
import { Briefcase, TrendingUp, Search, Send, Rocket, Vote, History, Building2, Compass, Check, X, Users } from 'lucide-react';
import { Core, Career, Business, Finance, formatDate, fmtMoney, formatDuration } from '../engineExtras';
import { useGame, act } from '../store';
import { PersonAvatar } from '../components/Avatar';
import { Card, Chip, Empty, Meter, PageHead, Tabs, Stat, Segmented, Slider, MoneyInput, Modal } from '../components/ui';
import { LineChart } from '../components/charts';
import { CAREERS, EDU_LABEL, PART_TIME_JOBS, getCareer, totalOccupations } from '../../engine/data/careers';
import { BUSINESS_TYPES } from '../../engine/data/assets';
import { CITIES, getCity, getCountry, hasRightToWork } from '../../engine/data/world';
import { getMajor } from '../../engine/data/education';

type Tab = 'job' | 'market' | 'business' | 'explore';

export function CareerPage() {
  const g = useGame();
  const p = Core.player(g);
  const [tab, setTab] = useState<Tab>(p.job ? 'job' : 'market');
  const active = g.applications.filter((a) => ['pending', 'interview', 'offer'].includes(a.status)).length;
  return (
    <div className="page">
      <PageHead title="Career" sub="Work, ambition and enterprise." actions={<Tabs value={tab} onChange={setTab} items={[
        { id: 'job', label: 'My job', icon: <Briefcase size={15} /> }, { id: 'market', label: 'Job market', icon: <Search size={15} />, count: active || undefined },
        { id: 'business', label: 'Business', icon: <Rocket size={15} /> }, { id: 'explore', label: 'Career explorer', icon: <Compass size={15} /> },
      ]} />} />
      {tab === 'job' && <JobTab onFind={() => setTab('market')} />}
      {tab === 'market' && <MarketTab />}
      {tab === 'business' && <BusinessTab />}
      {tab === 'explore' && <ExploreTab />}
    </div>
  );
}

function JobTab({ onFind }: { onFind: () => void }) {
  const g = useGame();
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  const job = p.job;
  const career = job ? getCareer(job.careerId) : undefined;
  const manager = job?.managerId ? g.people[job.managerId] : undefined;
  const colleagues = (job?.colleagueIds ?? []).map((id) => g.people[id]).filter(Boolean);
  const net = job ? Career.netMonthlySalary(g, job) : 0;
  return (
    <div className="grid" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        {job && !job.businessId ? (
          <Card className="hero">
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div><div className="tiny faint bold" style={{ letterSpacing: '.1em' }}>{(career?.name ?? 'PART-TIME JOB').toUpperCase()}</div><h2>{job.title}</h2><div className="muted">{job.employer} · since {formatDate(job.startDay, 'short')} ({formatDuration(g.day - job.startDay)})</div></div>
              <div className="row">{job.remote && <Chip tone="info">Remote</Chip>}{job.partTime && <Chip>Part-time</Chip>}{job.benefits && <Chip tone="good">Benefits</Chip>}{job.onPIP && <Chip tone="bad">On improvement plan</Chip>}</div>
            </div>
            <div className="grid g4" style={{ marginTop: 18 }}>
              <Stat label="Salary" value={fmtMoney(g, job.salary, true)} delta={<span className="muted">per year</span>} />
              <Stat label="Take-home" value={fmtMoney(g, net)} delta={<span className="muted">per month</span>} />
              <Stat label="Hours" value={`${job.hoursPerWeek}h`} delta={<span className="muted">per week</span>} />
              <Stat label="Holiday left" value={`${Math.max(0, job.vacationDays - job.vacationUsed)}d`} delta={<span className="muted">of {job.vacationDays}</span>} />
            </div>
            <div style={{ marginTop: 16 }}><Meter label="Performance" value={job.performance} hint={`Target ≈ ${Math.round(Career.workTargetPerformance(g, p))} with your current effort, skills and wellbeing`} /></div>
            <div className="small faint" style={{ marginTop: 6 }}>Next review: {formatDate(job.nextReviewDay, 'short')}. Performance drifts toward ≈{Math.round(Career.workTargetPerformance(g, p))} given your skills, effort ({g.habits.workEffort}), stress and health.</div>
            <div className="row wrap" style={{ marginTop: 14 }}>
              <Segmented value={g.habits.workEffort} onChange={(v) => act(() => { g.habits.workEffort = v; }, { silent: true })} items={[{ id: 'minimal', label: 'Coast' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Work hard' }, { id: 'overtime', label: 'Overtime' }]} />
              <div className="grow" />
              <button className="btn" onClick={() => act(() => Career.askForRaise(g), { modal: true })}><TrendingUp size={15} /> Ask for a raise</button>
              <button className="btn" onClick={() => act(() => Career.askForPromotion(g), { modal: true })}>Ask for promotion</button>
              {age >= 55 && <button className="btn" onClick={() => act(() => Career.retire(g), { modal: true })}>Retire</button>}
              <button className="btn danger" onClick={() => { if (window.confirm('Quit your job? You won’t receive unemployment benefits.')) act(() => Career.quitJob(g)); }}>Quit</button>
            </div>
          </Card>
        ) : (
          <Card>
            <Empty icon={<Briefcase size={28} />}>
              {p.retired ? `You are retired${g.finances.pension ? ` with a state pension of ${fmtMoney(g, g.finances.pension)}/month` : ''}.` : age < 13 ? 'You’re too young to work — enjoy being a kid!' : 'You don’t have a job right now.'}
              {g.finances.unemployment && <div className="small" style={{ marginTop: 6 }}>Unemployment benefit: {fmtMoney(g, g.finances.unemployment.monthly)}/month for {g.finances.unemployment.monthsLeft} more months.</div>}
              {age >= 13 && !p.retired && <div style={{ marginTop: 12 }}><button className="btn primary" onClick={onFind}><Search size={15} /> Find a job</button></div>}
            </Empty>
          </Card>
        )}
        {career && job && !career.special && (
          <Card title="Career ladder" icon={<TrendingUp size={16} />} iconTone="good">
            {career.levels.map((lv, i) => {
              const q = Career.qualification(g, p, career, i);
              return (
                <div key={lv.title} className="list-item">
                  <span className={`icon-chip ${i < job.level ? 'good' : i === job.level ? '' : ''}`} style={{ width: 26, height: 26 }}>{i <= job.level ? <Check size={13} /> : i + 1}</span>
                  <div className="grow"><b className={i === job.level ? '' : 'muted'}>{lv.title}</b><div className="tiny faint">{lv.years ? `${lv.years}+ yrs experience` : 'Entry level'}{lv.edu ? ` · ${EDU_LABEL[lv.edu]}` : ''}{i > job.level && !q.ok ? ` · missing: ${q.missing.join(', ')}` : ''}</div></div>
                  <span className="num small">{fmtMoney(g, Career.careerSalary(g, career, i, p.cityId), true)}</span>
                </div>
              );
            })}
          </Card>
        )}
        {career?.special === 'election' && <Card title="Politics" icon={<Vote size={16} />}><p className="small muted" style={{ marginBottom: 10 }}>In politics, you advance by winning elections.</p><button className="btn primary" onClick={() => act(() => Career.runForOffice(g))}><Vote size={15} /> Run for higher office</button></Card>}
        {!career?.special && age >= 21 && (
          <Card title="Enter politics" icon={<Vote size={16} />} iconTone="info">
            <p className="small muted" style={{ marginBottom: 10 }}>Stand for City Council. Charisma, leadership, fame and campaign money decide elections.</p>
            <button className="btn" onClick={() => act(() => Career.runForOffice(g))}><Vote size={15} /> Run for office</button>
          </Card>
        )}
      </div>
      <div className="stack">
        {(manager || colleagues.length > 0) && (
          <Card title="Workplace" icon={<Users size={16} />}>
            {[manager, ...colleagues].filter(Boolean).map((c) => (
              <div key={c!.id} className="list-item click" onClick={() => import('../store').then((m) => m.useUI.getState().set({ page: 'relationships', focusNpc: c!.id }))}>
                <PersonAvatar person={c!} age={Core.ageOf(g, c!)} size={34} />
                <div className="grow"><b className="small">{c!.firstName} {c!.lastName}</b><div className="tiny muted">{c === manager ? 'Your manager' : c!.job?.title ?? 'Colleague'}</div></div>
                <span className="small num">{Math.round(Core.getRel(g, p.id, c!.id)?.bond ?? 0)}</span>
              </div>
            ))}
          </Card>
        )}
        <Card title="Career history" icon={<History size={16} />}>
          {p.careerHistory.length === 0 ? <Empty>No previous jobs.</Empty> : p.careerHistory.map((h, i) => (
            <div key={i} className="list-item small"><div className="grow"><b>{h.title}</b> <span className="muted">at {h.employer}</span><div className="tiny faint">{formatDate(h.startDay, 'month')} – {formatDate(h.endDay, 'month')} · {h.reason}</div></div><span className="num">{fmtMoney(g, h.finalSalary, true)}</span></div>
          ))}
        </Card>
      </div>
    </div>
  );
}

function MarketTab() {
  const g = useGame();
  const p = Core.player(g);
  const [cityId, setCityId] = useState(p.cityId);
  const [onlyQual, setOnlyQual] = useState(true);
  const [kind, setKind] = useState<'all' | 'full' | 'part'>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const listings = g.jobMarket.listings.filter((l) => l.cityId === cityId && l.expiresDay > g.day);
  const rows = listings.map((l) => {
    const career = getCareer(l.careerId);
    const qual = l.partTime ? { ok: Core.ageOf(g, p) >= (PART_TIME_JOBS.find((x) => x.id === l.careerId)?.minAge ?? 16), missing: [] as string[], score: 0.6 } : Career.qualification(g, p, career!, l.level, l.cityId);
    const applied = g.applications.find((a) => a.listing.id === l.id);
    return { l, career, qual, applied, chance: Career.screeningChance(g, l) };
  }).filter((r) => (!onlyQual || r.qual.ok) && (kind === 'all' || (kind === 'part') === r.l.partTime) && (!q || `${r.l.title} ${r.l.employer} ${r.career?.name ?? ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(b.qual.ok) - Number(a.qual.ok) || b.l.salary - a.l.salary);
  const apps = g.applications.slice(0, 12);
  const visa = !hasRightToWork(p.citizenships, getCity(cityId).countryId);
  return (
    <div className="grid" style={{ gridTemplateColumns: '1.6fr 1fr', alignItems: 'start' }}>
      <div className="stack">
        <div className="row wrap">
          <select className="select" style={{ width: 240 }} value={cityId} onChange={(e) => { Career.browseCity(g, e.target.value); setCityId(e.target.value); }}>
            {[p.cityId, ...CITIES.map((c) => c.id).filter((id) => id !== p.cityId)].map((id) => <option key={id} value={id}>{getCity(id).name}, {getCountry(getCity(id).countryId).name}{id === p.cityId ? ' (home)' : ''}</option>)}
          </select>
          <Segmented value={kind} onChange={setKind} items={[{ id: 'all', label: 'All' }, { id: 'full', label: 'Full-time' }, { id: 'part', label: 'Part-time' }]} />
          <Chip on={onlyQual} onClick={() => setOnlyQual(!onlyQual)}>Qualified only</Chip>
          <input className="input" style={{ width: 200 }} placeholder="Search jobs…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {visa && <div className="notice warn">You don’t have the right to work in {getCountry(getCity(cityId).countryId).name}. Employers would need to sponsor a visa, which makes offers less likely — but accepting one lets you move there legally.</div>}
        {cityId !== p.cityId && <div className="notice">Accepting a job in {getCity(cityId).name} means relocating (unless the role is remote).</div>}
        <div className="card flush">
          {rows.length === 0 ? <Empty icon={<Search size={26} />}>No matching openings this month{onlyQual ? ' that you qualify for' : ''}. New listings appear every month{onlyQual ? ' — or untick “Qualified only” to see what to aim for' : ''}.</Empty> : (
            <table className="table">
              <thead><tr><th>Position</th><th>Employer</th><th className="r">Salary</th><th>Hours</th><th>Fit</th><th /></tr></thead>
              <tbody>
                {rows.map(({ l, career, qual, applied, chance }) => (
                  <Fragment key={l.id}>
                    <tr key={l.id} className="click" onClick={() => setOpen(open === l.id ? null : l.id)}>
                      <td><b>{l.title}</b><div className="tiny faint">{career?.name ?? 'Part-time'}{l.remote ? ' · Remote' : ''}</div></td>
                      <td className="small">{l.employer}</td>
                      <td className="r num">{fmtMoney(g, l.salary, true)}</td>
                      <td className="small">{l.hoursPerWeek}h</td>
                      <td>{qual.ok ? <Chip tone={chance > 0.5 ? 'good' : chance > 0.25 ? 'accent' : 'warn'}>{chance > 0.5 ? 'Strong' : chance > 0.25 ? 'Possible' : 'Long shot'}</Chip> : <Chip tone="bad">Not qualified</Chip>}</td>
                      <td className="r" onClick={(e) => e.stopPropagation()}>
                        {applied ? <Chip tone="info">{applied.status}</Chip> : <button className="btn sm primary" onClick={() => act(() => Career.applyForJob(g, l.id))}><Send size={13} /> Apply</button>}
                      </td>
                    </tr>
                    {open === l.id && (
                      <tr key={`${l.id}-d`}><td colSpan={6} style={{ background: 'var(--surface-2)' }}>
                        <div className="small">{career?.description}</div>
                        <div className="row wrap small" style={{ marginTop: 6 }}>
                          {career && <Chip>Requires: {EDU_LABEL[career.levels[l.level].edu ?? career.edu]}</Chip>}
                          {career?.majors && <Chip>Degree: {career.majors.slice(0, 3).map((m) => getMajor(m)?.name).join(' / ')}</Chip>}
                          {career && <Chip>Key skill: {career.skills[0]}</Chip>}
                          {career && <Chip>Stress {career.stress}/100</Chip>}
                          {l.benefits && <Chip tone="good">Health plan & pension match</Chip>}
                          <Chip>Applicants: {l.competition > 0.6 ? 'many' : l.competition > 0.35 ? 'some' : 'few'}</Chip>
                        </div>
                        {!qual.ok && <div className="small bad" style={{ marginTop: 6 }}>Missing: {qual.missing.join(' · ')}</div>}
                      </td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <Card title="Applications" icon={<Send size={16} />} iconTone="info">
        {apps.length === 0 ? <Empty>No applications yet.</Empty> : apps.map((a) => (
          <div key={a.id} className="list-item small">
            <div className="grow"><b>{a.listing.title}</b><div className="tiny muted">{a.listing.employer} · {getCity(a.listing.cityId).name} · {formatDate(a.day, 'short')}</div></div>
            <Chip tone={a.status === 'accepted' ? 'good' : a.status === 'rejected' ? 'bad' : a.status === 'offer' ? 'warn' : 'info'}>{a.status}</Chip>
          </div>
        ))}
        <div className="tiny faint" style={{ marginTop: 10 }}>Employers reply within about two weeks. Interviews and offers appear as decisions.</div>
      </Card>
    </div>
  );
}

function BusinessTab() {
  const g = useGame();
  const p = Core.player(g);
  const [starting, setStarting] = useState<string | null>(null);
  const [name, setName] = useState('');
  const businesses = Object.values(g.businesses);
  const active = businesses.filter((b) => b.status === 'active');
  return (
    <div className="stack">
      {active.map((b) => <BusinessCard key={b.id} id={b.id} />)}
      <Card title="Start a business" icon={<Rocket size={16} />} iconTone="warn">
        {Core.ageOf(g, p) < 18 ? <Empty>You must be 18 to start a company.</Empty> : (
          <div className="grid g-auto">
            {BUSINESS_TYPES.map((t) => (
              <div key={t.id} className="option-card" onClick={() => { setStarting(t.id); setName(`${p.lastName} ${t.name}`); }}>
                <div className="row between"><b>{t.name}</b><Chip tone={t.risk > 0.6 ? 'bad' : t.risk > 0.45 ? 'warn' : 'good'}>{t.risk > 0.6 ? 'High risk' : t.risk > 0.45 ? 'Medium risk' : 'Lower risk'}</Chip></div>
                <div className="small muted" style={{ margin: '4px 0 8px' }}>{t.description}</div>
                <div className="kv small"><dt>Start-up cost</dt><dd>{fmtMoney(g, Business.startupCost(g, t.id), true)}</dd><dt>Key skills</dt><dd>{t.skills.join(', ')}</dd><dt>Recession sensitivity</dt><dd>{Math.round(t.sensitivity * 100)}%</dd></div>
              </div>
            ))}
          </div>
        )}
      </Card>
      {businesses.filter((b) => b.status !== 'active').length > 0 && (
        <Card title="Past ventures" icon={<History size={16} />}>
          {businesses.filter((b) => b.status !== 'active').map((b) => <div key={b.id} className="list-item small"><b className="grow">{b.name}</b><Chip tone={b.status === 'sold' ? 'good' : 'bad'}>{b.status}</Chip><span className="muted">{formatDate(b.foundedDay, 'month')}</span></div>)}
        </Card>
      )}
      {starting && (
        <Modal title={`Start a ${BUSINESS_TYPES.find((t) => t.id === starting)!.name.toLowerCase()}`} icon={<Rocket size={18} />} onClose={() => setStarting(null)} footer={<>
          <button className="btn ghost" onClick={() => setStarting(null)}>Cancel</button>
          <button className="btn" onClick={() => { const r = act(() => Business.startBusiness(g, starting, name, 'loan')); if (r && r.ok) setStarting(null); }}>Finance with a loan (80%)</button>
          <button className="btn primary" onClick={() => { const r = act(() => Business.startBusiness(g, starting, name, 'cash')); if (r && r.ok) setStarting(null); }}>Pay {fmtMoney(g, Business.startupCost(g, starting))} cash</button>
        </>}>
          <div className="field"><label>Business name</label><input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
          <p className="small muted" style={{ marginTop: 10 }}>The business opens in {getCity(p.cityId).name}. Most small businesses lose money at first. You’ll set staffing, marketing, pricing and your own salary — and the economy matters.</p>
        </Modal>
      )}
    </div>
  );
}

function BusinessCard({ id }: { id: string }) {
  const g = useGame();
  const b = g.businesses[id];
  const t = BUSINESS_TYPES.find((x) => x.id === b.typeId)!;
  const proj = useMemo(() => Business.simulateBusinessMonth(g, b, false), [g, b, b.employees, b.marketing, b.pricing, b.ownerHours, b.ownerSalary, g.day]);
  const [amount, setAmount] = useState(0);
  const last = b.history[b.history.length - 1];
  return (
    <Card title={b.name} icon={<Building2 size={16} />} iconTone="warn" actions={<><Chip>{t.name}</Chip><Chip>since {formatDate(b.foundedDay, 'month')}</Chip></>}>
      <div className="grid g4">
        <Stat label="Valuation" value={fmtMoney(g, b.valuation, true)} />
        <Stat label="Company cash" value={<span className={b.cash < 0 ? 'bad' : ''}>{fmtMoney(g, b.cash, true)}</span>} />
        <Stat label="Last month profit" value={last ? <span className={last.profit >= 0 ? 'good' : 'bad'}>{fmtMoney(g, last.profit, true)}</span> : '—'} />
        <Stat label="Revenue (last)" value={last ? fmtMoney(g, last.revenue, true) : '—'} />
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <Meter label="Quality" value={b.quality} />
        <Meter label="Reputation" value={b.reputation} />
      </div>
      {b.history.length > 2 && <div style={{ marginTop: 14 }}><LineChart data={b.history.map((h) => h.profit)} height={120} color="var(--warn)" format={(v) => fmtMoney(g, v, true)} labels={b.history.map((h) => formatDate(h.day, 'month'))} /></div>}
      <div className="divider" />
      <div className="grid g2" style={{ gap: '16px 28px' }}>
        <div><div className="row between small"><b>Employees</b><span className="num">{b.employees}</span></div><Slider value={b.employees} min={0} max={t.maxEmployees} onChange={(v) => act(() => Business.updateBusiness(g, b.id, { employees: v }), { silent: true })} /></div>
        <div><div className="row between small"><b>Your hours / week</b><span className="num">{b.ownerHours}h</span></div><Slider value={b.ownerHours} min={0} max={80} onChange={(v) => act(() => Business.updateBusiness(g, b.id, { ownerHours: v }), { silent: true })} /></div>
        <div><div className="row between small"><b>Marketing / month</b><span className="num">{fmtMoney(g, b.marketing)}</span></div><Slider value={b.marketing} min={0} max={Core.cost(g, 20000)} step={Core.cost(g, 100)} onChange={(v) => act(() => Business.updateBusiness(g, b.id, { marketing: v }), { silent: true })} /></div>
        <div><div className="row between small"><b>Your salary / month</b><span className="num">{fmtMoney(g, b.ownerSalary)}</span></div><Slider value={b.ownerSalary} min={0} max={Core.cost(g, 25000)} step={Core.cost(g, 100)} onChange={(v) => act(() => Business.updateBusiness(g, b.id, { ownerSalary: v }), { silent: true })} /></div>
      </div>
      <div className="row between wrap" style={{ marginTop: 12 }}>
        <Segmented value={b.pricing} onChange={(v) => act(() => Business.updateBusiness(g, b.id, { pricing: v }), { silent: true })} items={[{ id: 'budget', label: 'Budget' }, { id: 'standard', label: 'Standard' }, { id: 'premium', label: 'Premium' }]} />
        <span className="small">Projected this month: <b className={proj.profit >= 0 ? 'good' : 'bad'}>{fmtMoney(g, proj.profit)}</b> <span className="faint">(revenue {fmtMoney(g, proj.revenue, true)})</span></span>
      </div>
      <div className="row wrap" style={{ marginTop: 12 }}>
        <div style={{ width: 160 }}><MoneyInput g={g} value={amount} onChange={setAmount} placeholder="Amount" /></div>
        <button className="btn sm" onClick={() => act(() => Business.injectCash(g, b.id, amount))}>Invest</button>
        <button className="btn sm" onClick={() => act(() => Business.withdrawDividend(g, b.id, amount))}>Pay dividend</button>
        <div className="grow" />
        <button className="btn sm" onClick={() => { if (window.confirm(`Sell ${b.name} at around ${fmtMoney(g, b.valuation)}?`)) act(() => Business.sellBusiness(g, b.id), { modal: true }); }}>Sell</button>
        <button className="btn sm danger" onClick={() => { if (window.confirm(`Close ${b.name}? Staff will be laid off.`)) act(() => Business.closeBusiness(g, b.id), { modal: true }); }}><X size={13} /> Close</button>
      </div>
      <div className="tiny faint" style={{ marginTop: 6 }}>Net worth impact: your stake is counted at valuation. {Finance.netWorth(g) < 0 ? '' : ''}</div>
    </Card>
  );
}

function ExploreTab() {
  const g = useGame();
  const p = Core.player(g);
  const [q, setQ] = useState('');
  const [industry, setIndustry] = useState('all');
  const industries = Array.from(new Set(CAREERS.map((c) => c.industry))).sort();
  const list = CAREERS.filter((c) => (industry === 'all' || c.industry === industry) && (!q || `${c.name} ${c.levels.map((l) => l.title).join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="stack">
      <div className="row wrap">
        <input className="input" style={{ width: 260 }} placeholder="Search careers or job titles…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="select" style={{ width: 200 }} value={industry} onChange={(e) => setIndustry(e.target.value)}><option value="all">All industries</option>{industries.map((i) => <option key={i} value={i}>{i}</option>)}</select>
        <span className="small faint">{CAREERS.length} career paths · {totalOccupations()} occupations</span>
      </div>
      <div className="grid g-auto">
        {list.map((c) => {
          const q0 = Career.qualification(g, p, c, 0);
          return (
            <div key={c.id} className="card tight">
              <div className="row between"><b>{c.name}</b><Chip tone={q0.ok ? 'good' : ''}>{q0.ok ? 'You qualify' : c.industry}</Chip></div>
              <div className="small muted" style={{ margin: '4px 0 8px' }}>{c.description}</div>
              <div className="tiny faint">Requires {EDU_LABEL[c.edu]}{c.majors ? ` in ${c.majors.slice(0, 2).map((m) => getMajor(m)?.name).join('/')}` : ''}{c.certs ? ` ${c.certMode === 'alternative' ? 'or' : '+'} certificate` : ''} · stress {c.stress} · {c.hours}h/wk</div>
              <div style={{ marginTop: 8 }}>{c.levels.map((l) => <div key={l.title} className="row between small"><span className="muted">{l.title}</span><span className="num">{fmtMoney(g, Career.careerSalary(g, c, c.levels.indexOf(l), p.cityId), true)}</span></div>)}</div>
              {!q0.ok && <div className="tiny bad" style={{ marginTop: 6 }}>Missing: {q0.missing.join(', ')}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
