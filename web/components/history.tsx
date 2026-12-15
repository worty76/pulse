'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addDays } from '../lib/stats';
import { useDay, useHistory, useJournal, usePutDayNote } from '../lib/api/hooks';
import { useCheckinWriter } from '../lib/ui/checkins';
import { DAYS1, fmt, monthKey, shiftMonth } from '../lib/ui/format';
import { useUi } from './app-context';
import { Draft } from './drawer';
import { Check, Icon, Section } from './ui';
import { LoadError, Loading } from './states';

const STATUS_TEXT: Record<string, string> = { done: 'Everything done', partial: 'Partly done', missed: 'A quiet day', rest: 'Rest day', open: 'Still open', future: 'Planned' };
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const ymOf = (d: string) => ({ y: +d.slice(0, 4), m: +d.slice(5, 7) });

export function History({ date }: { date: string | null }) {
  const ui = useUi();
  const router = useRouter();
  const today = ui.today;
  const start = isDate(date) ? date : today;
  const [sel, setSel] = useState<string | undefined>(start);
  const [ym, setYm] = useState(start ? ymOf(start) : undefined);
  // The first render can come before the server has said what today is.
  if (!sel && today) { setSel(today); setYm(ymOf(today)); }
  if (!sel || !ym || !today) return <Loading />;
  return <Month sel={sel} ym={ym} today={today} setSel={setSel} setYm={setYm} open={(d) => { ui.setViewDate(d); router.push('/app'); }} />;
}

