'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  TARGETS,
  applyReducedMotion,
  clock,
  elapsedMs,
  nextTarget,
  targetState,
  type FocusFx,
} from '../../lib/focus';
import { CatDot, Icon, Pulse } from '../ui';
import { useDay } from '../../lib/api/hooks';
import { RidgelineField } from './field';
import { FocusDone } from './focus-done';
import { FocusStylePopover } from './focus-style-popover';
import { FocusClock, HoldFinishButton, MinuteRuler } from './focus-widgets';
import { spawnRing } from './rings';
import { focusAudio } from './sound';
import { useReducedMotion } from './use-reduced-motion';
import type { FocusController } from './use-focus';

const OUT3 = 'cubic-bezier(0.22, 1, 0.36, 1)';
const WIPE_MS = 900;

type Props = {
  focus: FocusController;
  fx: FocusFx;
  onUpdateFx: (next: FocusFx) => void;
  lightTheme: boolean;
};

/** Unified Focus mode overlay (Calm & Cinematic presets) with Prototype 2 motion fidelity. */
export function FocusMode({ focus, fx, onUpdateFx, lightTheme }: Props) {
  const { session, open, origin, currentItem, currentGoal, nextHabit, finishHint } = focus;
  const dayQ = useDay('today');
  const reducedMotion = useReducedMotion();
  const eff = useMemo(() => applyReducedMotion(fx, reducedMotion), [fx, reducedMotion]);

  const [now, setNow] = useState(() => Date.now());
  const [styleOpen, setStyleOpen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [popIdx, setPopIdx] = useState(-1);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockWrapRef = useRef<HTMLDivElement>(null);
  const footRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<RidgelineField | null>(null);
  const underRef = useRef<Animation[]>([]);
  const leavingRef = useRef(false);
  const lastMinRef = useRef(0);
  const targetHitRef = useRef(false);
  const idleTimerRef = useRef<number | undefined>(undefined);

  const secs = useMemo(() => {
    if (!session) return 0;
    if (session.phase === 'done') return session.secs ?? 0;
    return Math.floor(elapsedMs(session, now) / 1000);
  }, [session, now]);

  const tState = useMemo(() => (session ? targetState(secs, session.target) : null), [secs, session]);
  const accentColor = eff.accent === 'blue' ? 'var(--blue)' : eff.accent === 'ink' ? 'var(--fg)' : 'var(--lime)';

  const clockCenter = useCallback(() => {
    const r = clockWrapRef.current?.getBoundingClientRect();
    if (r) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return { x: window.innerWidth / 2, y: window.innerHeight * 0.45 };
  }, []);

  // Entry transition (circular wipe + dual SVG rings + underlying page ripple, FLIP, or fade)
  useLayoutEffect(() => {
    if (!open || !rootRef.current) {
      setStyleOpen(false);
      leavingRef.current = false;
      return;
    }
    const el = rootRef.current;
    const appEl = document.querySelector<HTMLElement>('.app');
    if (appEl) appEl.inert = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    leavingRef.current = false;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const ox = origin?.x ?? vw / 2;
    const oy = origin?.y ?? vh / 2;

    focusAudio.play('enter', eff.sound, eff.volume);

    if (reducedMotion || !el.animate) {
      el.style.opacity = '1';
    } else if (eff.entry === 'wipe') {
      const R = Math.hypot(Math.max(ox, vw - ox), Math.max(oy, vh - oy)) + 24;
      el.animate(
        [{ clipPath: `circle(0px at ${ox}px ${oy}px)` }, { clipPath: `circle(${R}px at ${ox}px ${oy}px)` }],
        { duration: WIPE_MS, easing: OUT3, fill: 'backwards' },
      );
      spawnRing(ox, oy, { from: 0, to: R, dur: WIPE_MS, w: 2, color: accentColor });
      spawnRing(ox, oy, { from: 0, to: R, dur: WIPE_MS, delay: 90, w: 1, op: 0.35, halo: false, color: accentColor });
      fieldRef.current?.wave(ox / Math.max(1, vw), 1.15, 0.52);

      // Subtle ripple through underlying page elements as the circular wipe overtakes them
      const nodes = Array.from(
        document.querySelectorAll<HTMLElement>('.app .row,.app header,.app .ov>div,.app .sec,.app .qa,.app .rail .ni,.app .brand,.app .fbar'),
      );
      underRef.current = nodes
        .map((n) => {
          const r = n.getBoundingClientRect();
          if (r.bottom < -60 || r.top > vh + 60) return null;
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const d = Math.hypot(cx - ox, cy - oy);
          const k = Math.exp(-d / 700);
          const ux = (cx - ox) / (d || 1);
          const uy = (cy - oy) / (d || 1);
          const te = (1 - Math.pow(1 - Math.min(d / R, 1), 1 / 3)) * WIPE_MS;
          return n.animate(
            [
              { transform: 'none', opacity: 1 },
              { transform: `translate(${ux * 20 * k}px,${uy * 20 * k}px) scale(.985)`, opacity: 0.3 },
            ],
            { duration: 380, delay: Math.max(0, te - 140), easing: OUT3, fill: 'both' },
          );
        })
        .filter((a): a is Animation => a !== null);
    } else if (eff.entry === 'flip' && origin?.rect) {
      const r = origin.rect;
      el.animate(
        [
          { clipPath: `inset(${r.top}px ${vw - r.right}px ${vh - r.bottom}px ${r.left}px round 10px)` },
          { clipPath: 'inset(0px 0px 0px 0px round 0px)' },
        ],
        { duration: 520, easing: OUT3, fill: 'backwards' },
      );
    } else {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    }

    const focusTimer = window.setTimeout(() => rootRef.current?.focus(), 30);

    return () => {
      window.clearTimeout(focusTimer);
      underRef.current.forEach((a) => a.cancel());
      underRef.current = [];
      if (appEl) appEl.inert = false;
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Wall-clock tick while active
  useEffect(() => {
    if (!open || !session || session.phase !== 'active') return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [open, session?.phase, session?.habitId]);

  // Per-second sonar ring, per-minute big ring + ruler pop + wave, target reached ring
  useEffect(() => {
    if (!open || !session || session.phase !== 'active' || secs === 0) return;
    const c = clockCenter();
    const mins = Math.floor(secs / 60);

    if (mins > lastMinRef.current) {
      lastMinRef.current = mins;
      setAnnounce(`${mins} ${mins === 1 ? 'minute' : 'minutes'} focused`);
      focusAudio.play('minute', eff.sound, eff.volume);
      setPopIdx((mins - 1) % 60);
      window.setTimeout(() => setPopIdx(-1), 900);
      if (eff.sonar && !reducedMotion) {
        spawnRing(c.x, c.y, { from: 80, to: 520, dur: 1800, w: 1.5, op: 0.5, color: accentColor });
      }
      fieldRef.current?.wave(c.x / Math.max(1, window.innerWidth), 0.65, 0.5, 2200);
    } else if (eff.sonar && !reducedMotion) {
      spawnRing(c.x, c.y, { from: 70, to: 250, dur: 1500, w: 1, op: 0.14, halo: false, color: accentColor });
    }

    if (tState?.reached && !targetHitRef.current) {
      targetHitRef.current = true;
      setAnnounce(`Target reached: ${session.target} minutes`);
      focusAudio.play('target', eff.sound, eff.volume);
      if (eff.sonar && !reducedMotion) {
        spawnRing(c.x, c.y, { from: 60, to: 900, dur: 1700, w: 2, color: accentColor });
      }
      fieldRef.current?.wave(0.5, 1.0, 0.6, 2600);
    } else if (!tState?.reached) {
      targetHitRef.current = false;
    }
  }, [secs, open, session, tState, eff.sound, eff.volume, eff.sonar, reducedMotion, accentColor, clockCenter]);

  useEffect(() => {
    lastMinRef.current = Math.floor(secs / 60);
    targetHitRef.current = Boolean(tState?.reached);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.habitId]);

  // Tab title shows running time
  useEffect(() => {
    if (!open || !session || !currentItem) return;
    const prevTitle = document.title;
    document.title =
      (session.phase === 'active'
        ? clock(secs)
        : session.phase === 'paused'
          ? `Paused ${clock(secs)}`
          : 'Done') +
      ` · ${currentItem.activity.name} — PULSE`;
    return () => {
      document.title = prevTitle;
    };
  }, [open, session?.phase, secs, currentItem]);

  // Perspective 3D Ridgeline canvas lifecycle
  useEffect(() => {
    if (!open || eff.field !== 'ridgeline' || eff.fieldIntensity <= 0) {
      fieldRef.current?.destroy();
      fieldRef.current = null;
      return;
    }
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    const opts = {
      intensity: eff.fieldIntensity,
      pulseSpikes: eff.pulseSpikes,
      pointerReact: eff.pointerReact,
      accent: eff.accent,
      phase: session?.phase ?? 'active',
      lightTheme,
    };
    if (!fieldRef.current) {
      try {
        fieldRef.current = new RidgelineField(canvas, root, opts);
        fieldRef.current.wave(0.5, 0.9, 0.55);
      } catch {
        fieldRef.current = null;
      }
    } else {
      fieldRef.current.update(opts);
    }
  }, [
    open,
    eff.field,
    eff.fieldIntensity,
    eff.pulseSpikes,
    eff.pointerReact,
    eff.accent,
    session?.phase,
    lightTheme,
  ]);

  useEffect(() => {
    if (!open) {
      fieldRef.current?.destroy();
      fieldRef.current = null;
    }
    return () => {
      fieldRef.current?.destroy();
      fieldRef.current = null;
    };
  }, [open]);

  // Idle chrome fade after 3.2s of no input
  const bumpIdle = useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimerRef.current);
    if (!eff.idleFade || !open || session?.phase !== 'active' || styleOpen) return;
    idleTimerRef.current = window.setTimeout(() => setIdle(true), 3200);
  }, [eff.idleFade, open, session?.phase, styleOpen]);

  useEffect(() => {
    bumpIdle();
    return () => window.clearTimeout(idleTimerRef.current);
  }, [bumpIdle]);

  const handlePauseResume = useCallback(() => {
    if (!session) return;
    if (session.phase === 'active') {
      focus.pause();
      setAnnounce('Focus paused');
      focusAudio.play('pause', eff.sound, eff.volume);
    } else if (session.phase === 'paused') {
      focus.resume();
      setAnnounce('Focus resumed');
      focusAudio.play('resume', eff.sound, eff.volume);
      fieldRef.current?.wave(0.5, 0.7, 0.55);
    }
  }, [session, focus, eff.sound, eff.volume]);

  const handleFinish = useCallback(() => {
    focus.finish();
    setAnnounce('Check-in recorded');
    focusAudio.play('done', eff.sound, eff.volume);
    const c = clockCenter();
    if (eff.doneSequence === 'full' && !reducedMotion) {
      spawnRing(c.x, c.y, { from: 40, to: 760, dur: 1400, w: 2.2, color: accentColor });
      spawnRing(c.x, c.y, { from: 40, to: 520, dur: 1100, delay: 110, w: 1, op: 0.4, halo: false, color: accentColor });
    }
    fieldRef.current?.wave(0.5, 1.35, 0.65, 2800);
  }, [focus, eff.sound, eff.volume, eff.doneSequence, reducedMotion, accentColor, clockCenter]);

  // Animated exit (reverse circular wipe when wipe is active, clean fade otherwise)
  const handleLeave = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    focusAudio.play('leave', eff.sound, eff.volume);
    fieldRef.current?.fadeOut();

    const el = rootRef.current;
    if (reducedMotion || !el?.animate) {
      focus.commitLeave();
      return;
    }

    el.classList.add('leaving');
    underRef.current.forEach((a) => a.cancel());
    underRef.current = [];

    if (eff.entry === 'wipe') {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const ox = origin?.x ?? vw / 2;
      const oy = origin?.y ?? vh / 2;
      const R = Math.hypot(Math.max(ox, vw - ox), Math.max(oy, vh - oy)) + 24;
      spawnRing(ox, oy, { from: R, to: 0, dur: 520, w: 1.5, op: 0.45, halo: false, color: accentColor });
      const anim = el.animate(
        [{ clipPath: `circle(${R}px at ${ox}px ${oy}px)` }, { clipPath: `circle(0px at ${ox}px ${oy}px)` }],
        { duration: 520, easing: OUT3, fill: 'forwards' },
      );
      anim.onfinish = () => focus.commitLeave();
    } else {
      const anim = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
      anim.onfinish = () => focus.commitLeave();
    }
  }, [eff.sound, eff.volume, eff.entry, reducedMotion, origin, accentColor, focus]);

  const handleNext = useCallback(() => {
    if (!nextHabit) return;
    focus.start(nextHabit.activity.id);
    fieldRef.current?.wave(0.5, 1.0, 0.55);
  }, [nextHabit, focus]);

  const handleToggleSound = useCallback(() => {
    onUpdateFx({ ...fx, sound: !fx.sound, preset: 'custom' });
  }, [fx, onUpdateFx]);

  // Magnetic pull on footer buttons
  const handleMagnet = (e: React.PointerEvent) => {
    if (reducedMotion || !eff.pointerReact || !footRef.current) return;
    footRef.current.querySelectorAll<HTMLElement>('.fyb').forEach((b) => {
      const r = b.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      b.style.transform = d < 120 ? `translate(${(dx * 0.12).toFixed(1)}px,${(dy * 0.18).toFixed(1)}px)` : '';
    });
  };

  // Keyboard shortcuts + focus trap
  useEffect(() => {
    if (!open || !session) return;
    const onKey = (e: KeyboardEvent) => {
      bumpIdle();
      if (e.key === 'Tab') {
        const root = rootRef.current;
        if (!root) return;
        const focusables = Array.from(
          root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === root)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key;
      const lower = key.toLowerCase();

      if (key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (styleOpen) setStyleOpen(false);
        else handleLeave();
        return;
      }

      if (session.phase === 'done') {
        if (lower === 'z') {
          e.preventDefault();
          focus.undo();
        } else if (lower === 'n' && nextHabit) {
          e.preventDefault();
          handleNext();
        } else if (key === 'Enter') {
          e.preventDefault();
          handleLeave();
        }
        return;
      }

      if (key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT') return;
        e.preventDefault();
        handlePauseResume();
      } else if (lower === 'd' || (key === 'Enter' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON')) {
        e.preventDefault();
        handleFinish();
      } else if (lower === 't') {
        e.preventDefault();
        focus.setTarget(nextTarget(session.target));
      } else if (lower === 'm') {
        e.preventDefault();
        handleToggleSound();
      } else if (lower === 's') {
        e.preventDefault();
        setStyleOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, session, styleOpen, bumpIdle, handleLeave, handlePauseResume, handleFinish, handleNext, handleToggleSound, focus, nextHabit]);

  if (!open || !session || !currentItem || typeof document === 'undefined') return null;

  const words = currentItem.activity.name.split(/\s+/);
  const todayDone = dayQ.data?.progress.done ?? session.pb?.done ?? 0;
  const todayTotal = dayQ.data?.progress.total ?? session.pb?.total ?? 0;
  const minFrac = (secs % 60) / 60;
  const reached = Boolean(tState?.reached);

  return createPortal(
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Focus on ${currentItem.activity.name}`}
      className={
        'fx-ov fx-in' +
        ` is-${session.phase}` +
        (idle ? ' fx-idle' : '') +
        (reached ? ' reached' : '') +
        ` fx-entry-${eff.entry}` +
        ` fx-acc-${eff.accent}`
      }
      onPointerMove={(e) => {
        bumpIdle();
        handleMagnet(e);
      }}
      onPointerDown={(e) => {
        bumpIdle();
        if (eff.pointerReact && !reducedMotion) {
          fieldRef.current?.wave(e.clientX / Math.max(1, window.innerWidth), 0.75, 0.55, 2000);
        }
      }}
    >
      {eff.field === 'ridgeline' && eff.fieldIntensity > 0 ? (
        <canvas ref={canvasRef} className="fx-canvas" aria-hidden="true" />
      ) : null}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>

      {/* Top chrome */}
      <header className="fy-top fy-rise" style={{ ['--d' as string]: '180ms' }}>
        <span className="fy-brand" aria-hidden="true">
          <Pulse />
        </span>
        <span className="eyebrow fy-mode">
          {session.phase === 'done' ? (
            <Icon n="check" s={12} w={2.4} />
          ) : (
            <i className={'pdot' + (session.phase === 'active' ? ' live' : '')} />
          )}
          Focus
        </span>

        <div className="fy-tr">
          <button
            type="button"
            className="fy-ico"
            aria-label={fx.sound ? 'Mute focus sound' : 'Unmute focus sound'}
            title="Toggle sound  M"
            onClick={handleToggleSound}
          >
            <Icon n={fx.sound ? 'sound' : 'mute'} s={16} />
          </button>

          <div className="fx-style-wrap">
            <button
              type="button"
              className={'fy-leave' + (styleOpen ? ' on' : '')}
              aria-expanded={styleOpen}
              onClick={() => setStyleOpen((v) => !v)}
            >
              <Icon n="sliders" s={14} />
              <span>Style</span>
              <kbd>S</kbd>
            </button>
            <FocusStylePopover
              open={styleOpen}
              fx={fx}
              reducedMotion={reducedMotion}
              onChange={onUpdateFx}
              onClose={() => setStyleOpen(false)}
            />
          </div>

          <button type="button" className="fy-leave" onClick={handleLeave}>
            <span>{session.phase === 'done' ? 'Back to Today' : 'Leave'}</span>
            <kbd>Esc</kbd>
          </button>
        </div>
      </header>

      {/* Center stage */}
      <main className="fy-stage">
        {session.phase === 'done' ? (
          <FocusDone
            session={session}
            item={currentItem}
            goal={currentGoal}
            todayDone={todayDone}
            todayTotal={todayTotal}
            nextHabit={nextHabit}
            sequence={eff.doneSequence}
            onUndo={focus.undo}
            onNext={handleNext}
            onBack={handleLeave}
          />
        ) : (
          <>
            <div className="fy-head">
              <span className="eyebrow fy-cat fy-rise" style={{ ['--d' as string]: '220ms' }}>
                <CatDot c={currentItem.activity.category} />
                {currentItem.activity.category}
                {session.phase === 'paused' ? <span className="fx-badge">Paused</span> : null}
              </span>

              <h1 className={'fy-title' + (eff.titleReveal ? ' reveal' : '')}>
                {words.map((w, i) => (
                  <span key={`${currentItem.activity.id}-${i}`} className="fy-w">
                    <span
                      className="fy-wi"
                      style={
                        {
                          ['--i' as string]: i,
                          ['--base' as string]: '260ms',
                        } as React.CSSProperties
                      }
                    >
                      {w}
                    </span>
                  </span>
                ))}
              </h1>
            </div>

            <div className="fy-clock" ref={clockWrapRef}>
              <FocusClock secs={secs} mode={eff.timer} />
              <div className="fy-min" aria-hidden="true">
                <i style={{ transform: `scaleX(${minFrac})` }} />
              </div>
              <span className="eyebrow fy-state">
                {tState
                  ? tState.reached
                    ? tState.over > 0
                      ? `Target reached · +${clock(tState.over)}`
                      : 'Target reached'
                    : `${clock(tState.left)} to target`
                  : session.phase === 'paused'
                    ? 'Paused'
                    : 'In focus'}
              </span>
            </div>
          </>
        )}
      </main>

      {/* Footer: dramatic 60-minute ruler + targets + magnetic action buttons */}
      <footer className="fy-foot fy-rise" ref={footRef} style={{ ['--d' as string]: '420ms' }}>
        {session.phase !== 'done' ? (
          <>
            <MinuteRuler secs={secs} target={session.target} popIdx={popIdx} />

            <div className="fy-ctl">
              <div className="fy-targets" role="group" aria-label="Target duration">
                <span className="eyebrow">Target</span>
                {TARGETS.map((t) => (
                  <button
                    key={String(t)}
                    type="button"
                    className={'fy-chip' + (session.target === t ? ' on' : '')}
                    aria-pressed={session.target === t}
                    onClick={() => focus.setTarget(t)}
                  >
                    {t ? `${t}m` : 'Open'}
                  </button>
                ))}
                <kbd>T</kbd>
              </div>

              <div className="fy-act">
                <button type="button" className="fyb" onClick={handlePauseResume}>
                  <Icon n={session.phase === 'active' ? 'pause' : 'play'} s={14} />
                  <span>{session.phase === 'active' ? 'Pause' : 'Resume'}</span>
                  <kbd>Space</kbd>
                </button>

                <HoldFinishButton
                  mode={eff.finish}
                  holdMs={eff.holdMs}
                  label={finishHint}
                  onFinish={handleFinish}
                />
              </div>
            </div>
          </>
        ) : null}
      </footer>
    </div>,
    document.body,
  );
}
