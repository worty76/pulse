(function () {
  const P = window.PUI; const { html, S, Icon, useApp, fmt, CATS, TYPES, DAYS1, Modal, Seg, Empty, Section } = P;
  const { useState, useEffect, useRef } = P.hooks;
  const GLYPH = { binary: 'B', measurable: 'M', observation: 'O' };

  function Schedule({ value, onChange }) {
    const toggle = (i) => { const n = value.includes(i) ? value.filter((x) => x !== i) : [...value, i]; if (n.length) onChange(n.sort()); };
    return html`<div><div className="chips" role="group" aria-label="Schedule">${DAYS1.map((d, i) => html`<button key=${i} type="button" className=${'chip' + (value.includes(i) ? ' on' : '')} aria-pressed=${value.includes(i)} title=${P.DOW[i]} onClick=${() => toggle(i)}>${d}</button>`)}</div>
      <div style=${{ display: 'flex', gap: 14, marginTop: 10 }}>${[['Every day', [0, 1, 2, 3, 4, 5, 6]], ['Weekdays', [0, 1, 2, 3, 4]], ['Mon to Sat', [0, 1, 2, 3, 4, 5]]].map(([l, v]) => html`<button key=${l} type="button" className="mono" style=${{ fontSize: 11.5, color: 'var(--fg2)' }} onClick=${() => onChange(v)}>${l}</button>`)}</div></div>`;
  }

  function Habits() {
    const { state, ui, nav, route } = useApp();
    const [tab, setTab] = useState('active');
    const all = state.habits.filter((h) => !h.once);
    const sel = all.find((h) => h.id === route.id) || all.find((h) => h.status === tab) || all[0];
    useEffect(() => { if (sel && sel.status !== tab && route.id) setTab(sel.status); }, [route.id]);
    const list = all.filter((h) => h.status === tab);
    const counts = (s) => all.filter((h) => h.status === s).length;
    return html`<div className="page">
      <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div><span className="eyebrow">Recurring actions</span><h1 className="display" style=${{ fontSize: 'clamp(40px,5.4vw,64px)' }}>Habits</h1><p className="lede">The small repeatable things that move your goals. Changes save as you type.</p></div>
        <button className="btn pri" onClick=${() => ui.openModal({ type: 'habit' })}><${Icon} n="plus" s=${15} w=${2} />New habit <kbd style=${{ background: 'transparent', borderColor: 'rgba(0,0,0,.25)', color: 'inherit' }}>N</kbd></button></div>
      <div className="hx"><div className="hl">
        <${Seg} label="Status" value=${tab} onChange=${setTab} options=${[{ v: 'active', label: `Active ${counts('active')}` }, { v: 'paused', label: `Paused ${counts('paused')}` }, { v: 'archived', label: `Archived ${counts('archived')}` }]} />
        <div style=${{ marginTop: 14 }}>${list.length ? list.map((h) => html`<button key=${h.id} className=${'hi ' + h.status + (sel && sel.id === h.id ? ' on' : '')} onClick=${() => nav('/habits/' + h.id)}>
          <span className="ty" title=${TYPES[h.type].label}>${GLYPH[h.type]}</span><div><span className="t">${h.name}</span><span className="s">${P.scheduleText(h)} · ${P.targetText(h)}</span></div></button>`)
          : html`<p style=${{ color: 'var(--fg2)', padding: '18px 4px' }}>${tab === 'paused' ? 'Nothing is paused.' : tab === 'archived' ? 'Nothing archived. Retired habits keep their history here.' : 'No active habits.'}</p>`}</div></div>
        ${sel ? html`<${Editor} key=${sel.id} hb=${sel} />` : html`<${Empty} title="No habits yet" body="Create your first habit to start checking things off." />`}</div></div>`;
  }

  function Editor({ hb }) {
    const { state, dispatch, toast } = useApp();
    const up = (patch) => dispatch({ type: 'updateHabit', id: hb.id, patch });
    const cons = S.habitConsistency(state, hb.id, state.today, 30), sk = S.streak(state, hb.id, state.today);
    const days = S.lastDays(state.today, 28);
    const setStatus = (status, msg) => { dispatch({ type: 'setStatus', id: hb.id, status, date: state.today }); toast(msg); };
    return html`<div className="ed">
      <div style=${{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><span className="eyebrow">${TYPES[hb.type].label} habit</span>${hb.status !== 'active' ? html`<span className="tag">${hb.status}</span>` : null}</div>
      <input className="title" value=${hb.name} onInput=${(e) => up({ name: e.target.value })} aria-label="Habit name" /><input className="desc" value=${hb.desc || ''} placeholder="Add a short description" onInput=${(e) => up({ desc: e.target.value })} aria-label="Description" />
      <div className="facts" style=${{ gridTemplateColumns: 'repeat(3,1fr)', margin: '28px 0 6px' }}><div><span className="eyebrow">30-day</span><div className="v">${cons.pct}<small>%</small></div></div><div><span className="eyebrow">Streak</span><div className="v">${sk}<small>${sk === 1 ? 'day' : 'days'}</small></div></div><div><span className="eyebrow">Completed</span><div className="v">${cons.done}<small>/ ${cons.total}</small></div></div></div>
      <div className="dots" style=${{ margin: '14px 0 6px' }}>${days.map((d) => { const sch = S.isScheduled(hb, d); return html`<i key=${d} className=${!sch ? 'r' : S.isDone(hb, S.entry(state, d, hb.id)) ? 'd' : 'm'} title=${fmt.short(d)}></i>`; })}</div>
      <label className="fld"><span>Type</span><${Seg} label="Type" value=${hb.type} onChange=${(v) => up({ type: v, ...(v === 'measurable' ? { target: hb.target || 1, unit: hb.unit || 'times', step: hb.step || 1 } : {}) })} options=${Object.entries(TYPES).map(([v, t]) => ({ v, label: t.label }))} /></label>
      ${hb.type === 'measurable' ? html`<div className="grid2" style=${{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        <label className="fld"><span>Daily target</span><input className="in mono" type="number" min="1" value=${hb.target} onInput=${(e) => up({ target: Math.max(1, Number(e.target.value) || 1) })} /></label>
        <label className="fld"><span>Unit</span><input className="in" value=${hb.unit || ''} onInput=${(e) => up({ unit: e.target.value })} /></label>
        <label className="fld"><span>Step size</span><input className="in mono" type="number" min="1" value=${hb.step || 1} onInput=${(e) => up({ step: Math.max(1, Number(e.target.value) || 1) })} /></label></div>` : null}
      ${hb.type === 'observation' ? html`<label className="fld"><span>Measurement unit (optional)</span><input className="in" value=${hb.unit || ''} placeholder="e.g. registrations, ms, errors" onInput=${(e) => up({ unit: e.target.value })} /></label>` : null}
      <div className="grid2"><label className="fld"><span>Category</span><select className="in" value=${hb.category} onChange=${(e) => up({ category: e.target.value })}>${CATS.map((c) => html`<option key=${c}>${c}</option>`)}</select></label>
        <label className="fld"><span>Feeds goal</span><select className="in" value=${hb.goalId || ''} onChange=${(e) => up({ goalId: e.target.value || null })}><option value="">None</option>${state.goals.map((g) => html`<option key=${g.id} value=${g.id}>${g.title}</option>`)}</select></label></div>
      <div className="fld"><span style=${{ display: 'block', font: '500 11px var(--mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--fg2)', marginBottom: 9 }}>Schedule</span><${Schedule} value=${hb.schedule} onChange=${(v) => up({ schedule: v })} /></div>
      <${Section} label="Manage" />
      <div style=${{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        ${hb.status === 'active' ? html`<button className="btn" onClick=${() => setStatus('paused', 'Paused from today. History is kept.')}><${Icon} n="pause" s=${14} />Pause</button><button className="btn" onClick=${() => setStatus('archived', 'Archived. You can restore it any time.')}><${Icon} n="archive" s=${14} />Archive</button>`
        : html`<button className="btn pri" onClick=${() => setStatus('active', hb.status === 'paused' ? 'Resumed from today.' : 'Restored.')}><${Icon} n="play" s=${13} />${hb.status === 'paused' ? 'Resume' : 'Restore'}</button>`}</div></div>`;
  }

  function NewHabit({ onClose }) {
    const { state, dispatch, nav, toast } = useApp();
    const [f, setF] = useState({ name: '', type: 'binary', category: 'Learning', target: 8, unit: 'glasses', schedule: [0, 1, 2, 3, 4, 5, 6], goalId: '', desc: '' });
    const [adv, setAdv] = useState(false); const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
    const ok = f.name.trim().length > 0;
    const create = () => {
      if (!ok) return; const id = PulseStore.nextId('h', state.habits);
      const habit = { id, name: f.name.trim(), desc: f.desc, type: f.type, category: f.category, schedule: f.schedule, goalId: f.goalId || null, start: state.today };
      if (f.type === 'measurable') Object.assign(habit, { target: Math.max(1, Number(f.target) || 1), unit: f.unit, step: 1 }); if (f.type === 'observation') habit.unit = f.unit === 'glasses' ? '' : f.unit;
      dispatch({ type: 'addHabit', habit }); onClose(); nav('/habits/' + id); toast('Habit created. It is on your Today list.');
    };
    return html`<${Modal} title="New habit" onClose=${onClose} footer=${html`<button className="btn ghost" onClick=${onClose}>Cancel</button><button className="btn pri" disabled=${!ok} onClick=${create}>Create habit</button>`}>
      <form onSubmit=${(e) => { e.preventDefault(); create(); }}>
      <label className="fld" style=${{ marginTop: 6 }}><span>What will you do?</span><input data-autofocus className="in" value=${f.name} placeholder="e.g. Practice guitar" onInput=${(e) => set('name', e.target.value)} /></label>
      <div className="fld"><span style=${{ display: 'block', font: '500 11px var(--mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--fg2)', marginBottom: 2 }}>How do you track it?</span>
        ${Object.entries(TYPES).map(([k, t]) => html`<button key=${k} type="button" className=${'opt' + (f.type === k ? ' on' : '')} aria-pressed=${f.type === k} onClick=${() => set('type', k)}><span className="ico"><${Icon} n=${t.ico} s=${17} /></span><span><b>${t.label}</b><small>${t.hint}</small></span></button>`)}</div>
      ${f.type === 'measurable' ? html`<div className="grid2"><label className="fld"><span>Daily target</span><input className="in mono" type="number" min="1" value=${f.target} onInput=${(e) => set('target', e.target.value)} /></label><label className="fld"><span>Unit</span><input className="in" value=${f.unit} onInput=${(e) => set('unit', e.target.value)} /></label></div>` : null}
      <label className="fld"><span>Category</span><${Seg} label="Category" value=${f.category} onChange=${(v) => set('category', v)} options=${CATS.map((c) => ({ v: c, label: c }))} /></label>
      <button type="button" className=${'disc' + (adv ? ' open' : '')} aria-expanded=${adv} onClick=${() => setAdv(!adv)}><${Icon} n="right" s=${14} />More options</button>
      ${adv ? html`<div style=${{ animation: 'rise .25s var(--ease)' }}><div className="fld"><span style=${{ display: 'block', font: '500 11px var(--mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--fg2)', marginBottom: 9 }}>Schedule</span><${Schedule} value=${f.schedule} onChange=${(v) => set('schedule', v)} /></div>
        <label className="fld"><span>Feeds goal</span><select className="in" value=${f.goalId} onChange=${(e) => set('goalId', e.target.value)}><option value="">None</option>${state.goals.map((g) => html`<option key=${g.id} value=${g.id}>${g.title}</option>`)}</select></label>
        <label className="fld"><span>Description</span><input className="in" value=${f.desc} onInput=${(e) => set('desc', e.target.value)} /></label></div>` : null}
      <button type="submit" hidden></button></form><//>`;
  }
  Object.assign(P, { Habits, NewHabit });
})();
