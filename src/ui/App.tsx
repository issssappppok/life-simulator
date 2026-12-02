import { useEffect, lazy, Suspense, type ReactElement } from 'react';
import { Keyboard, HelpCircle, LogOut, FolderOpen, Settings as SettingsIcon } from 'lucide-react';
import { platform, isMac } from '../platform';
import { useUI, DEFAULT_PREFS, type PageId, type Prefs } from './store';
import { Sidebar, TopBar } from './components/Shell';
import { EventModal, ResultModal, Toasts, useNotificationToasts } from './components/Overlays';
import { Modal } from './components/ui';
import { TitleScreen } from './screens/TitleScreen';
import { NewLife } from './screens/NewLife';
import { LoadScreen, SaveList } from './screens/LoadScreen';
import { DeathScreen } from './screens/DeathScreen';
import { advanceDays, blocked, goTo, setSpeed, togglePause, useGameLoop } from './controls';
import { saveGame } from './saves';
import { LifePage } from './pages/LifePage';
import { CharacterPage } from './pages/CharacterPage';
import { FamilyPage } from './pages/FamilyPage';
import { RelationshipsPage } from './pages/RelationshipsPage';
import { CareerPage } from './pages/CareerPage';
import { EducationPage } from './pages/EducationPage';
import { FinancesPage } from './pages/FinancesPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { SettingsPage, PrefsPanel } from './pages/SettingsPage';

const WorldPage = lazy(() => import('./pages/WorldPage'));

const PAGES: Record<PageId, () => ReactElement> = {
  life: LifePage, character: CharacterPage, family: FamilyPage, relationships: RelationshipsPage, career: CareerPage, education: EducationPage,
  finances: FinancesPage, properties: PropertiesPage, vehicles: VehiclesPage, world: () => <Suspense fallback={<div className="center" style={{ padding: 80 }}><div className="spinner" /></div>}><WorldPage /></Suspense>,
  activities: ActivitiesPage, settings: SettingsPage,
};

export const SHORTCUTS: [string, string][] = [
  ['Space', 'Pause / resume time'], ['1 – 4', 'Set game speed'], ['D', 'Advance one day'], ['W', 'Advance one week'], ['M', 'Advance one month'], ['Y', 'Advance one year'],
  [`${isMac ? '⌘' : 'Ctrl'}+S`, 'Save game'], [`${isMac ? '⌘' : 'Ctrl'}+O`, 'Load game'], ['G then L/C/F/R/J/E/$/P/V/W/A', 'Go to a page'], ['1 – 9 (in a decision)', 'Pick a choice'], ['Esc', 'Close dialog'], ['?', 'Show shortcuts'],
];

function applyTheme(p: Prefs) {
  const root = document.documentElement;
  const dark = p.theme === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : p.theme === 'dark';
  root.dataset.theme = dark ? 'dark' : 'light';
  root.classList.toggle('reduce-motion', p.reduceMotion);
  root.classList.toggle('is-mac', isMac);
  document.body.style.zoom = String(p.zoom || 1);
}

function GameScreen() {
  const page = useUI((s) => s.page);
  const collapsed = useUI((s) => s.prefs.sidebarCollapsed);
  const game = useUI((s) => s.game);
  useUI((s) => s.version);
  useNotificationToasts();
  const Page = PAGES[page];
  if (!game) return null;
  return (
    <div className={`app ${collapsed ? 'collapsed' : ''}`}>
      <Sidebar />
      <TopBar />
      <main className="content" id="content"><Page key={page} /></main>
      {game.dead ? <DeathScreen /> : <EventModal />}
    </div>
  );
}

const GO_KEYS: Record<string, PageId> = { l: 'life', c: 'character', f: 'family', r: 'relationships', j: 'career', e: 'education', $: 'finances', p: 'properties', v: 'vehicles', w: 'world', a: 'activities', s: 'settings' };

