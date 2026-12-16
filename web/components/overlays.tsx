'use client';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { addDays } from '../lib/stats';
import { useActivities, useDay, useGoals, useUpdateSettings } from '../lib/api/hooks';
import { useCheckinWriter } from '../lib/ui/checkins';
import { PRESET_CALM, PRESET_CINEMATIC } from '../lib/focus';
import { useUi } from './app-context';
import { FocusSettings } from './focus';
import { Modal, Seg } from './ui';

type Cmd = { g: string; label: string; hint?: string; run: () => void };

export function Palette({ onClose }: { onClose: () => void }) {
  const ui = useUi();
  const day = useDay(ui.dayKey).data;
  const acts = useActivities().data ?? [];
  const goals = useGoals().data ?? [];
  const w = useCheckinWriter(day?.date);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const ul = useRef<HTMLUListElement>(null);
  const date = day?.date;

  const all = useMemo(() => {
    const go = (label: string, p: string, key: string): Cmd => ({ g: 'Go to', label, hint: key, run: () => ui.nav(p) });
    const c: Cmd[] = [go('Today', '/', '1'), go('Goals', '/goals', '2'), go('Habits', '/habits', '3'), go('History', '/history', '4'), go('Insights', '/insights', '5'), go('Journal', '/journal', '6'),
      { g: 'Create', label: 'New habit', hint: 'N', run: () => ui.openModal({ type: 'habit' }) },
      { g: 'Create', label: 'New goal', run: () => ui.openModal({ type: 'goal' }) },
      { g: 'Create', label: 'New journal entry', run: () => ui.nav('/journal/new') }];
    if (day && date) {
      c.push(
        { g: 'Day', label: 'Jump to today', run: () => { ui.setViewDate(day.today); ui.nav('/'); } },
        { g: 'Day', label: 'Previous day', hint: '[', run: () => { ui.setViewDate(addDays(date, -1)); ui.nav('/'); } },
        { g: 'Day', label: 'Next day', hint: ']', run: () => { ui.setViewDate(addDays(date, 1)); ui.nav('/'); } });
    }
    const dark = ui.settings?.theme !== 'light';
    c.push({ g: 'App', label: dark ? 'Switch to light theme' : 'Switch to dark theme', hint: 'T', run: ui.toggleTheme },
      { g: 'App', label: 'Settings', run: () => ui.openModal({ type: 'settings' }) },
      { g: 'App', label: 'Keyboard shortcuts', hint: '?', run: () => ui.openModal({ type: 'keys' }) });
    ui.focus.eligible.forEach((it) => c.push({ g: 'Focus', label: 'Focus on: ' + it.activity.name, hint: 'F', run: () => ui.focus.start(it.activity.id) }));
    c.push(
      { g: 'Focus', label: 'Focus: Calm', run: () => { ui.setFocusFx({ ...PRESET_CALM }); ui.toast('Focus preset: Calm'); } },
      { g: 'Focus', label: 'Focus: Cinematic', run: () => { ui.setFocusFx({ ...PRESET_CINEMATIC }); ui.toast('Focus preset: Cinematic'); } },
      { g: 'Focus', label: 'Focus: toggle sound', run: () => { const next = !ui.focusFx.sound; ui.setFocusFx({ ...ui.focusFx, sound: next, preset: 'custom' }); ui.toast(next ? 'Focus sound on' : 'Focus sound muted'); } },
    );
    day?.items.forEach((it) => c.push({ g: 'Check off', label: (it.done ? 'Undo: ' : 'Complete: ') + it.activity.name, run: () => w.toggle(it) }));
    acts.filter((a) => !a.once && a.status === 'active').forEach((a) => c.push({ g: 'Open habit', label: a.name, run: () => ui.nav('/habits/' + a.id) }));
    goals.forEach((g) => c.push({ g: 'Open goal', label: g.title, run: () => ui.nav('/goals/' + g.id) }));
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, acts, goals, ui.settings?.theme]);

  const res = useMemo(() => {
    const t = q.toLowerCase().trim();
    return t ? all.filter((x) => (x.g + ' ' + x.label).toLowerCase().includes(t)) : all.slice(0, 14);
  }, [q, all]);
  useEffect(() => setI(0), [q]);
  useEffect(() => { ul.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [i]);

  const run = (x?: Cmd) => { if (!x) return; onClose(); setTimeout(x.run, 0); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI((v) => Math.min(res.length - 1, v + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((v) => Math.max(0, v - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(res[i]); }
    else if (e.key === 'Escape') onClose();
  };
  let last = '';
  return (
    <>
      <div className="scrim" style={{ zIndex: 59 }} onClick={onClose} />
      <div className="pal" role="dialog" aria-label="Command palette">
        <input autoFocus placeholder="Type a command or search…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} aria-label="Command" />
        <ul ref={ul} role="listbox">
          {res.length ? res.map((x, n) => {
            const hd = x.g !== last; last = x.g;
            return (
              <Fragment key={x.g + x.label}>
                {hd ? <li className="gh" aria-hidden="true">{x.g}</li> : null}
                <li><button role="option" aria-selected={n === i} className={n === i ? 'on' : ''} onMouseMove={() => setI(n)} onClick={() => run(x)}>{x.label}{x.hint ? <span className="g">{x.hint}</span> : null}</button></li>
              </Fragment>
            );
          }) : <li style={{ padding: 18, color: 'var(--fg2)' }}>Nothing matches “{q}”.</li>}
        </ul>
      </div>
    </>
  );
}

const ZONES = ['UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Asia/Ho_Chi_Minh', 'Asia/Tokyo', 'Australia/Sydney'];

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const ui = useUi();
  const update = useUpdateSettings();
  const s = ui.settings;
  const [tab, setTab] = useState<'general' | 'focus'>('general');
  const [name, setName] = useState(s?.name ?? '');
  const lab = { display: 'block', font: '500 11px var(--mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--fg2)', marginBottom: 7 } as const;
  const zones = s && !ZONES.includes(s.timezone) ? [s.timezone, ...ZONES] : ZONES;
  const save = () => { if (s && name.trim() !== s.name) update.mutate({ name: name.trim() }); };
  if (!s) return null;
  return (
    <Modal title="Settings" width={560} onClose={() => { save(); onClose(); }} footer={<button className="btn pri" onClick={() => { save(); onClose(); }}>Done</button>}>
      <div style={{ marginBottom: 18 }}>
        <Seg label="Settings section" value={tab} onChange={setTab} options={[{ v: 'general', label: 'General' }, { v: 'focus', label: 'Focus' }]} />
      </div>
      {tab === 'general' ? (
        <>
          <label className="fld"><span>Your name</span><input data-autofocus className="in" value={name} onChange={(e) => setName(e.target.value)} onBlur={save} /></label>
          <div className="fld"><span style={lab}>Theme</span>
            <Seg label="Theme" value={s.theme} onChange={(v) => update.mutate({ theme: v })} options={[{ v: 'dark', label: 'Dark' }, { v: 'light', label: 'Light' }]} /></div>
          <label className="fld"><span>Time zone</span>
            <select className="in" value={s.timezone} onChange={(e) => update.mutate({ timezone: e.target.value })}>{zones.map((z) => <option key={z}>{z}</option>)}</select></label>
          <div className="fld" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => { onClose(); ui.openModal({ type: 'keys' }); }}>Keyboard shortcuts</button></div>
          <p style={{ color: 'var(--fg3)', fontSize: 13, marginTop: 18 }}>PULSE stores everything in the database you run it with. Days roll over at midnight in the time zone above.</p>
        </>
      ) : (
        <FocusSettings fx={ui.focusFx} onChange={ui.setFocusFx} />
      )}
    </Modal>
  );
}

const KEYS = [
  ['⌘ K', 'Command palette'],
  ['1 – 6', 'Go to a screen'],
  ['N', 'New activity, habit, goal or entry'],
  ['F', 'Start Focus mode (Today)'],
  ['[  ]', 'Previous or next day'],
  ['T', 'Switch theme'],
  ['?', 'This list'],
  ['Esc', 'Close anything'],
];
const FOCUS_KEYS = [
  ['Space', 'Pause or resume'],
  ['D / Enter', 'Finish session'],
  ['T', 'Cycle session target'],
  ['M', 'Toggle Focus sound'],
  ['S', 'Focus Style popover'],
  ['Z', 'Undo completion (on Done)'],
  ['N', 'Next habit (on Done)'],
  ['Esc', 'Leave Focus'],
];
export function Keys({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keyboard shortcuts" width={480} onClose={onClose}>
      <div data-autofocus tabIndex={-1}>
        {KEYS.map(([k, d]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--line)' }}><span>{d}</span><kbd>{k}</kbd></div>)}
        <div className="eyebrow" style={{ marginTop: 18, marginBottom: 6 }}>Inside Focus</div>
        {FOCUS_KEYS.map(([k, d]) => <div key={'f-' + k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: '1px solid var(--line)' }}><span>{d}</span><kbd>{k}</kbd></div>)}
      </div>
    </Modal>
  );
}
