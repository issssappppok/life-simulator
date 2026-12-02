import { useState } from 'react';
import { User, HeartPulse, Brain, Smile, Clock, Stethoscope, Scissors, Dumbbell, Flame } from 'lucide-react';
import { Core, Health, Happiness, Schedule, Activities, formatDate, type Habits, type SkillId } from '../engineExtras';
import { useGame, act } from '../store';
import { Avatar } from '../components/Avatar';
import { Card, Meter, Chip, Segmented, Slider, PageHead, Empty } from '../components/ui';
import { PALETTE } from '../components/charts';
import { getCity, getCountry } from '../../engine/data/world';
import { getCondition, TRAITS, HAIR_STYLES, HAIR_COLORS } from '../../engine/data/people';
import { bmi, heightAt } from '../../engine/systems/person';

const SKILL_LABEL: Record<SkillId, string> = { academic: 'Academics', math: 'Mathematics', science: 'Science', writing: 'Writing', programming: 'Programming', business: 'Business', medicine: 'Medicine', law: 'Law', engineering: 'Engineering', cooking: 'Cooking', music: 'Music', art: 'Art & design', athletics: 'Athletics', mechanical: 'Mechanical', charisma: 'Charisma', leadership: 'Leadership', driving: 'Driving' };

export function CharacterPage() {
  const g = useGame();
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  const [tab, setTab] = useState<'lifestyle' | 'health' | 'mind'>('lifestyle');
  const h = g.habits;
  const setH = (patch: Partial<Habits>) => act(() => { Object.assign(g.habits, patch); }, { silent: true });
  const time = Schedule.weeklyTime(g);
  const hb = Happiness.happinessBreakdown(g);
  const st = Health.stressTarget(g, p);
  const b = bmi(p, age);
  const city = getCity(p.cityId);
  const skills = (Object.keys(SKILL_LABEL) as SkillId[]).map((s) => ({ s, v: p.skills[s] ?? 0 })).sort((a, b2) => b2.v - a.v);
  const adult = age >= 18;
  const teen = age >= 13;

  return (
    <div className="page">
      <PageHead title="Character" sub="Who you are, how you live, and how it shapes you." actions={<div className="tabs">{(['lifestyle', 'health', 'mind'] as const).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'lifestyle' ? 'Lifestyle & time' : t === 'health' ? 'Health' : 'Personality & skills'}</button>)}</div>} />
      <div className="grid" style={{ gridTemplateColumns: '340px 1fr', alignItems: 'start' }}>
        <div className="stack">
          <Card className="hero">
            <div className="col" style={{ alignItems: 'center', textAlign: 'center' }}>
              <div className="avatar-ring" style={{ padding: 4 }}><Avatar appearance={p.appearance} gender={p.gender} age={age} happiness={p.happiness} size={140} seed={p.id} /></div>
              <h2 style={{ marginTop: 8 }}>{p.firstName} {p.lastName}</h2>
              <div className="muted small">{age} · {p.gender === 'nonbinary' ? 'Non-binary' : p.gender === 'male' ? 'Male' : 'Female'} · {getCountry(p.nationality).name}</div>
            </div>
            <dl className="kv" style={{ marginTop: 14 }}>
              <dt>Born</dt><dd>{formatDate(p.birthDay, 'short')}</dd>
              <dt>Lives in</dt><dd>{city.name}</dd>
              <dt>Citizenship</dt><dd>{p.citizenships.map((c) => getCountry(c).name).join(', ')}</dd>
              <dt>Height</dt><dd>{Math.round(heightAt(p, age))} cm</dd>
              <dt>Weight</dt><dd>{p.health.weightKg.toFixed(1)} kg{age >= 18 ? ` · BMI ${b.toFixed(1)}` : ''}</dd>
              <dt>Orientation</dt><dd>{p.orientation === 'straight' ? 'Straight' : p.orientation === 'gay' ? 'Gay' : 'Bisexual'}</dd>
              <dt>Fame</dt><dd>{Math.round(p.fame)}</dd>
              <dt>Criminal record</dt><dd className={p.criminalRecord ? 'bad' : ''}>{p.criminalRecord ? `${p.criminalRecord} conviction(s)` : 'Clean'}</dd>
            </dl>
            <div className="row wrap" style={{ marginTop: 12 }}>{p.traits.map((t) => { const d = TRAITS.find((x) => x.id === t); return <Chip key={t} tone={d?.positive ? 'good' : 'bad'} title={d?.description}>{d?.label ?? t}</Chip>; })}</div>
            <div className="row wrap" style={{ marginTop: 8 }}>{p.interests.map((i) => <Chip key={i}>{i}</Chip>)}</div>
          </Card>
          <StyleCard />
        </div>

        <div className="stack">
          {tab === 'lifestyle' && (
            <>
              <Card title="Weekly time budget" icon={<Clock size={16} />} iconTone="info" actions={<span className={`chip ${time.free < 0 ? 'bad' : time.free < 10 ? 'warn' : 'good'}`}>{Math.round(time.free)} free hours / week</span>}>
                <div className="bar thick" style={{ display: 'flex' }}>
                  {time.lines.map((l, i) => <i key={l.label} title={`${l.label}: ${l.hours}h`} style={{ position: 'relative', width: `${(l.hours / 168) * 100}%`, background: PALETTE[i % PALETTE.length], borderRadius: 0 }} />)}
                </div>
                <div className="grid g3" style={{ marginTop: 12, gap: 6 }}>
                  {time.lines.map((l, i) => <div key={l.label} className="row small"><span style={{ width: 9, height: 9, borderRadius: 3, background: PALETTE[i % PALETTE.length] }} /><span className="grow muted ellipsis">{l.label}</span><b className="num">{l.hours}h</b></div>)}
                </div>
                <div className="small faint" style={{ marginTop: 8 }}>{Math.round(time.available)} hours left this week for activities and socialising. Over-committing raises stress and harms your health.</div>
              </Card>
              <Card title="Daily habits" icon={<Dumbbell size={16} />} iconTone="good">
                <div className="grid g2" style={{ gap: '18px 28px' }}>
                  <HabitSlider label="Sleep per night" value={h.sleepHours} min={5} max={10} step={0.5} unit="h" note={h.sleepHours < 6.5 ? 'Sleep deprivation hurts health, mood & grades' : h.sleepHours >= 8 ? 'Well rested' : 'Adequate'} onChange={(v) => setH({ sleepHours: v })} />
                  <HabitSlider label="Exercise per week" value={h.exerciseHours} min={0} max={15} unit="h" note={h.exerciseHours >= 3 ? 'Improves fitness, health & mood' : 'Sedentary — fitness will decline'} onChange={(v) => setH({ exerciseHours: v })} />
                  {age >= 6 && <HabitSlider label="Extra study per week" value={h.studyHours} min={0} max={30} unit="h" note="Boosts grades, skills and admissions test scores" onChange={(v) => setH({ studyHours: v })} />}
                  {age >= 4 && <HabitSlider label="Social life per week" value={h.socialHours} min={0} max={20} unit="h" note="Maintains your closest friendships automatically" onChange={(v) => setH({ socialHours: v })} />}
                  {age >= 4 && <HabitSlider label="Hobby per week" value={h.hobbyHours} min={0} max={20} unit="h" note={h.hobby ? `Practising ${SKILL_LABEL[h.hobby]}` : 'Pick a hobby skill to practise'} onChange={(v) => setH({ hobbyHours: v })} />}
                  {age >= 4 && <div className="field"><label>Hobby</label><select className="select" value={h.hobby ?? ''} onChange={(e) => setH({ hobby: (e.target.value || null) as SkillId | null })}><option value="">None</option>{(['music', 'art', 'writing', 'cooking', 'programming', 'athletics', 'mechanical'] as SkillId[]).map((s) => <option key={s} value={s}>{SKILL_LABEL[s]}</option>)}</select></div>}
                </div>
                <div className="divider" />
                <div className="stack">
                  <HabitSeg label="Diet" value={h.diet} onChange={(v) => setH({ diet: v })} items={[['junk', 'Junk food'], ['cheap', 'Cheap'], ['balanced', 'Balanced'], ['healthy', 'Healthy'], ['premium', 'Gourmet']]} note="Affects weight, health and grocery bills" />
                  {adult && <HabitSeg label="Lifestyle spending" value={h.spending} onChange={(v) => setH({ spending: v })} items={[['frugal', 'Frugal'], ['moderate', 'Moderate'], ['comfortable', 'Comfortable'], ['lavish', 'Lavish']]} note="Discretionary spending each month — more is fun, less builds savings" />}
                  {p.job && !p.job.businessId && <HabitSeg label="Work effort" value={h.workEffort} onChange={(v) => setH({ workEffort: v })} items={[['minimal', 'Coast'], ['normal', 'Normal'], ['hard', 'Hard'], ['overtime', 'Overtime']]} note="Higher effort → performance & promotions, but more hours and stress" />}
                  {teen && <HabitSeg label="Smoking" value={h.smoking} onChange={(v) => setH({ smoking: v })} items={[['none', 'Never'], ['occasional', 'Occasionally'], ['regular', 'Regularly'], ['heavy', 'Heavily']]} note={p.health.addiction.nicotine > 50 ? `Nicotine dependence ${Math.round(p.health.addiction.nicotine)} — quitting causes withdrawal stress` : 'Damages lungs and heart; costs money'} />}
                  {teen && <HabitSeg label="Drinking" value={h.drinking} onChange={(v) => setH({ drinking: v })} items={[['none', 'Never'], ['social', 'Socially'], ['regular', 'Regularly'], ['heavy', 'Heavily']]} note={p.health.addiction.alcohol > 50 ? `Alcohol dependence ${Math.round(p.health.addiction.alcohol)}` : 'Heavy drinking harms your liver, work and relationships'} />}
                </div>
              </Card>
            </>
          )}

          {tab === 'health' && <HealthPanel />}

          {tab === 'mind' && (
            <>
              <div className="grid g2">
                <Card title="Happiness" icon={<Smile size={16} />} iconTone="warn" actions={<b className="num">{Math.round(p.happiness)}</b>}>
                  <div className="small faint" style={{ marginBottom: 8 }}>Happiness drifts toward {Math.round(hb.target)} based on:</div>
                  {hb.factors.map((f) => <div key={f.label} className="row between small" style={{ padding: '3px 0' }}><span className="muted">{f.label}</span><b className={f.value >= 0 ? 'good' : 'bad'}>{f.value > 0 ? '+' : ''}{f.value}</b></div>)}
                </Card>
                <Card title="Stress" icon={<Flame size={16} />} iconTone="bad" actions={<b className="num">{Math.round(p.health.stress)}</b>}>
                  <div className="small faint" style={{ marginBottom: 8 }}>Stress drifts toward {Math.round(st.target)}:</div>
                  {st.parts.map((f) => <div key={f.label} className="row between small" style={{ padding: '3px 0' }}><span className="muted">{f.label}</span><b className={f.value <= 0 ? 'good' : 'bad'}>{f.value > 0 ? '+' : ''}{Math.round(f.value)}</b></div>)}
                </Card>
              </div>
              <Card title="Personality" icon={<Brain size={16} />}>
                <div className="grid g2" style={{ gap: '12px 28px' }}>
                  {([['openness', 'Openness'], ['conscientiousness', 'Conscientiousness'], ['extraversion', 'Extraversion'], ['agreeableness', 'Agreeableness'], ['neuroticism', 'Neuroticism']] as const).map(([k, l]) => <Meter key={k} label={l} value={p.personality[k]} color="var(--accent)" />)}
                </div>
                <div className="divider" />
                <h4 style={{ marginBottom: 10 }}>Natural talents</h4>
                <div className="grid g2" style={{ gap: '12px 28px' }}>
                  {([['intelligence', 'Intelligence'], ['creativity', 'Creativity'], ['athleticism', 'Athleticism'], ['social', 'Social skills'], ['looks', 'Looks']] as const).map(([k, l]) => <Meter key={k} label={l} value={p.attributes[k]} color="var(--accent-2)" />)}
                </div>
              </Card>
              <Card title="Skills" icon={<User size={16} />} iconTone="good">
                <div className="grid g3" style={{ gap: '12px 22px' }}>
                  {skills.map(({ s, v }) => <Meter key={s} label={SKILL_LABEL[s]} value={v} thin />)}
                </div>
                <div className="small faint" style={{ marginTop: 10 }}>Skills grow through school, work, courses, hobbies and activities — and open doors to careers.</div>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function HabitSlider({ label, value, min, max, step = 1, unit, note, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit: string; note?: string; onChange: (v: number) => void }) {
  return (
    <div className="field">
      <div className="row between small"><b>{label}</b><span className="num bold">{value}{unit}</span></div>
      <Slider value={value} min={min} max={max} step={step} onChange={onChange} />
      {note && <div className="tiny faint">{note}</div>}
    </div>
  );
}
function HabitSeg<T extends string>({ label, value, onChange, items, note }: { label: string; value: T; onChange: (v: T) => void; items: [T, string][]; note?: string }) {
  return (
    <div className="row between wrap" style={{ gap: 10 }}>
      <div><div className="bold small">{label}</div>{note && <div className="tiny faint">{note}</div>}</div>
      <Segmented value={value} onChange={onChange} items={items.map(([id, l]) => ({ id, label: l }))} />
    </div>
  );
}

function HealthPanel() {
  const g = useGame();
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  const conds = p.health.conditions;
  const visible = conds.filter((c) => c.diagnosed || !getCondition(c.id).silent);
  const hidden = conds.length - visible.length;
  return (
    <>
      <Card title="Vital signs" icon={<HeartPulse size={16} />} iconTone="bad">
        <div className="grid g2" style={{ gap: '14px 28px' }}>
          <Meter label="Overall health" value={p.health.health} />
          <Meter label="Fitness" value={p.health.fitness} />
          <Meter label="Stress" value={p.health.stress} invert />
          <Meter label="Happiness" value={p.happiness} />
          {age >= 13 && <Meter label="Nicotine dependence" value={p.health.addiction.nicotine} invert />}
          {age >= 13 && <Meter label="Alcohol dependence" value={p.health.addiction.alcohol} invert />}
          {age >= 18 && <Meter label="Gambling urge" value={p.health.addiction.gambling} invert />}
        </div>
        <div className="row wrap" style={{ marginTop: 14 }}>
          <button className="btn" onClick={() => act(() => Activities.performActivity(g, 'doctor'), { modal: true })}><Stethoscope size={15} /> See a doctor</button>
          <button className="btn" onClick={() => act(() => Activities.performActivity(g, 'checkup'), { modal: true })}><HeartPulse size={15} /> Full check-up</button>
          <button className="btn" onClick={() => act(() => Health.therapySession(g))}><Brain size={15} /> Therapy session</button>
          <span className="small faint">Last check-up: {p.health.lastCheckupDay ? formatDate(p.health.lastCheckupDay, 'short') : 'never'}</span>
        </div>
      </Card>
      <Card title="Medical conditions" icon={<Stethoscope size={16} />}>
        {visible.length === 0 ? <Empty>No known conditions.{hidden > 0 ? '' : ' Regular check-ups catch silent diseases early.'}</Empty> : visible.map((c) => {
          const d = getCondition(c.id);
          const q = Health.treatmentQuote(g, c.id);
          return (
            <div key={c.id} className="list-item" style={{ alignItems: 'flex-start' }}>
              <span className={`icon-chip ${c.severity > 60 ? 'bad' : 'warn'}`}><HeartPulse size={16} /></span>
              <div className="grow">
                <div className="row"><b>{d.name}</b>{c.diagnosed ? <Chip tone="info">Diagnosed</Chip> : <Chip tone="warn">Undiagnosed</Chip>}{c.treated && <Chip tone="good">In treatment</Chip>}{d.chronic && <Chip>Chronic</Chip>}</div>
                <div className="small muted">{d.description} Since {formatDate(c.onsetDay, 'short')}.</div>
                <div style={{ maxWidth: 260, marginTop: 6 }}><Meter label="Severity" value={c.severity} invert thin /></div>
              </div>
              {c.diagnosed && !c.treated && <button className="btn sm good" onClick={() => act(() => Health.startTreatment(g, c.id))}>Treat ({q.upfront ? fmt(g, q.upfront) : 'free'}{q.monthly ? ` + ${fmt(g, q.monthly)}/mo` : ''})</button>}
              {c.treated && <button className="btn sm ghost" onClick={() => act(() => Health.stopTreatment(g, c.id))}>Stop treatment</button>}
            </div>
          );
        })}
      </Card>
    </>
  );
}

import { fmtMoney } from '../../engine';
const fmt = (g: any, v: number) => fmtMoney(g, v);

function StyleCard() {
  const g = useGame();
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  if (age < 6) return null;
  return (
    <Card title="Change your look" icon={<Scissors size={16} />} iconTone="pink">
      <div className="small muted bold" style={{ marginBottom: 6 }}>Hairstyle</div>
      <div className="row wrap">{HAIR_STYLES.map((hs) => <Chip key={hs.id} on={p.appearance.hairStyle === hs.id} onClick={() => act(() => Activities.changeStyle(g, { hairStyle: hs.id }))}>{hs.label}</Chip>)}</div>
      <div className="small muted bold" style={{ margin: '10px 0 6px' }}>Hair colour</div>
      <div className="row wrap">{HAIR_COLORS.map((hc) => <span key={hc.id} className={`swatch ${p.appearance.hairColor === hc.hex ? 'on' : ''}`} style={{ background: hc.hex, width: 24, height: 24 }} title={hc.id} onClick={() => act(() => Activities.changeStyle(g, { hairColor: hc.hex }))} />)}</div>
      <div className="row wrap" style={{ marginTop: 10 }}>
        <Chip on={p.appearance.glasses} onClick={() => act(() => Activities.changeStyle(g, { glasses: !p.appearance.glasses }))}>{p.appearance.glasses ? 'Switch to contacts' : 'Get glasses'}</Chip>
        {p.gender !== 'female' && age >= 15 && (['none', 'stubble', 'beard', 'mustache'] as const).map((f) => <Chip key={f} on={p.appearance.facialHair === f} onClick={() => act(() => Activities.changeStyle(g, { facialHair: f }))}>{f === 'none' ? 'Shave' : f}</Chip>)}
      </div>
    </Card>
  );
}
