// Crash-safe save manager.
// • Each slot is a gzip-compressed JSON file plus a small metadata file for fast listing.
// • Writes are atomic: data goes to a temp file, is fsync'ed, then renamed over the old file.
// • Before overwriting, the previous version is rotated into backups/<slot>/ (last 5 kept).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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
  portrait?: unknown;
  sizeBytes?: number;
}

const SLOT_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const MAX_BACKUPS = 5;

export class SaveManager {
  constructor(private root: string) {
    fs.mkdirSync(this.dir('saves'), { recursive: true });
    fs.mkdirSync(this.dir('backups'), { recursive: true });
  }

  private dir(...p: string[]) { return path.join(this.root, ...p); }
  private dataPath(slot: string) { return this.dir('saves', `${slot}.lsav`); }
  private metaPath(slot: string) { return this.dir('saves', `${slot}.meta.json`); }
  private check(slot: string) { if (!SLOT_RE.test(slot)) throw new Error('Invalid save slot id'); }

  private atomicWrite(file: string, buf: Buffer | string) {
    const tmp = `${file}.${process.pid}.tmp`;
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeSync(fd, typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  }

  list(): SaveMeta[] {
    const out: SaveMeta[] = [];
    for (const f of fs.readdirSync(this.dir('saves'))) {
      if (!f.endsWith('.meta.json')) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(this.dir('saves', f), 'utf8')) as SaveMeta;
        if (fs.existsSync(this.dataPath(meta.slotId))) out.push(meta);
      } catch { /* skip corrupt metadata */ }
    }
    return out.sort((a, b) => b.savedAt - a.savedAt);
  }

  write(slot: string, meta: SaveMeta, json: string) {
    this.check(slot);
    const data = this.dataPath(slot);
    if (fs.existsSync(data)) this.rotateBackup(slot);
    const gz = zlib.gzipSync(Buffer.from(json, 'utf8'), { level: 6 });
    this.atomicWrite(data, gz);
    this.atomicWrite(this.metaPath(slot), JSON.stringify({ ...meta, slotId: slot, sizeBytes: gz.length }));
    return { ok: true, sizeBytes: gz.length };
  }

  read(slot: string): string {
    this.check(slot);
    try {
      return zlib.gunzipSync(fs.readFileSync(this.dataPath(slot))).toString('utf8');
    } catch (err) {
      // Corrupt main file: fall back to the newest backup.
      const b = this.backups(slot)[0];
      if (b) return zlib.gunzipSync(fs.readFileSync(this.dir('backups', slot, b.file))).toString('utf8');
      throw err;
    }
  }

  delete(slot: string) {
    this.check(slot);
    for (const f of [this.dataPath(slot), this.metaPath(slot)]) if (fs.existsSync(f)) fs.unlinkSync(f);
    const bdir = this.dir('backups', slot);
    if (fs.existsSync(bdir)) fs.rmSync(bdir, { recursive: true, force: true });
    return { ok: true };
  }

  backups(slot: string): { file: string; savedAt: number; sizeBytes: number }[] {
    this.check(slot);
    const bdir = this.dir('backups', slot);
    if (!fs.existsSync(bdir)) return [];
    return fs.readdirSync(bdir).filter((f) => f.endsWith('.lsav')).map((f) => {
      const st = fs.statSync(path.join(bdir, f));
      return { file: f, savedAt: Number(f.split('.')[0]) || st.mtimeMs, sizeBytes: st.size };
    }).sort((a, b) => b.savedAt - a.savedAt);
  }

  restoreBackup(slot: string, file: string) {
    this.check(slot);
    if (!/^[0-9]+\.lsav$/.test(file)) throw new Error('Invalid backup name');
    const src = this.dir('backups', slot, file);
    const buf = fs.readFileSync(src);
    zlib.gunzipSync(buf); // validate
    this.rotateBackup(slot);
    this.atomicWrite(this.dataPath(slot), buf);
    return { ok: true };
  }

  private rotateBackup(slot: string) {
    const bdir = this.dir('backups', slot);
    fs.mkdirSync(bdir, { recursive: true });
    try { fs.copyFileSync(this.dataPath(slot), path.join(bdir, `${Date.now()}.lsav`)); } catch { /* nothing to back up */ }
    const all = this.backups(slot);
    for (const old of all.slice(MAX_BACKUPS)) fs.unlinkSync(path.join(bdir, old.file));
  }
}

export class SettingsStore {
  private file: string;
  private cache: Record<string, unknown> = {};
  constructor(root: string) {
    this.file = path.join(root, 'settings.json');
    try { this.cache = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.cache = {}; }
  }
  get(): Record<string, unknown> { return { ...this.cache }; }
  set(patch: Record<string, unknown>) {
    this.cache = { ...this.cache, ...patch };
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.cache, null, 2));
    fs.renameSync(tmp, this.file);
    return this.get();
  }
}
