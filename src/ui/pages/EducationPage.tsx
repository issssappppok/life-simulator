import { useState } from 'react';
import { GraduationCap, School, BookOpen, Award, Send, ClipboardCheck, Users, LogOut } from 'lucide-react';
import { Core, Education, Activities, formatDate, fmtMoney } from '../engineExtras';
import { useGame, act } from '../store';
import { Card, Chip, Empty, Meter, PageHead, Stat, Segmented } from '../components/ui';
import { LineChart } from '../components/charts';
import { CLUBS, COURSES, HS_TRACKS, MAJORS, TIER_LABEL, letterGrade, institutionsIn, getCourse } from '../../engine/data/education';
import { CERT_NAMES } from '../../engine/data/education';
import { CITIES, getCity, getCountry } from '../../engine/data/world';
import { EDU_LABEL } from '../../engine/data/careers';

export function EducationPage() {
  const g = useGame();
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  const e = p.education.current;
  const summary = Education.schoolSummary(g);
  return (
    <div className="page">
      <PageHead title="Education" sub="Knowledge opens doors. Grades depend on intelligence, effort, wellbeing and circumstances." actions={<Chip tone="accent"><GraduationCap size={13} />{EDU_LABEL[p.education.level]}</Chip>} />
      <div className="grid" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
        <div className="stack">
          {e && summary ? (
            <Card className="hero">
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="tiny faint bold" style={{ letterSpacing: '.1em' }}>{e.kind === 'university' || e.kind === 'graduate' || e.kind === 'college' ? `${TIER_LABEL[e.tier].toUpperCase()}` : 'SCHOOL'}</div>
                  <h2>{e.institution}</h2>
                  <div className="muted">{e.majorId ? `${MAJORS.find((m) => m.id === e.majorId)?.name} · ` : ''}{e.kind === 'kindergarten' ? 'Kindergarten' : ['primary', 'secondary', 'highschool'].includes(e.kind) ? `Grade ${e.year}` : `Year ${e.year} of ${e.totalYears}`}{e.track ? ` · ${HS_TRACKS.find((t) => t.id === e.track)?.name} track` : ''}</div>
                </div>
                <div className="stat" style={{ alignItems: 'flex-end' }}><span className="label">Current grade</span><span className="value lg">{letterGrade(e.performance)}</span></div>
              </div>
              <div className="grid g3" style={{ marginTop: 16 }}>
                <Meter label="Performance" value={e.performance} suffix="%" hint={`Heading toward ≈${Math.round(Education.studyTarget(g, p, e))}% with your current habits`} />
                <Meter label="Attendance" value={e.attendance} suffix="%" />
                <Stat label="GPA" value={summary.gpa !== null ? summary.gpa.toFixed(2) : '—'} />
              </div>
              <div className="small faint" style={{ marginTop: 8 }}>Performance trends toward ≈{Math.round(Education.studyTarget(g, p, e))}% based on intelligence, study habit ({g.habits.studyHours} h/week), sleep, stress, happiness and attendance.{e.tuitionPerYear ? ` Tuition: ${fmtMoney(g, e.tuitionPerYear * (1 - e.scholarship))}/year${e.scholarship ? ` after a ${(e.scholarship * 100).toFixed(0)}% scholarship` : ''}.` : ''}</div>
              {e.kind !== 'kindergarten' && (
                <div className="row wrap" style={{ marginTop: 14 }}>
                  <button className="btn" onClick={() => act(() => Activities.performActivity(g, 'library'))}><BookOpen size={15} /> Study at the library</button>
                  <button className="btn" onClick={() => act(() => Education.skipSchool(g), { modal: true })}>Skip class today</button>
                  {(e.kind === 'highschool' || age >= 16) && <button className="btn danger" onClick={() => { if (window.confirm('Drop out? This will disappoint your family and limit your options.')) act(() => Education.dropOut(g), { modal: true }); }}><LogOut size={15} /> Drop out</button>}
                </div>
              )}
              {e.kind === 'highschool' && !e.track && <div className="notice" style={{ marginTop: 12 }}>Choose a track: <div className="row wrap" style={{ marginTop: 6 }}>{HS_TRACKS.map((t) => <Chip key={t.id} onClick={() => act(() => { Education.chooseTrack(g, t.id); })}>{t.name}</Chip>)}</div></div>}
            </Card>
          ) : (
            <Card><Empty icon={<School size={28} />}>{age < 3 ? 'School starts at age 3 with kindergarten.' : p.education.droppedOut ? 'You left formal education. You can earn a GED or apply to college below.' : 'You are not currently enrolled.'}</Empty></Card>
          )}
          {e && e.termGrades.length > 1 && <Card title="Report cards" icon={<ClipboardCheck size={16} />}><LineChart data={e.termGrades} height={130} format={(v) => `${Math.round(v)}% (${letterGrade(v)})`} labels={e.termGrades.map((_, i) => `Term ${i + 1}`)} /></Card>}
          {e && e.kind !== 'kindergarten' && e.kind !== 'course' && (
            <Card title="Clubs & activities" icon={<Users size={16} />} iconTone="good" actions={<span className="small faint">Extracurricular score {Math.round(p.education.extracurricular)}</span>}>
              <div className="small faint" style={{ marginBottom: 8 }}>Clubs build skills, friendships and university applications — and take a few hours a week.</div>
              <div className="row wrap">{CLUBS.map((c) => { const on = e.clubs.includes(c.id); return <Chip key={c.id} on={on} title={`${c.hours}h/week · builds ${c.skill}`} onClick={() => act(() => (on ? Education.leaveClub(g, c.id) : Education.joinClub(g, c.id)))}>{c.name}</Chip>; })}</div>
            </Card>
          )}
          <UniApply />
        </div>
        <div className="stack">
          <Card title="Qualifications" icon={<Award size={16} />} iconTone="warn">
            {p.education.degrees.length === 0 && p.education.certs.length === 0 ? <Empty>No degrees or certificates yet.</Empty> : (
              <>
                {p.education.degrees.map((d, i) => <div key={i} className="list-item"><GraduationCap size={16} className="faint" /><div className="grow"><b className="small">{d.name}</b><div className="tiny muted">{d.institution} · {d.year} · GPA {d.gpa.toFixed(2)}</div></div></div>)}
                {p.education.certs.map((c) => <div key={c} className="list-item"><Award size={16} className="faint" /><span className="small grow">{CERT_NAMES[c] ?? c}</span></div>)}
              </>
            )}
            <div className="kv small" style={{ marginTop: 10 }}>
              <dt>High-school GPA</dt><dd>{p.education.hsGpa?.toFixed(2) ?? '—'}</dd>
              <dt>Admissions test</dt><dd>{p.education.testScore ?? '—'}</dd>
            </div>
            {age >= 15 && <button className="btn sm" style={{ marginTop: 10 }} onClick={() => act(() => Education.takeAdmissionsTest(g), { modal: true })}><ClipboardCheck size={14} /> Sit the admissions test</button>}
          </Card>
          <Courses />
        </div>
      </div>
    </div>
  );
}

