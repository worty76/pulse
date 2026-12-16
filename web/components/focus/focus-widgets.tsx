'use client';
import { useEffect, useRef, useState } from 'react';
import { clock, ruler, type FocusFinishFx, type FocusTarget, type FocusTimerFx } from '../../lib/focus';
import { Icon } from '../ui';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** Displays formatted time as either static tabular numerals or rolling odometer reels. */
export function FocusClock({ secs, mode }: { secs: number; mode: FocusTimerFx }) {
  const str = clock(secs);
  if (mode === 'static') {
    return (
      <span className="fx-clock mono" aria-live="off">
        {str}
      </span>
    );
  }
  return (
    <span className="fx-clock fx-odo mono" aria-live="off" aria-label={str}>
      {str.split('').map((ch, idx) => {
        if (ch === ':') {
          return (
            <span key={`c-${idx}`} className="fx-odo-col" aria-hidden="true">
              :
            </span>
          );
        }
        const n = Number(ch);
        return (
          <span key={`d-${str.length}-${idx}`} className="fx-odo-slot" aria-hidden="true">
            <span className="fx-odo-reel" style={{ transform: `translateY(${-n * 10}%)` }}>
              {DIGITS.map((d) => (
                <span key={d} className="fx-odo-d">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** 60-minute progress ruler with 1-minute ticks, optional target marker, and HOUR N badge. */
export function MinuteRuler({ secs, target }: { secs: number; target: FocusTarget }) {
  const r = ruler(secs, target);
  const progressPct = Math.min(100, ((r.minute + r.frac) / 60) * 100);

  return (
    <div className="fx-ruler" aria-hidden="true">
      <div className="fx-ruler-head">
        <span className="mono">{r.hour > 0 ? `HOUR ${r.hour + 1}` : '0m'}</span>
        <span className="mono">{r.hour > 0 ? `${(r.hour + 1) * 60}m` : '60m'}</span>
      </div>
      <div className="fx-ruler-track">
        <div className="fx-ruler-fill" style={{ transform: `scaleX(${progressPct / 100})` }} />
        <div className="fx-ruler-ticks">
          {Array.from({ length: 61 }, (_, i) => (
            <i
              key={i}
              className={i % 15 === 0 ? 'maj' : i % 5 === 0 ? 'mid' : ''}
              style={{ opacity: i <= r.minute ? 0.9 : 0.28 }}
            />
          ))}
        </div>
        {r.marker != null ? (
          <span className="fx-ruler-mark" style={{ left: `${r.marker * 100}%` }} title={`${target}m target`} />
        ) : null}
      </div>
    </div>
  );
}

type HoldProps = {
  mode: FocusFinishFx;
  holdMs: number;
  label: string;
  onFinish: () => void;
};

/**
 * Primary Finish button supporting either instant press or hold-to-finish.
 * Keyboard activation (Enter/Space or click with detail === 0) always completes immediately.
 */
export function HoldFinishButton({ mode, holdMs, label, onFinish }: HoldProps) {
  const [holding, setHolding] = useState(false);
  const [pct, setPct] = useState(0);
  const rafRef = useRef(0);
  const startRef = useRef(0);
  const firedRef = useRef(false);

  const cancel = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    setHolding(false);
    setPct(0);
  };

  useEffect(() => () => cancel(), []);

  const beginHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (mode !== 'hold' || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    firedRef.current = false;
    setHolding(true);
    startRef.current = performance.now();

    const step = (now: number) => {
      const p = Math.min(1, (now - startRef.current) / holdMs);
      setPct(p);
      if (p >= 1) {
        firedRef.current = true;
        cancel();
        onFinish();
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Keyboard activation (detail === 0) or press mode always finishes immediately.
    if (mode === 'press' || e.detail === 0) {
      onFinish();
      return;
    }
    if (firedRef.current) {
      firedRef.current = false;
    }
  };

  return (
    <button
      type="button"
      className={'btn fx-fin' + (holding ? ' holding' : '')}
      onPointerDown={beginHold}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onClick={handleClick}
    >
      {mode === 'hold' ? (
        <span className="fx-fin-fill" style={{ transform: `scaleX(${pct})` }} aria-hidden="true" />
      ) : null}
      <span className="fx-fin-txt">
        <Icon n="check" s={15} w={2} />
        {mode === 'hold' ? `Hold to ${label.toLowerCase()}` : label}
        <span className="kbd fx-kbd-inv">D</span>
      </span>
    </button>
  );
}
