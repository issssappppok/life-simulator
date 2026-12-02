// Event decisions, action results and toast notifications.
import { useEffect, useRef, useState } from 'react';
import { Briefcase, Heart, HeartPulse, Users, Wallet, GraduationCap, Sparkles, Globe, CheckCircle2, XCircle, Info, ArrowRight, MessageCircle } from 'lucide-react';
import { Core, resolveEvent, formatDate, Relationships } from '../engineExtras';
import { useGame, useUI } from '../store';
import { Rich } from './ui';
import { PersonAvatar } from './Avatar';

const CAT_ICON: Record<string, any> = { career: Briefcase, love: Heart, health: HeartPulse, family: Users, social: MessageCircle, money: Wallet, school: GraduationCap, world: Globe, life: Sparkles };
const CAT_TONE: Record<string, string> = { career: 'info', love: 'pink', health: 'bad', family: 'good', social: '', money: 'warn', school: 'info', world: '', life: '' };

export function EventModal() {
  const g = useGame();
  const eventResult = useUI((s) => s.eventResult);
  const set = useUI((s) => s.set);
  const bump = useUI((s) => s.bump);
  const ev = g.pendingEvents[0];
  const [input, setInput] = useState('');
  const lastUid = useRef<string | null>(null);
  useEffect(() => {
    if (ev && ev.uid !== lastUid.current) { lastUid.current = ev.uid; setInput(ev.input?.default ?? ''); }
  }, [ev]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') { if (e.key === 'Enter' && ev) { const first = ev.choices.find((c) => !c.disabled); if (first) choose(first.id); } return; }
      if (eventResult && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); set({ eventResult: null }); return; }
      if (!ev || eventResult) return;
      const n = Number(e.key);
      if (n >= 1 && n <= ev.choices.length) { const c = ev.choices[n - 1]; if (!c.disabled) choose(c.id); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  if (!ev && !eventResult) return null;

  function choose(choiceId: string) {
    const r = resolveEvent(g, ev.uid, choiceId, input);
    bump();
    if (r) set({ eventResult: r });
  }

  if (eventResult) {
    return (
      <div className="overlay">
        <div className="modal">
          <div className="modal-head">
            <span className="icon-chip good"><CheckCircle2 size={18} /></span>
            <div className="grow"><h2>{eventResult.title}</h2><div className="small muted">Outcome</div></div>
          </div>
          <div className="modal-body stack">
            {eventResult.text && <p className="event-body"><Rich text={eventResult.text} /></p>}
            {eventResult.deltas.length > 0 && (
              <div className="row wrap">
                {eventResult.deltas.map((d) => <span key={d.label} className={`delta ${d.good ? 'up' : 'down'}`}>{d.label} {d.value}</span>)}
              </div>
            )}
          </div>
          <div className="modal-foot">
            <span className="small faint grow">{g.pendingEvents.length ? `${g.pendingEvents.length} more decision${g.pendingEvents.length > 1 ? 's' : ''} waiting` : 'Press Enter to continue'}</span>
            <button className="btn primary" autoFocus onClick={() => set({ eventResult: null })}>Continue <ArrowRight size={15} /></button>
          </div>
        </div>
      </div>
    );
  }

  const Icon = CAT_ICON[ev.category] ?? Sparkles;
  const npc = ev.npcId ? g.people[ev.npcId] : undefined;
  return (
    <div className="overlay">
      <div className="modal">
        <div className="modal-head">
          {npc ? <PersonAvatar person={npc} age={Core.ageOf(g, npc)} size={52} /> : <span className={`icon-chip ${CAT_TONE[ev.category] ?? ''}`} style={{ width: 46, height: 46 }}><Icon size={22} /></span>}
          <div className="grow">
            <div className="tiny faint" style={{ textTransform: 'uppercase', letterSpacing: '.08em', fontWeight: 700 }}>{formatDate(ev.day, 'short')} · {ev.category}</div>
            <h2>{ev.title}</h2>
            {npc && <div className="small muted">{npc.firstName} {npc.lastName} · {Relationships.relationLabel(g, Core.player(g), npc)} · {Core.ageOf(g, npc)}</div>}
          </div>
        </div>
        <div className="modal-body">
          <p className="event-body"><Rich text={ev.body} /></p>
          {ev.input && (
            <div className="field" style={{ marginTop: 14 }}>
              <label>{ev.input.label}</label>
              <input className="input" value={input} maxLength={30} autoFocus onChange={(e) => setInput(e.target.value)} />
            </div>
          )}
          <div style={{ marginTop: 18 }}>
            {ev.choices.map((c, i) => (
              <button key={c.id} className={`choice ${c.tone ?? ''}`} disabled={!!c.disabled} onClick={() => choose(c.id)} title={c.disabled ?? undefined}>
                <span className="key">{i + 1}</span>
                <span className="grow">
                  <span className="bold">{c.label}</span>
                  {(c.hint || c.disabled) && <span className="small muted" style={{ display: 'block', marginTop: 2 }}>{c.disabled ?? c.hint}</span>}
                </span>
                {c.tone === 'risky' && <span className="chip warn">Risky</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="modal-foot"><span className="small faint grow">Time is paused until you decide. Press 1–{ev.choices.length}.</span></div>
      </div>
    </div>
  );
}

export function ResultModal() {
  const result = useUI((s) => s.result);
  const set = useUI((s) => s.set);
  if (!result) return null;
  const tone = result.tone ?? (result.ok ? 'good' : 'bad');
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) set({ result: null }); }}>
      <div className="modal">
        <div className="modal-head">
          <span className={`icon-chip ${tone === 'good' ? 'good' : tone === 'bad' ? 'bad' : ''}`}>{tone === 'good' ? <CheckCircle2 size={18} /> : tone === 'bad' ? <XCircle size={18} /> : <Info size={18} />}</span>
          <div className="grow"><h2>{result.title ?? (result.ok ? 'Done' : 'Not possible')}</h2></div>
        </div>
        <div className="modal-body"><p className="event-body"><Rich text={result.message} /></p></div>
        <div className="modal-foot"><button className="btn primary" autoFocus onClick={() => set({ result: null })}>OK</button></div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`} onClick={() => dismiss(t.id)}>
          {t.tone === 'good' ? <CheckCircle2 size={18} color="var(--good)" /> : t.tone === 'bad' ? <XCircle size={18} color="var(--bad)" /> : <Info size={18} color="var(--accent)" />}
          <div className="grow">{t.title && <div className="bold">{t.title}</div>}<div className="muted">{t.text}</div></div>
        </div>
      ))}
    </div>
  );
}

/** Surface automatic notifications (e.g. "Your tenant moved out") as toasts. */
export function useNotificationToasts() {
  const g = useUI((s) => s.game);
  const version = useUI((s) => s.version);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!g) return;
    const list = (g.flags.notifications ?? []) as { day: number; title: string; text: string }[];
    const keys = list.map((n) => `${n.day}|${n.title}|${n.text}`);
    if (!seen.current) { seen.current = new Set(keys); return; }
    const fresh = list.filter((n, i) => !seen.current!.has(keys[i])).slice(0, 3);
    for (const k of keys) seen.current.add(k);
    for (const n of fresh) if (n.text) useUI.getState().toast({ title: n.title, text: n.text, tone: 'neutral' });
  }, [g, version]);
  useEffect(() => { seen.current = null; }, [g]);
}
