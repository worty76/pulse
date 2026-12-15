'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useActivities, useActivity, useGoals, useSetStatus, useUpdateActivity } from '../lib/api/hooks';
import { useDebouncedEffect } from '../lib/ui/checkins';
import { CATS, TYPES, fmt, scheduleText, targetText, type ActivityType } from '../lib/ui/format';
import type { Activity, ActivityInput } from '../lib/api/client';
import { useUi } from './app-context';
import { Empty, Icon, Section, Seg, kbdOnPrimary } from './ui';
import { Schedule } from './forms';
import { LoadError, Loading } from './states';

const GLYPH: Record<string, string> = { binary: 'B', measurable: 'M', observation: 'O' };
type Tab = 'active' | 'paused' | 'archived';
const lab = { display: 'block', font: '500 11px var(--mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--fg2)', marginBottom: 9 } as const;

const toInput = (a: Activity): ActivityInput => ({
  name: a.name, description: a.description, category: a.category, type: a.type, schedule: a.schedule, goalId: a.goalId ?? null,
  target: a.target, unit: a.unit, step: a.step,
});

export function Habits({ id }: { id: string | null }) {
  const ui = useUi();
  const router = useRouter();
  const q = useActivities();
  const [tab, setTab] = useState<Tab>('active');
  const all = (q.data ?? []).filter((h) => !h.once);
  const picked = id ? all.find((h) => h.id === id) : undefined;
  // Opening a habit from elsewhere shows the tab it lives in.
  useEffect(() => { if (picked && picked.status !== tab) setTab(picked.status); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked?.id]);
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <Loading />;
  const list = all.filter((h) => h.status === tab);
  const sel = picked ?? list[0] ?? all[0];
  const counts = (s: Tab) => all.filter((h) => h.status === s).length;
  return (
    <div className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div>
          <span className="eyebrow">Recurring actions</span>
          <h1 className="display" style={{ fontSize: 'clamp(40px,5.4vw,64px)' }}>Habits</h1>
          <p className="lede">The small repeatable things that move your goals. Changes save as you type.</p>
        </div>
        <button className="btn pri" onClick={() => ui.openModal({ type: 'habit' })}><Icon n="plus" s={15} w={2} />New habit <kbd style={kbdOnPrimary}>N</kbd></button>
      </div>
      <div className="hx">
        <div className="hl">
          <Seg<Tab> label="Status" value={tab} onChange={setTab} options={[{ v: 'active', label: `Active ${counts('active')}` }, { v: 'paused', label: `Paused ${counts('paused')}` }, { v: 'archived', label: `Archived ${counts('archived')}` }]} />
          <div style={{ marginTop: 14 }}>
            {list.length ? list.map((h) => (
              <button key={h.id} className={'hi ' + h.status + (sel?.id === h.id ? ' on' : '')} onClick={() => router.push('/app/habits/' + h.id)}>
                <span className="ty" title={TYPES[h.type as ActivityType].label}>{GLYPH[h.type]}</span>
                <div><span className="t">{h.name}</span><span className="s">{scheduleText(h)} · {targetText(h)}</span></div>
              </button>
            )) : <p style={{ color: 'var(--fg2)', padding: '18px 4px' }}>{tab === 'paused' ? 'Nothing is paused.' : tab === 'archived' ? 'Nothing archived. Retired habits keep their history here.' : 'No active habits.'}</p>}
          </div>
        </div>
        {sel ? <Editor key={sel.id} hb={sel} /> : <Empty title="No habits yet" body="Create your first habit to start checking things off." />}
      </div>
    </div>
  );
}

