// Character creation wizard.
import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Dices, Sparkles, Baby, Wrench, Crown, Flame, Check } from 'lucide-react';
import { newGame, type Appearance, type Attributes, type EduLevel, type GameMode, type Gender, type NewGameOptions, type Orientation, type Personality } from '../../engine';
import { COUNTRIES, citiesOf, getCity, getCountry } from '../../engine/data/world';
import { EYE_COLORS, HAIR_COLORS, HAIR_STYLES, INTERESTS, SKIN_TONES, TRAITS } from '../../engine/data/people';
import { poolFor } from '../../engine/data/names';
import { MAJORS } from '../../engine/data/education';
import { EDU_LABEL } from '../../engine/data/careers';
import { FAMILY_TIERS } from '../../engine/systems/family';
import { useUI } from '../store';
import { Avatar } from '../components/Avatar';
import { Field, Slider, Chip } from '../components/ui';
import { saveGame } from '../saves';
import { isMac } from '../../platform';

const rnd = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(a: readonly T[]) => a[rnd(a.length)];
const STEPS = ['Game mode', 'Identity', 'Appearance', 'Personality', 'Background', 'Review'];
const MODES: { id: GameMode; title: string; desc: string; icon: any }[] = [
  { id: 'normal', title: 'Normal Life', desc: 'Be born and live a complete life. Every stage, every decision.', icon: Baby },
  { id: 'sandbox', title: 'Sandbox', desc: 'Choose your starting age, money, city and education. Experiment freely.', icon: Wrench },
  { id: 'legacy', title: 'Legacy', desc: 'Build a dynasty across generations. When you die, continue as your heir.', icon: Crown },
  { id: 'realistic', title: 'Realistic', desc: 'Harder economics, stricter lenders, more setbacks. Life is not fair.', icon: Flame },
];
const BIG5: { key: keyof Personality; label: string; lo: string; hi: string }[] = [
  { key: 'openness', label: 'Openness', lo: 'Traditional', hi: 'Curious' },
  { key: 'conscientiousness', label: 'Conscientiousness', lo: 'Spontaneous', hi: 'Disciplined' },
  { key: 'extraversion', label: 'Extraversion', lo: 'Introverted', hi: 'Outgoing' },
  { key: 'agreeableness', label: 'Agreeableness', lo: 'Competitive', hi: 'Kind' },
  { key: 'neuroticism', label: 'Neuroticism', lo: 'Calm', hi: 'Sensitive' },
];
const ATTRS: { key: keyof Attributes; label: string; desc: string }[] = [
  { key: 'intelligence', label: 'Intelligence', desc: 'Learning speed, grades, academic careers' },
  { key: 'creativity', label: 'Creativity', desc: 'Art, music, writing, design' },
  { key: 'athleticism', label: 'Athletic ability', desc: 'Fitness, sports, physical jobs' },
  { key: 'social', label: 'Social skills', desc: 'Charisma, friendships, negotiation' },
  { key: 'looks', label: 'Looks', desc: 'First impressions and romance' },
];
const POOL = 280;

