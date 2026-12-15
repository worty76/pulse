(function () {
  const P = window.PUI; const { html, S, Icon, Ctx, CATS } = P;
  const { useState, useEffect, useRef, useCallback, useMemo } = P.hooks;
  const { useReducer } = React;
  const SCREENS = [['today', 'Today'], ['goals', 'Goals'], ['habits', 'Habits'], ['history', 'History'], ['insights', 'Insights'], ['journal', 'Journal']];
  const storage = (() => { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return localStorage; } catch (e) { return { getItem: () => null, setItem() {} }; } })();
  const parse = () => { const p = (location.hash.replace(/^#\/?/, '') || 'today').split('/'); return { screen: SCREENS.some(([k]) => k === p[0]) ? p[0] : 'today', id: p[1] || null }; };
  const Pulse = () => html`<svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 14h5l3-8 5 16 3-8h8" /></svg>`;

  function App() {
    const [state, dispatch] = useReducer(PulseStore.reducer, null, () => PulseStore.load(storage));
    const [route, setRoute] = useState(parse());
    const [viewDate, setViewDate] = useState(state.today);
    const [drawer, setDrawer] = useState(null); const [modal, setModal] = useState(null); const [more, setMore] = useState(false);
    const [toastMsg, setToast] = useState(null); const quickRef = useRef(); const tt = useRef();
    useEffect(() => { PulseStore.save(storage, state); }, [state]);
    useEffect(() => { document.documentElement.dataset.theme = state.theme; }, [state.theme]);
    useEffect(() => { const f = () => { setRoute(parse()); setMore(false); window.scrollTo(0, 0); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
    const nav = useCallback((p) => { location.hash = '#' + p; }, []);
    const toast = useCallback((m) => { setToast({ m, k: Math.random() }); clearTimeout(tt.current); tt.current = setTimeout(() => setToast(null), 2400); }, []);
    const toggleTheme = useCallback(() => dispatch({ type: 'setTheme', theme: state.theme === 'dark' ? 'light' : 'dark' }), [state.theme]);
    const ui = { viewDate, setViewDate, drawer, openDrawer: setDrawer, closeDrawer: () => setDrawer(null), quickRef, modal, openModal: setModal, closeModal: () => setModal(null), toggleTheme };

    const live = useRef(); live.current = { route, modal };
    useEffect(() => {
      const k = (e) => {
        const route = parse(), modal = live.current.modal;
        const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setModal((m) => (m && m.type === 'palette' ? null : { type: 'palette' })); return; }
        if (typing || e.metaKey || e.ctrlKey || e.altKey || modal) return;
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= 6) { nav('/' + SCREENS[n - 1][0]); return; }
        if (e.key === 'n' || e.key === 'N') { e.preventDefault(); const s = route.screen; if (s === 'today') { quickRef.current && quickRef.current.focus(); } else if (s === 'goals') setModal({ type: 'goal' }); else if (s === 'journal') nav('/journal/new'); else setModal({ type: 'habit' }); }
        else if (e.key === 't' || e.key === 'T') toggleTheme();
        else if (e.key === '?') setModal({ type: 'keys' });
        else if (e.key === '[') { setViewDate((d) => S.addDays(d, -1)); if (route.screen !== 'today') nav('/today'); }
        else if (e.key === ']') { setViewDate((d) => S.addDays(d, 1)); if (route.screen !== 'today') nav('/today'); }
        else if (e.key === 'Escape') setDrawer(null);
      };
      window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
    }, [toggleTheme]);

    const ctx = { state, dispatch, ui, nav, toast, route };
    const Screen = P[{ today: 'Today', goals: 'Goals', habits: 'Habits', history: 'History', insights: 'Insights', journal: 'Journal' }[route.screen]];
    const NI = ({ k, label, on, onClick }) => html`<a key=${k} href=${'#/' + k} className=${'ni' + (on ? ' on' : '')} aria-current=${on ? 'page' : undefined} title=${label} onClick=${onClick}><${Icon} n=${k} s=${19} /><span>${label}</span></a>`;
    return html`<${Ctx.Provider} value=${ctx}><div className="app">
      <aside className="rail"><div className="brand" title="PULSE"><${Pulse} /></div>
        <nav aria-label="Primary">${SCREENS.map(([k, l]) => html`<${NI} k=${k} label=${l} on=${route.screen === k} />`)}</nav><div className="sp"></div>
        <div className="foot"><button className="ib" aria-label="Command palette" title="Command palette  ⌘K" onClick=${() => setModal({ type: 'palette' })}><${Icon} n="search" s=${18} /></button>
          <button className="ib" aria-label="Toggle theme" title="Theme  T" onClick=${toggleTheme}><${Icon} n=${state.theme === 'dark' ? 'moon' : 'today'} s=${18} /></button>
          <button className="ib" aria-label="Settings" title="Settings" onClick=${() => setModal({ type: 'settings' })}><${Icon} n="settings" s=${18} /></button>
          <button className="avatar" aria-label="Profile and settings" onClick=${() => setModal({ type: 'settings' })}>${(state.profile.name || 'A')[0].toUpperCase()}</button></div></aside>
      <main className="main" id="main"><${Screen} key=${route.screen + (route.id || '')} /></main>
      <nav className="mbar" aria-label="Primary mobile">${SCREENS.slice(0, 4).map(([k, l]) => html`<${NI} k=${k} label=${l} on=${route.screen === k} />`)}
        <button className=${'ni' + (['insights', 'journal'].includes(route.screen) || more ? ' on' : '')} onClick=${() => setMore(!more)} aria-label="More"><${Icon} n="more" s=${19} /><span>More</span></button></nav>
      ${more ? html`<${React.Fragment}><div className="scrim" onClick=${() => setMore(false)}></div><div className="sheet">
        <a href="#/insights"><${Icon} n="insights" />Insights</a><a href="#/journal"><${Icon} n="journal" />Journal</a>
        <button className="it" onClick=${() => { toggleTheme(); setMore(false); }}><${Icon} n="moon" />Switch theme</button><button className="it" onClick=${() => { setMore(false); setModal({ type: 'settings' }); }}><${Icon} n="settings" />Settings</button></div><//>` : null}
      ${route.screen === 'today' ? html`<button className="fab" aria-label="Quick add" onClick=${() => { const q = quickRef.current; if (q) { q.scrollIntoView({ block: 'center', behavior: 'smooth' }); q.focus(); } }}><${Icon} n="plus" s=${22} w=${2} /></button>` : null}
      ${drawer ? html`<${P.Drawer} />` : null}
      ${modal && modal.type === 'palette' ? html`<${P.Palette} onClose=${() => setModal(null)} />` : null}
      ${modal && modal.type === 'settings' ? html`<${P.Settings} onClose=${() => setModal(null)} />` : null}
      ${modal && modal.type === 'keys' ? html`<${P.Keys} onClose=${() => setModal(null)} />` : null}
      ${modal && modal.type === 'habit' ? html`<${P.NewHabit} onClose=${() => setModal(null)} />` : null}
      ${modal && modal.type === 'goal' ? html`<${P.NewGoal} onClose=${() => setModal(null)} />` : null}
      ${toastMsg ? html`<div className="toast" role="status" key=${toastMsg.k}><${Icon} n="check" s=${14} />${toastMsg.m}</div>` : null}
    </div><//>`;
  }
  P.App = App;
  ['Goals', 'Habits', 'History', 'Insights', 'Journal'].forEach((n) => { P[n] = P[n] || (() => html`<div className="page"><h1 className="h1">${n}</h1></div>`); });
  ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
})();
