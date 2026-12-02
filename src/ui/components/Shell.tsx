// App chrome: sidebar navigation and top bar with clock & time controls.
import {
  Heart, User, Users, Briefcase, GraduationCap, Wallet, House, Car, Globe, Sparkles, Settings, Pause, Play, Save, LogOut, PanelLeftClose, PanelLeftOpen, ChevronsRight, Smile, HeartPulse, Activity,
} from 'lucide-react';
import { Core, formatDate, fmtMoney, LIFE_STAGE_LABEL_SAFE } from '../engineExtras';
import { useGame, useUI, type PageId } from '../store';
import { Avatar } from './Avatar';
import { SPEED_LABELS, advanceDays, blocked, goTo, setSpeed, togglePause } from '../controls';
import { saveGame } from '../saves';
import { isMac } from '../../platform';

const NAV: { id: PageId; label: string; icon: any; section?: string }[] = [
  { id: 'life', label: 'My Life', icon: Sparkles, section: 'Life' },
  { id: 'character', label: 'Character', icon: User },
  { id: 'family', label: 'Family', icon: Users },
  { id: 'relationships', label: 'Relationships', icon: Heart },
  { id: 'career', label: 'Career', icon: Briefcase, section: 'Progress' },
  { id: 'education', label: 'Education', icon: GraduationCap },
  { id: 'finances', label: 'Finances', icon: Wallet, section: 'Assets' },
  { id: 'properties', label: 'Properties', icon: House },
  { id: 'vehicles', label: 'Vehicles', icon: Car },
  { id: 'world', label: 'World Map', icon: Globe, section: 'World' },
  { id: 'activities', label: 'Activities', icon: Activity },
];

export function Sidebar() {
  const g = useGame();
  const page = useUI((s) => s.page);
  const collapsed = useUI((s) => s.prefs.sidebarCollapsed);
  const set = useUI((s) => s.set);
  const prefs = useUI((s) => s.prefs);
  const p = Core.player(g);
  const age = Core.ageOf(g, p);
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Sparkles size={17} /></div>
        <span className="brand-name">Life Simulator</span>
      </div>
      <div className="side-profile" onClick={() => goTo('character')} title="Character">
        <Avatar appearance={p.appearance} gender={p.gender} age={age} happiness={p.happiness} size={40} seed={p.id} dead={!p.alive} />
        <div className="grow">
          <div className="bold ellipsis">{p.firstName} {p.lastName}</div>
          <div className="tiny muted">Age {age} · {LIFE_STAGE_LABEL_SAFE(age)}</div>
        </div>
      </div>
      {NAV.map((n) => (
        <div key={n.id}>
          {n.section && <div className="nav-section">{n.section}</div>}
          <div className={`nav-item ${page === n.id ? 'active' : ''}`} onClick={() => goTo(n.id)} title={n.label}>
            <n.icon size={18} /><span className="nav-label">{n.label}</span>
            {n.id === 'relationships' && g.pendingEvents.some((e) => e.category === 'love') && <span className="badge-dot" />}
          </div>
        </div>
      ))}
      <div style={{ flex: 1 }} />
      <div className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => goTo('settings')} title="Settings"><Settings size={18} /><span className="nav-label">Settings</span></div>
      <div className="nav-item" onClick={() => void saveGame('manual')} title="Save (Ctrl/Cmd+S)"><Save size={18} /><span className="nav-label">Save game</span></div>
      <div className="nav-item" onClick={() => set({ modal: 'confirmMenu' })} title="Main menu"><LogOut size={18} /><span className="nav-label">Main menu</span></div>
      <div className="nav-item" onClick={() => set({ prefs: { ...prefs, sidebarCollapsed: !collapsed } })} title={collapsed ? 'Expand' : 'Collapse'}>
        {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span className="nav-label">Collapse</span>
      </div>
    </aside>
  );
}

function ClockFace({ hour }: { hour: number }) {
  const h = (hour % 12) / 12 * 360;
  const m = (hour % 1) * 360;
  return (
    <div className="clock-face">
      <span className="hand h" style={{ transform: `rotate(${h}deg)` }} />
      <span className="hand m" style={{ transform: `rotate(${m}deg)` }} />
    </div>
  );
}

export function TopBar() {
  const g = useGame();
  useUI((s) => s.clockTick);
  const speed = useUI((s) => s.speed);
  const confirmYear = useUI((s) => s.prefs.confirmYear);
  const p = Core.player(g);
  const isBlocked = blocked();
  const hh = Math.floor(g.hour);
  const mm = Math.floor((g.hour % 1) * 60);
  const money = g.finances.checking + g.finances.savings;
  return (
    <header className="topbar" style={isMac ? { paddingLeft: 20 } : undefined}>
      <div className="clock">
        <ClockFace hour={g.hour} />
        <div>
          <div className="clock-date">{formatDate(g.day)}</div>
          <div className="clock-time">{String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')} · {SPEED_LABELS[speed]}{g.travel.currentTrip ? ' · ✈️ On holiday' : ''}</div>
        </div>
      </div>
      <div className="seg" role="group" aria-label="Speed">
        <button className={speed === 0 ? 'on' : ''} onClick={togglePause} title="Pause / resume (Space)">{speed === 0 ? <Play size={14} /> : <Pause size={14} />}</button>
        {[1, 2, 3, 4].map((n) => (
          <button key={n} className={speed === n ? 'on' : ''} onClick={() => setSpeed(n)} title={`${SPEED_LABELS[n]} (${n})`} disabled={isBlocked}>
            {Array.from({ length: n }).map((_, i) => <ChevronsRight key={i} size={12} style={{ marginLeft: i ? -8 : 0 }} />)}
          </button>
        ))}
      </div>
      <div className="seg" role="group" aria-label="Advance time">
        <button onClick={() => advanceDays(1)} disabled={isBlocked} title="Advance one day (D)">+1 Day</button>
        <button onClick={() => advanceDays(7)} disabled={isBlocked} title="Advance one week (W)">Week</button>
        <button onClick={() => advanceDays(30)} disabled={isBlocked} title="Advance one month (M)">Month</button>
        <button onClick={() => { if (!confirmYear || window.confirm('Advance a full year? Time will stop for any decisions.')) advanceDays(365); }} disabled={isBlocked} title="Advance one year (Y)">Year</button>
      </div>
      <div className="spacer" />
      <div className="pill tooltip" data-tip="Health"><HeartPulse size={14} color="var(--bad)" />{Math.round(p.health.health)}</div>
      <div className="pill tooltip" data-tip="Happiness"><Smile size={14} color="var(--warn)" />{Math.round(p.happiness)}</div>
      <div className="pill money tooltip" data-tip="Cash (checking + savings)" onClick={() => goTo('finances')} style={{ cursor: 'pointer' }}>
        <Wallet size={14} color="var(--good)" /><span className={money < 0 ? 'bad' : ''}>{fmtMoney(g, money)}</span>
      </div>
    </header>
  );
}

export function NavIcon({ page, size = 18 }: { page: PageId; size?: number }) {
  const n = NAV.find((x) => x.id === page);
  const I = n?.icon ?? Settings;
  return <I size={size} />;
}

export { House, Car };
