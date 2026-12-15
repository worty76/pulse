(function () {
  const P = window.PUI; const { html, S, Icon, useApp, fmt, CAT_COLOR, Section, CatDot } = P;

  function Line({ values }) {
    const n = values.length, X = (i) => (i / (n - 1)) * 100, Y = (v) => 92 - v * 0.84;
    const pts = values.map((v, i) => `${X(i)},${Y(v)}`);
    const last = values[n - 1];
    return html`<div className="lc" role="img" aria-label=${`Weekly completion, latest ${last}%`}><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--lime)" stopOpacity=".22" /><stop offset="1" stopColor="var(--lime)" stopOpacity="0" /></linearGradient></defs>
      ${[25, 50, 75].map((g) => html`<line key=${g} className="gl" x1="0" x2="100" y1=${Y(g)} y2=${Y(g)} />`)}
      <polygon className="ar" points=${`0,100 ${pts.join(' ')} 100,100`} /><polyline className="ln" points=${pts.join(' ')} /></svg>
      <span className="pt" style=${{ left: '100%', top: Y(last) + '%' }}></span></div>`;
  }
  function Spark({ series, target }) {
    const n = series.length, mx = Math.max(target * 1.25, ...series.map((s) => s.value || 0));
    const d = series.map((s, i) => (s.scheduled ? `${(i / (n - 1)) * 100} ${38 - ((s.value || 0) / mx) * 34}` : null)).filter(Boolean).map((p, i) => (i ? 'L' : 'M') + p).join(' ');
    return html`<svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="30 day trend"><line className="tg" x1="0" x2="100" y1=${38 - (target / mx) * 34} y2=${38 - (target / mx) * 34} /><path className="ln" d=${d} /></svg>`;
  }

  function Insights() {
    const { state, nav } = useApp(); const end = state.today;
    const week = S.seriesDaily(state, end, 7), wk = S.weeklyConsistency(state, end);
    const weekly = S.weeklySeries(state, end, 10), now7 = S.weeklyConsistency(state, S.addDays(end, -1)), prev = S.weeklyConsistency(state, S.addDays(end, -8));
    const heat = S.heat(state, end, 11), cats = S.categoryShare(state, end, 30), best = S.bestWeekday(state, end);
    const habits = state.habits.filter((h) => !h.once && h.status === 'active').map((h) => ({ h, c: S.habitConsistency(state, h.id, end, 30), s: S.streak(state, h.id, end) })).sort((a, b) => b.c.pct - a.c.pct);
    const meas = ['h9', 'h6', 'h8'].map((id) => state.habits.find((h) => h.id === id)).filter(Boolean);
    const catOrder = P.CATS.map((c) => cats.find((x) => x.category === c)).filter(Boolean);
    const hc = heat.reduce((a, c) => { if (c.status === 'done') a.done++; else if (c.status === 'partial') a.partial++; else if (c.status === 'rest' && c.date >= '2026-10-01') a.rest++; return a; }, { done: 0, partial: 0, rest: 0 });
    const lvl = (c) => (c.status === 'future' ? 'f' : c.status === 'rest' ? 'r' : c.pct >= 100 ? 'l4' : c.pct >= 70 ? 'l3' : c.pct >= 40 ? 'l2' : c.pct > 0 ? 'l1' : '');
    return html`<div className="page"><span className="eyebrow">Since October</span><h1 className="display" style=${{ fontSize: 'clamp(40px,5.4vw,64px)' }}>Insights</h1>
      <p className="note" style=${{ marginTop: 0 }}><b>${fmt.wd(S.addDays('2026-12-14', best.index))}s are your steadiest day,</b> at ${best.pct}% completed. The last seven days are ${now7 >= prev ? 'up' : 'down'} ${Math.abs(now7 - prev)} points on the seven before. ${now7 >= prev ? 'The rhythm is holding.' : 'Weeks vary, and one soft week says little.'}</p>
      <div className="ins">
        <div><${Section} label="Last 7 days" count=${wk + '%'} />
          <div className="cols">${week.map((d) => html`<div key=${d.date} className=${'c' + (d.date === end ? ' hi' : '') + (d.status === 'rest' ? ' rest' : '')}><em>${d.status === 'rest' || d.status === 'future' ? '' : d.pct}</em><b style=${{ height: d.status === 'future' ? '3px' : Math.max(3, d.pct) + '%', opacity: d.status === 'future' ? 0.4 : 1 }}></b><span>${fmt.wd1(d.date)}</span></div>`)}</div></div>
        <div><${Section} label="Weekly trend" count="10 weeks" /><${Line} values=${weekly.map((w) => w.pct)} /><div className="lx"><span>${fmt.short(weekly[0].start).toUpperCase()}</span><span>${fmt.short(weekly[5].start).toUpperCase()}</span><span>THIS WEEK</span></div></div>
        <div className="full"><${Section} label="Every day, since October" /><div className="heatw"><div className="heat" role="img" aria-label="Completion heatmap">${heat.map((c) => html`<i key=${c.date} className=${lvl(c) + (c.date === end ? ' sel' : '')} title=${`${fmt.short(c.date)} · ${c.status === 'rest' ? 'rest' : c.pct + '%'}`}></i>`)}</div>
          <div className="heat-s"><div className="hs"><span className="eyebrow">Complete days</span><b>${hc.done}</b></div><div className="hs"><span className="eyebrow">Partial days</span><b>${hc.partial}</b></div><div className="hs"><span className="eyebrow">Rest days</span><b>${hc.rest}</b></div>
            <div className="heat-k"><span className="mono">Less</span><i style=${{ background: 'var(--bg3)' }}></i><i className="l1"></i><i className="l2"></i><i className="l3"></i><i className="l4"></i><span className="mono">More</span></div></div></div></div>
        <div><${Section} label="Habit consistency" count="30 days" />${habits.map(({ h, c, s }) => html`<button key=${h.id} className="bar-row" style=${{ width: '100%', textAlign: 'left' }} onClick=${() => nav('/habits/' + h.id)}><span className="nm">${h.name}</span><div className="meter"><i style=${{ width: c.pct + '%' }}></i></div><span className="v">${c.pct}%</span></button>`)}</div>
        <div><${Section} label="Goal progress" />${state.goals.map((g) => { const p = S.goalProgress(state, g.id); return html`<button key=${g.id} className="bar-row" style=${{ width: '100%', textAlign: 'left' }} onClick=${() => nav('/goals/' + g.id)}><span className="nm">${g.title}</span><div className="meter"><i style=${{ width: p.pct + '%', background: 'var(--blue)' }}></i></div><span className="v">${p.pct}%</span></button>`; })}
          <${Section} label="Where the effort went" count="30 days" />
          <div className="stack" role="img" aria-label="Category distribution">${catOrder.map((c) => html`<i key=${c.category} style=${{ flex: c.count, background: CAT_COLOR[c.category] }}></i>`)}</div>
          <div className="cat-l">${catOrder.map((c) => html`<div key=${c.category}><${CatDot} c=${c.category} /> ${c.category}<b>${c.pct}%</b></div>`)}</div></div>
        <div className="full"><${Section} label="Measurable trends" count="30 days · dashed line is target" />
          ${meas.map((h) => { const sr = S.measurableSeries(state, h.id, end, 30), vals = sr.filter((x) => x.value != null), avg = vals.slice(-7).reduce((a, b) => a + b.value, 0) / Math.max(1, vals.slice(-7).length);
            return html`<div key=${h.id} className="spark"><div><span style=${{ fontWeight: 500 }}>${h.name}</span><span style=${{ display: 'block', color: 'var(--fg2)', fontSize: 13 }}>Target ${h.target} ${h.unit} a day</span></div><${Spark} series=${sr} target=${h.target} /><div className="mono" style=${{ textAlign: 'right', fontSize: 13 }}>${avg.toFixed(1)}<span style=${{ display: 'block', color: 'var(--fg3)', fontSize: 11 }}>7d avg</span></div></div>`; })}</div>
      </div></div>`;
  }
  Object.assign(P, { Insights });
})();
