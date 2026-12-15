(function () {
  const P = window.PUI; const { html, S, Icon, useApp, fmt, Empty } = P;
  const { useState, useEffect, useRef } = P.hooks;
  const PROMPTS = ['What did I learn today?', 'What got in the way?', 'What would make tomorrow easier?'];

  function Journal() {
    const { state, dispatch, nav, route, toast } = useApp();
    const [q, setQ] = useState(''); const [sure, setSure] = useState(false);
    const sorted = state.journal.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const list = q ? sorted.filter((j) => (j.title + ' ' + j.text).toLowerCase().includes(q.toLowerCase())) : sorted;
    useEffect(() => { if (route.id === 'new') { const id = PulseStore.nextId('j', state.journal); dispatch({ type: 'saveJournal', entry: { id, date: state.today, title: '', text: '', links: [] } }); nav('/journal/' + id); } }, [route.id]);
    const cur = state.journal.find((j) => j.id === route.id) || (route.id ? null : sorted[0]);
    const tt = useRef(); const growT = () => { const t = tt.current; if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; } };
    useEffect(growT, [cur && cur.id, cur && cur.title]);
    const ta = useRef(); const grow = () => { const t = ta.current; if (t) { t.style.height = 'auto'; t.style.height = Math.max(320, t.scrollHeight) + 'px'; } };
    useEffect(grow, [cur && cur.id, cur && cur.text]);
    useEffect(() => setSure(false), [cur && cur.id]);
    const up = (p) => dispatch({ type: 'saveJournal', entry: { id: cur.id, ...p } });
    const words = cur ? (cur.text.trim() ? cur.text.trim().split(/\s+/).length : 0) : 0;
    const linkOpts = [...state.goals.map((g) => ({ type: 'goal', id: g.id, label: g.title })), ...state.habits.filter((h) => !h.once).map((h) => ({ type: 'habit', id: h.id, label: h.name }))];
    const has = (l) => cur.links.some((x) => x.type === l.type && x.id === l.id);
    const lab = (l) => (linkOpts.find((o) => o.type === l.type && o.id === l.id) || { label: l.id }).label;
    return html`<div className="page"><div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
      <div><span className="eyebrow">${state.journal.length} entries</span><h1 className="display" style=${{ fontSize: 'clamp(40px,5.4vw,64px)' }}>Journal</h1></div>
      <button className="btn pri" onClick=${() => nav('/journal/new')}><${Icon} n="plus" s=${15} w=${2} />New entry <kbd style=${{ background: 'transparent', borderColor: 'rgba(0,0,0,.25)', color: 'inherit' }}>N</kbd></button></div>
      <div className="jr"><div className="jl"><input className="in" placeholder="Search entries" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Search entries" style=${{ marginBottom: 8 }} />
        ${list.length ? list.map((j) => html`<button key=${j.id} className=${'je' + (cur && cur.id === j.id ? ' on' : '')} onClick=${() => nav('/journal/' + j.id)}><span className="eyebrow">${fmt.short(j.date)} ${j.date.slice(0, 4)}</span><span className="t">${j.title || 'Untitled'}</span><span className="x">${j.text || 'Empty entry'}</span></button>`) : html`<p style=${{ color: 'var(--fg2)', padding: 14 }}>${q ? 'Nothing matches that search.' : 'No entries yet.'}</p>`}</div>
        ${cur ? html`<div className="jw" key=${cur.id}>
          <div style=${{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}><input type="date" className="mono" aria-label="Entry date" value=${cur.date} max=${state.today} onChange=${(e) => e.target.value && up({ date: e.target.value })} style=${{ background: 'none', border: '1px solid var(--line)', borderRadius: 8, padding: '5px 9px', fontSize: 12, color: 'var(--fg2)' }} />
            <span className="mono" style=${{ fontSize: 12, color: 'var(--fg3)' }}>${words} words</span></div>
          <textarea className="jt" rows="1" ref=${tt} value=${cur.title} placeholder="Untitled" onInput=${(e) => up({ title: e.target.value.replace(/\n/g, ' ') })} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); ta.current && ta.current.focus(); } }} aria-label="Title"></textarea>
          <textarea ref=${ta} value=${cur.text} placeholder="Write what you noticed, learned or want to remember…" onInput=${(e) => up({ text: e.target.value })} aria-label="Entry"></textarea>
          <div style=${{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0 26px' }}>${PROMPTS.map((p) => html`<button key=${p} className="tag" onClick=${() => { up({ text: cur.text + (cur.text && !cur.text.endsWith('\n') ? '\n\n' : '') + p + '\n' }); ta.current && ta.current.focus(); }}>${p}</button>`)}</div>
          <span className="eyebrow">Linked to</span>
          <div style=${{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>${cur.links.map((l) => html`<span key=${l.type + l.id} className=${'tag ' + (l.type === 'goal' ? 'blue' : '')}><${Icon} n=${l.type === 'goal' ? 'goals' : 'habits'} s=${12} />${lab(l)}<button aria-label=${'Remove link to ' + lab(l)} onClick=${() => up({ links: cur.links.filter((x) => !(x.type === l.type && x.id === l.id)) })} style=${{ display: 'grid' }}><${Icon} n="x" s=${12} /></button></span>`)}
            <select className="in" style=${{ width: 'auto', height: 28, fontSize: 12, borderRadius: 99 }} value="" aria-label="Link to goal or habit" onChange=${(e) => { const o = linkOpts[e.target.value]; if (o && !has(o)) up({ links: [...cur.links, { type: o.type, id: o.id }] }); }}><option value="">Link to…</option>${linkOpts.map((o, i) => html`<option key=${i} value=${i}>${o.type === 'goal' ? 'Goal' : 'Habit'}: ${o.label}</option>`)}</select></div>
          <button className="btn ghost" style=${{ marginTop: 20 }} onClick=${() => { if (!sure) return setSure(true); dispatch({ type: 'deleteJournal', id: cur.id }); nav('/journal'); toast('Entry deleted'); }}><${Icon} n="trash" s=${14} />${sure ? 'Click again to delete' : 'Delete entry'}</button></div>`
        : html`<${Empty} title="Start writing" body="Notes, observations, what you learned. A few lines is enough." action=${html`<button className="btn pri" onClick=${() => nav('/journal/new')}>New entry</button>`} />`}</div></div>`;
  }
  Object.assign(P, { Journal });
})();