function UniApply() {
  const g = useGame();
  const p = Core.player(g);
  const can = Education.canApplyToUni(g);
  const [cityId, setCityId] = useState(p.cityId);
  const [majorId, setMajorId] = useState('business');
  const [program, setProgram] = useState<'bachelor' | 'master' | 'doctorate' | 'associate'>('bachelor');
  const insts = institutionsIn(getCity(cityId));
  const apps = g.uniApplications;
  if (!can.ok && apps.length === 0) return null;
  return (
    <Card title="University & college" icon={<Send size={16} />} iconTone="info">
      {can.ok ? (
        <div className="stack">
          <div className="row wrap">
            <select className="select" style={{ width: 220 }} value={cityId} onChange={(e) => setCityId(e.target.value)}>{CITIES.filter((c) => institutionsIn(c).length).map((c) => <option key={c.id} value={c.id}>{c.name}, {getCountry(c.countryId).name}</option>)}</select>
            <select className="select" style={{ width: 220 }} value={majorId} onChange={(e) => setMajorId(e.target.value)}>{MAJORS.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.years}y)</option>)}</select>
            <Segmented value={program} onChange={setProgram} items={[{ id: 'associate', label: 'Associate' }, { id: 'bachelor', label: 'Undergrad' }, { id: 'master', label: 'Master' }, { id: 'doctorate', label: 'PhD' }]} />
          </div>
          {insts.length === 0 ? <Empty>No universities here.</Empty> : insts.filter((i) => program === 'associate' ? i.kind === 'college' : i.kind === 'university').map((inst) => {
            const chance = Education.admissionChance(g, inst, majorId, program);
            const tuition = Education.tuitionFor(g, inst, program);
            return (
              <div key={inst.id} className="list-item">
                <span className="icon-chip info"><School size={16} /></span>
                <div className="grow"><b>{inst.name}</b><div className="tiny muted">{TIER_LABEL[inst.tier]} · {inst.privateInst ? 'private' : 'public'} · tuition {fmtMoney(g, tuition)}/yr</div></div>
                <Chip tone={chance > 0.6 ? 'good' : chance > 0.3 ? 'accent' : 'warn'}>~{Math.round(chance * 100)}% chance</Chip>
                <button className="btn sm primary" onClick={() => act(() => Education.applyToUniversity(g, inst.id, majorId, program))}>Apply</button>
              </div>
            );
          })}
          {cityId !== p.cityId && <div className="small faint">Studying in another city means moving there when term starts{getCity(cityId).countryId !== getCity(p.cityId).countryId ? ' — a student visa is included with your place' : ''}.</div>}
        </div>
      ) : <div className="small muted">{can.reason}</div>}
      {apps.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <h4 style={{ marginBottom: 6 }}>Your applications</h4>
          {apps.slice(0, 10).map((a) => (
            <div key={a.id} className="list-item small">
              <div className="grow"><b>{a.institution}</b><div className="tiny muted">{MAJORS.find((m) => m.id === a.majorId)?.name} · {a.program} · {a.status === 'pending' ? `decision ~${formatDate(a.decisionDay, 'short')}` : a.scholarship ? `${Math.round(a.scholarship * 100)}% scholarship` : ''}</div></div>
              <Chip tone={a.status === 'accepted' || a.status === 'enrolled' ? 'good' : a.status === 'rejected' ? 'bad' : 'info'}>{a.status}</Chip>
              {a.status === 'accepted' && !p.education.current && <button className="btn sm primary" onClick={() => act(() => Education.enrollUniversity(g, a))}>Enrol</button>}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Courses() {
  const g = useGame();
  const p = Core.player(g);
  const enrolled = p.education.courses;
  return (
    <Card title="Courses & certifications" icon={<BookOpen size={16} />} iconTone="good">
      {enrolled.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          {enrolled.map((ce) => { const c = getCourse(ce.courseId)!; const pct = ((g.day - ce.startDay) / (ce.endDay - ce.startDay)) * 100; return (
            <div key={ce.courseId} className="list-item"><div className="grow"><b className="small">{c.name}</b><Meter value={pct} suffix="%" thin /><div className="tiny faint">Ends {formatDate(ce.endDay, 'short')} · {ce.hoursPerWeek}h/week</div></div><button className="btn sm ghost" onClick={() => act(() => Education.quitCourse(g, ce.courseId))}>Withdraw</button></div>
          ); })}
          <div className="divider" />
        </div>
      )}
      <div className="col" style={{ gap: 0, maxHeight: 560, overflowY: 'auto' }}>
        {COURSES.map((c) => {
          const reason = Education.courseAvailability(g, c.id);
          if (reason === 'Already enrolled.' || reason?.startsWith('You already')) return null;
          const price = Core.cost(g, c.cost);
          return (
            <div key={c.id} className="list-item" style={{ alignItems: 'flex-start' }}>
              <div className="grow">
                <div className="row"><b className="small">{c.name}</b>{c.grantsCert && <Chip tone="accent">Certificate</Chip>}{c.grantsLevel && <Chip tone="good">Diploma</Chip>}</div>
                <div className="tiny muted">{c.description} {c.weeks} weeks · {c.hoursPerWeek}h/week · {price ? fmtMoney(g, price) : 'free'}</div>
                {reason && <div className="tiny bad">{reason}</div>}
              </div>
              <div className="col" style={{ gap: 4 }}>
                <button className="btn sm" disabled={!!reason} onClick={() => act(() => Education.enrollCourse(g, c.id, 'cash'))}>Enrol</button>
                {price > Core.cost(g, 2000) && <button className="btn sm ghost" disabled={!!reason || Core.ageOf(g, p) < 18} onClick={() => act(() => Education.enrollCourse(g, c.id, 'loan'))}>With loan</button>}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
