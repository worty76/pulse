(function () {
  const P = window.PUI; const { html, S, Icon, useApp, fmt, CATS, Check, Stepper, Empty, Section, CatDot, scheduleText } = P;
  const { useState, useEffect, useRef, useMemo } = P.hooks;

  function Row({ hb, date }) {
    const { state, dispatch, ui } = useApp();
    const e = S.entry(state, date, hb.id), done = S.isDone(hb, e), val = (e && e.value) || 0;
    const sk = S.streak(state, hb.id, date);
    return html`<li className=${'row' + (done ? ' done' : '')}>
      <${Check} h=${hb} e=${e} onToggle=${() => dispatch({ type: 'toggle', habitId: hb.id, date })} />
      <button className="main-b" onClick=${() => ui.openDrawer(hb.id)} aria-label=${'Open details: ' + hb.name}>
        <span className="nm">${hb.name}</span>
        <span className="ds">${hb.type === 'observation' && e && e.note ? e.note : hb.desc}</span></button>
      <div className="meta">
        ${sk >= 3 ? html`<span className="st" title=${sk + ' day streak'}>${sk}d</span>` : null}
        ${hb.type === 'measurable' ? html`<${Stepper} h=${hb} value=${val} onChange=${(v) => dispatch({ type: 'setValue', habitId: hb.id, date, value: v })} />` : null}
        ${hb.type === 'observation' && e && e.value != null ? html`<span>${e.value.toLocaleString('en-US')} <span className="st">${hb.unit}</span></span>` : null}
      </div></li>`;
  }

  function QuickAdd({ date }) {
    const { state, dispatch, ui, toast } = useApp();
    const [name, setName] = useState(''); const [cat, setCat] = useState('Personal');
    const submit = (ev) => {
      ev.preventDefault(); const n = name.trim(); if (!n) return;
      dispatch({ type: 'addHabit', habit: { name: n, category: cat, type: 'binary', schedule: [], once: date, start: date } });
      setName(''); toast(`Added “${n}” to ${date === state.today ? 'today' : fmt.short(date)}`);
    };
    return html`<form className="qa" onSubmit=${submit}>
      <${Icon} n="plus" s=${16} />
      <input ref=${ui.quickRef} value=${name} onInput=${(e) => setName(e.target.value)} placeholder="Add something for this day…" aria-label="Quick add activity" onKeyDown=${(e) => { if (e.key === 'Escape') e.target.blur(); }} />
      <select value=${cat} onChange=${(e) => setCat(e.target.value)} aria-label="Category">${CATS.map((c) => html`<option key=${c}>${c}</option>`)}</select>
      <kbd>N</kbd></form>`;
  }

  function Strip({ date }) {
    const { state, ui } = useApp();
    const mon = S.addDays(date, -S.dow(date));
    return html`<div className="dnav">
      <button className="ib" aria-label="Previous day" onClick=${() => ui.setViewDate(S.addDays(date, -1))}><${Icon} n="left" s=${16} /></button>
      <div className="strip" role="group" aria-label="Week">${Array.from({ length: 7 }, (_, i) => {
        const d = S.addDays(mon, i), st = S.dayStatus(state, d), pr = S.dayProgress(state, d);
        return html`<button key=${d} className=${'dayb' + (d === date ? ' sel' : '')} onClick=${() => ui.setViewDate(d)} aria-label=${fmt.long(d)} aria-current=${d === state.today ? 'date' : undefined}>
          <span className="w">${fmt.wd1(d)}</span><span className=${'dring' + (st === 'rest' ? ' rest' : st === 'future' ? ' fut' : '')} style=${{ '--p': pr.pct }}></span><span className="n">${fmt.day(d)}</span></button>`; })}</div>
      <button className="ib" aria-label="Next day" onClick=${() => ui.setViewDate(S.addDays(date, 1))}><${Icon} n="right" s=${16} /></button>
      ${date !== state.today ? html`<button className="btn" onClick=${() => ui.setViewDate(state.today)}>Today</button>` : null}</div>`;
  }

  function Today() {
    const { state, ui } = useApp();
    const date = ui.viewDate, isToday = date === state.today, future = date > state.today;
    const list = S.scheduledHabits(state, date);
    const pr = S.dayProgress(state, date);
    const wend = future ? state.today : date, wk = S.weeklyConsistency(state, wend);
    const daily = S.seriesDaily(state, S.addDays(date, 6 - S.dow(date)), 7);
    const hr = new Date().getHours(), greet = hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const left = list.filter((h) => !S.isDone(h, S.entry(state, date, h.id)));
    let head = 'Your day, in motion.';
    if (!isToday) head = future ? 'Planning ahead.' : `Looking back at ${fmt.wd(date)}.`;
    else if (!list.length) head = 'A day to rest.'; else if (pr.pct === 100) head = 'Day complete.'; else if (pr.pct === 0) head = 'A clean slate.'; else if (pr.pct >= 50) head = 'Past halfway.';
    const sub = !list.length ? 'Nothing is scheduled. Add something below if you want to.'
      : isToday ? (pr.pct === 100 ? `${greet}, ${state.profile.name}. Everything is done. Rest well.` : `${greet}, ${state.profile.name}. ${left.length} left, starting with ${left[0].name.toLowerCase()}.`)
      : future ? `${list.length} activities are scheduled for this day.` : `${pr.done} of ${pr.total} were completed. Nothing here to fix, just to notice.`;
    const groups = [...CATS, ...[...new Set(list.map((h) => h.category))].filter((c) => !CATS.includes(c))].map((c) => [c, list.filter((h) => h.category === c)]).filter(([, l]) => l.length);
    const best = daily.reduce((a, b) => (b.pct > a ? b.pct : a), 0);
    return html`<div className="page" key=${date}>
      <header><div className="t-top"><span className="eyebrow">${fmt.mono(date)}</span><${Strip} date=${date} /></div>
        <h1 className="display">${head}</h1>
        <div style=${{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}><p className="lede">${sub}</p>
          <span className="status" style=${{ marginLeft: 'auto' }}><i className=${'pdot' + (pr.done > 0 || isToday ? ' live' : '')}></i>${future ? 'Planned' : isToday ? 'Live' : 'Archived'} · ${pr.done} of ${pr.total}</span></div></header>
      <div className="ov">
        <div><span className="eyebrow">Completed</span><div className="big">${pr.done}<small>/ ${pr.total}</small></div><span className="mono" style=${{ fontSize: 12, color: 'var(--fg3)' }}>activities</span></div>
        <div><span className="eyebrow">Daily completion</span><div className="big">${pr.pct}<small>%</small></div><div className="meter" role="progressbar" aria-valuenow=${pr.pct} aria-valuemin="0" aria-valuemax="100"><i style=${{ width: pr.pct + '%' }}></i></div></div>
        <div><span className="eyebrow">Weekly consistency</span><div className="big">${wk}<small>%</small></div>
          <div className="minibars">${daily.map((d) => html`<b key=${d.date} className=${(d.date === date ? 'hi ' : '') + (d.status === 'rest' ? 'rest' : d.status === 'future' ? 'fut' : '')} style=${{ height: Math.max(3, (d.pct / Math.max(best, 1)) * 44) + 'px' }} title=${fmt.long(d.date) + ' · ' + d.pct + '%'}></b>`)}</div>
          <div className="mb-l">${daily.map((d) => html`<span key=${d.date}>${fmt.wd1(d.date)}</span>`)}</div></div></div>
      <${QuickAdd} date=${date} />
      ${!list.length ? html`<${Empty} title="Nothing scheduled" body="This is a rest day. Rest counts, and it never lowers your consistency." />` : null}
      ${groups.map(([c, l]) => { const d = l.filter((h) => S.isDone(h, S.entry(state, date, h.id))).length;
        return html`<div key=${c}><${Section} label=${html`<span style=${{ display: 'inline-flex', gap: 9, alignItems: 'center' }}><${CatDot} c=${c} />${c}</span>`} count=${`${d} / ${l.length}`} />
          <ul className="list">${l.map((h) => html`<${Row} key=${h.id} hb=${h} date=${date} />`)}</ul></div>`; })}
    </div>`;
  }

  function Drawer() {
    const { state, dispatch, ui, nav } = useApp();
    const hb = state.habits.find((h) => h.id === ui.drawer); const date = ui.viewDate;
    const ref = useRef();
    useEffect(() => { const k = (e) => { if (e.key === 'Escape') ui.closeDrawer(); }; window.addEventListener('keydown', k); ref.current && ref.current.focus(); return () => window.removeEventListener('keydown', k); }, []);
    if (!hb) return null;
    const e = S.entry(state, date, hb.id) || {}, done = S.isDone(hb, e);
    const goal = state.goals.find((g) => g.id === hb.goalId), cons = S.habitConsistency(state, hb.id, state.today, 30), sk = S.streak(state, hb.id, date);
    const days = S.lastDays(date > state.today ? state.today : date, 28);
    const patch = (p) => dispatch({ type: 'setEntry', habitId: hb.id, date, patch: p });
    return html`<${React.Fragment}><div className="scrim" onClick=${ui.closeDrawer}></div>
      <aside className="drawer" role="dialog" aria-label=${hb.name} tabIndex="-1" ref=${ref}>
        <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span className="eyebrow" style=${{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><${CatDot} c=${hb.category} />${hb.category}</span><button className="ib" aria-label="Close" onClick=${ui.closeDrawer}><${Icon} n="x" /></button></div>
        <h2 className="h1" style=${{ fontSize: 30, marginTop: 20 }}>${hb.name}</h2>
        <p className="lede" style=${{ fontSize: 14.5 }}>${hb.desc || 'No description yet.'}</p>
        <div style=${{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '18px 0 4px' }}><span className="tag">${scheduleText(hb)}</span><span className="tag">${hb.type === 'measurable' ? `${hb.target} ${hb.unit}` : P.TYPES[hb.type].label}</span>
          ${goal ? html`<button className="tag blue" onClick=${() => { ui.closeDrawer(); nav('/goals/' + goal.id); }}><${Icon} n="goals" s=${12} />${goal.title}</button>` : null}</div>
        <${Section} label=${fmt.long(date)} />
        <div style=${{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 16 }}>
          <${Check} h=${hb} e=${e} onToggle=${() => dispatch({ type: 'toggle', habitId: hb.id, date })} />
          <span style=${{ fontWeight: 500 }}>${done ? 'Completed' : 'Not completed yet'}</span>
          ${hb.type === 'measurable' ? html`<span style=${{ marginLeft: 'auto' }}><${Stepper} h=${hb} big=${true} value=${e.value || 0} onChange=${(v) => dispatch({ type: 'setValue', habitId: hb.id, date, value: v })} /></span>` : null}</div>
        ${hb.type === 'observation' ? html`<div style=${{ marginTop: 6 }}>
          <label className="fld"><span>Measurement${hb.unit ? ' · ' + hb.unit : ''}</span><input className="in mono" type="number" inputMode="decimal" value=${e.value ?? ''} onInput=${(ev) => patch({ value: ev.target.value === '' ? null : Number(ev.target.value), done: true })} /></label>
          <label className="fld"><span>Notes</span><textarea className="in" rows="3" value=${e.note || ''} placeholder="What did you see?" onInput=${(ev) => patch({ note: ev.target.value, done: true })}></textarea></label>
          <label className="fld"><span>Supporting details</span><input className="in" value=${e.detail || ''} placeholder="Link, dashboard, ticket…" onInput=${(ev) => patch({ detail: ev.target.value })} /></label></div>`
        : html`<label className="fld"><span>Note for this day</span><textarea className="in" rows="2" value=${e.note || ''} placeholder="Optional" onInput=${(ev) => patch({ note: ev.target.value })}></textarea></label>`}
        <${Section} label="Last 28 days" count=${`${cons.pct}% · 30d`} />
        <div className="dots" style=${{ marginTop: 16 }}>${days.map((d) => { const sch = S.isScheduled(hb, d); const dn = S.isDone(hb, S.entry(state, d, hb.id)); return html`<i key=${d} className=${!sch ? 'r' : dn ? 'd' : 'm'} title=${fmt.short(d)}></i>`; })}</div>
        <div style=${{ display: 'flex', gap: 28, marginTop: 20 }}><div><span className="eyebrow">Streak</span><div className="mono" style=${{ fontSize: 22, marginTop: 8 }}>${sk} days</div></div><div><span className="eyebrow">Done</span><div className="mono" style=${{ fontSize: 22, marginTop: 8 }}>${cons.done} / ${cons.total}</div></div></div>
        <div style=${{ marginTop: 28 }}><button className="btn" onClick=${() => { ui.closeDrawer(); nav('/habits/' + hb.id); }}>Edit habit<${Icon} n="arrow" s=${14} /></button></div>
      </aside><//>`;
  }
  Object.assign(P, { Today, Drawer });
})();