function Editor({ hb }: { hb: Activity }) {
  const ui = useUi();
  const goals = useGoals().data ?? [];
  const det = useActivity(hb.id, ui.today ?? '').data;
  const update = useUpdateActivity();
  const setStatus = useSetStatus();
  const [d, setD] = useState<ActivityInput>(() => toInput(hb));
  const dirty = useRef(false);
  const latest = useRef(d);
  latest.current = d;
  const up = (p: Partial<ActivityInput>) => { dirty.current = true; setD((x) => ({ ...x, ...p })); };

  // A blank name or an empty schedule is a draft in progress, so it is held back rather than rejected.
  const valid = (x: ActivityInput) => x.name.trim() !== '' && (x.schedule.length > 0 || !!hb.once) && (x.type !== 'measurable' || (x.target ?? 0) > 0);
  const save = () => {
    if (!dirty.current || !valid(latest.current)) return;
    dirty.current = false;
    update.mutate({ id: hb.id, body: latest.current }, { onError: (e) => { dirty.current = true; ui.toast(e.message); } });
  };
  useDebouncedEffect(save, [d], 500, dirty.current);
  // Leaving the page flushes what has not been saved yet.
  useEffect(() => () => { if (dirty.current && valid(latest.current)) update.mutate({ id: hb.id, body: latest.current }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (status: 'active' | 'paused' | 'archived', msg: string) => setStatus.mutate({ id: hb.id, status }, { onSuccess: () => ui.toast(msg), onError: (e) => ui.toast(e.message) });
  const cons = det?.consistency, sk = det?.streak ?? 0;
  return (
    <div className="ed">
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="eyebrow">{TYPES[d.type as ActivityType].label} habit</span>
        {hb.status !== 'active' ? <span className="tag">{hb.status}</span> : null}
      </div>
      <input className="title" value={d.name} onChange={(e) => up({ name: e.target.value })} aria-label="Habit name" />
      <input className="desc" value={d.description ?? ''} placeholder="Add a short description" onChange={(e) => up({ description: e.target.value })} aria-label="Description" />
      <div className="facts" style={{ gridTemplateColumns: 'repeat(3,1fr)', margin: '28px 0 6px' }}>
        <div><span className="eyebrow">30-day</span><div className="v">{cons?.pct ?? 0}<small>%</small></div></div>
        <div><span className="eyebrow">Streak</span><div className="v">{sk}<small>{sk === 1 ? 'day' : 'days'}</small></div></div>
        <div><span className="eyebrow">Completed</span><div className="v">{cons?.done ?? 0}<small>/ {cons?.total ?? 0}</small></div></div>
      </div>
      <div className="dots" style={{ margin: '14px 0 6px' }}>
        {det?.days.map((x) => <i key={x.date} className={!x.scheduled ? 'r' : x.done ? 'd' : 'm'} title={fmt.short(x.date)} />)}
      </div>
      <div className="fld"><span style={{ ...lab, marginBottom: 7 }}>Type</span>
        <Seg<ActivityType> label="Type" value={d.type as ActivityType}
          onChange={(v) => up({ type: v, ...(v === 'measurable' ? { target: d.target || 1, unit: d.unit || 'times', step: d.step || 1 } : {}) })}
          options={(Object.entries(TYPES) as [ActivityType, { label: string }][]).map(([v, t]) => ({ v, label: t.label }))} /></div>
      {d.type === 'measurable' ? (
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
          <label className="fld"><span>Daily target</span><input className="in mono" type="number" min="1" value={d.target ?? 1} onChange={(e) => up({ target: Math.max(1, Number(e.target.value) || 1) })} /></label>
          <label className="fld"><span>Unit</span><input className="in" value={d.unit ?? ''} onChange={(e) => up({ unit: e.target.value })} /></label>
          <label className="fld"><span>Step size</span><input className="in mono" type="number" min="1" value={d.step ?? 1} onChange={(e) => up({ step: Math.max(1, Number(e.target.value) || 1) })} /></label>
        </div>
      ) : null}
      {d.type === 'observation' ? (
        <label className="fld"><span>Measurement unit (optional)</span><input className="in" value={d.unit ?? ''} placeholder="e.g. registrations, ms, errors" onChange={(e) => up({ unit: e.target.value })} /></label>
      ) : null}
      <div className="grid2">
        <label className="fld"><span>Category</span><select className="in" value={d.category} onChange={(e) => up({ category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="fld"><span>Feeds goal</span>
          <select className="in" value={d.goalId ?? ''} onChange={(e) => up({ goalId: e.target.value || null })}><option value="">None</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label>
      </div>
      <div className="fld"><span style={lab}>Schedule</span><Schedule value={d.schedule} onChange={(v) => up({ schedule: v })} /></div>
      <Section label="Manage" />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        {hb.status === 'active' ? (
          <>
            <button className="btn" onClick={() => act('paused', 'Paused from today. History is kept.')}><Icon n="pause" s={14} />Pause</button>
            <button className="btn" onClick={() => act('archived', 'Archived. You can restore it any time.')}><Icon n="archive" s={14} />Archive</button>
          </>
        ) : <button className="btn pri" onClick={() => act('active', hb.status === 'paused' ? 'Resumed from today.' : 'Restored.')}><Icon n="play" s={13} />{hb.status === 'paused' ? 'Resume' : 'Restore'}</button>}
      </div>
    </div>
  );
}
