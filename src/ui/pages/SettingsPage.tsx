import { useEffect, useState } from 'react';
import { Settings, Save, FolderOpen, Keyboard, Info, Gamepad2, Wand2 } from 'lucide-react';
import { Core, fmtMoney } from '../engineExtras';
import { useUI, useGame, act } from '../store';
import { Card, Chip, PageHead, Segmented, Slider, MoneyInput } from '../components/ui';
import { platform } from '../../platform';
import { saveGame } from '../saves';
import { SHORTCUTS } from '../App';

export function PrefsPanel() {
  const prefs = useUI((s) => s.prefs);
  const set = useUI((s) => s.set);
  const up = (patch: Partial<typeof prefs>) => set({ prefs: { ...prefs, ...patch } });
  return (
    <div className="stack">
      <div className="row between wrap"><b className="small">Theme</b><Segmented value={prefs.theme} onChange={(v) => up({ theme: v })} items={[{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }, { id: 'system', label: 'System' }]} /></div>
      <div className="row between wrap"><b className="small">Interface size</b><Segmented value={prefs.zoom} onChange={(v) => up({ zoom: v })} items={[{ id: 0.9, label: 'Compact' }, { id: 1, label: 'Default' }, { id: 1.1, label: 'Large' }]} /></div>
      <div className="row between wrap"><b className="small">Default speed when resuming</b><Segmented value={prefs.defaultSpeed} onChange={(v) => up({ defaultSpeed: v })} items={[{ id: 1, label: '1×' }, { id: 2, label: '2×' }, { id: 3, label: '3×' }, { id: 4, label: '4×' }]} /></div>
      <div className="row between wrap"><b className="small">Autosave</b><div className="row"><Chip on={prefs.autosave} onClick={() => up({ autosave: !prefs.autosave })}>{prefs.autosave ? 'On' : 'Off'}</Chip><Segmented value={prefs.autosaveMonths} onChange={(v) => up({ autosaveMonths: v })} items={[{ id: 1, label: 'Monthly' }, { id: 3, label: 'Quarterly' }, { id: 12, label: 'Yearly' }]} /></div></div>
      <div className="row between wrap"><b className="small">Confirm before advancing a year</b><Chip on={prefs.confirmYear} onClick={() => up({ confirmYear: !prefs.confirmYear })}>{prefs.confirmYear ? 'Yes' : 'No'}</Chip></div>
      <div className="row between wrap"><b className="small">Reduce motion</b><Chip on={prefs.reduceMotion} onClick={() => up({ reduceMotion: !prefs.reduceMotion })}>{prefs.reduceMotion ? 'On' : 'Off'}</Chip></div>
      <div className="tiny faint">The game is always saved automatically when you close the window.</div>
    </div>
  );
}

export function SettingsPage() {
  const g = useGame();
  const set = useUI((s) => s.set);
  const [info, setInfo] = useState<{ version: string; platform: string; dataPath: string } | null>(null);
  const [cheat, setCheat] = useState(0);
  useEffect(() => { platform.info().then(setInfo).catch(() => {}); }, []);
  return (
    <div className="page">
      <PageHead title="Settings" sub="Preferences, saves and game options." />
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="stack">
          <Card title="Preferences" icon={<Settings size={16} />}><PrefsPanel /></Card>
          <Card title="Game rules" icon={<Gamepad2 size={16} />} iconTone="info">
            <div className="kv small"><dt>Mode</dt><dd>{g.meta.mode}</dd><dt>Difficulty multiplier</dt><dd>×{g.settings.difficulty.toFixed(2)}</dd><dt>Generation</dt><dd>{g.meta.generation}</dd><dt>Started</dt><dd>{new Date(g.meta.createdAt).toLocaleDateString()}</dd><dt>Time played</dt><dd>{Math.round(g.meta.playTimeMs / 60000)} min</dd></div>
            <div style={{ marginTop: 12 }}><div className="row between small"><b>Random event frequency</b><span>×{g.settings.eventFrequency.toFixed(1)}</span></div><Slider value={g.settings.eventFrequency} min={0.3} max={2} step={0.1} onChange={(v) => act(() => { g.settings.eventFrequency = v; }, { silent: true })} /><div className="tiny faint">How often surprises, opportunities and setbacks happen.</div></div>
          </Card>
          {g.meta.mode === 'sandbox' && (
            <Card title="Sandbox tools" icon={<Wand2 size={16} />} iconTone="warn">
              <div className="row"><div className="grow"><MoneyInput g={g} value={cheat} onChange={setCheat} placeholder="Amount" /></div><button className="btn" onClick={() => act(() => { Core.earn(g, Math.round(cheat), 'Sandbox funds', 'income'); return { ok: true, message: `Added ${fmtMoney(g, cheat)}.`, tone: 'good' }; })}>Add money</button></div>
              <div className="row wrap" style={{ marginTop: 10 }}>
                <button className="btn sm" onClick={() => act(() => { const p = Core.player(g); p.health.health = 100; p.health.stress = 10; p.health.conditions = []; return { ok: true, message: 'Fully healed.', tone: 'good' }; })}>Heal fully</button>
                <button className="btn sm" onClick={() => act(() => { g.flags.driversLicense = true; return { ok: true, message: 'Licence granted.', tone: 'good' }; })}>Grant licence</button>
              </div>
            </Card>
          )}
        </div>
        <div className="stack">
          <Card title="Saves" icon={<Save size={16} />} iconTone="good">
            <div className="row wrap">
              <button className="btn primary" onClick={() => void saveGame('manual')}><Save size={15} /> Save now</button>
              <button className="btn" onClick={() => set({ modal: 'saves' })}><FolderOpen size={15} /> Save as / Load…</button>
            </div>
            <div className="small faint" style={{ marginTop: 10 }}>Saves are compressed, written atomically and the previous 5 versions of each slot are kept as backups. {info ? <>Location: <code>{info.dataPath}</code></> : null}</div>
          </Card>
          <Card title="Keyboard shortcuts" icon={<Keyboard size={16} />}>
            <table className="table"><tbody>{SHORTCUTS.map(([k, d]) => <tr key={k}><td><span className="kbd">{k}</span></td><td className="muted small">{d}</td></tr>)}</tbody></table>
          </Card>
          <Card title="About" icon={<Info size={16} />}>
            <div className="kv small"><dt>Version</dt><dd>{info?.version ?? '1.0.0'}</dd><dt>Platform</dt><dd>{info?.platform ?? '—'}</dd></div>
            <div className="small muted" style={{ marginTop: 8 }}>Life Simulator — an open-ended simulation of an entire human life. All data stays on this computer.</div>
            <button className="btn sm" style={{ marginTop: 10 }} onClick={() => set({ modal: 'help' })}>How to play</button>
          </Card>
        </div>
      </div>
    </div>
  );
}
