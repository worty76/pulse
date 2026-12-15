'use client';
import { useRouter } from 'next/navigation';
import { useInsights } from '../lib/api/hooks';
import { CATS, CAT_COLOR, DOW, MON, fmt } from '../lib/ui/format';
import type { Insights as InsightsData } from '../lib/api/client';
import { CatDot, Section } from './ui';
import { LoadError, Loading } from './states';

function Line({ values }: { values: number[] }) {
  const n = values.length, X = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 100), Y = (v: number) => 92 - v * 0.84;
  const pts = values.map((v, i) => `${X(i)},${Y(v)}`);
  const last = values[n - 1] ?? 0;
  return (
    <div className="lc" role="img" aria-label={`Weekly completion, latest ${last}%`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--lime)" stopOpacity=".22" /><stop offset="1" stopColor="var(--lime)" stopOpacity="0" /></linearGradient></defs>
        {[25, 50, 75].map((g) => <line key={g} className="gl" x1="0" x2="100" y1={Y(g)} y2={Y(g)} />)}
        <polygon className="ar" points={`0,100 ${pts.join(' ')} 100,100`} /><polyline className="ln" points={pts.join(' ')} />
      </svg>
      <span className="pt" style={{ left: '100%', top: Y(last) + '%' }} />
    </div>
  );
}

function Spark({ series, target }: { series: { scheduled: boolean; value: number | null }[]; target: number }) {
  const n = series.length, mx = Math.max(target * 1.25, ...series.map((s) => s.value || 0));
  const d = series.map((s, i) => (s.scheduled ? `${(i / (n - 1)) * 100} ${38 - ((s.value || 0) / mx) * 34}` : null)).filter(Boolean).map((p, i) => (i ? 'L' : 'M') + p).join(' ');
  const ty = 38 - (target / mx) * 34;
  return <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="30 day trend"><line className="tg" x1="0" x2="100" y1={ty} y2={ty} /><path className="ln" d={d} /></svg>;
}

const lvl = (c: InsightsData['heat'][number]) => (c.status === 'future' ? 'f' : c.status === 'rest' ? 'r' : c.pct >= 100 ? 'l4' : c.pct >= 70 ? 'l3' : c.pct >= 40 ? 'l2' : c.pct > 0 ? 'l1' : '');

