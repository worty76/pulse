'use client';
import { useState } from 'react';
import { useActivities, useActivity, useGoal, useGoals } from '../lib/api/hooks';
import { fmt, scheduleText } from '../lib/ui/format';
import type { GoalWithProgress } from '../lib/api/client';
import { useUi } from './app-context';
import { EditGoal } from './forms';
import { CatDot, Empty, Icon, Section, Segments, kbdOnPrimary } from './ui';
import { LoadError, Loading } from './states';

const StatusTag = ({ st }: { st: string }) => <span className={'tag ' + (st === 'Ahead of pace' || st === 'Complete' ? 'lime' : st === 'On pace' ? 'blue' : '')}>{st}</span>;
const n0 = (n: number) => fmt.num(n);
const mono = { fontSize: 11.5, color: 'var(--fg2)' } as const;

export function Goals() {
  const ui = useUi();
  const q = useGoals();
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <Loading />;
  const goals = q.data;
  return (
    <div className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div>
          <span className="eyebrow">Long-term outcomes</span>
          <h1 className="display" style={{ fontSize: 'clamp(40px,5.4vw,64px)' }}>Goals</h1>
          <p className="lede">Each goal is fed by one habit. Your daily check-ins move the bar, so there is nothing to update by hand.</p>
        </div>
        <button className="btn pri" onClick={() => ui.openModal({ type: 'goal' })}><Icon n="plus" s={15} w={2} />New goal <kbd style={kbdOnPrimary}>N</kbd></button>
      </div>
      <div style={{ marginTop: 34, borderTop: '1px solid var(--line)' }}>
        {goals.length ? goals.map((g: GoalWithProgress) => (
          <button key={g.id} className="goal" onClick={() => ui.nav('/goals/' + g.id)}>
            <div>
              <span className="eyebrow" style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><CatDot c={g.category} />{g.category}</span>
              <h2 className="gt">{g.title}</h2><p className="gd">{g.description}</p>
            </div>
            <div>
              <div className="gnum">{n0(g.progress.current)}<small>/ {n0(g.progress.target)} {g.unit}</small></div>
              <Segments current={g.progress.current} target={g.progress.target} expected={g.progress.expected} />
              <span className="mono" style={mono}>{g.progress.pct}% complete</span>
            </div>
            <div className="gside">
              <StatusTag st={g.status} />
              <span className="mono" style={mono}>DUE {fmt.full(g.deadline).toUpperCase()}</span>
              <span className="mono" style={{ ...mono, color: 'var(--fg3)' }}>{g.progress.daysLeft} DAYS LEFT</span>
            </div>
          </button>
        )) : <Empty title="No goals yet" body="A goal is an outcome. Start with one, then attach the habit that moves it." action={<button className="btn pri" onClick={() => ui.openModal({ type: 'goal' })}>Create a goal</button>} />}
      </div>
    </div>
  );
}

function LinkedRow({ id, name, schedule, driver }: { id: string; name: string; schedule: string; driver: boolean }) {
  const ui = useUi();
  const { today } = ui;
  const d = useActivity(id, today ?? '').data;
  const pct = d?.consistency.pct ?? 0;
  return (
    <button className="link-row" onClick={() => ui.nav('/habits/' + id)}>
      <div><span className="nm">{name}</span><span className="sub">{schedule}{driver ? ' · drives the progress bar' : ''}</span></div>
      <div className="meter" title={pct + '% in 30 days'}><i style={{ width: pct + '%' }} /></div>
      <span className="mono" style={{ fontSize: 12, color: 'var(--fg2)' }}>{d ? pct + '% · 30d' : ''}</span>
      <span className="mono" style={{ fontSize: 12, color: 'var(--fg3)', textAlign: 'right' }}>{d ? d.streak + 'd' : ''}</span>
    </button>
  );
}

