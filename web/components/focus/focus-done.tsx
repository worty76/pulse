'use client';
import { useEffect, useState } from 'react';
import { clock, type FocusDoneSeqFx, type FocusSession } from '../../lib/focus';
import type { DayItem, GoalWithProgress } from '../../lib/api/client';
import { Icon } from '../ui';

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

/** Done screen showing three real facts (focused time, today's completion, linked goal progress). */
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
  const targetSecs = session.secs ?? 0;
  const [displaySecs, setDisplaySecs] = useState(sequence === 'full' ? 0 : targetSecs);

  useEffect(() => {
    if (sequence !== 'full') {
      setDisplaySecs(targetSecs);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 620;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplaySecs(Math.round(targetSecs * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sequence, targetSecs]);

  const goalCur = goal?.progress.current ?? session.gb?.current ?? 0;
  const goalPrev = session.gb?.current ?? goalCur;
  const goalDelta = Math.max(0, Math.round((goalCur - goalPrev) * 100) / 100);
  const goalTarget = goal?.progress.target ?? session.gb?.target ?? 0;
  const goalUnit = goal?.unit ?? session.gb?.unit ?? '';

  return (
    <div className={'fx-done' + (sequence === 'full' ? ' full' : '')}>
      <div className="fx-done-mark" aria-hidden="true">
        {sequence === 'full' ? <span className="fx-burst" /> : null}
        <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
          <circle cx="22" cy="22" r="20" className="fx-done-c" />
          <path d="M13 22.5 19.5 29 31 16" className="fx-done-p" />
        </svg>
      </div>

      <p className="eyebrow" style={{ marginTop: 18 }}>
        {session.complete === false ? 'Session logged' : 'Completed'}
      </p>
      <h2 className="fx-done-title">{item.activity.name}</h2>

      <div className="fx-facts">
        <div className="fx-fact">
          <span className="eyebrow">Time focused</span>
          <strong className="mono">{clock(displaySecs)}</strong>
        </div>

        <div className="fx-fact">
          <span className="eyebrow">Today</span>
          <strong className="mono">
            {todayDone} / {todayTotal}
          </strong>
        </div>

        {session.gb || goal ? (
          <div className="fx-fact">
            <span className="eyebrow">{goal?.title ?? session.gb?.title}</span>
            <strong className="mono">
              {goalCur}/{goalTarget} {goalUnit}
              {goalDelta > 0 ? <em className="fx-delta"> +{goalDelta}</em> : null}
            </strong>
          </div>
        ) : null}
      </div>

      <div className="fx-done-act">
        <button type="button" className="btn" onClick={onUndo}>
          Undo <span className="kbd">Z</span>
        </button>
        {nextHabit ? (
          <button type="button" className="btn p" onClick={onNext}>
            Next: {nextHabit.activity.name} <span className="kbd fx-kbd-inv">N</span>
          </button>
        ) : null}
        <button type="button" className={nextHabit ? 'btn' : 'btn p'} onClick={onBack}>
          Back to Today <span className={'kbd' + (nextHabit ? '' : ' fx-kbd-inv')}>Enter</span>
        </button>
      </div>
    </div>
  );
}
