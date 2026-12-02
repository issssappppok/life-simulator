// Saving & loading games.
import { platform, type SaveMeta } from '../platform';
import { type GameState, Core, Finance, fmtMoney, formatDate, SAVE_VERSION } from '../engine';
import { getCity, getCountry } from '../engine/data/world';
import { useUI } from './store';

export function buildMeta(g: GameState, slotId: string, kind: SaveMeta['kind'], name?: string): SaveMeta {
  const p = Core.player(g);
  const city = getCity(p.cityId);
  return {
    slotId,
    name: name ?? (kind === 'auto' ? `Autosave – ${p.firstName} ${p.lastName}` : `${p.firstName} ${p.lastName}`),
    kind,
    lifeId: g.meta.id,
    characterName: `${p.firstName} ${p.lastName}`,
    age: Core.ageOf(g, p),
    dateLabel: formatDate(g.day, 'short'),
    location: `${city.name}, ${getCountry(city.countryId).name}`,
    mode: g.meta.mode,
    netWorth: fmtMoney(g, Finance.netWorth(g), true),
    generation: g.meta.generation,
    playTimeMs: g.meta.playTimeMs,
    savedAt: Date.now(),
    portrait: { appearance: p.appearance, gender: p.gender, age: Core.ageOf(g, p), happiness: p.happiness, alive: p.alive },
  };
}

export const autoSlot = (g: GameState) => `auto_${g.meta.id.replace(/[^a-zA-Z0-9_-]/g, '')}`.slice(0, 80);
export const newManualSlot = (g: GameState) => `m_${g.meta.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(-24)}_${Date.now().toString(36)}`;

let saving = false;
export async function saveGame(kind: SaveMeta['kind'], opts: { name?: string; newSlot?: boolean; quiet?: boolean } = {}): Promise<boolean> {
  const s = useUI.getState();
  const g = s.game;
  if (!g || saving) return false;
  saving = true;
  try {
    let slot: string;
    if (kind === 'auto') slot = autoSlot(g);
    else if (!opts.newSlot && s.slot && !s.slot.startsWith('auto_')) slot = s.slot;
    else slot = newManualSlot(g);
    const meta = buildMeta(g, slot, kind, opts.name);
    await platform.writeSave(slot, meta, JSON.stringify(g));
    if (kind !== 'auto') s.set({ slot });
    s.set({ dirty: false, lastAutosaveDay: g.day });
    if (!opts.quiet) s.toast({ text: kind === 'auto' ? 'Autosaved.' : `Game saved: ${meta.name}`, tone: 'good' });
    return true;
  } catch (err) {
    console.error(err);
    s.toast({ title: 'Save failed', text: String((err as Error).message ?? err), tone: 'bad' });
    return false;
  } finally {
    saving = false;
  }
}

export async function loadGame(slotId: string): Promise<boolean> {
  const s = useUI.getState();
  try {
    const json = await platform.readSave(slotId);
    const g = JSON.parse(json) as GameState;
    if (!g?.meta || !g.people || !g.people[g.playerId]) throw new Error('This save file is damaged.');
    if ((g.meta.saveVersion ?? 0) > SAVE_VERSION) throw new Error('This save was made by a newer version of the game.');
    migrate(g);
    s.set({ game: g, screen: 'game', page: 'life', slot: slotId.startsWith('auto_') ? null : slotId, speed: 0, lastSpeed: s.prefs.defaultSpeed || 1, dirty: false, lastAutosaveDay: g.day, eventResult: null, result: null });
    s.bump();
    s.set({ dirty: false });
    s.toast({ text: `Loaded ${Core.player(g).firstName}’s life.`, tone: 'good' });
    return true;
  } catch (err) {
    s.toast({ title: 'Could not load save', text: String((err as Error).message ?? err), tone: 'bad' });
    return false;
  }
}

/** Forward-compatible fixes for older saves. */
function migrate(g: GameState) {
  for (const p of Object.values(g.people)) {
    if (!p.education.courses) p.education.courses = [];
  }
  g.flags = g.flags ?? {};
  g.cooldowns = g.cooldowns ?? {};
}