export function App() {
  const screen = useUI((s) => s.screen);
  const modal = useUI((s) => s.modal);
  const prefs = useUI((s) => s.prefs);
  const set = useUI((s) => s.set);
  useGameLoop();

  // Load persisted preferences.
  useEffect(() => {
    platform.getSettings().then((st) => { const p = { ...DEFAULT_PREFS, ...((st.prefs as Partial<Prefs>) ?? {}) }; set({ prefs: p }); }).catch(() => {});
  }, [set]);
  useEffect(() => {
    applyTheme(prefs);
    void platform.setSettings({ prefs });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const h = () => applyTheme(prefs);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, [prefs]);

  // Autosave when the window is closing — never lose progress.
  useEffect(() => platform.onBeforeClose(async () => {
    const s = useUI.getState();
    if (s.game && !s.game.dead && s.screen === 'game') await saveGame('auto', { quiet: true });
    platform.closeReady();
  }), []);

  // Native menu actions.
  useEffect(() => platform.onMenu((a) => handleCommand(a)), []);

  // Keyboard shortcuts.
  useEffect(() => {
    let goMode = false;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); handleCommand('save'); return; }
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); handleCommand('load'); return; }
      if (mod) return;
      const s = useUI.getState();
      if (e.key === '?') { set({ modal: 'shortcuts' }); return; }
      if (s.screen !== 'game' || !s.game) return;
      if (s.game.pendingEvents.length || s.eventResult || s.result || s.modal) return;
      if (goMode) { goMode = false; const pg = GO_KEYS[e.key.toLowerCase()]; if (pg) { goTo(pg); e.preventDefault(); } return; }
      switch (e.key) {
        case ' ': e.preventDefault(); togglePause(); break;
        case '1': case '2': case '3': case '4': setSpeed(Number(e.key)); break;
        case 'd': case 'D': advanceDays(1); break;
        case 'w': case 'W': advanceDays(7); break;
        case 'm': case 'M': advanceDays(30); break;
        case 'y': case 'Y': advanceDays(365); break;
        case 'g': case 'G': goMode = true; setTimeout(() => { goMode = false; }, 1500); break;
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [set]);

  return (
    <>
      {screen === 'title' && <TitleScreen />}
      {screen === 'new' && <NewLife />}
      {screen === 'load' && <LoadScreen />}
      {screen === 'game' && <GameScreen />}
      <ResultModal />
      <Toasts />
      {modal === 'shortcuts' && (
        <Modal title="Keyboard shortcuts" icon={<Keyboard size={18} />} onClose={() => set({ modal: null })}>
          <table className="table"><tbody>{SHORTCUTS.map(([k, d]) => <tr key={k}><td><span className="kbd">{k}</span></td><td className="muted">{d}</td></tr>)}</tbody></table>
        </Modal>
      )}
      {modal === 'help' && <HelpModal />}
      {modal === 'saves' && (
        <Modal title="Save & load" icon={<FolderOpen size={18} />} wide onClose={() => set({ modal: null })}>
          <SaveList allowSave={screen === 'game'} onLoaded={() => set({ modal: null })} />
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title="Settings" icon={<SettingsIcon size={18} />} onClose={() => set({ modal: null })}><PrefsPanel /></Modal>
      )}
      {modal === 'confirmMenu' && (
        <Modal title="Return to the main menu?" icon={<LogOut size={18} />} onClose={() => set({ modal: null })} footer={<>
          <button className="btn ghost" onClick={() => set({ modal: null })}>Cancel</button>
          <button className="btn" onClick={() => set({ modal: null, screen: 'title', game: null, speed: 0 })}>Leave without saving</button>
          <button className="btn primary" onClick={async () => { await saveGame('auto', { quiet: true }); set({ modal: null, screen: 'title', game: null, speed: 0 }); }}>Save & leave</button>
        </>}>
          <p className="muted">Your progress is autosaved regularly. Choose “Save & leave” to save right now.</p>
        </Modal>
      )}
    </>
  );
}

function HelpModal() {
  const set = useUI((s) => s.set);
  return (
    <Modal title="How to play" icon={<HelpCircle size={18} />} wide onClose={() => set({ modal: null })}>
      <div className="stack small">
        <p><b>Time.</b> Use the controls at the top to play at different speeds or jump ahead a day, week, month or year. Time stops automatically whenever life asks you for a decision.</p>
        <p><b>Lifestyle.</b> On the Character page you set your daily habits — sleep, diet, exercise, study, social life, work effort, vices, spending. They quietly shape your health, skills, grades, career and happiness every single day.</p>
        <p><b>Time budget.</b> Every week has 168 hours. Work, school, commuting, chores and children use them up. Activities and social interactions spend your free hours.</p>
        <p><b>Money.</b> Salaries are taxed according to your country. Rent, bills, groceries, insurance, loans and lifestyle spending are charged on the 1st of each month — see the monthly statement in Finances.</p>
        <p><b>People.</b> Everyone has their own personality, job, goals and memories of you. Relationships fade without contact. NPCs live their own lives whether you interact or not.</p>
        <p><b>Legacy.</b> When you die, you can continue as one of your children or grandchildren, inheriting according to your will.</p>
      </div>
    </Modal>
  );
}

export function handleCommand(a: string) {
  const s = useUI.getState();
  const inGame = s.screen === 'game' && !!s.game;
  if (a.startsWith('go:')) { if (inGame) goTo(a.slice(3) as PageId); return; }
  switch (a) {
    case 'new': s.set({ screen: 'new', game: null, speed: 0 }); break;
    case 'save': if (inGame && !s.game!.dead) void saveGame('manual'); break;
    case 'saveAs': if (inGame) s.set({ modal: 'saves' }); break;
    case 'load': s.set({ modal: 'saves' }); break;
    case 'mainMenu': if (inGame) s.set({ modal: 'confirmMenu' }); else s.set({ screen: 'title' }); break;
    case 'settings': inGame ? goTo('settings') : s.set({ modal: 'settings' }); break;
    case 'togglePause': if (inGame) togglePause(); break;
    case 'speed1': case 'speed2': case 'speed3': case 'speed4': if (inGame) setSpeed(Number(a.slice(-1))); break;
    case 'advanceDay': if (inGame && !blocked()) advanceDays(1); break;
    case 'advanceWeek': if (inGame && !blocked()) advanceDays(7); break;
    case 'advanceMonth': if (inGame && !blocked()) advanceDays(30); break;
    case 'advanceYear': if (inGame && !blocked()) advanceDays(365); break;
    case 'shortcuts': s.set({ modal: 'shortcuts' }); break;
    case 'help': s.set({ modal: 'help' }); break;
  }
}
