// Lightweight SVG charts (no dependencies).
import { useMemo, useState } from 'react';

export function LineChart({ data, height = 180, color = 'var(--accent)', format = (v: number) => v.toFixed(0), labels }: { data: number[]; height?: number; color?: string; format?: (v: number) => string; labels?: string[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = height;
  const pad = { l: 8, r: 8, t: 14, b: 18 };
  const { path, area, min, max, pts } = useMemo(() => {
    if (data.length < 2) return { path: '', area: '', min: 0, max: 0, pts: [] as [number, number][] };
    let mn = Math.min(...data);
    let mx = Math.max(...data);
    if (mn === mx) { mn -= 1; mx += 1; }
    const span = mx - mn;
    const pts = data.map((v, i) => [pad.l + (i / (data.length - 1)) * (W - pad.l - pad.r), pad.t + (1 - (v - mn) / span) * (H - pad.t - pad.b)] as [number, number]);
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const area = `${path} L${pts[pts.length - 1][0]},${H - pad.b} L${pts[0][0]},${H - pad.b} Z`;
    return { path, area, min: mn, max: mx, pts };
  }, [data, H]);
  if (data.length < 2) return <div className="empty small" style={{ height }}>Not enough history yet.</div>;
  const zeroY = min < 0 && max > 0 ? pad.t + (1 - (0 - min) / (max - min)) * (H - pad.t - pad.b) : null;
  const id = `lg${Math.round(Math.random() * 1e9)}`;
  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * W; setHover(Math.max(0, Math.min(data.length - 1, Math.round(((x - pad.l) / (W - pad.l - pad.r)) * (data.length - 1))))); }}>
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.32" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={pad.t + f * (H - pad.t - pad.b)} y2={pad.t + f * (H - pad.t - pad.b)} stroke="var(--border)" strokeDasharray="3 5" />)}
        {zeroY !== null && <line x1={0} x2={W} y1={zeroY} y2={zeroY} stroke="var(--text-3)" strokeDasharray="4 4" />}
        <path d={area} fill={`url(#${id})`} />
        <path d={path} fill="none" stroke={color} strokeWidth={2.2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {hover !== null && pts[hover] && <><line x1={pts[hover][0]} x2={pts[hover][0]} y1={pad.t} y2={H - pad.b} stroke="var(--border-strong)" vectorEffect="non-scaling-stroke" /><circle cx={pts[hover][0]} cy={pts[hover][1]} r={4} fill={color} vectorEffect="non-scaling-stroke" /></>}
      </svg>
      {hover !== null && (
        <div className="chip" style={{ position: 'absolute', top: 0, left: `${(hover / (data.length - 1)) * 100}%`, transform: `translateX(${hover > data.length / 2 ? '-100%' : '0'})`, background: 'var(--surface)', pointerEvents: 'none' }}>
          {labels?.[hover] ? `${labels[hover]} · ` : ''}{format(data[hover])}
        </div>
      )}
      <div className="row between tiny faint" style={{ marginTop: 2 }}><span>{labels?.[0] ?? ''}</span><span>min {format(min)} · max {format(max)}</span><span>{labels?.[labels.length - 1] ?? ''}</span></div>
    </div>
  );
}

export function Sparkline({ data, width = 90, height = 26, color }: { data: number[]; width?: number; height?: number; color?: string }) {
  if (data.length < 2) return null;
  const mn = Math.min(...data);
  const mx = Math.max(...data);
  const span = mx - mn || 1;
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${((i / (data.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - mn) / span) * (height - 4)).toFixed(1)}`).join(' ');
  const c = color ?? (data[data.length - 1] >= data[0] ? 'var(--good)' : 'var(--bad)');
  return <svg width={width} height={height}><path d={d} fill="none" stroke={c} strokeWidth={1.6} strokeLinejoin="round" /></svg>;
}

export function BarList({ items, format }: { items: { label: string; value: number; color?: string }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...items.map((i) => Math.abs(i.value)));
  return (
    <div className="col" style={{ gap: 9 }}>
      {items.map((it) => (
        <div key={it.label}>
          <div className="row between small"><span className="ellipsis muted" style={{ maxWidth: '65%' }}>{it.label}</span><span className="num bold">{format(it.value)}</span></div>
          <div className="bar thin" style={{ marginTop: 4 }}><i style={{ width: `${(Math.abs(it.value) / max) * 100}%`, background: it.color ?? 'var(--accent)' }} /></div>
        </div>
      ))}
    </div>
  );
}

export function Donut({ parts, size = 140, label, sub }: { parts: { value: number; color: string; label: string }[]; size?: number; label?: string; sub?: string }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
  const r = 52;
  const C = 2 * Math.PI * r;
  let off = 0;
  return (
    <svg width={size} height={size} viewBox="0 0 140 140">
      <circle cx="70" cy="70" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="16" />
      {parts.filter((p) => p.value > 0).map((p) => {
        const len = (p.value / total) * C;
        const el = <circle key={p.label} cx="70" cy="70" r={r} fill="none" stroke={p.color} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 70 70)"><title>{p.label}</title></circle>;
        off += len;
        return el;
      })}
      {label && <text x="70" y="68" textAnchor="middle" fontSize="15" fontWeight="750" fill="var(--text)" fontFamily="var(--font-display)">{label}</text>}
      {sub && <text x="70" y="86" textAnchor="middle" fontSize="10" fill="var(--text-2)">{sub}</text>}
    </svg>
  );
}

export const PALETTE = ['#6d8bff', '#3fd193', '#ffb648', '#ff6b81', '#a184ff', '#4cc9f0', '#ff7ac3', '#9bd36b', '#f28c38', '#7a8bb0'];
