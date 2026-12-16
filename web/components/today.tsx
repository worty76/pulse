'use client';
import { useState, type FormEvent } from 'react';
import { addDays } from '../lib/stats';
import { useCreateActivity, useDay } from '../lib/api/hooks';
import { useCheckinWriter } from '../lib/ui/checkins';
import { CATS, fmt } from '../lib/ui/format';
import { formatFocusMinutes } from '../lib/focus';
import type { Day, DayItem } from '../lib/api/client';
import { useUi } from './app-context';
import { CatDot, Check, Empty, Icon, Section, Stepper } from './ui';
import { LoadError, Loading } from './states';

function Row({ it, date, isToday }: { it: DayItem; date: string; isToday: boolean }) {
  const ui = useUi();
  const w = useCheckinWriter(date);
  const a = it.activity, e = it.checkin;
  const val = e?.value ?? 0;
  const focusLabel = formatFocusMinutes(e?.focus);
  const flashed = ui.focus.flash === a.id;
  return (
    <li className={'row' + (it.done ? ' done' : '') + (flashed ? ' just' : '')} data-hid={a.id} data-date={date}>
      <Check h={a} done={it.done} value={val} onToggle={() => w.toggle(it)} />
      <button className="main-b" onClick={() => ui.openDrawer(a.id)} aria-label={'Open details: ' + a.name}>
        <span className="nm">{a.name}</span>
        <span className="ds">{a.type === 'observation' && e?.note ? e.note : a.description}</span>
      </button>
      <div className="meta">
        {focusLabel ? <span className="st fx-min" title={`${Math.round((e?.focus ?? 0) / 60)} min focused`}>{focusLabel}</span> : null}
        {it.streak >= 3 ? <span className="st" title={it.streak + ' day streak'}>{it.streak}d</span> : null}
        {a.type === 'measurable' ? <Stepper h={a} value={val} onChange={(v) => w.setValue(it, v)} /> : null}
        {a.type === 'observation' && e?.value != null ? <span>{fmt.num(e.value)} <span className="st">{a.unit}</span></span> : null}
        {isToday && !it.done ? (
          <button
            type="button"
            className="ib fx-row-btn"
            aria-label={'Focus on ' + a.name}
            title="Start focus  F"
            onClick={(ev) => {
              ev.stopPropagation();
              ui.focus.start(a.id, {
                el: ev.currentTarget.closest<HTMLElement>('[data-hid]') ?? ev.currentTarget,
                x: ev.clientX || undefined,
                y: ev.clientY || undefined,
              });
            }}
          >
            <Icon n="focus" s={15} />
          </button>
        ) : null}
      </div>
    </li>
  );
}

function QuickAdd({ date }: { date: string }) {
  const ui = useUi();
  const create = useCreateActivity();
  const [name, setName] = useState('');
  const [cat, setCat] = useState('Personal');
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const n = name.trim();
    if (!n) return;
    create.mutate({ name: n, category: cat, type: 'binary', schedule: [], once: date }, {
      onSuccess: () => { setName(''); ui.toast(`Added “${n}” to ${date === ui.today ? 'today' : fmt.short(date)}`); },
      onError: (e) => ui.toast(e.message),
    });
  };
  return (
    <form className="qa" onSubmit={submit}>
      <Icon n="plus" s={16} />
      <input ref={ui.quickRef} value={name} onChange={(e) => setName(e.target.value)} placeholder="Add something for this day…" aria-label="Quick add activity" onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.blur(); }} />
      <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">{CATS.map((c) => <option key={c}>{c}</option>)}</select>
      <kbd>N</kbd>
    </form>
  );
}

function Strip({ day }: { day: Day }) {
  const ui = useUi();
  return (
    <div className="dnav">
      <button className="ib" aria-label="Previous day" onClick={() => ui.setViewDate(addDays(day.date, -1))}><Icon n="left" s={16} /></button>
      <div className="strip" role="group" aria-label="Week">
        {day.week.map((p) => (
          <button key={p.date} className={'dayb' + (p.date === day.date ? ' sel' : '')} onClick={() => ui.setViewDate(p.date)} aria-label={fmt.long(p.date)} aria-current={p.date === day.today ? 'date' : undefined}>
            <span className="w">{fmt.wd1(p.date)}</span>
            <span className={'dring' + (p.status === 'rest' ? ' rest' : p.status === 'future' ? ' fut' : '')} style={{ ['--p' as string]: p.pct }} />
            <span className="n">{fmt.day(p.date)}</span>
          </button>
        ))}
      </div>
      <button className="ib" aria-label="Next day" onClick={() => ui.setViewDate(addDays(day.date, 1))}><Icon n="right" s={16} /></button>
      {day.date !== day.today ? <button className="btn" onClick={() => ui.setViewDate(day.today)}>Today</button> : null}
    </div>
  );
}

