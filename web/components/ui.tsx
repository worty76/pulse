'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { CAT_COLOR } from '../lib/ui/format';

const PATHS: Record<string, string> = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  goals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  habits: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  history: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  insights: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
  journal: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  plus: '<path d="M5 12h14M12 5v14"/>', minus: '<path d="M5 12h14"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', pause: '<path d="M10 4H6v16h4zM18 4h-4v16h4z"/>', play: '<path d="m6 3 14 9-14 9Z"/>',
  archive: '<path d="M21 8v13H3V8M1 3h22v5H1zM10 12h4"/>', arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  binary: '<path d="M20 6 9 17l-5-5"/>', measurable: '<path d="M3 17h18M6 17V9M10 17V5M14 17v-5M18 17V8"/>',
  observation: '<circle cx="12" cy="12" r="3"/><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/>',
  focus: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  sound: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  mute: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
};

export function Icon({ n, s = 18, w = 1.6 }: { n: string; s?: number; w?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PATHS[n] || '' }} />;
}

export function Pulse() {
  return <svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 14h5l3-8 5 16 3-8h8" /></svg>;
}

type Habitish = { name: string; type: string; target?: number; step?: number };

export function Check({ h, done, value, onToggle }: { h: Habitish; done: boolean; value: number; onToggle: () => void }) {
  const label = (done ? 'Mark not done: ' : 'Mark done: ') + h.name;
  const click = (ev: React.MouseEvent) => { ev.stopPropagation(); onToggle(); };
  if (h.type === 'measurable') {
    const c = 2 * Math.PI * 11, p = Math.min(1, value / (h.target || 1));
    return (
      <button className={'rg' + (done ? ' on' : '')} role="checkbox" aria-checked={done} aria-label={label} onClick={click}>
        <svg className="r" viewBox="0 0 26 26"><circle className="bg" cx="13" cy="13" r="11" /><circle className="fg" cx="13" cy="13" r="11" strokeDasharray={`${c * p} ${c}`} strokeOpacity={p > 0 ? 1 : 0} /></svg>
        <svg className="tk" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </button>
    );
  }
  return (
    <button className={'chk' + (done ? ' on' : '')} role="checkbox" aria-checked={done} aria-label={label} onClick={click}>
      <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </button>
  );
}

export function Stepper({ h, value, onChange, big }: { h: Habitish; value: number; onChange: (v: number) => void; big?: boolean }) {
  const st = h.step || 1;
  return (
    <div className={'step' + (big ? ' big2' : '')} onClick={(e) => e.stopPropagation()}>
      <button aria-label="Decrease" onClick={() => onChange(Math.max(0, value - st))}><Icon n="minus" s={13} w={2} /></button>
      <output aria-live="polite">{value}<em>/{h.target}</em></output>
      <button aria-label="Increase" onClick={() => onChange(value + st)}><Icon n="plus" s={13} w={2} /></button>
    </div>
  );
}

export function Modal({ title, onClose, children, footer, width }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(), 30);
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => { clearTimeout(t); window.removeEventListener('keydown', k, true); prev?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref} style={{ ['--w' as string]: (width || 520) + 'px' }}>
        <div className="mh"><h2 className="h1" style={{ fontSize: 26, margin: '6px 0' }}>{title}</h2><button className="ib" aria-label="Close" onClick={onClose}><Icon n="x" /></button></div>
        <div className="mb">{children}</div>
        {footer ? <div className="mf">{footer}</div> : null}
      </div>
    </>
  );
}

export function Seg<T extends string>({ options, value, onChange, label }: { options: { v: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button key={o.v} type="button" className={value === o.v ? 'on' : ''} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>)}
    </div>
  );
}

export const Empty = ({ title, body, action }: { title: string; body: string; action?: ReactNode }) => (
  <div className="empty"><h3>{title}</h3><p>{body}</p>{action}</div>
);

export const Section = ({ label, count }: { label: ReactNode; count?: ReactNode }) => (
  <div className="sec"><span className="eyebrow">{label}</span><span className="ln" />{count != null ? <span className="ct">{count}</span> : null}</div>
);

export function Segments({ current, target, expected }: { current: number; target: number; expected?: number }) {
  const n = target <= 60 ? target : 50, per = target / n;
  return (
    <div className="segs" role="img" aria-label={`${current} of ${target}`}>
      {Array.from({ length: n }, (_, i) => { const f = Math.max(0, Math.min(1, (current - i * per) / per)); return <i key={i}><b style={{ ['--f' as string]: f }} /></i>; })}
      {expected != null ? <span className="pace" style={{ left: Math.min(100, (expected / target) * 100) + '%' }} /> : null}
    </div>
  );
}

export const CatDot = ({ c }: { c: string }) => <i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 2, background: CAT_COLOR[c] || 'var(--fg3)' }} />;

export const kbdOnPrimary = { background: 'transparent', borderColor: 'rgba(0,0,0,.25)', color: 'inherit' } as const;
