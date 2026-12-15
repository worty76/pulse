'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useActivities, useGoals, useJournal, useJournalWrites } from '../lib/api/hooks';
import { useDebouncedEffect } from '../lib/ui/checkins';
import { fmt } from '../lib/ui/format';
import type { JournalEntry, JournalInput } from '../lib/api/client';
import { useUi } from './app-context';
import { Empty, Icon, kbdOnPrimary } from './ui';
import { LoadError, Loading } from './states';

const PROMPTS = ['What did I learn today?', 'What got in the way?', 'What would make tomorrow easier?'];
const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
const draftOf = (j: JournalEntry): JournalInput => ({ date: j.date, title: j.title, body: j.body, goalIds: j.goalIds, activityIds: j.activityIds });

/** Creates an entry for today and moves to it. */
export function NewEntry() {
  const router = useRouter();
  const ui = useUi();
  const { create } = useJournalWrites();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; // strict mode runs effects twice; one entry is enough
    started.current = true;
    create.mutate({ title: '', body: '' }, {
      onSuccess: (j) => router.replace('/app/journal/' + j.id),
      onError: (e) => { ui.toast(e.message); router.replace('/app/journal'); },
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Loading />;
}

export function Journal({ id }: { id: string | null }) {
  const ui = useUi();
  const router = useRouter();
  const q = useJournal();
  const [search, setSearch] = useState('');
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <Loading />;
  const sorted = [...q.data].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)));
  const t = search.toLowerCase();
  const list = t ? sorted.filter((j) => (j.title + ' ' + j.body).toLowerCase().includes(t)) : sorted;
  const cur = id ? q.data.find((j) => j.id === id) : sorted[0];
  return (
    <div className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div><span className="eyebrow">{q.data.length} {q.data.length === 1 ? 'entry' : 'entries'}</span><h1 className="display" style={{ fontSize: 'clamp(40px,5.4vw,64px)' }}>Journal</h1></div>
        <button className="btn pri" onClick={() => router.push('/app/journal/new')}><Icon n="plus" s={15} w={2} />New entry <kbd style={kbdOnPrimary}>N</kbd></button>
      </div>
      <div className="jr">
        <div className="jl">
          <input className="in" placeholder="Search entries" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search entries" style={{ marginBottom: 8 }} />
          {list.length ? list.map((j) => (
            <button key={j.id} className={'je' + (cur?.id === j.id ? ' on' : '')} onClick={() => router.push('/app/journal/' + j.id)}>
              <span className="eyebrow">{fmt.short(j.date)} {j.date.slice(0, 4)}</span><span className="t">{j.title || 'Untitled'}</span><span className="x">{j.body || 'Empty entry'}</span>
            </button>
          )) : <p style={{ color: 'var(--fg2)', padding: 14 }}>{search ? 'Nothing matches that search.' : 'No entries yet.'}</p>}
        </div>
        {cur ? <Editor key={cur.id} entry={cur} today={ui.today} /> : <Empty title={id ? 'Entry not found' : 'Start writing'} body={id ? 'It may have been deleted.' : 'Notes, observations, what you learned. A few lines is enough.'} action={<button className="btn pri" onClick={() => router.push('/app/journal/new')}>New entry</button>} />}
      </div>
    </div>
  );
}

