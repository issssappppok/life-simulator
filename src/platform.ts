// Platform abstraction. In the desktop app, saves go through the Electron main
// process (atomic gzip files with backups). In a plain browser (development /
// web preview) we fall back to compressed localStorage.

export interface SaveMeta {
  slotId: string;
  name: string;
  kind: 'manual' | 'auto' | 'quick';
  lifeId: string;
  characterName: string;
  age: number;
  dateLabel: string;
  location: string;
  mode: string;
  netWorth: string;
  generation: number;
  playTimeMs: number;
  savedAt: number;
  portrait?: any;
  sizeBytes?: number;
}
export interface BackupInfo { file: string; savedAt: number; sizeBytes: number; }

interface Bridge {
  isDesktop: boolean;
  saves: {
    list(): Promise<{ ok: boolean; value?: SaveMeta[]; error?: string }>;
    write(slot: string, meta: SaveMeta, json: string): Promise<{ ok: boolean; error?: string }>;
    read(slot: string): Promise<{ ok: boolean; value?: string; error?: string }>;
    delete(slot: string): Promise<{ ok: boolean; error?: string }>;
    backups(slot: string): Promise<{ ok: boolean; value?: BackupInfo[]; error?: string }>;
    restore(slot: string, file: string): Promise<{ ok: boolean; error?: string }>;
  };
  settings: { get(): Promise<Record<string, unknown>>; set(p: Record<string, unknown>): Promise<Record<string, unknown>> };
  info(): Promise<{ version: string; platform: string; dataPath: string }>;
  onMenu(cb: (a: string) => void): () => void;
  onBeforeClose(cb: () => void): () => void;
  closeReady(): void;
  quit(): void;
}

declare global { interface Window { lifesim?: Bridge; } }

const bridge = typeof window !== 'undefined' ? window.lifesim : undefined;
export const isDesktop = !!bridge?.isDesktop;
export const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent);

// ── Browser fallback helpers ────────────────────────────────────────────────
const LS_PREFIX = 'lifesim:';
async function gzipB64(text: string): Promise<string> {
  if (typeof CompressionStream === 'undefined') return `raw:${text}`;
  const cs = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const buf = new Uint8Array(await new Response(cs).arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return `gz:${btoa(bin)}`;
}
async function gunzipB64(data: string): Promise<string> {
  if (data.startsWith('raw:')) return data.slice(4);
  const bin = atob(data.slice(3));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(ds).text();
}
function lsGet(key: string) { try { return localStorage.getItem(LS_PREFIX + key); } catch { return null; } }
function lsSet(key: string, v: string) { localStorage.setItem(LS_PREFIX + key, v); }
function lsDel(key: string) { try { localStorage.removeItem(LS_PREFIX + key); } catch { /* ignore */ } }

function unwrap<T>(r: { ok: boolean; value?: T; error?: string }): T {
  if (!r.ok) throw new Error(r.error ?? 'Unknown error');
  return r.value as T;
}

export const platform = {
  async listSaves(): Promise<SaveMeta[]> {
    if (bridge) return unwrap(await bridge.saves.list());
    const idx = JSON.parse(lsGet('index') ?? '[]') as SaveMeta[];
    return idx.sort((a, b) => b.savedAt - a.savedAt);
  },
  async writeSave(slot: string, meta: SaveMeta, json: string): Promise<void> {
    if (bridge) { unwrap(await bridge.saves.write(slot, meta, json)); return; }
    const data = await gzipB64(json);
    const prev = lsGet(`save:${slot}`);
    try {
      if (prev) lsSet(`backup:${slot}`, JSON.stringify([{ file: `${Date.now()}.lsav`, data: prev }]));
      lsSet(`save:${slot}`, data);
    } catch {
      lsDel(`backup:${slot}`);
      lsSet(`save:${slot}`, data);
    }
    const idx = (JSON.parse(lsGet('index') ?? '[]') as SaveMeta[]).filter((m) => m.slotId !== slot);
    idx.push({ ...meta, slotId: slot, sizeBytes: data.length });
    lsSet('index', JSON.stringify(idx));
  },
  async readSave(slot: string): Promise<string> {
    if (bridge) return unwrap(await bridge.saves.read(slot));
    const data = lsGet(`save:${slot}`);
    if (!data) throw new Error('Save not found');
    return gunzipB64(data);
  },
  async deleteSave(slot: string): Promise<void> {
    if (bridge) { unwrap(await bridge.saves.delete(slot)); return; }
    lsDel(`save:${slot}`); lsDel(`backup:${slot}`);
    const idx = (JSON.parse(lsGet('index') ?? '[]') as SaveMeta[]).filter((m) => m.slotId !== slot);
    lsSet('index', JSON.stringify(idx));
  },
  async backups(slot: string): Promise<BackupInfo[]> {
    if (bridge) return unwrap(await bridge.saves.backups(slot));
    const b = JSON.parse(lsGet(`backup:${slot}`) ?? '[]') as { file: string; data: string }[];
    return b.map((x) => ({ file: x.file, savedAt: Number(x.file.split('.')[0]), sizeBytes: x.data.length }));
  },
  async restoreBackup(slot: string, file: string): Promise<void> {
    if (bridge) { unwrap(await bridge.saves.restore(slot, file)); return; }
    const b = JSON.parse(lsGet(`backup:${slot}`) ?? '[]') as { file: string; data: string }[];
    const hit = b.find((x) => x.file === file);
    if (hit) lsSet(`save:${slot}`, hit.data);
  },
  async getSettings(): Promise<Record<string, unknown>> {
    if (bridge) return bridge.settings.get();
    return JSON.parse(lsGet('settings') ?? '{}');
  },
  async setSettings(patch: Record<string, unknown>) {
    if (bridge) { await bridge.settings.set(patch); return; }
    const cur = JSON.parse(lsGet('settings') ?? '{}');
    lsSet('settings', JSON.stringify({ ...cur, ...patch }));
  },
  async info() {
    if (bridge) return bridge.info();
    return { version: '1.0.0', platform: 'web', dataPath: 'Browser storage' };
  },
  onMenu(cb: (a: string) => void) { return bridge ? bridge.onMenu(cb) : () => {}; },
  onBeforeClose(cb: () => void) {
    if (bridge) return bridge.onBeforeClose(cb);
    const h = () => cb();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  },
  closeReady() { bridge?.closeReady(); },
  quit() { if (bridge) bridge.quit(); },
};
