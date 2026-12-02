// UI state. The simulation state (GameState) is mutated in place by the engine
// for performance; `version` is bumped after every mutation to re-render.
import { create } from 'zustand';
import type { ActionResult, GameState, Resolution } from '../engine';

export type Screen = 'title' | 'new' | 'load' | 'game';
export type PageId = 'life' | 'character' | 'family' | 'relationships' | 'career' | 'education' | 'finances' | 'properties' | 'vehicles' | 'world' | 'activities' | 'settings';

export interface Toast { id: number; title?: string; text: string; tone: 'good' | 'bad' | 'neutral'; }
export interface Prefs {
  theme: 'dark' | 'light' | 'system';
  reduceMotion: boolean;
  confirmYear: boolean;
  autosave: boolean;
  autosaveMonths: number;
  sidebarCollapsed: boolean;
  defaultSpeed: number;
  zoom: number;
}
export const DEFAULT_PREFS: Prefs = { theme: 'dark', reduceMotion: false, confirmYear: false, autosave: true, autosaveMonths: 1, sidebarCollapsed: false, defaultSpeed: 1, zoom: 1 };

interface UIState {
  game: GameState | null;
  version: number;
  screen: Screen;
  page: PageId;
  speed: number;              // 0 paused, 1-4
  lastSpeed: number;
  slot: string | null;
  toasts: Toast[];
  result: (ActionResult & { deltas?: Resolution['deltas'] }) | null;
  eventResult: Resolution | null;
  prefs: Prefs;
  focusNpc: string | null;
  modal: string | null;       // 'save' | 'load' | 'shortcuts' | 'help' | 'confirmMenu'
  dirty: boolean;
  lastAutosaveDay: number;
  clockTick: number;
  set: (patch: Partial<UIState>) => void;
  bump: () => void;
  toast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
}

let toastId = 1;
export const useUI = create<UIState>((set, get) => ({
  game: null,
  version: 0,
  screen: 'title',
  page: 'life',
  speed: 0,
  lastSpeed: 1,
  slot: null,
  toasts: [],
  result: null,
  eventResult: null,
  prefs: DEFAULT_PREFS,
  focusNpc: null,
  modal: null,
  dirty: false,
  lastAutosaveDay: 0,
  clockTick: 0,
  set: (patch) => set(patch),
  bump: () => set({ version: get().version + 1, dirty: true }),
  toast: (t) => {
    const id = toastId++;
    set({ toasts: [...get().toasts.slice(-3), { ...t, id }] });
    setTimeout(() => get().dismissToast(id), t.tone === 'bad' ? 5200 : 4200);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

/** Read the current game (non-null inside the game screen). */
export function useGame(): GameState {
  const g = useUI((s) => s.game);
  useUI((s) => s.version); // subscribe to changes
  return g as GameState;
}

/** Run an engine action, re-render and report the result to the player. */
export function act(fn: () => ActionResult | void, opts: { modal?: boolean; silent?: boolean } = {}): ActionResult | void {
  const s = useUI.getState();
  let r: ActionResult | void;
  try {
    r = fn();
  } catch (err) {
    console.error(err);
    s.toast({ text: `Something went wrong: ${(err as Error).message}`, tone: 'bad' });
    return;
  }
  s.bump();
  if (!r || opts.silent) return r;
  if (opts.modal || (r.title && r.ok && r.message.length > 90)) s.set({ result: r });
  else s.toast({ title: r.title, text: r.message, tone: r.tone ?? (r.ok ? 'good' : 'bad') });
  return r;
}
