import { useEffect, useState } from 'react';
import { ArrowLeft, FolderOpen, Trash2, History, RotateCcw, Save, Clock } from 'lucide-react';
import { platform, type BackupInfo, type SaveMeta } from '../../platform';
import { useUI } from '../store';
import { loadGame, saveGame } from '../saves';
import { Avatar } from '../components/Avatar';
import { Confirm, Empty, Modal } from '../components/ui';

function fmtPlay(ms: number) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h ? `${h}h ${m}m` : `${m}m`;
}
function fmtAgo(t: number) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}

export function SaveList({ onLoaded, allowSave }: { onLoaded?: () => void; allowSave?: boolean }) {
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [del, setDel] = useState<SaveMeta | null>(null);
  const [backups, setBackups] = useState<{ meta: SaveMeta; list: BackupInfo[] } | null>(null);
  const [name, setName] = useState('');
  const game = useUI((s) => s.game);
  const refresh = () => platform.listSaves().then(setSaves).catch(() => setSaves([]));
  useEffect(() => { refresh(); }, []);
  return (
    <div className="stack">
      {allowSave && game && (
        <div className="card tight row">
          <input className="input" placeholder="Name this save (optional)" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          <button className="btn primary" onClick={async () => { await saveGame('manual', { name: name.trim() || undefined, newSlot: true }); setName(''); refresh(); }}><Save size={15} /> Save as new</button>
          <button className="btn" onClick={async () => { await saveGame('quick'); refresh(); }}>Overwrite current</button>
        </div>
      )}
      {saves === null ? <div className="center" style={{ padding: 40 }}><div className="spinner" /></div> : saves.length === 0 ? <Empty icon={<FolderOpen size={28} />}>No saved games yet.</Empty> : (
        <div className="col" style={{ gap: 10 }}>
          {saves.map((s) => (
            <div key={s.slotId} className="card tight row" style={{ gap: 14 }}>
              {s.portrait ? <Avatar appearance={s.portrait.appearance} gender={s.portrait.gender} age={s.portrait.age} happiness={s.portrait.happiness} size={54} seed={s.lifeId} dead={s.portrait.alive === false} /> : <div className="icon-chip"><FolderOpen size={18} /></div>}
              <div className="grow">
                <div className="row"><span className="bold">{s.name}</span><span className={`chip ${s.kind === 'auto' ? 'info' : s.kind === 'quick' ? 'warn' : 'accent'}`}>{s.kind === 'auto' ? 'Autosave' : s.kind === 'quick' ? 'Quick save' : 'Manual'}</span><span className="chip">{s.mode}</span>{s.generation > 1 && <span className="chip good">Gen {s.generation}</span>}</div>
                <div className="small muted">{s.characterName}, age {s.age} · {s.dateLabel} · {s.location} · Net worth {s.netWorth}</div>
                <div className="tiny faint row"><Clock size={11} /> Played {fmtPlay(s.playTimeMs)} · saved {fmtAgo(s.savedAt)}{s.sizeBytes ? ` · ${(s.sizeBytes / 1024).toFixed(0)} KB` : ''}</div>
              </div>
              <button className="btn sm ghost" title="Backups" onClick={async () => setBackups({ meta: s, list: await platform.backups(s.slotId) })}><History size={15} /></button>
              <button className="btn sm ghost" title="Delete" onClick={() => setDel(s)}><Trash2 size={15} /></button>
              <button className="btn sm primary" onClick={async () => { if (await loadGame(s.slotId)) onLoaded?.(); }}>Load</button>
            </div>
          ))}
        </div>
      )}
      {del && <Confirm title="Delete save?" danger confirmLabel="Delete" text={`“${del.name}” and its backups will be permanently deleted.`} onCancel={() => setDel(null)} onConfirm={async () => { await platform.deleteSave(del.slotId); setDel(null); refresh(); }} />}
      {backups && (
        <Modal title={`Backups – ${backups.meta.name}`} icon={<History size={18} />} onClose={() => setBackups(null)}>
          <p className="small muted" style={{ marginBottom: 10 }}>Every time this slot is overwritten, the previous version is kept (last 5). Restoring replaces the current version (which is itself backed up first).</p>
          {backups.list.length === 0 ? <Empty>No backups yet.</Empty> : backups.list.map((b) => (
            <div key={b.file} className="list-item">
              <History size={15} className="faint" /><div className="grow">{new Date(b.savedAt).toLocaleString()}<div className="tiny faint">{(b.sizeBytes / 1024).toFixed(0)} KB</div></div>
              <button className="btn sm" onClick={async () => { await platform.restoreBackup(backups.meta.slotId, b.file); useUI.getState().toast({ text: 'Backup restored.', tone: 'good' }); setBackups(null); refresh(); }}><RotateCcw size={14} /> Restore</button>
            </div>
          ))}
        </Modal>
      )}
    </div>
  );
}

export function LoadScreen() {
  const set = useUI((s) => s.set);
  return (
    <div className="content" style={{ height: '100vh' }}>
      <div className="page" style={{ maxWidth: 900 }}>
        <div className="page-head">
          <div><h1>Load Game</h1><div className="sub">Saves are stored safely with automatic backups.</div></div>
          <button className="btn" onClick={() => set({ screen: 'title' })}><ArrowLeft size={16} /> Back</button>
        </div>
        <SaveList />
      </div>
    </div>
  );
}