function headline(day: Day) {
  const isToday = day.date === day.today, future = day.date > day.today, pr = day.progress;
  if (!isToday) return future ? 'Planning ahead.' : `Looking back at ${fmt.wd(day.date)}.`;
  if (!day.items.length) return 'A day to rest.';
  if (pr.pct === 100) return 'Day complete.';
  if (pr.pct === 0) return 'A clean slate.';
  if (pr.pct >= 50) return 'Past halfway.';
  return 'Your day, in motion.';
}

export function Today() {
  const ui = useUi();
  const q = useDay(ui.dayKey);
  const name = ui.settings?.name ?? '';
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <Loading />;
  const day = q.data, date = day.date, pr = day.progress, list = day.items;
  const isToday = date === day.today, future = date > day.today;
  const hr = new Date().getHours();
  const greet = hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const left = list.filter((i) => !i.done);
  const who = name ? `${greet}, ${name}.` : `${greet}.`;
  const sub = !list.length ? 'Nothing is scheduled. Add something below if you want to.'
    : isToday ? (pr.pct === 100 ? `${who} Everything is done. Rest well.` : `${who} ${left.length} left, starting with ${left[0].activity.name.toLowerCase()}.`)
    : future ? `${list.length} activities are scheduled for this day.` : `${pr.done} of ${pr.total} were completed. Nothing here to fix, just to notice.`;
  const cats = [...CATS, ...[...new Set(list.map((i) => i.activity.category))].filter((c) => !CATS.includes(c))];
  const groups = cats.map((c) => [c, list.filter((i) => i.activity.category === c)] as const).filter(([, l]) => l.length);
  const best = day.week.reduce((a, b) => (b.pct > a ? b.pct : a), 0);

  return (
    <div className="page" key={date}>
      <header>
        <div className="t-top"><span className="eyebrow">{fmt.mono(date)}</span><Strip day={day} /></div>
        <h1 className="display">{headline(day)}</h1>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <p className="lede">{sub}</p>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {isToday && left.length > 0 ? (
              <button
                type="button"
                className="btn"
                onClick={(ev) =>
                  ui.focus.start(left[0].activity.id, {
                    el: ev.currentTarget,
                    x: ev.clientX || undefined,
                    y: ev.clientY || undefined,
                  })
                }
              >
                <Icon n="focus" s={14} /> Start focus <kbd>F</kbd>
              </button>
            ) : null}
            <span className="status"><i className={'pdot' + (pr.done > 0 || isToday ? ' live' : '')} />{future ? 'Planned' : isToday ? 'Live' : 'Archived'} · {pr.done} of {pr.total}</span>
          </div>
        </div>
      </header>
      <div className="ov">
        <div><span className="eyebrow">Completed</span><div className="big">{pr.done}<small>/ {pr.total}</small></div><span className="mono" style={{ fontSize: 12, color: 'var(--fg3)' }}>activities</span></div>
        <div><span className="eyebrow">Daily completion</span><div className="big">{pr.pct}<small>%</small></div>
          <div className="meter" role="progressbar" aria-valuenow={pr.pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: pr.pct + '%' }} /></div></div>
        <div><span className="eyebrow">Weekly consistency</span><div className="big">{day.weeklyConsistency}<small>%</small></div>
          <div className="minibars">{day.week.map((d) => (
            <b key={d.date} className={(d.date === date ? 'hi ' : '') + (d.status === 'rest' ? 'rest' : d.status === 'future' ? 'fut' : '')} style={{ height: Math.max(3, (d.pct / Math.max(best, 1)) * 44) + 'px' }} title={fmt.long(d.date) + ' · ' + d.pct + '%'} />
          ))}</div>
          <div className="mb-l">{day.week.map((d) => <span key={d.date}>{fmt.wd1(d.date)}</span>)}</div></div>
      </div>
      <QuickAdd date={date} />
      {!list.length ? <Empty title="Nothing scheduled" body="This is a rest day. Rest counts, and it never lowers your consistency." /> : null}
      {groups.map(([c, l]) => (
        <div key={c}>
          <Section label={<span style={{ display: 'inline-flex', gap: 9, alignItems: 'center' }}><CatDot c={c} />{c}</span>} count={`${l.filter((i) => i.done).length} / ${l.length}`} />
          <ul className="list">{l.map((it) => <Row key={it.activity.id} it={it} date={date} isToday={isToday} />)}</ul>
        </div>
      ))}
    </div>
  );
}

