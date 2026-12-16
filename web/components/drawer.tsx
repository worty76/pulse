'use client';
import { useEffect, useRef, useState } from 'react';
import { useActivity, useDay, useGoals } from '../lib/api/hooks';
import { useCheckinWriter, useDebouncedEffect } from '../lib/ui/checkins';
import { TYPES, fmt, scheduleText, type ActivityType } from '../lib/ui/format';
import type { Checkin, DayItem } from '../lib/api/client';
import { useUi } from './app-context';
import { CatDot, Check, Icon, Section, Stepper } from './ui';

/** A text input that keeps its own draft and writes after a pause, so typing never waits on the network. */
export function Draft({ value, onSave, area, ...p }: { value: string; onSave: (v: string) => void; area?: boolean; placeholder?: string; rows?: number; className?: string; type?: string; inputMode?: 'decimal' }) {
  const [v, setV] = useState(value);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setV(value); }, [value, dirty]);
  useDebouncedEffect(() => { onSave(v); setDirty(false); }, [v], 600, dirty);
  const on = (x: string) => { setV(x); setDirty(true); };
  return area
    ? <textarea className="in" rows={p.rows} placeholder={p.placeholder} value={v} onChange={(e) => on(e.target.value)} onBlur={() => { if (dirty) { onSave(v); setDirty(false); } }} />
    : <input className={p.className ?? 'in'} placeholder={p.placeholder} value={v} onChange={(e) => on(e.target.value)} onBlur={() => { if (dirty) { onSave(v); setDirty(false); } }} />;
}

export function Drawer() {
  const ui = useUi();
  const ref = useRef<HTMLElement>(null);
  const day = useDay(ui.dayKey).data;
  const date = ui.date ?? '';
  const det = useActivity(ui.drawer, date).data;
  const goals = useGoals().data;
  const w = useCheckinWriter(date || undefined);
  useEffect(() => { ref.current?.focus(); }, []);

  const it: DayItem | undefined = day?.items.find((i) => i.activity.id === ui.drawer);
  // An activity that is not scheduled for this day can still be opened from the palette.
  const a = it?.activity ?? det;
  if (!a) return null;
  const e: Checkin = it?.checkin ?? {};
  const item: DayItem = it ?? { activity: a, done: false, streak: 0 };
  const goal = goals?.find((g) => g.id === a.goalId);
  const patch = (p: Partial<Checkin>) => w.patch(item, p);

  return (
    <>
      <div className="scrim" onClick={ui.closeDrawer} />
      <aside className="drawer" role="dialog" aria-label={a.name} tabIndex={-1} ref={ref} onKeyDown={(ev) => { if (ev.key === 'Escape') ui.closeDrawer(); }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="eyebrow" style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><CatDot c={a.category} />{a.category}</span>
          <button className="ib" aria-label="Close" onClick={ui.closeDrawer}><Icon n="x" /></button>
        </div>
        <h2 className="h1" style={{ fontSize: 30, marginTop: 20 }}>{a.name}</h2>
        <p className="lede" style={{ fontSize: 14.5 }}>{a.description || 'No description yet.'}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '18px 0 4px' }}>
          <span className="tag">{scheduleText(a)}</span>
          <span className="tag">{a.type === 'measurable' ? `${a.target} ${a.unit ?? ''}` : TYPES[a.type as ActivityType].label}</span>
          {goal ? <button className="tag blue" onClick={() => { ui.closeDrawer(); ui.nav('/goals/' + goal.id); }}><Icon n="goals" s={12} />{goal.title}</button> : null}
        </div>
        <Section label={date ? fmt.long(date) : ''} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 16, flexWrap: 'wrap' }}>
          <Check h={a} done={item.done} value={e.value ?? 0} onToggle={() => w.toggle(item)} />
          <span style={{ fontWeight: 500 }}>{item.done ? 'Completed' : 'Not completed yet'}</span>
          {a.type === 'measurable' ? <span style={{ marginLeft: 'auto' }}><Stepper h={a} big value={e.value ?? 0} onChange={(v) => w.setValue(item, v)} /></span> : null}
          {date === ui.today && !item.done ? (
            <button
              type="button"
              className="btn"
              style={{ marginLeft: a.type === 'measurable' ? 0 : 'auto' }}
              onClick={(ev) => {
                const x = ev.clientX || undefined;
                const y = ev.clientY || undefined;
                ui.closeDrawer();
                ui.focus.start(a.id, { x, y });
              }}
            >
              <Icon n="focus" s={14} /> Start focus
            </button>
          ) : null}
        </div>
        {a.type === 'observation' ? (
          <div style={{ marginTop: 6 }}>
            <label className="fld"><span>Measurement{a.unit ? ' · ' + a.unit : ''}</span>
              <input className="in mono" type="number" inputMode="decimal" value={e.value ?? ''} onChange={(ev) => patch({ value: ev.target.value === '' ? null : Number(ev.target.value), done: true })} /></label>
            <label className="fld"><span>Notes</span><Draft area rows={3} placeholder="What did you see?" value={e.note ?? ''} onSave={(v) => patch({ note: v, done: true })} /></label>
            <label className="fld"><span>Supporting details</span><Draft placeholder="Link, dashboard, ticket…" value={typeof e.detail === 'string' ? e.detail : ''} onSave={(v) => patch({ detail: v })} /></label>
          </div>
        ) : (
          <label className="fld"><span>Note for this day</span><Draft area rows={2} placeholder="Optional" value={e.note ?? ''} onSave={(v) => patch({ note: v })} /></label>
        )}
        {det ? (
          <>
            <Section label="Last 28 days" count={`${det.consistency.pct}% · 30d`} />
            <div className="dots" style={{ marginTop: 16 }}>
              {det.days.map((d) => <i key={d.date} className={!d.scheduled ? 'r' : d.done ? 'd' : 'm'} title={fmt.short(d.date)} />)}
            </div>
            <div style={{ display: 'flex', gap: 28, marginTop: 20 }}>
              <div><span className="eyebrow">Streak</span><div className="mono" style={{ fontSize: 22, marginTop: 8 }}>{det.streak} days</div></div>
              <div><span className="eyebrow">Done</span><div className="mono" style={{ fontSize: 22, marginTop: 8 }}>{det.consistency.done} / {det.consistency.total}</div></div>
            </div>
          </>
        ) : null}
        {!a.once ? <div style={{ marginTop: 28 }}><button className="btn" onClick={() => { ui.closeDrawer(); ui.nav('/habits/' + a.id); }}>Edit habit<Icon n="arrow" s={14} /></button></div> : null}
      </aside>
    </>
  );
}
