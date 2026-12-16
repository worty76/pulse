'use client';
import { useEffect, useState } from 'react';
import { clock, type FocusDoneSeqFx, type FocusSession } from '../../lib/focus';
import type { DayItem, GoalWithProgress } from '../../lib/api/client';

type Props = {
  session: FocusSession;
  item: DayItem;
  goal: GoalWithProgress | null;
  todayDone: number;
  todayTotal: number;
  nextHabit: DayItem | null;
  sequence: FocusDoneSeqFx;
  onUndo: () => void;
  onNext: () => void;
  onBack: () => void;
};

function useTween(from: number, to: number, active: boolean, dur: number, delay: number): number {
  const [v, setV] = useState(active ? from : to);
  useEffect(() => {
    if (!active) {
      setV(to);
      return;
    }
    let raf = 0;
    const t = window.setTimeout(() => {
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / dur);
        setV(from + (to - from) * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      window.clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [from, to, active, dur, delay]);
  return v;
}

/** Done state with Prototype 2 drawing checkmark, count-up tweens, and 3 real facts. */
export function FocusDone({
  session,
  item,
  goal,
  todayDone,
  todayTotal,
  nextHabit,
  sequence,
  onUndo,
  onNext,
  onBack,
}: Props) {
  const full = sequence === 'full';
  const targetSecs = session.secs ?? 0;
  const goalCur = goal?.progress.current ?? session.gb?.current ?? 0;
  const goalPrev = session.gb?.current ?? goalCur;
  const goalDelta = Math.max(0, Math.round((goalCur - goalPrev) * 100) / 100);
  const goalTarget = goal?.progress.target ?? session.gb?.target ?? 0;
  const goalUnit = goal?.unit ?? session.gb?.unit ?? '';
  const pct = todayTotal > 0 ? Math.round((todayDone / todayTotal) * 100) : 0;

  const tSecs = Math.round(useTween(0, targetSecs, full, 1000, 520));
  const tDone = Math.round(useTween(Math.max(0, todayDone - 1), todayDone, full, 750, 720));
  const tPct = Math.round(useTween(Math.max(0, pct - 15), pct, full, 900, 720));
  const tGoal = Math.round(useTween(goalPrev, goalCur, full, 1000, 820) * 100) / 100;

  return (
    <div className={'fy-done-wrap' + (full ? ' full' : '')}>
      <div className="fy-ok" aria-hidden="true">
        <svg viewBox="0 0 96 96">
          <circle className="c" cx="48" cy="48" r="44" />
          <path className="k" d="M29 49.5 42 62.5 68 35" />
        </svg>
      </div>

      <p className="eyebrow" style={{ marginTop: 6 }}>
        {session.complete === false ? 'Session logged' : 'Check-in recorded'}
      </p>
      <h2 className="fy-title" style={{ marginTop: 4 }}>
        {item.activity.name}
      </h2>

      <section className="fy-result" aria-label="Session summary">
        <div className="fy-fact">
          <span className="eyebrow">Focused</span>
          <div className="fy-big mono">{clock(tSecs)}</div>
          <span className="fy-small">this session</span>
        </div>

        <div className="fy-fact">
          <span className="eyebrow">Today</span>
          <div className="fy-big mono">
            {tDone}
            <small> / {todayTotal}</small>
          </div>
          <div className="meter">
            <i style={{ width: `${tPct}%` }} />
          </div>
        </div>

        {session.gb || goal ? (
          <div className="fy-fact">
            <span className="eyebrow">{goal?.title ?? session.gb?.title}</span>
            <div className="fy-big mono">
              {tGoal}
              <small> / {goalTarget}</small>
            </div>
            <span className="fy-small">
              {goalDelta > 0 ? `+${goalDelta} ${goalUnit} from this check-in` : goalUnit}
            </span>
          </div>
        ) : null}
      </section>

      <div className="fy-act" style={{ marginTop: 22 }}>
        <button type="button" className="fyb" onClick={onUndo}>
          <span>Undo</span>
          <kbd>Z</kbd>
        </button>
        {nextHabit ? (
          <button type="button" className="fyb lime" onClick={onNext}>
            <span>Next: {nextHabit.activity.name}</span>
            <kbd>N</kbd>
          </button>
        ) : null}
        <button type="button" className={nextHabit ? 'fyb' : 'fyb lime'} onClick={onBack}>
          <span>Back to Today</span>
          <kbd>Enter</kbd>
        </button>
      </div>
    </div>
  );
}