export function GoalDetailView({ id }: { id: string }) {
  const ui = useUi();
  const [editing, setEditing] = useState(false);
  const q = useGoal(id);
  const acts = useActivities().data ?? [];
  if (q.isError) {
    return <div className="page"><Empty title="Goal not found" body="It may have been removed." action={<button className="btn" onClick={() => ui.nav('/goals')}>Back to goals</button>} /></div>;
  }
  if (!q.data) return <Loading />;
  const g = q.data, p = g.progress;
  const driver = acts.find((a) => a.id === g.driver);
  const linked = acts.filter((a) => a.goalId === g.id || a.id === g.driver);
  const mx = Math.max(1, ...g.weeks.map((w) => w.value));
  const need = g.neededPerWeek;
  const finish = g.finish, before = g.daysBeforeDeadline;
  const ahead = p.paceDelta >= 0;
  const projection = finish
    ? `At your last four weeks' rate you would finish around ${fmt.full(finish)}${before != null && before >= 0 ? `, ${before} days before the deadline.` : `, ${Math.abs(before ?? 0)} days after the deadline. A small nudge to the weekly rhythm closes that.`}`
    : g.remaining === 0 ? 'The goal is complete.' : 'Log a few days to see a projection.';
  return (
    <div className="page">
      <button className="back" onClick={() => ui.nav('/goals')}><Icon n="left" s={14} />All goals</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="eyebrow" style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><CatDot c={g.category} />{g.category} · started {fmt.short(g.start)}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <StatusTag st={g.status} />
          <button className="btn ghost" style={{ height: 32, padding: '0 12px', fontSize: 13 }} onClick={() => setEditing(true)}>Edit goal</button>
        </div>
      </div>
      <h1 className="display" style={{ fontSize: 'clamp(34px,5vw,60px)' }}>{g.title}</h1>
      <p className="lede">{g.description}</p>
      <div style={{ marginTop: 40 }}>
        <div className="gnum" style={{ fontSize: 72 }}>{n0(p.current)}<small>/ {n0(p.target)} {g.unit}</small></div>
        <Segments current={p.current} target={p.target} expected={p.expected} />
      </div>
      <div className="facts">
        <div><span className="eyebrow">Complete</span><div className="v">{p.pct}<small>%</small></div></div>
        <div><span className="eyebrow">Remaining</span><div className="v">{n0(g.remaining)}<small>{g.unit}</small></div></div>
        <div><span className="eyebrow">Needed pace</span><div className="v">{need >= 10 ? Math.round(need) : need.toFixed(1)}<small>/ week</small></div></div>
        <div><span className="eyebrow">Deadline</span><div className="v" style={{ fontSize: 24, paddingTop: 5 }}>{fmt.short(g.deadline)}<small>{g.deadline.slice(0, 4)} · {p.daysLeft}d</small></div></div>
      </div>
      <p className="note"><b>{Math.abs(p.paceDelta).toFixed(0)} {g.unit} {ahead ? 'ahead of' : 'behind'} an even pace.</b> {projection}</p>
      <Section label="Activities feeding this goal" count={linked.length} />
      {linked.map((a) => <LinkedRow key={a.id} id={a.id} name={a.name} schedule={scheduleText(a)} driver={a.id === g.driver} />)}
      <Section label={`How daily execution adds up · ${g.unit} per week`} />
      <div className="cols" style={{ height: 140 }}>
        {g.weeks.map((w, i) => (
          <div key={w.end} className={'c' + (i === g.weeks.length - 1 ? ' hi' : '')}><em>{w.value}</em><b style={{ height: Math.max(3, (w.value / mx) * 100) + '%' }} /><span>{fmt.short(w.end).toUpperCase()}</span></div>
        ))}
      </div>
      <Section label="Recent contributions" />
      {g.recent.length ? g.recent.map((r) => (
        <div key={r.date} style={{ display: 'flex', justifyContent: 'space-between', padding: '13px 0', borderBottom: '1px solid var(--line)' }}>
          <span>{fmt.long(r.date)}</span><span className="mono" style={{ color: 'var(--lime-text)' }}>+{r.value} {g.unit}</span>
        </div>
      )) : <p className="lede" style={{ marginTop: 14 }}>No contributions yet.{driver ? ` Complete ${driver.name.toLowerCase()} to start.` : ''}</p>}
      {editing ? <EditGoal goal={g} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}