type YM = { y: number; m: number };
function Month({ sel, ym, today, setSel, setYm, open }: { sel: string; ym: YM; today: string; setSel: (d: string) => void; setYm: (v: YM) => void; open: (d: string) => void }) {
  const ui = useUi();
  const router = useRouter();
  const hist = useHistory(monthKey(ym));
  const day = useDay(sel);
  const journal = useJournal().data ?? [];
  const w = useCheckinWriter(sel);
  const putNote = usePutDayNote();

  if (hist.isError) return <LoadError error={hist.error} retry={() => hist.refetch()} />;
  if (!hist.data) return <Loading />;
  const cells = hist.data;
  const pick = (d: string) => { setSel(d); const m = ymOf(d); if (m.y !== ym.y || m.m !== ym.m) setYm(m); };
  const mdays = cells.filter((c) => c.inMonth && c.date <= today);
  const counts: Record<string, number> = {};
  let done = 0, total = 0;
  mdays.forEach((c) => { counts[c.status] = (counts[c.status] || 0) + 1; done += c.done; total += c.total; });
  const mrate = total ? Math.round((done / total) * 100) : 0;
  const future = sel > today;
  const d = day.data;
  const jr = journal.filter((j) => j.date === sel);
  const onKey = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (map[e.key] && (e.target as HTMLElement).classList.contains('cd')) {
      e.preventDefault();
      pick(addDays(sel, map[e.key]));
      setTimeout(() => document.querySelector<HTMLElement>('.cd.sel')?.focus(), 60);
    }
  };
  return (
    <div className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div>
          <span className="eyebrow">{mdays.length} days so far · {mrate}% completed</span>
          <h1 className="display" style={{ fontSize: 'clamp(40px,5.4vw,64px)' }}>{fmt.month(ym.y, ym.m)}</h1>
        </div>
        <div className="dnav">
          <button className="ib" aria-label="Previous month" onClick={() => setYm(shiftMonth(ym, -1))}><Icon n="left" s={16} /></button>
          <button className="btn" onClick={() => { pick(today); setYm(ymOf(today)); }}>Today</button>
          <button className="ib" aria-label="Next month" onClick={() => setYm(shiftMonth(ym, 1))}><Icon n="right" s={16} /></button>
        </div>
      </div>
      <div className="hist">
        <div>
          <div className="cal" role="grid" aria-label={fmt.month(ym.y, ym.m)} onKeyDown={onKey}>
            {DAYS1.map((x, i) => <div key={i} className="wd" role="columnheader">{x}</div>)}
            {cells.map((c) => (
              <button key={c.date} role="gridcell" tabIndex={c.date === sel ? 0 : -1}
                className={'cd' + (c.inMonth ? '' : ' out') + (c.date === sel ? ' sel' : '') + (c.date === today ? ' today' : '') + (c.status === 'future' ? ' fut' : '') + (c.status === 'rest' ? ' rest' : '')}
                style={{ ['--p' as string]: c.status === 'future' ? 0 : c.pct }}
                aria-label={`${fmt.long(c.date)}: ${STATUS_TEXT[c.status]}${c.total ? `, ${c.done} of ${c.total}` : ''}`} aria-selected={c.date === sel}
                onClick={() => pick(c.date)} onDoubleClick={() => open(c.date)}>
                <span className="n">{fmt.day(c.date)}</span>
                {c.status === 'future' ? null : <span className="ic"><i className={'ci ' + c.status} style={{ ['--p' as string]: c.pct }} /></span>}
              </button>
            ))}
          </div>
          <div className="legend">
            <span><i className="ci done" />Complete</span><span><i className="ci partial" style={{ ['--p' as string]: 55 }} />Partial</span>
            <span><i className="ci missed" />Quiet</span><span><i className="ci rest" style={{ margin: 0 }} />Rest or unscheduled</span>
          </div>
          <p className="lede" style={{ marginTop: 26, fontSize: 14 }}>{counts.done || 0} complete, {counts.partial || 0} partial, {counts.missed || 0} quiet and {counts.rest || 0} rest days this month. Double-click a day to open it on Today.</p>
        </div>
        <aside className="dp">
          <span className="eyebrow">{fmt.mono(sel)}</span>
          <div className="big">{future ? '–' : d?.progress.pct ?? ''}<small>{future ? '' : '%'}</small></div>
          {d ? (
            <>
              <p className="lede" style={{ fontSize: 15 }}>{STATUS_TEXT[d.status]}{d.progress.total ? ` · ${d.progress.done} of ${d.progress.total} activities` : ''}{d.status === 'missed' ? '. Nothing recorded, and that is fine.' : ''}</p>
              <div style={{ display: 'flex', gap: 8, margin: '16px 0 0' }}><button className="btn" onClick={() => open(sel)}>Open on Today<Icon n="arrow" s={14} /></button></div>
              <Section label="Activities" count={(d.items ?? []).length} />
              {(d.items ?? []).length ? (d.items ?? []).map((it) => {
                const e = it.checkin, a = it.activity;
                return (
                  <div key={a.id} className={'row' + (it.done ? ' done' : '')} style={{ gridTemplateColumns: '30px 1fr auto', padding: '11px 0', margin: 0 }}>
                    {future ? <i className="chk" style={{ opacity: 0.4 }} /> : <Check h={a} done={it.done} value={e?.value ?? 0} onToggle={() => w.toggle(it)} />}
                    <div style={{ minWidth: 0 }}><span className="nm" style={{ fontSize: 14.5 }}>{a.name}</span>{e?.note ? <span className="ds">{e.note}</span> : null}</div>
                    <span className="meta">{a.type === 'measurable' ? `${e?.value ?? 0}/${a.target}` : a.type === 'observation' && e?.value != null ? fmt.num(e.value) : ''}</span>
                  </div>
                );
              }) : <p style={{ color: 'var(--fg2)', marginTop: 14 }}>Nothing was scheduled. Rest days are part of the plan.</p>}
              {!future ? (
                <>
                  <Section label="Note for the day" />
                  <div style={{ marginTop: 14 }}>
                    <Draft key={sel} area rows={3} placeholder="How did it go?" value={d.note ?? ''} onSave={(v) => putNote.mutate({ date: sel, note: v })} />
                  </div>
                </>
              ) : null}
            </>
          ) : <p className="lede" style={{ fontSize: 15 }}>{day.isError ? 'This day did not load.' : ''}</p>}
          {jr.length ? (
            <>
              <Section label="Journal" />
              {jr.map((j) => <button key={j.id} className="link-row" style={{ gridTemplateColumns: '1fr 20px' }} onClick={() => router.push('/app/journal/' + j.id)}><span className="nm">{j.title || 'Untitled'}</span><Icon n="arrow" s={14} /></button>)}
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
