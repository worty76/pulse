'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clock, ruler, type FocusFinishFx, type FocusTarget, type FocusTimerFx } from '../../lib/focus';
import { Icon } from '../ui';

const ROLL_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function RollDigit({ ch }: { ch: string }) {
  const st = useRef({ cur: ch, prev: ch, go: false });
  const colRef = useRef<HTMLSpanElement>(null);

  if (st.current.cur !== ch) {
    st.current.prev = st.current.cur;
    st.current.cur = ch;
    st.current.go = true;
  }

  useLayoutEffect(() => {
    if (st.current.go && colRef.current?.animate) {
      st.current.go = false;
      colRef.current.animate(
        [{ transform: 'translateY(0)' }, { transform: 'translateY(-50%)' }],
        { duration: 520, easing: ROLL_EASE },
      );
    }
  });

  return (
    <span className="fy-d" aria-hidden="true">
      <span className="fy-col" ref={colRef}>
        <span>{st.current.prev}</span>
        <span>{st.current.cur}</span>
      </span>
    </span>
  );
}

/** Displays formatted time as either static tabular numerals or Prototype 2 rolling odometer digits. */
export function FocusClock({ secs, mode }: { secs: number; mode: FocusTimerFx }) {
  const str = clock(secs);
  if (mode === 'static') {
    return (
      <div className="fy-time mono" role="timer" aria-live="off" aria-label={`Elapsed ${str}`}>
        {str}
      </div>
    );
  }
  return (
    <div className="fy-time mono" role="timer" aria-live="off" aria-label={`Elapsed ${str}`}>
      {str.split('').map((ch, idx) =>
        ch === ':' ? (
          <span key={`c-${idx}`} className="fy-colon" aria-hidden="true">
            :
          </span>
        ) : (
          <RollDigit key={`d-${str.length}-${idx}`} ch={ch} />
        ),
      )}
    </div>
  );
}

/** 60-minute vertical-tick ruler with live growing current minute bar, pop pulse, and target marker. */
export function MinuteRuler({ secs, target, popIdx }: { secs: number; target: FocusTarget; popIdx: number }) {
  const r = ruler(secs, target);

  return (
    <div
      className="fy-ruler"
      aria-hidden="true"
      data-hour={r.hour > 0 ? `HOUR ${r.hour + 1}` : ''}
    >
      {Array.from({ length: 60 }, (_, i) => (
        <i
          key={i}
          className={
            (i < r.minute ? 'on' : i === r.minute ? 'cur' : '') +
            (i % 15 === 0 ? ' big' : '') +
            (i === popIdx ? ' pop' : '')
          }
          style={i === r.minute ? ({ ['--f' as string]: r.frac } as React.CSSProperties) : undefined}
        />
      ))}
      {r.marker != null ? (
        <span className="fy-mark" style={{ left: `${Math.min(r.marker, 1) * 100}%` }}>
          <em>{target} MIN</em>
        </span>
      ) : null}
      <span className="fy-end l">0</span>
      <span className="fy-end r">60 MIN</span>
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
 * Primary Finish button supporting either instant press or Prototype 2 dual-layer clip-path hold-to-finish.
 * Keyboard activation (click with detail === 0) always completes immediately.
 */
export function HoldFinishButton({ mode, holdMs, label, onFinish }: HoldProps) {
  const [holding, setHolding] = useState(false);
  const [nudge, setNudge] = useState(false);
  const fillRef = useRef<HTMLSpanElement>(null);
  const inkRef = useRef<HTMLSpanElement>(null);
  const holdRef = useRef<{ anims: Animation[]; to: number } | null>(null);
  const firedRef = useRef(false);

  const cancel = (shortTap = false) => {
    const h = holdRef.current;
    if (!h) return;
    holdRef.current = null;
    window.clearTimeout(h.to);
    h.anims.forEach((a) => a.cancel());
    setHolding(false);
    if (shortTap) {
      setNudge(true);
      window.setTimeout(() => setNudge(false), 480);
    }
  };

  useEffect(() => () => cancel(false), []);

  const beginHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (mode !== 'hold' || e.button !== 0 || holdRef.current) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    firedRef.current = false;
    setHolding(true);

    const anims: Animation[] = [];
    const timing: KeyframeAnimationOptions = { duration: holdMs, easing: 'linear', fill: 'forwards' };
    if (fillRef.current?.animate) {
      anims.push(fillRef.current.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], timing));
    }
    if (inkRef.current?.animate) {
      anims.push(
        inkRef.current.animate(
          [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }],
          timing,
        ),
      );
    }

    const to = window.setTimeout(() => {
      holdRef.current = null;
      firedRef.current = true;
      setHolding(false);
      anims.forEach((a) => a.cancel());
      onFinish();
    }, holdMs);

    holdRef.current = { anims, to };
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (mode === 'press' || e.detail === 0) {
      onFinish();
      return;
    }
    if (firedRef.current) {
      firedRef.current = false;
    }
  };

  if (mode === 'press') {
    return (
      <button type="button" className="fyb lime" onClick={handleClick}>
        <Icon n="check" s={15} w={2.2} />
        <span>{label}</span>
        <kbd>D</kbd>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={'fyb hold' + (holding ? ' holding' : '') + (nudge ? ' nudge' : '')}
      onPointerDown={beginHold}
      onPointerUp={() => cancel(true)}
      onPointerCancel={() => cancel(false)}
      onClick={handleClick}
    >
      <span className="fy-hf" ref={fillRef} aria-hidden="true" />
      <span className="fy-hl">
        <Icon n="check" s={15} w={2.2} />
        <span>Hold to {label.toLowerCase()}</span>
        <kbd>D</kbd>
      </span>
      <span className="fy-hl ink" ref={inkRef} aria-hidden="true">
        <Icon n="check" s={15} w={2.2} />
        <span>Hold to {label.toLowerCase()}</span>
        <kbd>D</kbd>
      </span>
    </button>
  );
}
