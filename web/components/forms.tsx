'use client';
import { useState } from 'react';
import { addDays, diffDays } from '../lib/stats';
import { useActivities, useCreateActivity, useCreateGoal, useGoals, useUpdateGoal } from '../lib/api/hooks';
import type { GoalDetail } from '../lib/api/client';
import { CATS, DAYS1, DOW, TYPES, type ActivityType } from '../lib/ui/format';
import { useUi } from './app-context';
import { Icon, Modal, Seg } from './ui';

const lab = { display: 'block', font: '500 11px var(--mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--fg2)', marginBottom: 2 } as const;

export function Schedule({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  // At least one day always stays selected.
  const toggle = (i: number) => {
    const n = value.includes(i) ? value.filter((x) => x !== i) : [...value, i];
    if (n.length) onChange(n.sort());
  };
  const presets: [string, number[]][] = [['Every day', [0, 1, 2, 3, 4, 5, 6]], ['Weekdays', [0, 1, 2, 3, 4]], ['Mon to Sat', [0, 1, 2, 3, 4, 5]]];
  return (
    <div>
      <div className="chips" role="group" aria-label="Schedule">
        {DAYS1.map((d, i) => <button key={i} type="button" className={'chip' + (value.includes(i) ? ' on' : '')} aria-pressed={value.includes(i)} title={DOW[i]} onClick={() => toggle(i)}>{d}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 14, marginTop: 10 }}>
        {presets.map(([l, v]) => <button key={l} type="button" className="mono" style={{ fontSize: 11.5, color: 'var(--fg2)' }} onClick={() => onChange(v)}>{l}</button>)}
      </div>
    </div>
  );
}

export function NewHabit({ onClose }: { onClose: () => void }) {
  const ui = useUi();
  const goals = useGoals().data ?? [];
  const create = useCreateActivity();
  const [f, setF] = useState({ name: '', type: 'binary' as ActivityType, category: 'Learning', target: '8', unit: 'glasses', schedule: [0, 1, 2, 3, 4, 5, 6], goalId: '', desc: '' });
  const [adv, setAdv] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const ok = f.name.trim().length > 0 && !create.isPending;
  const submit = () => {
    if (!ok) return;
    create.mutate({
      name: f.name.trim(), description: f.desc, type: f.type, category: f.category, schedule: f.schedule, goalId: f.goalId || null,
      ...(f.type === 'measurable' ? { target: Math.max(1, Number(f.target) || 1), unit: f.unit, step: 1 } : {}),
      ...(f.type === 'observation' ? { unit: f.unit === 'glasses' ? '' : f.unit } : {}),
    }, {
      onSuccess: (a) => { onClose(); ui.nav('/habits/' + a.id); ui.toast('Habit created. It is on your Today list.'); },
      onError: (e) => ui.toast(e.message),
    });
  };
  return (
    <Modal title="New habit" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn pri" disabled={!ok} onClick={submit}>Create habit</button></>}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="fld" style={{ marginTop: 6 }}><span>What will you do?</span><input data-autofocus className="in" value={f.name} placeholder="e.g. Practice guitar" onChange={(e) => set('name', e.target.value)} /></label>
        <div className="fld"><span style={lab}>How do you track it?</span>
          {(Object.entries(TYPES) as [ActivityType, (typeof TYPES)[ActivityType]][]).map(([k, t]) => (
            <button key={k} type="button" className={'opt' + (f.type === k ? ' on' : '')} aria-pressed={f.type === k} onClick={() => set('type', k)}>
              <span className="ico"><Icon n={t.ico} s={17} /></span><span><b>{t.label}</b><small>{t.hint}</small></span>
            </button>
          ))}
        </div>
        {f.type === 'measurable' ? (
          <div className="grid2">
            <label className="fld"><span>Daily target</span><input className="in mono" type="number" min="1" value={f.target} onChange={(e) => set('target', e.target.value)} /></label>
            <label className="fld"><span>Unit</span><input className="in" value={f.unit} onChange={(e) => set('unit', e.target.value)} /></label>
          </div>
        ) : null}
        <div className="fld"><span style={lab}>Category</span><Seg label="Category" value={f.category} onChange={(v) => set('category', v)} options={CATS.map((c) => ({ v: c, label: c }))} /></div>
        <button type="button" className={'disc' + (adv ? ' open' : '')} aria-expanded={adv} onClick={() => setAdv(!adv)}><Icon n="right" s={14} />More options</button>
        {adv ? (
          <div style={{ animation: 'rise .25s var(--ease)' }}>
            <div className="fld"><span style={{ ...lab, marginBottom: 9 }}>Schedule</span><Schedule value={f.schedule} onChange={(v) => set('schedule', v)} /></div>
            <label className="fld"><span>Feeds goal</span>
              <select className="in" value={f.goalId} onChange={(e) => set('goalId', e.target.value)}><option value="">None</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label>
            <label className="fld"><span>Description</span><input className="in" value={f.desc} onChange={(e) => set('desc', e.target.value)} /></label>
          </div>
        ) : null}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function GoalModal({
  mode,
  initial,
  onClose,
}: {
  mode: 'create' | 'edit';
  initial?: GoalDetail;
  onClose: () => void;
}) {
  const ui = useUi();
  const allHabits = useActivities().data ?? [];
  const habits = allHabits.filter((h) => !h.once && (h.status === 'active' || h.id === initial?.driver));
  const create = useCreateGoal();
  const update = useUpdateGoal();
  const today = ui.today ?? new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({
    title: initial?.title ?? '',
    desc: initial?.description ?? '',
    category: initial?.category ?? 'Learning',
    target: String(initial?.progress.target ?? 30),
    unit: initial?.unit ?? 'sessions',
    deadline: initial?.deadline ?? addDays(today, 90),
    driver: initial?.driver ?? '',
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const driver = f.driver || (habits.find((h) => h.category === f.category) ?? habits[0])?.id || '';
  const driverHabit = habits.find((h) => h.id === driver);
  const minDeadline = mode === 'edit' && initial ? initial.start : addDays(today, 1);
  const badDeadline = mode === 'edit' && initial ? f.deadline < initial.start : f.deadline <= today;
  const err = !f.title.trim()
    ? 'Give the goal a title.'
    : !(Number(f.target) > 0)
      ? 'Target must be above zero.'
      : badDeadline
        ? mode === 'edit'
          ? 'Deadline cannot be before the goal started.'
          : 'Pick a deadline in the future.'
        : !driver
          ? 'Choose the habit that moves this goal.'
          : '';

  const daysLeft = Math.max(0, diffDays(today, f.deadline) + 1);
  const remaining = mode === 'edit' && initial ? Math.max(0, Number(f.target) - initial.progress.current) : Number(f.target);
  const binaryShort = driverHabit && driverHabit.type !== 'measurable' && remaining > daysLeft;
  const driverHint = !driverHabit
    ? 'Every completed check-in on that habit adds to the goal.'
    : driverHabit.type === 'measurable'
      ? `Measurable habit: each day's logged number adds directly to this goal.`
      : binaryShort
        ? `Heads up: a binary habit adds at most 1/day (${daysLeft}d left). Use a measurable habit to log multiple ${f.unit || 'units'}/day.`
        : 'Binary habit: each completed day adds +1 to this goal.';

  const pending = create.isPending || update.isPending;
  const submit = () => {
    if (err || pending) return;
    const body = {
      title: f.title.trim(),
      description: f.desc,
      category: f.category,
      target: Number(f.target),
      unit: f.unit,
      deadline: f.deadline,
      driver,
    };
    if (mode === 'edit' && initial) {
      update.mutate(
        { id: initial.id, body },
        {
          onSuccess: () => { onClose(); ui.toast('Goal updated'); },
          onError: (e) => ui.toast(e.message),
        },
      );
      return;
    }
    create.mutate(body, {
      onSuccess: (g) => { onClose(); ui.nav('/goals/' + g.id); ui.toast('Goal created'); },
      onError: (e) => ui.toast(e.message),
    });
  };

  return (
    <Modal
      title={mode === 'edit' ? 'Edit goal' : 'New goal'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn pri" disabled={!!err || pending} onClick={submit}>
            {mode === 'edit' ? 'Save changes' : 'Create goal'}
          </button>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="fld"><span>Outcome</span><input data-autofocus className="in" value={f.title} placeholder="e.g. Finish Physics fundamentals" onChange={(e) => set('title', e.target.value)} /></label>
        <label className="fld"><span>Why it matters</span><textarea className="in" rows={2} value={f.desc} onChange={(e) => set('desc', e.target.value)} /></label>
        <div className="grid2">
          <label className="fld"><span>Target</span><input className="in mono" type="number" min="1" value={f.target} onChange={(e) => set('target', e.target.value)} /></label>
          <label className="fld"><span>Unit</span><input className="in" value={f.unit} onChange={(e) => set('unit', e.target.value)} /></label>
          <label className="fld"><span>Deadline</span><input className="in mono" type="date" min={minDeadline} value={f.deadline} onChange={(e) => set('deadline', e.target.value)} /></label>
          <label className="fld"><span>Category</span><select className="in" value={f.category} onChange={(e) => set('category', e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <label className="fld"><span>Progress comes from</span>
          <select className="in" value={driver} onChange={(e) => set('driver', e.target.value)}>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.type === 'measurable' ? `measurable · ${h.unit || 'count'}` : h.type})
              </option>
            ))}
          </select>
        </label>
        <p style={{ color: err || binaryShort ? 'var(--lime-text)' : 'var(--fg3)', fontSize: 13, margin: '14px 0 0', minHeight: 20 }}>
          {err || driverHint}
        </p>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function NewGoal({ onClose }: { onClose: () => void }) {
  return <GoalModal mode="create" onClose={onClose} />;
}

export function EditGoal({ goal, onClose }: { goal: GoalDetail; onClose: () => void }) {
  return <GoalModal mode="edit" initial={goal} onClose={onClose} />;
}