export function Insights() {
  const router = useRouter();
  const q = useInsights();
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <Loading />;
  const ins = q.data, end = ins.today;
  const { current: now7, previous: prev } = ins.trend;
  const best = ins.bestWeekday;
  const categories = ins.categories ?? [];
  const catOrder = [...CATS, ...categories.map((c) => c.category).filter((c) => !CATS.includes(c))]
    .map((c) => categories.find((x) => x.category === c)).filter((x): x is NonNullable<typeof x> => !!x);
  const hc = (ins.heat ?? []).reduce((a, c) => {
    if (c.status === 'done') a.done++; else if (c.status === 'partial') a.partial++; else if (c.status === 'rest' && c.date >= ins.since) a.rest++;
    return a;
  }, { done: 0, partial: 0, rest: 0 });
  const sinceLabel = 'Since ' + MON[+ins.since.slice(5, 7) - 1];
  const habits = [...(ins.habits ?? [])].sort((a, b) => b.consistency.pct - a.consistency.pct);
  const wk = ins.weekly ?? [];
  return (
    <div className="page">
      <span className="eyebrow">{sinceLabel}</span>
      <h1 className="display" style={{ fontSize: 'clamp(40px,5.4vw,64px)' }}>Insights</h1>
      <p className="note" style={{ marginTop: 0 }}>
        {hc.done === 0 && hc.partial === 0 ? (
          <>No check-ins recorded yet. Add an activity in Today and complete your first check-in to start seeing patterns here.</>
        ) : (
          <><b>{DOW[best.index]}s are your steadiest day,</b> at {best.pct}% completed. The last seven days are {now7 >= prev ? 'up' : 'down'} {Math.abs(now7 - prev)} points on the seven before. {now7 >= prev ? 'The rhythm is holding.' : 'Weeks vary, and one soft week says little.'}</>
        )}
      </p>
      <div className="ins">
        <div>
          <Section label="Last 7 days" count={ins.weeklyConsistency + '%'} />
          <div className="cols">
            {(ins.week ?? []).map((d) => (
              <div key={d.date} className={'c' + (d.date === end ? ' hi' : '') + (d.status === 'rest' ? ' rest' : '')}>
                <em>{d.status === 'rest' || d.status === 'future' ? '' : d.pct}</em>
                <b style={{ height: d.status === 'future' ? '3px' : Math.max(3, d.pct) + '%', opacity: d.status === 'future' ? 0.4 : 1 }} /><span>{fmt.wd1(d.date)}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <Section label="Weekly trend" count={`${wk.length} weeks`} />
          <Line values={wk.map((w) => w.pct)} />
          {wk.length ? <div className="lx"><span>{fmt.short(wk[0].start).toUpperCase()}</span><span>{fmt.short(wk[Math.floor(wk.length / 2)].start).toUpperCase()}</span><span>THIS WEEK</span></div> : null}
        </div>
        <div className="full">
          <Section label={`Every day, ${sinceLabel.toLowerCase()}`} />
          <div className="heatw">
            <div className="heat" role="img" aria-label="Completion heatmap">
              {(ins.heat ?? []).map((c) => <i key={c.date} className={lvl(c) + (c.date === end ? ' sel' : '')} title={`${fmt.short(c.date)} · ${c.status === 'rest' ? 'rest' : c.pct + '%'}`} />)}
            </div>
            <div className="heat-s">
              <div className="hs"><span className="eyebrow">Complete days</span><b>{hc.done}</b></div>
              <div className="hs"><span className="eyebrow">Partial days</span><b>{hc.partial}</b></div>
              <div className="hs"><span className="eyebrow">Rest days</span><b>{hc.rest}</b></div>
              <div className="heat-k"><span className="mono">Less</span><i style={{ background: 'var(--bg3)' }} /><i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" /><span className="mono">More</span></div>
            </div>
          </div>
        </div>
        <div>
          <Section label="Habit consistency" count="30 days" />
          {habits.length === 0 ? <p className="empty-hint">No activities yet.</p> : habits.map((h) => (
            <button key={h.id} className="bar-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => router.push('/app/habits/' + h.id)}>
              <span className="nm">{h.name}</span><div className="meter"><i style={{ width: h.consistency.pct + '%' }} /></div><span className="v">{h.consistency.pct}%</span>
            </button>
          ))}
        </div>
        <div>
          <Section label="Goal progress" />
          {(ins.goals ?? []).length === 0 ? <p className="empty-hint">No goals yet.</p> : (ins.goals ?? []).map((g) => (
            <button key={g.id} className="bar-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => router.push('/app/goals/' + g.id)}>
              <span className="nm">{g.title}</span><div className="meter"><i style={{ width: g.progress.pct + '%', background: 'var(--blue)' }} /></div><span className="v">{g.progress.pct}%</span>
            </button>
          ))}
          <Section label="Where the effort went" count="30 days" />
          <div className="stack" role="img" aria-label="Category distribution">{catOrder.map((c) => <i key={c.category} style={{ flex: c.count, background: CAT_COLOR[c.category] }} />)}</div>
          <div className="cat-l">{catOrder.map((c) => <div key={c.category}><CatDot c={c.category} /> {c.category}<b>{c.pct}%</b></div>)}</div>
        </div>
        {(ins.measurable ?? []).length ? (
          <div className="full">
            <Section label="Measurable trends" count="30 days · dashed line is target" />
            {(ins.measurable ?? []).map((m) => {
              const vals = m.series.filter((x) => x.value != null) as { value: number }[];
              const last7 = vals.slice(-7), avg = last7.reduce((a, b) => a + b.value, 0) / Math.max(1, last7.length);
              return (
                <div key={m.id} className="spark">
                  <div><span style={{ fontWeight: 500 }}>{m.name}</span><span style={{ display: 'block', color: 'var(--fg2)', fontSize: 13 }}>Target {m.target} {m.unit} a day</span></div>
                  <Spark series={m.series} target={m.target} />
                  <div className="mono" style={{ textAlign: 'right', fontSize: 13 }}>{avg.toFixed(1)}<span style={{ display: 'block', color: 'var(--fg3)', fontSize: 11 }}>7d avg</span></div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
