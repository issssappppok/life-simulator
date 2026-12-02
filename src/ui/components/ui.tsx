// Reusable UI building blocks (the design system in components).
import { useEffect, useState, type ReactNode, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import { fmtMoney, type GameState } from '../../engine';

export function Card({ title, icon, iconTone, actions, children, className = '', style, onClick }: { title?: ReactNode; icon?: ReactNode; iconTone?: string; actions?: ReactNode; children?: ReactNode; className?: string; style?: CSSProperties; onClick?: () => void }) {
  return (
    <div className={`card ${className}`} style={style} onClick={onClick}>
      {(title || actions) && (
        <div className="card-head">
          <h3>{icon && <span className={`icon-chip ${iconTone ?? ''}`}>{icon}</span>}{title}</h3>
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function Stat({ label, value, delta, deltaTone, large }: { label: ReactNode; value: ReactNode; delta?: ReactNode; deltaTone?: 'good' | 'bad'; large?: boolean }) {
  return (
    <div className="stat">
      <span className="label">{label}</span>
      <span className={`value${large ? ' lg' : ''}`}>{value}</span>
      {delta !== undefined && <span className={`stat-sub ${deltaTone ?? ''}`}>{delta}</span>}
    </div>
  );
}

export function toneColor(v: number, invert = false) {
  const x = invert ? 100 - v : v;
  if (x >= 70) return 'var(--good)';
  if (x >= 45) return 'var(--accent)';
  if (x >= 25) return 'var(--warn)';
  return 'var(--bad)';
}

export function Meter({ label, value, max = 100, invert, suffix, color, hint, thin }: { label?: ReactNode; value: number; max?: number; invert?: boolean; suffix?: string; color?: string; hint?: string; thin?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="meter tooltip" data-tip={hint}>
      {label !== undefined && <div className="meter-top"><span>{label}</span><b>{Math.round(value)}{suffix ?? ''}</b></div>}
      <div className={`bar${thin ? ' thin' : ''}`}><i style={{ width: `${pct}%`, background: color ?? toneColor(pct, invert) }} /></div>
    </div>
  );
}

/** Bar centred on zero for values in −100..100 (relationship bond). */
export function BondBar({ value }: { value: number }) {
  const w = Math.abs(value) / 2;
  return (
    <div className="bar thin" style={{ background: 'var(--surface-3)' }}>
      <i style={{ left: value >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: value >= 0 ? toneColor(50 + value / 2) : 'var(--bad)' }} />
      <span style={{ position: 'absolute', left: '50%', top: -1, bottom: -1, width: 1, background: 'var(--border-strong)' }} />
    </div>
  );
}

export function Money({ g, v, compact, signed, className = '' }: { g: GameState; v: number; compact?: boolean; signed?: boolean; className?: string }) {
  const txt = fmtMoney(g, Math.abs(v), compact);
  return <span className={`num ${className} ${signed ? (v >= 0 ? 'good' : 'bad') : ''}`}>{signed ? (v >= 0 ? '+' : '−') : v < 0 ? '−' : ''}{txt}</span>;
}

export function Chip({ children, tone, onClick, on, title }: { children: ReactNode; tone?: string; onClick?: () => void; on?: boolean; title?: string }) {
  return <span title={title} className={`chip ${tone ?? ''} ${onClick ? 'click' : ''} ${on ? 'on' : ''}`} onClick={onClick}>{children}</span>;
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode; count?: number; icon?: ReactNode }[] }) {
  return (
    <div className="tabs">
      {items.map((it) => (
        <button key={it.id} className={value === it.id ? 'on' : ''} onClick={() => onChange(it.id)}>
          {it.icon}{it.label}{it.count !== undefined && <span className="count">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string | number>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode; title?: string; disabled?: boolean }[] }) {
  return (
    <div className="seg">
      {items.map((it) => (
        <button key={String(it.id)} title={it.title} disabled={it.disabled} className={value === it.id ? 'on' : ''} onClick={() => onChange(it.id)}>{it.label}</button>
      ))}
    </div>
  );
}

export function Modal({ title, icon, onClose, children, footer, wide }: { title: ReactNode; icon?: ReactNode; onClose?: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!onClose) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          {icon && <span className="icon-chip">{icon}</span>}
          <div className="grow"><h2>{title}</h2></div>
          {onClose && <button className="btn ghost icon" onClick={onClose} aria-label="Close"><X size={18} /></button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Empty({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <div className="empty">{icon}<div>{children}</div></div>;
}

export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div className="field"><label>{label}</label>{children}</div>;
}

export function Slider({ value, min, max, step = 1, onChange }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return <input className="range" type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />;
}

/** A number input in the player's local currency; reports USD-equivalent values. */
export function MoneyInput({ g, value, onChange, placeholder }: { g: GameState; value: number; onChange: (usd: number) => void; placeholder?: string }) {
  const fx = fxOf(g);
  const [text, setText] = useState(value ? String(Math.round(value * fx)) : '');
  useEffect(() => { setText(value ? String(Math.round(value * fx)) : ''); }, [value, fx]);
  return <input className="input num" inputMode="numeric" placeholder={placeholder} value={text} onChange={(e) => { const t = e.target.value.replace(/[^0-9.]/g, ''); setText(t); onChange((Number(t) || 0) / fx); }} />;
}

import { getCity, getCountry } from '../../engine/data/world';
export function fxOf(g: GameState) { return getCountry(getCity(g.people[g.playerId].cityId).countryId).fx; }

export function Confirm({ title, text, confirmLabel = 'Confirm', danger, onConfirm, onCancel }: { title: string; text: ReactNode; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal title={title} onClose={onCancel} footer={<><button className="btn ghost" onClick={onCancel}>Cancel</button><button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm} autoFocus>{confirmLabel}</button></>}>
      <p className="muted">{text}</p>
    </Modal>
  );
}

/** Render **bold** markup used in event texts. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : <span key={i}>{p}</span>))}</>;
}

export function PageHead({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}