function Editor({ entry, today }: { entry: JournalEntry; today?: string }) {
  const ui = useUi();
  const router = useRouter();
  const goals = useGoals().data ?? [];
  const habits = (useActivities().data ?? []).filter((h) => !h.once);
  const { update, remove } = useJournalWrites();
  const [d, setD] = useState<JournalInput>(() => draftOf(entry));
  const [sure, setSure] = useState(false);
  const dirty = useRef(false);
  const gone = useRef(false);
  const latest = useRef(d);
  latest.current = d;
  const tt = useRef<HTMLTextAreaElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const up = (p: Partial<JournalInput>) => { dirty.current = true; setD((x) => ({ ...x, ...p })); };

  const save = () => {
    if (!dirty.current || gone.current) return;
    dirty.current = false;
    update.mutate({ id: entry.id, body: latest.current }, { onError: (e) => { dirty.current = true; ui.toast(e.message); } });
  };
  useDebouncedEffect(save, [d], 600, dirty.current);
  useEffect(() => () => { if (dirty.current && !gone.current) update.mutate({ id: entry.id, body: latest.current }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const t = tt.current; if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; } }, [d.title]);
  useEffect(() => { const t = ta.current; if (t) { t.style.height = 'auto'; t.style.height = Math.max(320, t.scrollHeight) + 'px'; } }, [d.body]);

  type Opt = { kind: 'goal' | 'habit'; id: string; label: string };
  const opts: Opt[] = [...goals.map((g) => ({ kind: 'goal' as const, id: g.id, label: g.title })), ...habits.map((h) => ({ kind: 'habit' as const, id: h.id, label: h.name }))];
  const goalIds = d.goalIds ?? [], activityIds = d.activityIds ?? [];
  const linked = (o: Opt) => (o.kind === 'goal' ? goalIds : activityIds).includes(o.id);
  const label = (kind: 'goal' | 'habit', id: string) => opts.find((o) => o.kind === kind && o.id === id)?.label ?? id;
  const links: Opt[] = [...goalIds.map((id) => ({ kind: 'goal' as const, id, label: label('goal', id) })), ...activityIds.map((id) => ({ kind: 'habit' as const, id, label: label('habit', id) }))];
  const unlink = (o: Opt) => up(o.kind === 'goal' ? { goalIds: goalIds.filter((x) => x !== o.id) } : { activityIds: activityIds.filter((x) => x !== o.id) });
  const addLink = (o?: Opt) => { if (o && !linked(o)) up(o.kind === 'goal' ? { goalIds: [...goalIds, o.id] } : { activityIds: [...activityIds, o.id] }); };

  const del = () => {
    if (!sure) return setSure(true);
    gone.current = true;
    remove.mutate(entry.id, { onSuccess: () => { router.push('/app/journal'); ui.toast('Entry deleted'); }, onError: (e) => { gone.current = false; ui.toast(e.message); } });
  };

  return (
    <div className="jw">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <input type="date" className="mono" aria-label="Entry date" value={d.date ?? ''} max={today} onChange={(e) => e.target.value && up({ date: e.target.value })}
          style={{ background: 'none', border: '1px solid var(--line)', borderRadius: 8, padding: '5px 9px', fontSize: 12, color: 'var(--fg2)' }} />
        <span className="mono" style={{ fontSize: 12, color: 'var(--fg3)' }}>{words(d.body)} words</span>
      </div>
      <textarea className="jt" rows={1} ref={tt} value={d.title} placeholder="Untitled" onChange={(e) => up({ title: e.target.value.replace(/\n/g, ' ') })}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ta.current?.focus(); } }} aria-label="Title" />
      <textarea ref={ta} value={d.body} placeholder="Write what you noticed, learned or want to remember…" onChange={(e) => up({ body: e.target.value })} aria-label="Entry" />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0 26px' }}>
        {PROMPTS.map((p) => <button key={p} className="tag" onClick={() => { up({ body: d.body + (d.body && !d.body.endsWith('\n') ? '\n\n' : '') + p + '\n' }); ta.current?.focus(); }}>{p}</button>)}
      </div>
      <span className="eyebrow">Linked to</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
        {links.map((l) => (
          <span key={l.kind + l.id} className={'tag ' + (l.kind === 'goal' ? 'blue' : '')}>
            <Icon n={l.kind === 'goal' ? 'goals' : 'habits'} s={12} />{l.label}
            <button aria-label={'Remove link to ' + l.label} onClick={() => unlink(l)} style={{ display: 'grid' }}><Icon n="x" s={12} /></button>
          </span>
        ))}
        <select className="in" style={{ width: 'auto', height: 28, fontSize: 12, borderRadius: 99 }} value="" aria-label="Link to goal or habit" onChange={(e) => addLink(opts[Number(e.target.value)])}>
          <option value="">Link to…</option>{opts.map((o, i) => <option key={o.kind + o.id} value={i}>{o.kind === 'goal' ? 'Goal' : 'Habit'}: {o.label}</option>)}
        </select>
      </div>
      <button className="btn ghost" style={{ marginTop: 20 }} onClick={del}><Icon n="trash" s={14} />{sure ? 'Click again to delete' : 'Delete entry'}</button>
    </div>
  );
}
