import { useState } from 'react';
import { Crown, Plus, Home, FolderOpen, Flower2 } from 'lucide-react';
import { Core, Legacy, Finance, formatDate, fmtMoney } from '../engineExtras';
import { useGame, useUI } from '../store';
import { Avatar, PersonAvatar } from '../components/Avatar';
import { saveGame } from '../saves';
import { ACHIEVEMENTS } from '../../engine/systems/achievements';

export function DeathScreen() {
  const g = useGame();
  const set = useUI((s) => s.set);
  const bump = useUI((s) => s.bump);
  const p = Core.player(g);
  const heirs = Legacy.heirs(g);
  const [chosen, setChosen] = useState<string | null>(heirs[0]?.id ?? null);
  const last = g.lineage[g.lineage.length - 1];
  const age = Core.ageOf(g, p);
  const achievements = Object.keys(g.achievements).length;

  function continueLine() {
    if (!chosen) return;
    Legacy.continueAs(g, chosen);
    bump();
    set({ speed: 0, page: 'life' });
    void saveGame('auto', { quiet: true });
    useUI.getState().toast({ title: 'A new chapter', text: `You are now ${Core.player(g).firstName}. The family story continues.`, tone: 'good' });
  }

  return (
    <div className="overlay" style={{ background: 'rgba(5,8,18,.85)' }}>
      <div className="modal wide">
        <div className="modal-head" style={{ alignItems: 'center' }}>
          <Avatar appearance={p.appearance} gender={p.gender} age={age} happiness={p.happiness} size={86} seed={p.id} dead />
          <div className="grow">
            <div className="tiny faint bold" style={{ letterSpacing: '.1em' }}><Flower2 size={12} /> IN MEMORIAM</div>
            <h1>{p.firstName} {p.lastName}</h1>
            <div className="muted">{formatDate(p.birthDay, 'short')} – {formatDate(p.deathDay ?? g.day, 'short')} · died of {p.causeOfDeath} at {age}</div>
          </div>
        </div>
        <div className="modal-body stack">
          <p className="event-body">{last?.summary}</p>
          <div className="grid g4">
            <div className="card tight"><div className="small muted">Net worth</div><div className="num bold" style={{ fontSize: 20 }}>{fmtMoney(g, Finance.netWorth(g), true)}</div></div>
            <div className="card tight"><div className="small muted">Children</div><div className="num bold" style={{ fontSize: 20 }}>{p.childrenIds.length}</div></div>
            <div className="card tight"><div className="small muted">Achievements</div><div className="num bold" style={{ fontSize: 20 }}>{achievements}/{ACHIEVEMENTS.length}</div></div>
            <div className="card tight"><div className="small muted">Generation</div><div className="num bold" style={{ fontSize: 20 }}>{g.meta.generation}</div></div>
          </div>
          {g.lineage.length > 1 && (
            <div className="card tight">
              <h4 style={{ marginBottom: 8 }}>Family line · dynasty score {Legacy.dynastyScore(g)}</h4>
              {g.lineage.map((l) => <div key={l.personId} className="small"><b>Gen {l.generation}: {l.name}</b> <span className="muted">({formatDate(l.birthDay, 'short').slice(-4)}–{formatDate(l.deathDay, 'short').slice(-4)}) · {l.career} · {fmtMoney(g, l.netWorth, true)}</span></div>)}
            </div>
          )}
          {heirs.length > 0 ? (
            <div>
              <h3 style={{ marginBottom: 10 }}><Crown size={16} /> Continue the family line as…</h3>
              <div className="grid g-auto-sm">
                {heirs.map((h) => (
                  <div key={h.id} className={`option-card row ${chosen === h.id ? 'on' : ''}`} onClick={() => setChosen(h.id)}>
                    <PersonAvatar person={h} age={Core.ageOf(g, h)} size={44} />
                    <div><div className="bold">{h.firstName} {h.lastName}</div><div className="small muted">Age {Core.ageOf(g, h)} · {h.job?.title ?? (Core.ageOf(g, h) < 18 ? 'Child' : 'No job')}</div></div>
                  </div>
                ))}
              </div>
              <div className="small faint" style={{ marginTop: 8 }}>The estate is divided according to your will ({g.will.split === 'equal' ? 'split equally among children' : g.will.split === 'heir' ? 'most to the chosen heir' : 'left to charity'}), after inheritance tax.</div>
            </div>
          ) : <div className="notice">No living descendants remain. This family’s story ends here.</div>}
        </div>
        <div className="modal-foot">
          <button className="btn ghost" onClick={() => set({ screen: 'title', game: null })}><Home size={16} /> Main menu</button>
          <button className="btn" onClick={() => set({ screen: 'load', game: null })}><FolderOpen size={16} /> Load a save</button>
          <button className="btn" onClick={() => set({ screen: 'new', game: null })}><Plus size={16} /> New life</button>
          {heirs.length > 0 && <button className="btn primary" disabled={!chosen} onClick={continueLine}><Crown size={16} /> Continue as heir</button>}
        </div>
      </div>
    </div>
  );
}
