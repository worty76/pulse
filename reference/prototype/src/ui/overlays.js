(function () {
  const P = window.PUI; const { html, S, Icon, useApp, fmt, Modal, Seg } = P;
  const { useState, useEffect, useRef, useMemo } = P.hooks;

  function Palette({ onClose }) {
    const { state, dispatch, ui, nav, toast } = useApp();
    const [q, setQ] = useState(''); const [i, setI] = useState(0); const ul = useRef();
    const date = ui.viewDate;
    const all = useMemo(() => {
      const go = (label, p, key) => ({ g: 'Go to', label, hint: key, run: () => nav(p) });
      const c = [go('Today', '/today', '1'), go('Goals', '/goals', '2'), go('Habits', '/habits', '3'), go('History', '/history', '4'), go('Insights', '/insights', '5'), go('Journal', '/journal', '6'),
        { g: 'Create', label: 'New habit', hint: 'N', run: () => ui.openModal({ type: 'habit' }) }, { g: 'Create', label: 'New goal', run: () => ui.openModal({ type: 'goal' }) },
        { g: 'Create', label: 'New journal entry', run: () => nav('/journal/new') },
        { g: 'Day', label: 'Jump to today', run: () => { ui.setViewDate(state.today); nav('/today'); } }, { g: 'Day', label: 'Previous day', hint: '[', run: () => { ui.setViewDate(S.addDays(date, -1)); nav('/today'); } }, { g: 'Day', label: 'Next day', hint: ']', run: () => { ui.setViewDate(S.addDays(date, 1)); nav('/today'); } },
        { g: 'App', label: state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', hint: 'T', run: () => ui.toggleTheme() }, { g: 'App', label: 'Settings', run: () => ui.openModal({ type: 'settings' }) }, { g: 'App', label: 'Keyboard shortcuts', hint: '?', run: () => ui.openModal({ type: 'keys' }) }];
      S.scheduledHabits(state, date).forEach((h) => c.push({ g: 'Check off', label: (S.isDone(h, S.entry(state, date, h.id)) ? 'Undo: ' : 'Complete: ') + h.name, run: () => dispatch({ type: 'toggle', habitId: h.id, date }) }));
      state.habits.filter((h) => !h.once).forEach((h) => c.push({ g: 'Open habit', label: h.name, run: () => nav('/habits/' + h.id) }));
      state.goals.forEach((gl) => c.push({ g: 'Open goal', label: gl.title, run: () => nav('/goals/' + gl.id) }));
      return c;
    }, [state, date]);
    const res = useMemo(() => { const t = q.toLowerCase().trim(); return t ? all.filter((x) => (x.g + ' ' + x.label).toLowerCase().includes(t)) : all.slice(0, 14); }, [q, all]);
    useEffect(() => setI(0), [q]);
    useEffect(() => { const el = ul.current && ul.current.querySelector('.on'); el && el.scrollIntoView({ block: 'nearest' }); }, [i]);
    const run = (x) => { if (!x) return; onClose(); setTimeout(x.run, 0); };
    const onKey = (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI((v) => Math.min(res.length - 1, v + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setI((v) => Math.max(0, v - 1)); } else if (e.key === 'Enter') { e.preventDefault(); run(res[i]); } else if (e.key === 'Escape') onClose(); };
    let last = '';
    return html`<${React.Fragment}><div className="scrim" style=${{ zIndex: 59 }} onClick=${onClose}></div>
      <div className="pal" role="dialog" aria-label="Command palette"><input autoFocus placeholder="Type a command or search…" value=${q} onInput=${(e) => setQ(e.target.value)} onKeyDown=${onKey} aria-label="Command" />
        <ul ref=${ul} role="listbox">${res.length ? res.map((x, n) => { const hd = x.g !== last; last = x.g;
          return html`<${React.Fragment} key=${x.g + x.label}>${hd ? html`<li className="gh" aria-hidden="true">${x.g}</li>` : null}<li><button role="option" aria-selected=${n === i} className=${n === i ? 'on' : ''} onMouseMove=${() => setI(n)} onClick=${() => run(x)}>${x.label}${x.hint ? html`<span className="g">${x.hint}</span>` : null}</button></li><//>`; }) : html`<li style=${{ padding: 18, color: 'var(--fg2)' }}>Nothing matches “${q}”.</li>`}</ul></div><//>`;
  }

  function Settings({ onClose }) {
    const { state, dispatch, ui } = useApp(); const [sure, setSure] = useState(false);
    return html`<${Modal} title="Settings" onClose=${onClose} footer=${html`<button className="btn pri" onClick=${onClose}>Done</button>`}>
      <label className="fld"><span>Your name</span><input data-autofocus className="in" value=${state.profile.name} onInput=${(e) => dispatch({ type: 'setName', name: e.target.value })} /></label>
      <div className="fld"><span style=${{ display: 'block', font: '500 11px var(--mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--fg2)', marginBottom: 7 }}>Theme</span><${Seg} label="Theme" value=${state.theme} onChange=${(v) => dispatch({ type: 'setTheme', theme: v })} options=${[{ v: 'dark', label: 'Dark' }, { v: 'light', label: 'Light' }]} /></div>
      <div className="fld" style=${{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="btn" onClick=${() => { onClose(); ui.openModal({ type: 'keys' }); }}>Keyboard shortcuts</button>
        <button className="btn" onClick=${() => { if (sure) { dispatch({ type: 'reset' }); setSure(false); onClose(); } else setSure(true); }}>${sure ? 'Click again to reset all data' : 'Reset demo data'}</button></div>
      <p style=${{ color: 'var(--fg3)', fontSize: 13, marginTop: 18 }}>PULSE keeps everything in this browser. Nothing is sent anywhere. The demo clock is fixed at ${fmt.full(state.today)} so the sample data stays consistent.</p><//>`;
  }
  const KEYS = [['⌘ K', 'Command palette'], ['1 – 6', 'Go to a screen'], ['N', 'New activity, habit, goal or entry'], ['[  ]', 'Previous or next day'], ['T', 'Switch theme'], ['?', 'This list'], ['Esc', 'Close anything']];
  function Keys({ onClose }) {
    return html`<${Modal} title="Keyboard shortcuts" width=${460} onClose=${onClose}><div data-autofocus tabIndex="-1">${KEYS.map(([k, d]) => html`<div key=${k} style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--line)' }}><span>${d}</span><kbd>${k}</kbd></div>`)}</div><//>`;
  }
  Object.assign(P, { Palette, Settings, Keys });
})();
