// Time controls, game loop and global commands (shared by keyboard, menus and buttons).
import { useEffect } from 'react';
import { advance, tickDay } from '../engine';
import { useUI, type PageId } from './store';
import { saveGame } from './saves';

/** Game hours per real second for each speed. */
export const SPEEDS = [0, 6, 24, 96, 360];
export const SPEED_LABELS = ['Paused', 'Normal', 'Fast', 'Faster', 'Fastest'];

export function setSpeed(n: number) {
  const s = useUI.getState();
  if (n === 0) s.set({ speed: 0, lastSpeed: s.speed || s.lastSpeed });
  else s.set({ speed: n, lastSpeed: n });
}
export function togglePause() {
  const s = useUI.getState();
  if (s.speed === 0) setSpeed(s.lastSpeed || 1);
  else setSpeed(0);
}

export function blocked(): boolean {
  const s = useUI.getState();
  const g = s.game;
  return !g || g.dead || g.pendingEvents.length > 0 || !!s.eventResult;
}

export function advanceDays(days: number) {
  const s = useUI.getState();
  const g = s.game;
  if (!g || blocked()) return;
  const n = advance(g, days);
  s.bump();
  maybeAutosave();
  if (n < days && g.pendingEvents.length) s.set({ speed: 0, lastSpeed: s.speed || s.lastSpeed });
}

export function maybeAutosave() {
  const s = useUI.getState();
  const g = s.game;
  if (!g || !s.prefs.autosave || g.dead) return;
  if (g.day - s.lastAutosaveDay >= 30 * Math.max(1, s.prefs.autosaveMonths)) {
    s.set({ lastAutosaveDay: g.day });
    void saveGame('auto', { quiet: true });
  }
}

export function goTo(page: PageId) {
  useUI.getState().set({ page, focusNpc: null });
}

/** The real-time clock: advances game hours and days according to the speed. */
export function useGameLoop() {
  useEffect(() => {
    let last = performance.now();
    let sinceBump = 0;
    const id = window.setInterval(() => {
      const s = useUI.getState();
      const g = s.game;
      const now = performance.now();
      const dt = Math.min(250, now - last);
      last = now;
      if (!g || s.screen !== 'game') return;
      g.meta.playTimeMs += dt;
      if (s.speed === 0 || blocked() || s.modal) return;
      g.hour += (SPEEDS[s.speed] * dt) / 1000;
      let ticked = 0;
      while (g.hour >= 24 && ticked < 40) {
        g.hour -= 24;
        tickDay(g);
        ticked += 1;
        if (g.pendingEvents.length || g.dead) { g.hour = 8; break; }
      }
      sinceBump += dt;
      if (ticked) {
        s.bump();
        sinceBump = 0;
        maybeAutosave();
      } else if (sinceBump > 120) {
        sinceBump = 0;
        s.set({ clockTick: s.clockTick + 1 });
      }
    }, 50);
    return () => window.clearInterval(id);
  }, []);
}
