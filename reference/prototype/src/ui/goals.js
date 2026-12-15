(function () {
  const P = window.PUI; const { html, S, Icon, useApp, fmt, CATS, Modal, Segments, Empty, Section, CatDot } = P;
  const { useState, useMemo } = P.hooks;

  const contrib = (state, goal, from, to) => {
    const h = state.habits.find((x) => x.id === goal.driver); let n = 0;
    for (let d = from; d <= to; d = S.addDays(d, 1)) { const e = S.entry(state, d, h.id); if (e) n += h.type === 'measurable' ? e.value || 0 : e.done ? 1 : 0; }
    return n;
  };
  const statusTag = (st) => html`<span className=${'tag ' + (st === 'Ahead of pace' || st === 'Complete' ? 'lime' : st === 'On pace' ? 'blue' : '')}>${st}</span>`;

  function Goals() {
    const { state, nav, ui, route } = useApp();
    if (route.id) return html`<${Detail} id=${route.id} />`;
    return html`<div className="page">
      <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div><span className="eyebrow">Long-term outcomes</span><h1 className="display" style=${{ fontSize: 'clamp(40px,5.4vw,64px)' }}>Goals</h1><p className="lede">Each goal is fed by one habit. Your daily check-ins move the bar, so there is nothing to update by hand.</p></div>
        <button className="btn pri" onClick=${() => ui.openModal({ type: 'goal' })}><${Icon} n="plus" s=${15} w=${2} />New goal <kbd style=${{ background: 'transparent', borderColor: 'rgba(0,0,0,.25)', color: 'inherit' }}>N</kbd></button></div>
      <div style=${{ marginTop: 34, borderTop: '1px solid var(--line)' }}>${state.goals.length ? state.goals.map((g) => {
        const p = S.goalProgress(state, g.id), st = S.goalStatus(p);
        return html`<button key=${g.id} className="goal" onClick=${() => nav('/goals/' + g.id)}>
          <div><span className="eyebrow" style=${{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><${CatDot} c=${g.category} />${g.category}</span><h2 className="gt">${g.title}</h2><p className="gd">${g.desc}</p></div>
          <div><div className="gnum">${p.current.toLocaleString('en-US')}<small>/ ${g.target.toLocaleString('en-US')} ${g.unit}</small></div><${Segments} current=${p.current} target=${g.target} expected=${p.expected} />
            <span className="mono" style=${{ fontSize: 11.5, color: 'var(--fg2)' }}>${p.pct}% complete</span></div>
          <div className="gside">${statusTag(st)}<span className="mono" style=${{ fontSize: 11.5, color: 'var(--fg2)' }}>DUE ${fmt.full(g.deadline).toUpperCase()}</span><span className="mono" style=${{ fontSize: 11.5, color: 'var(--fg3)' }}>${p.daysLeft} DAYS LEFT</span></div></button>`; })
        : html`<${Empty} title="No goals yet" body="A goal is an outcome. Start with one, then attach the habit that moves it." action=${html`<button className="btn pri" onClick=${() => ui.openModal({ type: 'goal' })}>Create a goal</button>`} />`}</div></div>`;
  }

  function Detail({ id }) {
    const { state, nav } = useApp();
    const g = state.goals.find((x) => x.id === id);
    if (!g) return html`<div className="page"><${Empty} title="Goal not found" body="It may have been removed." action=${html`<button className="btn" onClick=${() => nav('/goals')}>Back to goals</button>`} /></div>`;
    const p = S.goalProgress(state, g.id), st = S.goalStatus(p), driver = state.habits.find((h) => h.id === g.driver);
    const remaining = Math.max(0, g.target - p.current), need = remaining / p.weeksLeft;
    const last28 = contrib(state, g, S.addDays(state.today, -27), state.today), rate = last28 / 28;
    const finish = rate > 0 && remaining > 0 ? S.addDays(state.today, Math.ceil(remaining / rate)) : null;
    const weeks = Array.from({ length: 8 }, (_, k) => { const e = S.addDays(state.today, -7 * (7 - k)); return { e, v: contrib(state, g, S.addDays(e, -6), e) }; }).filter((w, i, a) => w.e >= g.start || i === a.length - 1);
    const mx = Math.max(1, ...weeks.map((w) => w.v));
    const linked = state.habits.filter((h) => h.goalId === g.id || h.id === g.driver);
    const recent = []; for (let d = state.today; d >= g.start && recent.length < 6; d = S.addDays(d, -1)) { const v = contrib(state, g, d, d); if (v) recent.push([d, v]); }
    return html`<div className="page"><button className="back" onClick=${() => nav('/goals')}><${Icon} n="left" s=${14} />All goals</button>
      <div style=${{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}><span className="eyebrow" style=${{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><${CatDot} c=${g.category} />${g.category} · started ${fmt.short(g.start)}</span>${statusTag(st)}</div>
      <h1 className="display" style=${{ fontSize: 'clamp(34px,5vw,60px)' }}>${g.title}</h1><p className="lede">${g.desc}</p>
      <div style=${{ marginTop: 40 }}><div className="gnum" style=${{ fontSize: 72 }}>${p.current.toLocaleString('en-US')}<small>/ ${g.target.toLocaleString('en-US')} ${g.unit}</small></div><${Segments} current=${p.current} target=${g.target} expected=${p.expected} /></div>
      <div className="facts">
        <div><span className="eyebrow">Complete</span><div className="v">${p.pct}<small>%</small></div></div>
        <div><span className="eyebrow">Remaining</span><div className="v">${remaining.toLocaleString('en-US')}<small>${g.unit}</small></div></div>
        <div><span className="eyebrow">Needed pace</span><div className="v">${need >= 10 ? Math.round(need) : need.toFixed(1)}<small>/ week</small></div></div>
        <div><span className="eyebrow">Deadline</span><div className="v" style=${{ fontSize: 24, paddingTop: 5 }}>${fmt.short(g.deadline)}<small>${g.deadline.slice(0, 4)} · ${p.daysLeft}d</small></div></div></div>
      <p className="note"><b>${p.paceDelta >= 0 ? `${Math.abs(p.paceDelta).toFixed(0)} ${g.unit} ahead of an even pace.` : `${Math.abs(p.paceDelta).toFixed(0)} ${g.unit} behind an even pace.`}</b> ${finish ? `At your last four weeks' rate you would finish around ${fmt.full(finish)}${finish <= g.deadline ? `, ${S.diffDays(finish, g.deadline)} days before the deadline.` : `, ${S.diffDays(g.deadline, finish)} days after the deadline. A small nudge to the weekly rhythm closes that.`}` : remaining === 0 ? 'The goal is complete.' : 'Log a few days to see a projection.'}</p>
      <${Section} label="Activities feeding this goal" count=${linked.length} />
      ${linked.map((h) => { const c = S.habitConsistency(state, h.id, state.today, 30);
        return html`<button key=${h.id} className="link-row" onClick=${() => nav('/habits/' + h.id)}><div><span className="nm">${h.name}</span><span className="sub">${P.scheduleText(h)}${h.id === g.driver ? ' · drives the progress bar' : ''}</span></div>
          <div className="meter" title=${c.pct + '% in 30 days'}><i style=${{ width: c.pct + '%' }}></i></div><span className="mono" style=${{ fontSize: 12, color: 'var(--fg2)' }}>${c.pct}% · 30d</span><span className="mono" style=${{ fontSize: 12, color: 'var(--fg3)', textAlign: 'right' }}>${S.streak(state, h.id, state.today)}d</span></button>`; })}
      <${Section} label=${`How daily execution adds up · ${g.unit} per week`} />
      <div className="cols" style=${{ height: 140 }}>${weeks.map((w, i) => html`<div key=${w.e} className=${'c' + (i === weeks.length - 1 ? ' hi' : '')}><em>${w.v}</em><b style=${{ height: Math.max(3, (w.v / mx) * 100) + '%' }}></b><span>${fmt.short(w.e).toUpperCase()}</span></div>`)}</div>
      <${Section} label="Recent contributions" />
      ${recent.length ? recent.map(([d, v]) => html`<div key=${d} style=${{ display: 'flex', justifyContent: 'space-between', padding: '13px 0', borderBottom: '1px solid var(--line)' }}><span>${fmt.long(d)}</span><span className="mono" style=${{ color: 'var(--lime-text)' }}>+${v} ${g.unit}</span></div>`) : html`<p className="lede" style=${{ marginTop: 14 }}>No contributions yet. Complete ${driver.name.toLowerCase()} to start.</p>`}</div>`;
  }

  function NewGoal({ onClose }) {
    const { state, dispatch, nav, toast } = useApp();
    const habits = state.habits.filter((h) => !h.once && h.status === 'active');
    const [f, setF] = useState({ title: '', desc: '', category: 'Learning', target: 30, unit: 'sessions', deadline: S.addDays(state.today, 90), driver: (habits.find((h) => h.category === 'Learning') || habits[0] || {}).id });
    const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
    const err = !f.title.trim() ? 'Give the goal a title.' : !(f.target > 0) ? 'Target must be above zero.' : f.deadline <= state.today ? 'Pick a deadline in the future.' : !f.driver ? 'Choose the habit that moves this goal.' : '';
    const create = () => {
      if (err) return; const id = PulseStore.nextId('g', state.goals);
      dispatch({ type: 'addGoal', goal: { ...f, title: f.title.trim(), target: Number(f.target), driver: f.driver } });
      const hb = state.habits.find((h) => h.id === f.driver); if (hb && !hb.goalId) dispatch({ type: 'updateHabit', id: hb.id, patch: { goalId: id } });
      onClose(); nav('/goals/' + id); toast('Goal created');
    };
    return html`<${Modal} title="New goal" onClose=${onClose} footer=${html`<button className="btn ghost" onClick=${onClose}>Cancel</button><button className="btn pri" disabled=${!!err} onClick=${create}>Create goal</button>`}>
      <form onSubmit=${(e) => { e.preventDefault(); create(); }}>
      <label className="fld"><span>Outcome</span><input data-autofocus className="in" value=${f.title} placeholder="e.g. Read twelve books this year" onInput=${(e) => set('title', e.target.value)} /></label>
      <label className="fld"><span>Why it matters</span><textarea className="in" rows="2" value=${f.desc} onInput=${(e) => set('desc', e.target.value)}></textarea></label>
      <div className="grid2"><label className="fld"><span>Target</span><input className="in mono" type="number" min="1" value=${f.target} onInput=${(e) => set('target', e.target.value)} /></label>
        <label className="fld"><span>Unit</span><input className="in" value=${f.unit} onInput=${(e) => set('unit', e.target.value)} /></label>
        <label className="fld"><span>Deadline</span><input className="in mono" type="date" min=${S.addDays(state.today, 1)} value=${f.deadline} onInput=${(e) => set('deadline', e.target.value)} /></label>
        <label className="fld"><span>Category</span><select className="in" value=${f.category} onChange=${(e) => set('category', e.target.value)}>${CATS.map((c) => html`<option key=${c}>${c}</option>`)}</select></label></div>
      <label className="fld"><span>Progress comes from</span><select className="in" value=${f.driver} onChange=${(e) => set('driver', e.target.value)}>${habits.map((h) => html`<option key=${h.id} value=${h.id}>${h.name}</option>`)}</select></label>
      <p style=${{ color: err ? 'var(--fg2)' : 'var(--fg3)', fontSize: 13, margin: '14px 0 0', minHeight: 20 }}>${err || 'Every completed check-in on that habit adds to the goal.'}</p><button type="submit" hidden></button></form><//>`;
  }
  Object.assign(P, { Goals, NewGoal });
})();
