import { useEffect, useState } from 'react';
import { Play, Plus, FolderOpen, Settings, Power, Sparkles } from 'lucide-react';
import { platform, isDesktop, type SaveMeta } from '../../platform';
import { useUI } from '../store';
import { loadGame } from '../saves';
import { Avatar } from '../components/Avatar';
import type { Appearance, Gender } from '../../engine';
import { SKIN_TONES, HAIR_COLORS, EYE_COLORS } from '../../engine/data/people';

const FACES: { a: Appearance; g: Gender; age: number }[] = [
  { a: { skinTone: 2, hairColor: HAIR_COLORS[4].hex, hairStyle: 'long', eyeColor: EYE_COLORS[4].hex, heightCm: 165, facialHair: 'none', glasses: false }, g: 'female', age: 24 },
  { a: { skinTone: 7, hairColor: HAIR_COLORS[0].hex, hairStyle: 'afro', eyeColor: EYE_COLORS[1].hex, heightCm: 180, facialHair: 'beard', glasses: false }, g: 'male', age: 35 },
  { a: { skinTone: 4, hairColor: HAIR_COLORS[1].hex, hairStyle: 'bun', eyeColor: EYE_COLORS[0].hex, heightCm: 160, facialHair: 'none', glasses: true }, g: 'female', age: 68 },
  { a: { skinTone: 1, hairColor: HAIR_COLORS[6].hex, hairStyle: 'short', eyeColor: EYE_COLORS[3].hex, heightCm: 120, facialHair: 'none', glasses: false }, g: 'male', age: 8 },
  { a: { skinTone: 5, hairColor: HAIR_COLORS[0].hex, hairStyle: 'side', eyeColor: EYE_COLORS[2].hex, heightCm: 176, facialHair: 'stubble', glasses: true }, g: 'male', age: 45 },
  { a: { skinTone: 8, hairColor: HAIR_COLORS[0].hex, hairStyle: 'braids', eyeColor: EYE_COLORS[1].hex, heightCm: 168, facialHair: 'none', glasses: false }, g: 'female', age: 16 },
  { a: { skinTone: 3, hairColor: HAIR_COLORS[2].hex, hairStyle: 'bald', eyeColor: EYE_COLORS[0].hex, heightCm: 60, facialHair: 'none', glasses: false }, g: 'female', age: 1 },
];
void SKIN_TONES;

export function TitleScreen() {
  const set = useUI((s) => s.set);
  const [latest, setLatest] = useState<SaveMeta | null>(null);
  useEffect(() => { platform.listSaves().then((l) => setLatest(l[0] ?? null)).catch(() => setLatest(null)); }, []);
  return (
    <div className="title-screen">
      <div className="title-left">
        <div className="row" style={{ gap: 12 }}>
          <div className="brand-mark" style={{ width: 46, height: 46, borderRadius: 14 }}><Sparkles size={24} /></div>
          <span className="chip accent">Version 1.0</span>
        </div>
        <div>
          <div className="title-logo">Life<br /><span>Simulator</span></div>
          <p className="muted" style={{ fontSize: 17, marginTop: 16, maxWidth: 460 }}>
            Live an entire life — from your first words to your last. Every choice has consequences: school, career, money, love, family, health and the legacy you leave behind.
          </p>
        </div>
        <div className="title-menu">
          {latest && (
            <button className="btn primary lg" onClick={() => loadGame(latest.slotId)}>
              <Play size={18} />
              <span className="grow" style={{ textAlign: 'left' }}>Continue<div className="tiny" style={{ opacity: 0.85, fontWeight: 500 }}>{latest.characterName}, {latest.age} · {latest.dateLabel}</div></span>
            </button>
          )}
          <button className={`btn lg ${latest ? '' : 'primary'}`} onClick={() => set({ screen: 'new' })}><Plus size={18} /> New Life</button>
          <button className="btn lg" onClick={() => set({ screen: 'load' })}><FolderOpen size={18} /> Load Game</button>
          <button className="btn lg" onClick={() => set({ modal: 'settings' })}><Settings size={18} /> Settings</button>
          {isDesktop && <button className="btn lg ghost" onClick={() => platform.quit()}><Power size={18} /> Quit</button>}
        </div>
        <div className="tiny faint">Tip: the simulation pauses automatically whenever life asks you to decide something.</div>
      </div>
      <div className="title-right">
        {[380, 540, 700].map((d, i) => (
          <div key={d} className="orbit" style={{ width: d, height: d, animationDuration: `${60 + i * 30}s` }}>
            {FACES.filter((_, j) => j % 3 === i).map((f, j, arr) => {
              const ang = (j / arr.length) * Math.PI * 2 + i;
              return (
                <div key={j} className="orbit-face" style={{ left: d / 2 + Math.cos(ang) * d / 2 - 36, top: d / 2 + Math.sin(ang) * d / 2 - 36, animationDuration: `${60 + i * 30}s` }}>
                  <div className="avatar-ring"><Avatar appearance={f.a} gender={f.g} age={f.age} happiness={75} size={66} seed={`t${i}${j}`} /></div>
                </div>
              );
            })}
          </div>
        ))}
        <div style={{ position: 'relative', textAlign: 'center' }}>
          <div className="avatar-ring" style={{ padding: 5 }}><Avatar appearance={FACES[4].a} gender="male" age={30} happiness={80} size={150} seed="hero" /></div>
        </div>
      </div>
    </div>
  );
}
