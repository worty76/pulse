(function () {
  const { createElement: h, useState, useEffect, useMemo, useRef, useCallback, useContext, createContext } = React;
  const html = htm.bind(h);
  const S = PulseStats;
  const P = (window.PUI = window.PUI || {});

  const PATHS = {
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
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', cmd: '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>',
    binary: '<path d="M20 6 9 17l-5-5"/>', measurable: '<path d="M3 17h18M6 17V9M10 17V5M14 17v-5M18 17V8"/>', observation: '<circle cx="12" cy="12" r="3"/><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/>',
    link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  };
  const Icon = ({ n, s = 18, w = 1.6 }) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth=${w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: PATHS[n] || '' }} />`;

  const Ctx = createContext(null);
  const useApp = () => useContext(Ctx);

  const DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const parts = (iso) => ({ y: +iso.slice(0, 4), m: +iso.slice(5, 7) - 1, d: +iso.slice(8, 10), w: S.dow(iso) });
  const fmt = {
    mono: (iso) => { const p = parts(iso); return `${DOW[p.w].slice(0, 3)} ${String(p.d).padStart(2, '0')} ${MON[p.m].slice(0, 3)} ${p.y}`.toUpperCase(); },
    long: (iso) => { const p = parts(iso); return `${DOW[p.w]}, ${p.d} ${MON[p.m]}`; },
    short: (iso) => { const p = parts(iso); return `${p.d} ${MON[p.m].slice(0, 3)}`; },
    full: (iso) => { const p = parts(iso); return `${p.d} ${MON[p.m]} ${p.y}`; },
    month: (y, m) => `${MON[m - 1]} ${y}`,
    wd: (iso) => DOW[S.dow(iso)], wd1: (iso) => DOW[S.dow(iso)][0], wd3: (iso) => DOW[S.dow(iso)].slice(0, 3), day: (iso) => +iso.slice(8, 10),
  };
  const CATS = ['Learning', 'Engineering', 'Work', 'Personal'];
  const CAT_COLOR = { Learning: 'var(--blue)', Engineering: 'var(--lime)', Work: '#E3B866', Personal: '#C58BD9' };
  const TYPES = { binary: { label: 'Binary', hint: 'Done or not done', ico: 'binary' }, measurable: { label: 'Measurable', hint: 'Count toward a daily target', ico: 'measurable' }, observation: { label: 'Observation', hint: 'Record what you inspected', ico: 'observation' } };
  const DAYS1 = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const scheduleText = (h) => {
    if (h.once) return 'One-off';
    const s = h.schedule.slice().sort().join('');
    if (s === '0123456') return 'Every day'; if (s === '012345') return 'Mon to Sat'; if (s === '01234') return 'Weekdays';
    return h.schedule.map((i) => DOW[i].slice(0, 3)).join(' ');
  };
  const targetText = (h) => (h.type === 'measurable' ? `${h.target} ${h.unit || ''}`.trim() : h.type === 'observation' ? 'Observation' : 'Binary');

  function Check({ h: hb, e, onToggle }) {
    const done = S.isDone(hb, e);
    const label = (done ? 'Mark not done: ' : 'Mark done: ') + hb.name;
    if (hb.type === 'measurable') {
      const c = 2 * Math.PI * 11, p = Math.min(1, ((e && e.value) || 0) / hb.target);
      return html`<button className=${'rg' + (done ? ' on' : '')} role="checkbox" aria-checked=${done} aria-label=${label} onClick=${(ev) => { ev.stopPropagation(); onToggle(); }}>
        <svg className="r" viewBox="0 0 26 26"><circle className="bg" cx="13" cy="13" r="11" /><circle className="fg" cx="13" cy="13" r="11" strokeDasharray=${`${c * p} ${c}`} strokeOpacity=${p > 0 ? 1 : 0} /></svg>
        <svg className="tk" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></button>`;
    }
    return html`<button className=${'chk' + (done ? ' on' : '')} role="checkbox" aria-checked=${done} aria-label=${label} onClick=${(ev) => { ev.stopPropagation(); onToggle(); }}>
      <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></button>`;
  }

  function Stepper({ h: hb, value, onChange, big }) {
    const st = hb.step || 1;
    return html`<div className=${'step' + (big ? ' big2' : '')} onClick=${(e) => e.stopPropagation()}>
      <button aria-label="Decrease" onClick=${() => onChange(Math.max(0, value - st))}><${Icon} n="minus" s=${13} w=${2} /></button>
      <output aria-live="polite">${value}<em>/${hb.target}</em></output>
      <button aria-label="Increase" onClick=${() => onChange(value + st)}><${Icon} n="plus" s=${13} w=${2} /></button></div>`;
  }

  function Modal({ title, onClose, children, footer, width }) {
    const ref = useRef();
    useEffect(() => {
      const prev = document.activeElement;
      const t = setTimeout(() => { const el = ref.current && ref.current.querySelector('[data-autofocus]'); if (el) el.focus(); }, 30);
      const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
      window.addEventListener('keydown', k, true);
      return () => { clearTimeout(t); window.removeEventListener('keydown', k, true); prev && prev.focus && prev.focus(); };
    }, []);
    return html`<${React.Fragment}><div className="scrim" onClick=${onClose}></div>
      <div className="modal" role="dialog" aria-modal="true" aria-label=${title} ref=${ref} style=${{ '--w': (width || 520) + 'px' }}>
        <div className="mh"><h2 className="h1" style=${{ fontSize: 26, margin: '6px 0' }}>${title}</h2><button className="ib" aria-label="Close" onClick=${onClose}><${Icon} n="x" /></button></div>
        <div className="mb">${children}</div>${footer ? html`<div className="mf">${footer}</div>` : null}</div><//>`;
  }

  const Seg = ({ options, value, onChange, label }) => html`<div className="seg" role="group" aria-label=${label}>${options.map((o) => html`<button key=${o.v} className=${value === o.v ? 'on' : ''} aria-pressed=${value === o.v} onClick=${() => onChange(o.v)}>${o.label}</button>`)}</div>`;
  const Empty = ({ title, body, action }) => html`<div className="empty"><h3>${title}</h3><p>${body}</p>${action}</div>`;
  const Section = ({ label, count, children }) => html`<div className="sec"><span className="eyebrow">${label}</span><span className="ln"></span>${count != null ? html`<span className="ct">${count}</span>` : null}${children}</div>`;

  function Segments({ current, target, expected, id }) {
    const n = target <= 60 ? target : 50, per = target / n;
    return html`<div className="segs" role="img" aria-label=${`${current} of ${target}`}>
      ${Array.from({ length: n }, (_, i) => { const f = Math.max(0, Math.min(1, (current - i * per) / per)); return html`<i key=${i}><b style=${{ '--f': f }}></b></i>`; })}
      ${expected != null ? html`<span className="pace" style=${{ left: Math.min(100, (expected / target) * 100) + '%' }}></span>` : null}</div>`;
  }
  const CatDot = ({ c }) => html`<i style=${{ display: 'inline-block', width: 7, height: 7, borderRadius: 2, background: CAT_COLOR[c] || 'var(--fg3)' }}></i>`;

  Object.assign(P, { html, S, Icon, Ctx, useApp, fmt, CATS, CAT_COLOR, TYPES, DAYS1, DOW, MON, scheduleText, targetText, Check, Stepper, Modal, Seg, Empty, Section, Segments, CatDot, hooks: { useState, useEffect, useMemo, useRef, useCallback } });
})();
