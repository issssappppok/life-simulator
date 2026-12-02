// Procedural SVG portrait. It reflects skin tone, hair style/colour, eyes,
// facial hair, glasses, age (baby → elderly, greying hair, wrinkles) and mood.
import { memo } from 'react';
import type { Appearance, Gender } from '../../engine';
import { SKIN_TONES } from '../../engine/data/people';

export interface AvatarProps {
  appearance: Appearance;
  gender: Gender;
  age: number;
  happiness?: number;
  size?: number;
  dead?: boolean;
  bg?: string;
  seed?: string;
}

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `#${((r << 16) | (g << 8) | bl).toString(16).padStart(6, '0')}`;
}
const shade = (c: string, t: number) => mix(c, t < 0 ? '#000000' : '#ffffff', Math.abs(t));

const SHIRTS = ['#5b7cfa', '#e0607e', '#3fb68b', '#f2a33a', '#8e6cf0', '#3aa6c9', '#d9534f', '#6b7a99', '#c56cd6', '#2f9e74'];
const BGS = ['#2b3a67', '#3b2f5c', '#24494a', '#4a3a2a', '#3a2440', '#253e5c', '#3f4a2a', '#4a2b35'];

function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

export const Avatar = memo(function Avatar({ appearance: a, gender, age, happiness = 60, size = 64, dead, bg, seed = '' }: AvatarProps) {
  const h = hash(seed + a.hairColor + a.skinTone + gender);
  const skin = SKIN_TONES[Math.max(0, Math.min(SKIN_TONES.length - 1, a.skinTone))];
  const skinShadow = shade(skin, -0.14);
  const grey = age < 40 ? 0 : Math.min(1, (age - 40) / 38);
  const hair = mix(a.hairColor, age > 82 ? '#f2f2f2' : '#b9b9b9', grey * (a.hairColor === '#9C9C9C' ? 0 : 0.92));
  const hairDark = shade(hair, -0.18);
  const shirt = SHIRTS[h % SHIRTS.length];
  const background = bg ?? BGS[h % BGS.length];
  const baby = age < 3;
  const child = age < 12;
  const elderly = age >= 62;
  // Proportions.
  const headRx = baby ? 21 : child ? 19.5 : 18;
  const headRy = baby ? 21 : child ? 21 : 22.5;
  const cy = baby ? 50 : child ? 46 : 44;
  const eyeY = cy + (baby ? 3 : 1);
  const eyeDx = baby ? 8 : 7.2;
  const eyeR = baby ? 3.4 : child ? 3 : 2.6;
  const mood = happiness >= 65 ? 1 : happiness >= 40 ? 0 : -1;
  const mouthY = cy + (baby ? 12 : 12.5);
  const balding = gender === 'male' && age > 50 && (h % 3 === 0);
  let style = a.hairStyle;
  if (baby) style = age < 1 ? 'bald' : 'short';
  if (balding && style !== 'bald') style = 'buzz';
  const top = cy - headRy;

  const hairBack = () => {
    switch (style) {
      case 'long': return <path d={`M${50 - headRx - 3},${cy - 6} Q${50 - headRx - 6},${cy + 30} ${50 - headRx + 2},${cy + 34} L${50 + headRx - 2},${cy + 34} Q${50 + headRx + 6},${cy + 30} ${50 + headRx + 3},${cy - 6} Z`} fill={hairDark} />;
      case 'wavy': return <path d={`M${50 - headRx - 4},${cy - 6} q-4,10 0,18 q-4,8 2,14 L${50 + headRx + 2},${cy + 26} q6,-6 2,-14 q4,-8 0,-18 Z`} fill={hairDark} />;
      case 'braids': return <g fill={hairDark}><rect x={50 - headRx - 4} y={cy - 4} width={7} height={40} rx={3.5} /><rect x={50 + headRx - 3} y={cy - 4} width={7} height={40} rx={3.5} /></g>;
      case 'bob': return <path d={`M${50 - headRx - 3},${cy - 6} L${50 - headRx - 3},${cy + 14} Q50,${cy + 22} ${50 + headRx + 3},${cy + 14} L${50 + headRx + 3},${cy - 6} Z`} fill={hairDark} />;
      case 'afro': return <circle cx={50} cy={cy - 6} r={headRx + 9} fill={hair} />;
      case 'ponytail': return <ellipse cx={50 + headRx + 2} cy={cy + 4} rx={5} ry={13} fill={hairDark} transform={`rotate(-14 ${50 + headRx} ${cy})`} />;
      default: return null;
    }
  };
  const hairFront = () => {
    switch (style) {
      case 'bald': return baby ? <path d={`M${50 - 5},${top + 3} q5,-3 10,0`} stroke={hairDark} strokeWidth={1.2} fill="none" opacity={0.5} /> : null;
      case 'buzz': return <path d={`M${50 - headRx},${cy - 4} Q${50 - headRx},${top - 1} 50,${top - 1} Q${50 + headRx},${top - 1} ${50 + headRx},${cy - 4} Q50,${cy - 14} ${50 - headRx},${cy - 4} Z`} fill={hair} opacity={balding ? 0.45 : 0.75} />;
      case 'short': return <path d={`M${50 - headRx - 1},${cy - 2} Q${50 - headRx - 2},${top - 3} 50,${top - 3} Q${50 + headRx + 2},${top - 3} ${50 + headRx + 1},${cy - 2} Q${50 + headRx - 3},${cy - 12} ${50 + 6},${cy - 13} Q50,${cy - 10} ${50 - 8},${cy - 13} Q${50 - headRx + 2},${cy - 12} ${50 - headRx - 1},${cy - 2} Z`} fill={hair} />;
      case 'side': return <path d={`M${50 - headRx - 1},${cy} Q${50 - headRx - 3},${top - 4} 50,${top - 4} Q${50 + headRx + 3},${top - 3} ${50 + headRx + 1},${cy - 2} Q${50 + headRx - 2},${cy - 14} ${50 - 4},${cy - 14} Q${50 - headRx + 4},${cy - 10} ${50 - headRx - 1},${cy} Z`} fill={hair} />;
      case 'curly': return <g fill={hair}>{[-15, -9, -3, 3, 9, 15].map((dx, i) => <circle key={i} cx={50 + dx} cy={top + 3 + Math.abs(dx) * 0.35} r={6.5} />)}<circle cx={50 - headRx + 1} cy={cy - 6} r={5} /><circle cx={50 + headRx - 1} cy={cy - 6} r={5} /></g>;
      case 'afro': return <path d={`M${50 - headRx},${cy - 2} Q50,${cy - 16} ${50 + headRx},${cy - 2} L${50 + headRx},${cy - 10} Q50,${top - 4} ${50 - headRx},${cy - 10} Z`} fill={hair} />;
      case 'wavy': case 'long': case 'braids': return <path d={`M${50 - headRx - 2},${cy + 4} Q${50 - headRx - 3},${top - 4} 50,${top - 3} Q${50 + headRx + 3},${top - 4} ${50 + headRx + 2},${cy + 4} Q${50 + headRx - 1},${cy - 10} ${50 + 2},${cy - 12} Q${50 - 10},${cy - 10} ${50 - headRx + 2},${cy - 4} Z`} fill={hair} />;
      case 'bob': return <path d={`M${50 - headRx - 2},${cy + 6} Q${50 - headRx - 3},${top - 4} 50,${top - 3} Q${50 + headRx + 3},${top - 4} ${50 + headRx + 2},${cy + 6} L${50 + headRx - 2},${cy - 8} Q50,${cy - 14} ${50 - headRx + 2},${cy - 8} Z`} fill={hair} />;
      case 'ponytail': case 'bun': return <g fill={hair}><path d={`M${50 - headRx - 1},${cy - 1} Q${50 - headRx - 2},${top - 3} 50,${top - 3} Q${50 + headRx + 2},${top - 3} ${50 + headRx + 1},${cy - 1} Q50,${cy - 13} ${50 - headRx - 1},${cy - 1} Z`} />{style === 'bun' && <circle cx={50} cy={top - 4} r={7.5} />}</g>;
      default: return null;
    }
  };
  const smile = mood === 1 ? `M${50 - 5},${mouthY} Q50,${mouthY + 5} ${50 + 5},${mouthY}` : mood === 0 ? `M${50 - 4},${mouthY + 1} Q50,${mouthY + 2} ${50 + 4},${mouthY + 1}` : `M${50 - 4.5},${mouthY + 2.5} Q50,${mouthY - 1.5} ${50 + 4.5},${mouthY + 2.5}`;
  const browY = eyeY - (baby ? 6 : 5.5);
  const bodyTop = baby ? 84 : child ? 78 : 76;
  return (
    <svg className={`avatar${dead ? ' dead' : ''}`} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Portrait">
      <rect width="100" height="100" fill={background} />
      <circle cx="78" cy="18" r="30" fill="#ffffff" opacity="0.04" />
      {/* body */}
      <path d={`M${baby ? 22 : 14},100 Q${baby ? 24 : 16},${bodyTop} 50,${bodyTop - 2} Q${baby ? 76 : 84},${bodyTop} ${baby ? 78 : 86},100 Z`} fill={baby ? '#f4d8e6' : shirt} />
      {!baby && <path d={`M${50 - 8},${bodyTop - 2} L50,${bodyTop + 7} L${50 + 8},${bodyTop - 2}`} fill={shade(shirt, -0.15)} />}
      {/* neck */}
      {!baby && <rect x={50 - 6} y={cy + headRy - 6} width={12} height={bodyTop - (cy + headRy - 6)} fill={skinShadow} rx={3} />}
      {hairBack()}
      {/* ears */}
      <ellipse cx={50 - headRx} cy={cy + 2} rx={3.2} ry={4.6} fill={skinShadow} />
      <ellipse cx={50 + headRx} cy={cy + 2} rx={3.2} ry={4.6} fill={skinShadow} />
      {/* head */}
      <ellipse cx={50} cy={cy} rx={headRx} ry={headRy} fill={skin} />
      <ellipse cx={50} cy={cy + headRy * 0.55} rx={headRx * 0.75} ry={headRy * 0.35} fill={skinShadow} opacity={0.18} />
      {/* cheeks */}
      {(child || happiness > 70) && <g fill="#ff8aa0" opacity={child ? 0.28 : 0.15}><circle cx={50 - 10} cy={eyeY + 7} r={3.5} /><circle cx={50 + 10} cy={eyeY + 7} r={3.5} /></g>}
      {/* eyes */}
      {[-1, 1].map((s) => (
        <g key={s}>
          <ellipse cx={50 + s * eyeDx} cy={eyeY} rx={eyeR + 1.1} ry={eyeR + (elderly ? 0.2 : 0.6)} fill="#ffffff" />
          <circle cx={50 + s * eyeDx} cy={eyeY + 0.3} r={eyeR * 0.78} fill={a.eyeColor} />
          <circle cx={50 + s * eyeDx} cy={eyeY + 0.3} r={eyeR * 0.38} fill="#111" />
          <circle cx={50 + s * eyeDx + 0.7} cy={eyeY - 0.5} r={0.7} fill="#fff" />
          {!baby && <path d={`M${50 + s * eyeDx - 3.5},${browY + (mood === -1 ? s * -0.8 : 0)} Q${50 + s * eyeDx},${browY - 1.6} ${50 + s * eyeDx + 3.5},${browY + (mood === -1 ? s * 0.8 : 0)}`} stroke={shade(hair, -0.25)} strokeWidth={age > 70 ? 1.1 : 1.5} fill="none" strokeLinecap="round" />}
          {elderly && <path d={`M${50 + s * (eyeDx + 3.6)},${eyeY + 1} l${s * 2.4},1.2 M${50 + s * (eyeDx + 3.6)},${eyeY - 0.5} l${s * 2.4},-0.6`} stroke={skinShadow} strokeWidth={0.8} />}
        </g>
      ))}
      {/* nose */}
      <path d={`M50,${eyeY + 2.5} Q${51.8},${eyeY + 7.5} 50,${eyeY + 8.2}`} stroke={shade(skin, -0.25)} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      {/* wrinkles */}
      {age >= 55 && <path d={`M${50 - 9},${mouthY - 3} q-1.5,3 0,5 M${50 + 9},${mouthY - 3} q1.5,3 0,5`} stroke={skinShadow} strokeWidth={0.8} fill="none" opacity={Math.min(1, (age - 50) / 25)} />}
      {age >= 68 && <path d={`M${50 - 7},${top + 8} q7,-2 14,0`} stroke={skinShadow} strokeWidth={0.7} fill="none" />}
      {/* facial hair */}
      {!child && gender !== 'female' && a.facialHair === 'beard' && <path d={`M${50 - headRx + 2},${cy + 3} Q${50 - headRx + 3},${cy + headRy + 3} 50,${cy + headRy + 4} Q${50 + headRx - 3},${cy + headRy + 3} ${50 + headRx - 2},${cy + 3} Q${50 + 10},${mouthY + 2} 50,${mouthY - 2} Q${50 - 10},${mouthY + 2} ${50 - headRx + 2},${cy + 3} Z`} fill={hair} opacity={0.92} />}
      {!child && gender !== 'female' && a.facialHair === 'stubble' && <path d={`M${50 - headRx + 3},${cy + 5} Q50,${cy + headRy + 6} ${50 + headRx - 3},${cy + 5}`} stroke={hair} strokeWidth={6} fill="none" opacity={0.22} strokeLinecap="round" />}
      {!child && gender !== 'female' && (a.facialHair === 'mustache' || a.facialHair === 'beard') && <path d={`M${50 - 7},${mouthY - 1.5} Q50,${mouthY - 5} ${50 + 7},${mouthY - 1.5} Q50,${mouthY - 2.5} ${50 - 7},${mouthY - 1.5} Z`} fill={shade(hair, -0.1)} />}
      {/* mouth */}
      <path d={smile} stroke={shade(skin, -0.45)} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      {hairFront()}
      {/* glasses */}
      {a.glasses && !baby && (
        <g stroke={age > 55 ? '#8a6d3b' : '#1f2433'} strokeWidth={1.3} fill="rgba(255,255,255,0.08)">
          <rect x={50 - eyeDx - 5} y={eyeY - 4} width={10} height={8} rx={3} />
          <rect x={50 + eyeDx - 5} y={eyeY - 4} width={10} height={8} rx={3} />
          <path d={`M${50 - eyeDx + 5},${eyeY - 1} Q50,${eyeY - 3} ${50 + eyeDx - 5},${eyeY - 1}`} fill="none" />
        </g>
      )}
      {dead && <rect width="100" height="100" fill="#000" opacity="0.15" />}
    </svg>
  );
});

export function PersonAvatar({ person, age, size = 44, dead }: { person: { id: string; appearance: Appearance; gender: Gender; happiness: number; alive: boolean }; age: number; size?: number; dead?: boolean }) {
  return <Avatar appearance={person.appearance} gender={person.gender} age={age} happiness={person.happiness} size={size} dead={dead ?? !person.alive} seed={person.id} />;
}
