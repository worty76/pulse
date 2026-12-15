'use client';
import { useState } from 'react';
import { addDays } from '../lib/stats';
import { useActivities, useCreateActivity, useCreateGoal, useGoals } from '../lib/api/hooks';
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

export function NewGoal({ onClose }: { onClose: () => void }) {
  const ui = useUi();
  const habits = (useActivities().data ?? []).filter((h) => !h.once && h.status === 'active');
  const create = useCreateGoal();
  const today = ui.today ?? new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ title: '', desc: '', category: 'Learning', target: '30', unit: 'sessions', deadline: addDays(today, 90), driver: '' });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const driver = f.driver || (habits.find((h) => h.category === f.category) ?? habits[0])?.id || '';
  const err = !f.title.trim() ? 'Give the goal a title.' : !(Number(f.target) > 0) ? 'Target must be above zero.' : f.deadline <= today ? 'Pick a deadline in the future.' : !driver ? 'Choose the habit that moves this goal.' : '';
  const submit = () => {
    if (err || create.isPending) return;
    create.mutate({ title: f.title.trim(), description: f.desc, category: f.category, target: Number(f.target), unit: f.unit, deadline: f.deadline, driver }, {
      onSuccess: (g) => { onClose(); ui.nav('/goals/' + g.id); ui.toast('Goal created'); },
      onError: (e) => ui.toast(e.message),
    });
  };
  return (
    <Modal title="New goal" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn pri" disabled={!!err || create.isPending} onClick={submit}>Create goal</button></>}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="fld"><span>Outcome</span><input data-autofocus className="in" value={f.title} placeholder="e.g. Read twelve books this year" onChange={(e) => set('title', e.target.value)} /></label>
        <label className="fld"><span>Why it matters</span><textarea className="in" rows={2} value={f.desc} onChange={(e) => set('desc', e.target.value)} /></label>
        <div className="grid2">
          <label className="fld"><span>Target</span><input className="in mono" type="number" min="1" value={f.target} onChange={(e) => set('target', e.target.value)} /></label>
          <label className="fld"><span>Unit</span><input className="in" value={f.unit} onChange={(e) => set('unit', e.target.value)} /></label>
          <label className="fld"><span>Deadline</span><input className="in mono" type="date" min={addDays(today, 1)} value={f.deadline} onChange={(e) => set('deadline', e.target.value)} /></label>
          <label className="fld"><span>Category</span><select className="in" value={f.category} onChange={(e) => set('category', e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <label className="fld"><span>Progress comes from</span>
          <select className="in" value={driver} onChange={(e) => set('driver', e.target.value)}>{habits.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <p style={{ color: err ? 'var(--fg2)' : 'var(--fg3)', fontSize: 13, margin: '14px 0 0', minHeight: 20 }}>{err || 'Every completed check-in on that habit adds to the goal.'}</p>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