export function NewLife() {
  const set = useUI((s) => s.set);
  const today = new Date();
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<GameMode>('normal');
  const [gender, setGender] = useState<Gender>(pick(['male', 'female'] as const));
  const [orientation, setOrientation] = useState<Orientation>('straight');
  const [nationality, setNationality] = useState('fr');
  const [birthCountry, setBirthCountry] = useState('fr');
  const [birthCity, setBirthCity] = useState('lyon');
  const [firstName, setFirstName] = useState(() => pick(poolFor('french')[gender === 'male' ? 'male' : 'female']));
  const [lastName, setLastName] = useState(() => pick(poolFor('french').last));
  const [dob, setDob] = useState({ y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() });
  const [appearance, setAppearance] = useState<Appearance>({ skinTone: 3, hairColor: HAIR_COLORS[1].hex, hairStyle: gender === 'male' ? 'short' : 'long', eyeColor: EYE_COLORS[0].hex, heightCm: gender === 'male' ? 178 : 165, facialHair: 'none', glasses: false });
  const [personality, setPersonality] = useState<Personality>({ openness: 55, conscientiousness: 55, extraversion: 55, agreeableness: 55, neuroticism: 45 });
  const [attributes, setAttributes] = useState<Attributes>({ intelligence: 60, creativity: 55, athleticism: 55, social: 55, looks: 55 });
  const [traits, setTraits] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>(['music', 'travel', 'reading']);
  const [tier, setTier] = useState(2);
  const [sandbox, setSandbox] = useState({ startAge: 22, startingMoney: 10000, cityId: 'lyon', education: 'highschool' as EduLevel, majorId: 'cs' });
  const [busy, setBusy] = useState(false);

  const used = Object.values(attributes).reduce((s, v) => s + v, 0);
  const strengths = traits.filter((t) => TRAITS.find((x) => x.id === t)?.positive).length;
  const weaknesses = traits.length - strengths;
  const traitError = strengths > weaknesses + 1 ? 'Balance your character: you can have at most one more strength than weaknesses.' : null;
  const ageNow = mode === 'sandbox' ? sandbox.startAge : 0;

  const country = getCountry(nationality);
  const culture = country.nameCulture;
  const randomName = () => {
    const pool = poolFor(culture);
    setFirstName(pick(gender === 'female' ? pool.female : gender === 'male' ? pool.male : [...pool.male, ...pool.female]));
    setLastName(pick(pool.last));
  };
  const randomLook = () => {
    setAppearance({
      skinTone: rnd(SKIN_TONES.length), hairColor: pick(HAIR_COLORS.slice(0, 8)).hex, hairStyle: pick(HAIR_STYLES).id, eyeColor: pick(EYE_COLORS).hex,
      heightCm: Math.round((gender === 'male' ? 176 : gender === 'female' ? 163 : 170) + (Math.random() - 0.5) * 20), facialHair: gender === 'male' ? pick(['none', 'stubble', 'beard', 'mustache'] as const) : 'none', glasses: Math.random() < 0.25,
    });
  };
  const randomMind = () => {
    const r = () => 20 + rnd(61);
    setPersonality({ openness: r(), conscientiousness: r(), extraversion: r(), agreeableness: r(), neuroticism: r() });
    const parts = [rnd(100), rnd(100), rnd(100), rnd(100), rnd(100)];
    const sum = parts.reduce((s, v) => s + v, 0) || 1;
    const vals = parts.map((v) => Math.max(15, Math.min(95, Math.round(15 + (v / sum) * (POOL - 75)))));
    setAttributes({ intelligence: vals[0], creativity: vals[1], athleticism: vals[2], social: vals[3], looks: vals[4] });
    const pos = TRAITS.filter((t) => t.positive);
    const neg = TRAITS.filter((t) => !t.positive);
    setTraits([pick(pos).id, pick(neg).id, ...(Math.random() < 0.5 ? [pick(neg).id] : [])].filter((v, i, a) => a.indexOf(v) === i));
    setInterests([...INTERESTS].sort(() => Math.random() - 0.5).slice(0, 3));
  };
  const randomAll = () => {
    const c = pick(COUNTRIES);
    setNationality(c.id); setBirthCountry(c.id);
    const city = pick(citiesOf(c.id)); setBirthCity(city.id);
    const gd = pick(['male', 'female'] as const); setGender(gd);
    const pool = poolFor(c.nameCulture);
    setFirstName(pick(gd === 'male' ? pool.male : pool.female)); setLastName(pick(pool.last));
    randomLook(); randomMind(); setTier(rnd(5));
  };

  const setAttr = (k: keyof Attributes, v: number) => {
    const others = used - attributes[k];
    setAttributes({ ...attributes, [k]: Math.min(v, POOL - others) });
  };

  const opts: NewGameOptions = useMemo(() => ({
    mode, firstName, lastName, gender, orientation, birthDate: dob, nationality, birthCityId: birthCity, appearance, personality, attributes, traits, interests, familyTier: tier,
    sandbox: mode === 'sandbox' ? sandbox : undefined,
  }), [mode, firstName, lastName, gender, orientation, dob, nationality, birthCity, appearance, personality, attributes, traits, interests, tier, sandbox]);

  async function start() {
    if (busy) return;
    setBusy(true);
    try {
      const g = newGame(opts);
      const s = useUI.getState();
      s.set({ game: g, screen: 'game', page: 'life', slot: null, speed: 0, lastSpeed: s.prefs.defaultSpeed || 1, lastAutosaveDay: g.day, eventResult: null, result: null });
      s.bump();
      await saveGame('auto', { quiet: true });
      s.toast({ title: 'Welcome to the world!', text: 'Press Play (Space) or advance time to begin. Time pauses for every decision.', tone: 'good' });
    } catch (err) {
      console.error(err);
      useUI.getState().toast({ title: 'Could not create the game', text: String(err), tone: 'bad' });
    } finally {
      setBusy(false);
    }
  }

  const canNext = step === 1 ? firstName.trim() && lastName.trim() : step === 3 ? !traitError && used <= POOL : true;

  return (
    <div className="wizard">
      <div className={`wizard-steps ${isMac ? 'mac' : ''}`}>
        <div className="brand" style={{ padding: '0 8px 18px' }}><div className="brand-mark"><Sparkles size={16} /></div>New Life</div>
        {STEPS.map((s, i) => (
          <div key={s} className={`wstep ${i === step ? 'on' : i < step ? 'done' : ''}`} onClick={() => i <= step && setStep(i)}>
            <span className="n">{i < step ? <Check size={13} /> : i + 1}</span>{s}
          </div>
        ))}
        <div style={{ flex: 1 }} />
        <button className="btn" onClick={randomAll}><Dices size={16} /> Surprise me</button>
        <button className="btn ghost" onClick={() => set({ screen: 'title' })}><ArrowLeft size={16} /> Back to menu</button>
      </div>

      <div className="wizard-main">
        <div style={{ maxWidth: 820 }} className="stack-lg">
          <div><div className="tiny faint bold" style={{ letterSpacing: '.1em' }}>STEP {step + 1} OF {STEPS.length}</div><h1>{STEPS[step]}</h1></div>

          {step === 0 && (
            <div className="grid g2">
              {MODES.map((m) => (
                <div key={m.id} className={`option-card ${mode === m.id ? 'on' : ''}`} onClick={() => setMode(m.id)} style={{ padding: 20 }}>
                  <div className="row" style={{ gap: 12 }}><span className="icon-chip"><m.icon size={18} /></span><h3>{m.title}</h3></div>
                  <p className="muted" style={{ marginTop: 10 }}>{m.desc}</p>
                </div>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="stack-lg">
              <div className="grid g2">
                <Field label="First name"><input className="input" value={firstName} maxLength={24} onChange={(e) => setFirstName(e.target.value)} /></Field>
                <Field label="Last name"><input className="input" value={lastName} maxLength={24} onChange={(e) => setLastName(e.target.value)} /></Field>
              </div>
              <button className="btn sm" onClick={randomName}><Dices size={14} /> Random {country.name} name</button>
              <div className="grid g2">
                <Field label="Gender">
                  <div className="row">{(['female', 'male', 'nonbinary'] as const).map((x) => <Chip key={x} on={gender === x} onClick={() => { setGender(x); if (x === 'female') setAppearance({ ...appearance, facialHair: 'none' }); }}>{x === 'nonbinary' ? 'Non-binary' : x[0].toUpperCase() + x.slice(1)}</Chip>)}</div>
                </Field>
                <Field label="Attracted to">
                  <div className="row">{([['straight', gender === 'male' ? 'Women' : gender === 'female' ? 'Men' : 'Straight'], ['gay', gender === 'male' ? 'Men' : gender === 'female' ? 'Women' : 'Same gender'], ['bi', 'Everyone']] as const).map(([id, l]) => <Chip key={id} on={orientation === id} onClick={() => setOrientation(id)}>{l}</Chip>)}</div>
                </Field>
              </div>
              <div className="grid g3">
                <Field label="Birth day"><select className="select" value={dob.d} onChange={(e) => setDob({ ...dob, d: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></Field>
                <Field label="Birth month"><select className="select" value={dob.m} onChange={(e) => setDob({ ...dob, m: Number(e.target.value) })}>{['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
                <Field label="Birth year"><select className="select" value={dob.y} onChange={(e) => setDob({ ...dob, y: Number(e.target.value) })}>{Array.from({ length: 81 }, (_, i) => today.getFullYear() - i).map((y) => <option key={y} value={y}>{y}</option>)}</select></Field>
              </div>
              <div className="grid g3">
                <Field label="Nationality"><select className="select" value={nationality} onChange={(e) => { setNationality(e.target.value); setBirthCountry(e.target.value); setBirthCity(citiesOf(e.target.value)[0].id); }}>{COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                <Field label="Country of birth"><select className="select" value={birthCountry} onChange={(e) => { setBirthCountry(e.target.value); setBirthCity(citiesOf(e.target.value)[0].id); }}>{COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                <Field label="Birthplace"><select className="select" value={birthCity} onChange={(e) => setBirthCity(e.target.value)}>{citiesOf(birthCountry).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.kind})</option>)}</select></Field>
              </div>
              <div className="notice"><Sparkles size={16} /><div><b>{getCountry(birthCountry).name}:</b> {getCountry(birthCountry).culture} <span className="muted">{getCity(birthCity).blurb}</span></div></div>
            </div>
          )}

          {step === 2 && (
            <div className="stack-lg">
              <button className="btn sm" onClick={randomLook}><Dices size={14} /> Randomise look</button>
              <Field label="Skin tone"><div className="row wrap">{SKIN_TONES.map((c, i) => <span key={c} className={`swatch ${appearance.skinTone === i ? 'on' : ''}`} style={{ background: c }} onClick={() => setAppearance({ ...appearance, skinTone: i })} />)}</div></Field>
              <Field label="Hair style"><div className="row wrap">{HAIR_STYLES.map((h) => <Chip key={h.id} on={appearance.hairStyle === h.id} onClick={() => setAppearance({ ...appearance, hairStyle: h.id })}>{h.label}</Chip>)}</div></Field>
              <Field label="Hair colour"><div className="row wrap">{HAIR_COLORS.map((h) => <span key={h.id} className={`swatch ${appearance.hairColor === h.hex ? 'on' : ''}`} style={{ background: h.hex }} title={h.id} onClick={() => setAppearance({ ...appearance, hairColor: h.hex })} />)}</div></Field>
              <Field label="Eye colour"><div className="row wrap">{EYE_COLORS.map((h) => <span key={h.id} className={`swatch ${appearance.eyeColor === h.hex ? 'on' : ''}`} style={{ background: h.hex }} title={h.id} onClick={() => setAppearance({ ...appearance, eyeColor: h.hex })} />)}</div></Field>
              <div className="grid g2">
                <Field label={`Adult height: ${appearance.heightCm} cm`}><Slider value={appearance.heightCm} min={145} max={205} onChange={(v) => setAppearance({ ...appearance, heightCm: v })} /></Field>
                <Field label="Extras">
                  <div className="row wrap">
                    <Chip on={appearance.glasses} onClick={() => setAppearance({ ...appearance, glasses: !appearance.glasses })}>Glasses</Chip>
                    {gender !== 'female' && (['none', 'stubble', 'beard', 'mustache'] as const).map((f) => <Chip key={f} on={appearance.facialHair === f} onClick={() => setAppearance({ ...appearance, facialHair: f })}>{f === 'none' ? 'Clean-shaven' : f[0].toUpperCase() + f.slice(1)}</Chip>)}
                  </div>
                </Field>
              </div>
              <div className="small faint">Your character is born as a baby — appearance develops as you grow up, and hair greys with age.</div>
            </div>
          )}

          {step === 3 && (
            <div className="stack-lg">
              <button className="btn sm" onClick={randomMind}><Dices size={14} /> Randomise personality</button>
              <div className="card"><h3 style={{ marginBottom: 12 }}>Personality <span className="small muted">(affects how people react to you, stress and habits)</span></h3>
                <div className="grid g2" style={{ gap: '14px 28px' }}>
                  {BIG5.map((b) => (
                    <div key={b.key}>
                      <div className="row between small"><b>{b.label}</b><span className="muted">{personality[b.key]}</span></div>
                      <Slider value={personality[b.key]} min={1} max={99} onChange={(v) => setPersonality({ ...personality, [b.key]: v })} />
                      <div className="row between tiny faint"><span>{b.lo}</span><span>{b.hi}</span></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card"><div className="row between" style={{ marginBottom: 12 }}><h3>Natural talents</h3><span className={`chip ${used > POOL ? 'bad' : 'accent'}`}>{POOL - used} points left</span></div>
                <div className="grid g2" style={{ gap: '14px 28px' }}>
                  {ATTRS.map((a) => (
                    <div key={a.key}>
                      <div className="row between small"><b>{a.label}</b><span className="muted">{attributes[a.key]}</span></div>
                      <Slider value={attributes[a.key]} min={10} max={95} onChange={(v) => setAttr(a.key, v)} />
                      <div className="tiny faint">{a.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card"><div className="row between" style={{ marginBottom: 10 }}><h3>Strengths & weaknesses</h3><span className="small muted">{strengths} strengths · {weaknesses} weaknesses</span></div>
                {traitError && <div className="notice warn" style={{ marginBottom: 10 }}>{traitError}</div>}
                <div className="small muted bold" style={{ marginBottom: 6 }}>Strengths</div>
                <div className="row wrap">{TRAITS.filter((t) => t.positive).map((t) => <Chip key={t.id} tone="good" on={traits.includes(t.id)} title={t.description} onClick={() => setTraits(traits.includes(t.id) ? traits.filter((x) => x !== t.id) : traits.length < 6 ? [...traits, t.id] : traits)}>{t.label}</Chip>)}</div>
                <div className="small muted bold" style={{ margin: '12px 0 6px' }}>Weaknesses</div>
                <div className="row wrap">{TRAITS.filter((t) => !t.positive).map((t) => <Chip key={t.id} tone="bad" on={traits.includes(t.id)} title={t.description} onClick={() => setTraits(traits.includes(t.id) ? traits.filter((x) => x !== t.id) : traits.length < 6 ? [...traits, t.id] : traits)}>{t.label}</Chip>)}</div>
              </div>
              <div className="card"><h3 style={{ marginBottom: 10 }}>Interests <span className="small muted">(shared interests make friendships & romance easier)</span></h3>
                <div className="row wrap">{INTERESTS.map((i) => <Chip key={i} on={interests.includes(i)} onClick={() => setInterests(interests.includes(i) ? interests.filter((x) => x !== i) : interests.length < 4 ? [...interests, i] : interests)}>{i}</Chip>)}</div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="stack-lg">
              <Field label="Family background">
                <div className="grid g-auto-sm">
                  {FAMILY_TIERS.map((t) => (
                    <div key={t.id} className={`option-card ${tier === t.id ? 'on' : ''}`} onClick={() => setTier(t.id)}>
                      <div className="bold">{t.label}</div><div className="small muted" style={{ marginTop: 4 }}>{t.description}</div>
                    </div>
                  ))}
                </div>
              </Field>
              <div className="small faint">Your family’s means shape your childhood home, allowance, school and how much help you get with university — but not your destiny.</div>
              {mode === 'sandbox' && (
                <div className="card stack">
                  <h3>Sandbox start</h3>
                  <div className="grid g2">
                    <Field label={`Starting age: ${sandbox.startAge}`}><Slider value={sandbox.startAge} min={0} max={70} onChange={(v) => { setSandbox({ ...sandbox, startAge: v }); setDob({ ...dob, y: today.getFullYear() - v }); }} /></Field>
                    <Field label="Starting money (local currency)"><input className="input num" value={Math.round(sandbox.startingMoney * getCountry(getCity(sandbox.cityId).countryId).fx)} onChange={(e) => setSandbox({ ...sandbox, startingMoney: (Number(e.target.value.replace(/\D/g, '')) || 0) / getCountry(getCity(sandbox.cityId).countryId).fx })} /></Field>
                    <Field label="Starting city"><select className="select" value={sandbox.cityId} onChange={(e) => setSandbox({ ...sandbox, cityId: e.target.value })}>{COUNTRIES.map((c) => <optgroup key={c.id} label={c.name}>{citiesOf(c.id).map((ci) => <option key={ci.id} value={ci.id}>{ci.name}</option>)}</optgroup>)}</select></Field>
                    <Field label="Education"><select className="select" value={sandbox.education} disabled={sandbox.startAge < 18} onChange={(e) => setSandbox({ ...sandbox, education: e.target.value as EduLevel })}>{(['highschool', 'vocational', 'bachelor', 'master', 'doctorate', 'professional'] as EduLevel[]).map((l) => <option key={l} value={l}>{EDU_LABEL[l]}</option>)}</select></Field>
                    {['bachelor', 'master', 'doctorate', 'professional'].includes(sandbox.education) && <Field label="Field of study"><select className="select" value={sandbox.majorId} onChange={(e) => setSandbox({ ...sandbox, majorId: e.target.value })}>{MAJORS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>}
                  </div>
                  <div className="tiny faint">Birth year is set so your story starts in {dob.y + sandbox.startAge}. You can change it on the Identity step.</div>
                  {sandbox.startAge >= 18 && !getCountry(getCity(sandbox.cityId).countryId).id.includes(nationality) && getCity(sandbox.cityId).countryId !== nationality && <div className="notice warn">You’ll start as a resident of {getCountry(getCity(sandbox.cityId).countryId).name}. Without citizenship you may need visas for some jobs.</div>}
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="stack-lg">
              <div className="card hero">
                <div className="row" style={{ gap: 18 }}>
                  <Avatar appearance={appearance} gender={gender} age={ageNow || 25} happiness={80} size={96} seed="preview" />
                  <div>
                    <h2>{firstName} {lastName}</h2>
                    <div className="muted">{MODES.find((m) => m.id === mode)?.title} · born {dob.d}/{dob.m}/{dob.y} in {getCity(birthCity).name}, {getCountry(birthCountry).name}</div>
                    <div className="row wrap" style={{ marginTop: 8 }}>
                      <span className="chip">{country.name} national</span>
                      <span className="chip">{FAMILY_TIERS[tier].label} family</span>
                      {traits.map((t) => <span key={t} className={`chip ${TRAITS.find((x) => x.id === t)?.positive ? 'good' : 'bad'}`}>{TRAITS.find((x) => x.id === t)?.label}</span>)}
                    </div>
                  </div>
                </div>
              </div>
              <div className="grid g3">
                {ATTRS.map((a) => <div key={a.key} className="card tight"><div className="small muted">{a.label}</div><div className="num bold" style={{ fontSize: 22 }}>{attributes[a.key]}</div></div>)}
                <div className="card tight"><div className="small muted">Interests</div><div className="bold">{interests.join(', ') || '—'}</div></div>
              </div>
              <div className="notice"><Sparkles size={16} /><div>{mode === 'sandbox' && sandbox.startAge > 0 ? `You will start at age ${sandbox.startAge}.` : 'You will start as a newborn baby. Childhood moves quickly — use the time controls to fast-forward.'} The world keeps living around you: friends, family and strangers make their own choices.</div></div>
            </div>
          )}

          <div className="row between" style={{ paddingTop: 10 }}>
            <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</button>
            {step < STEPS.length - 1
              ? <button className="btn primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Continue <ArrowRight size={16} /></button>
              : <button className="btn primary lg" disabled={busy} onClick={start}><Sparkles size={17} /> {busy ? 'Creating world…' : 'Begin this life'}</button>}
          </div>
        </div>
      </div>

      <div className="wizard-preview">
        <div className="avatar-ring" style={{ padding: 5 }}><Avatar appearance={appearance} gender={gender} age={ageNow || 25} happiness={75} size={190} seed="preview" /></div>
        <div style={{ textAlign: 'center' }}>
          <h2>{firstName || '—'} {lastName}</h2>
          <div className="muted small">{gender === 'nonbinary' ? 'Non-binary' : gender === 'male' ? 'Male' : 'Female'} · {getCountry(nationality).name}</div>
        </div>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          {[0, 8, 16, 40, 75].map((a) => <div key={a} className="col" style={{ alignItems: 'center', gap: 4 }}><Avatar appearance={appearance} gender={gender} age={a} happiness={70} size={48} seed="preview" /><span className="tiny faint">{a === 0 ? 'Baby' : a}</span></div>)}
        </div>
        <div className="card tight" style={{ width: '100%' }}>
          <div className="tiny faint bold" style={{ marginBottom: 6 }}>HOMETOWN</div>
          <div className="bold">{getCity(birthCity).name}</div>
          <div className="small muted">{getCity(birthCity).blurb}</div>
          <div className="small" style={{ marginTop: 8 }}>Cost of living: <b>{Math.round(getCountry(birthCountry).col * getCity(birthCity).col * 100)}</b> · Wages: <b>{Math.round(getCountry(birthCountry).wage * getCity(birthCity).wage * 100)}</b> <span className="faint">(US avg = 100)</span></div>
        </div>
      </div>
    </div>
  );
}
