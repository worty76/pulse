(function () {
  const P = window.PUI; const { html, S, Icon, useApp, fmt, Check, Empty, Section } = P;
  const { useState } = P.hooks;
  const STATUS_TEXT = { done: 'Everything done', partial: 'Partly done', missed: 'A quiet day', rest: 'Rest day', open: 'Still open', future: 'Planned' };

  function History() {
    const { state, dispatch, ui, nav, route } = useApp();
    const init = route.id && /^\d{4}-\d{2}-\d{2}$/.test(route.id) ? route.id : state.today;
    const [sel, setSel] = useState(init);
    const [ym, setYm] = useState({ y: +init.slice(0, 4), m: +init.slice(5, 7) });
    const cells = S.monthCells(ym.y, ym.m);
    const shift = (n) => { let m = ym.m + n, y = ym.y; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } setYm({ y, m }); };
    const pick = (d) => { setSel(d); const m = { y: +d.slice(0, 4), m: +d.slice(5, 7) }; if (m.y !== ym.y || m.m !== ym.m) setYm(m); };
    const mdays = cells.filter((c) => c.inMonth && c.date <= state.today).map((c) => c.date);
    const counts = mdays.reduce((a, d) => { const s = S.dayStatus(state, d); a[s] = (a[s] || 0) + 1; return a; }, {});
    const mrate = (() => { let d = 0, t = 0; mdays.forEach((x) => { const p = S.dayProgress(state, x); d += p.done; t += p.total; }); return t ? Math.round((d / t) * 100) : 0; })();
    const pr = S.dayProgress(state, sel), st = S.dayStatus(state, sel), list = S.scheduledHabits(state, sel), future = sel > state.today;
    const jr = state.journal.filter((j) => j.date === sel);
    const onKey = (e) => { const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }; if (map[e.key] && e.target.classList.contains('cd')) { e.preventDefault(); pick(S.addDays(sel, map[e.key])); setTimeout(() => document.querySelector('.cd.sel') && document.querySelector('.cd.sel').focus(), 30); } };
    return html`<div className="page">
      <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div><span className="eyebrow">${mdays.length} days so far · ${mrate}% completed</span><h1 className="display" style=${{ fontSize: 'clamp(40px,5.4vw,64px)' }}>${fmt.month(ym.y, ym.m)}</h1></div>
        <div className="dnav"><button className="ib" aria-label="Previous month" onClick=${() => shift(-1)}><${Icon} n="left" s=${16} /></button><button className="btn" onClick=${() => { pick(state.today); setYm({ y: +state.today.slice(0, 4), m: +state.today.slice(5, 7) }); }}>Today</button><button className="ib" aria-label="Next month" onClick=${() => shift(1)}><${Icon} n="right" s=${16} /></button></div></div>
      <div className="hist"><div>
        <div className="cal" role="grid" aria-label=${fmt.month(ym.y, ym.m)} onKeyDown=${onKey}>${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => html`<div key=${i} className="wd" role="columnheader">${d}</div>`)}
          ${cells.map((c) => { const s = S.dayStatus(state, c.date), p = S.dayProgress(state, c.date);
            return html`<button key=${c.date} role="gridcell" tabIndex=${c.date === sel ? 0 : -1} className=${'cd' + (c.inMonth ? '' : ' out') + (c.date === sel ? ' sel' : '') + (c.date === state.today ? ' today' : '') + (s === 'future' ? ' fut' : '') + (s === 'rest' ? ' rest' : '')} style=${{ '--p': s === 'future' ? 0 : p.pct }}
              aria-label=${`${fmt.long(c.date)}: ${STATUS_TEXT[s]}${p.total ? `, ${p.done} of ${p.total}` : ''}`} aria-selected=${c.date === sel} onClick=${() => pick(c.date)} onDoubleClick=${() => { ui.setViewDate(c.date); nav('/today'); }}>
              <span className="n">${fmt.day(c.date)}</span>${s === 'future' ? null : html`<span className="ic"><i className=${'ci ' + s} style=${{ '--p': p.pct }}></i></span>`}</button>`; })}</div>
        <div className="legend"><span><i className="ci done"></i>Complete</span><span><i className="ci partial" style=${{ '--p': 55 }}></i>Partial</span><span><i className="ci missed"></i>Quiet</span><span><i className="ci rest" style=${{ margin: 0 }}></i>Rest or unscheduled</span></div>
        <p className="lede" style=${{ marginTop: 26, fontSize: 14 }}>${counts.done || 0} complete, ${counts.partial || 0} partial, ${counts.missed || 0} quiet and ${counts.rest || 0} rest days this month. Double-click a day to open it on Today.</p></div>
      <aside className="dp"><span className="eyebrow">${fmt.mono(sel)}</span>
        <div className="big">${future ? '–' : pr.pct}<small>${future ? '' : '%'}</small></div>
        <p className="lede" style=${{ fontSize: 15 }}>${STATUS_TEXT[st]}${pr.total ? ` · ${pr.done} of ${pr.total} activities` : ''}${st === 'missed' ? '. Nothing recorded, and that is fine.' : ''}</p>
        <div style=${{ display: 'flex', gap: 8, margin: '16px 0 0' }}><button className="btn" onClick=${() => { ui.setViewDate(sel); nav('/today'); }}>Open on Today<${Icon} n="arrow" s=${14} /></button></div>
        <${Section} label="Activities" count=${list.length} />
        ${list.length ? list.map((hb) => { const e = S.entry(state, sel, hb.id), done = S.isDone(hb, e);
          return html`<div key=${hb.id} className=${'row' + (done ? ' done' : '')} style=${{ gridTemplateColumns: '30px 1fr auto', padding: '11px 0', margin: 0 }}>
            ${future ? html`<i className="chk" style=${{ opacity: .4 }}></i>` : html`<${Check} h=${hb} e=${e} onToggle=${() => dispatch({ type: 'toggle', habitId: hb.id, date: sel })} />`}
            <div style=${{ minWidth: 0 }}><span className="nm" style=${{ fontSize: 14.5 }}>${hb.name}</span>${e && e.note ? html`<span className="ds">${e.note}</span>` : null}</div>
            <span className="meta">${hb.type === 'measurable' ? `${(e && e.value) || 0}/${hb.target}` : hb.type === 'observation' && e && e.value != null ? e.value.toLocaleString('en-US') : ''}</span></div>`; })
          : html`<p style=${{ color: 'var(--fg2)', marginTop: 14 }}>Nothing was scheduled. Rest days are part of the plan.</p>`}
        ${!future ? html`<${Section} label="Note for the day" /><textarea className="in" style=${{ marginTop: 14 }} rows="3" placeholder="How did it go?" value=${state.dayNotes[sel] || ''} onInput=${(e) => dispatch({ type: 'setDayNote', date: sel, text: e.target.value })} aria-label="Day note"></textarea>` : null}
        ${jr.length ? html`<${Section} label="Journal" />${jr.map((j) => html`<button key=${j.id} className="link-row" style=${{ gridTemplateColumns: '1fr 20px' }} onClick=${() => nav('/journal/' + j.id)}><span className="nm">${j.title || 'Untitled'}</span><${Icon} n="arrow" s=${14} /></button>`)}` : null}
      </aside></div></div>`;
  }
  Object.assign(P, { History });
})();
