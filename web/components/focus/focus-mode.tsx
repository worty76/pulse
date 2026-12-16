'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { CatDot, Icon } from '../ui';
import { useDay } from '../../lib/api/hooks';
import { RidgelineField } from './field';
import { FocusDone } from './focus-done';
import { FocusStylePopover } from './focus-style-popover';
import { FocusClock, HoldFinishButton, MinuteRuler } from './focus-widgets';
import { focusAudio } from './sound';
import { useReducedMotion } from './use-reduced-motion';
import type { FocusController } from './use-focus';

type Props = {
  focus: FocusController;
  fx: FocusFx;
  onUpdateFx: (next: FocusFx) => void;
  lightTheme: boolean;
};

/** Unified Focus mode overlay for both Calm and Cinematic presets, driven by FocusFx. */
export function FocusMode({ focus, fx, onUpdateFx, lightTheme }: Props) {
  const { session, open, origin, currentItem, currentGoal, nextHabit, finishHint } = focus;
  const dayQ = useDay('today');
  const reducedMotion = useReducedMotion();
  const eff = useMemo(() => applyReducedMotion(fx, reducedMotion), [fx, reducedMotion]);

  const [now, setNow] = useState(() => Date.now());
  const [entered, setEntered] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [sonarTick, setSonarTick] = useState(0);
  const [sonarMin, setSonarMin] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<RidgelineField | null>(null);
  const lastMinRef = useRef(0);
  const targetHitRef = useRef(false);
  const idleTimerRef = useRef<number | undefined>(undefined);

  const secs = useMemo(() => {
    if (!session) return 0;
    if (session.phase === 'done') return session.secs ?? 0;
    return Math.floor(elapsedMs(session, now) / 1000);
  }, [session, now]);

  const tState = useMemo(() => (session ? targetState(secs, session.target) : null), [secs, session]);

  // Portal mounting & background inert + scroll lock
  useEffect(() => {
    if (!open) {
      setEntered(false);
      setStyleOpen(false);
      return;
    }
    const appEl = document.querySelector<HTMLElement>('.app');
    if (appEl) appEl.inert = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const raf = requestAnimationFrame(() => setEntered(true));
    focusAudio.play('enter', eff.sound, eff.volume);

    const focusTimer = window.setTimeout(() => {
      rootRef.current?.focus();
    }, 30);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(focusTimer);
      if (appEl) appEl.inert = false;
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Wall-clock tick while active (never counts ticks)
  useEffect(() => {
    if (!open || !session || session.phase !== 'active') return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [open, session?.phase, session?.habitId]);

  // Sonar rings, minute chime, target reached chime, polite aria-live announcements
  useEffect(() => {
    if (!open || !session || session.phase !== 'active') return;
    setSonarTick(secs);
    const mins = Math.floor(secs / 60);
    if (mins > lastMinRef.current) {
      lastMinRef.current = mins;
      setSonarMin(mins);
      setAnnounce(`${mins} ${mins === 1 ? 'minute' : 'minutes'} focused`);
      focusAudio.play('minute', eff.sound, eff.volume);
      fieldRef.current?.triggerPulseBurst();
    }
    if (tState?.reached && !targetHitRef.current) {
      targetHitRef.current = true;
      setAnnounce(`Target reached: ${session.target} minutes`);
      focusAudio.play('target', eff.sound, eff.volume);
      fieldRef.current?.triggerPulseBurst();
    } else if (!tState?.reached) {
      targetHitRef.current = false;
    }
  }, [secs, open, session, tState, eff.sound, eff.volume]);

  // Reset minute tracking on new habit
  useEffect(() => {
    lastMinRef.current = Math.floor(secs / 60);
    targetHitRef.current = Boolean(tState?.reached);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.habitId]);

  // Browser tab title shows running time while active
  useEffect(() => {
    if (!open || !session || session.phase !== 'active' || !currentItem) return;
    const prevTitle = document.title;
    document.title = `${clock(secs)} · ${currentItem.activity.name} — PULSE`;
    return () => {
      document.title = prevTitle;
    };
  }, [open, session?.phase, secs, currentItem]);

  // Ridgeline canvas lifecycle
  useEffect(() => {
    if (!open || eff.field !== 'ridgeline' || eff.fieldIntensity <= 0) {
      fieldRef.current?.destroy();
      fieldRef.current = null;
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const opts = {
      intensity: eff.fieldIntensity,
      pulseSpikes: eff.pulseSpikes,
      pointerReact: eff.pointerReact,
      accent: eff.accent,
      paused: session?.phase !== 'active',
      lightTheme,
    };
    if (!fieldRef.current) {
      try {
        fieldRef.current = new RidgelineField(canvas, opts);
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

  // Idle chrome fade after 3s of no input
  const bumpIdle = useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimerRef.current);
    if (!eff.idleFade || !open || session?.phase !== 'active' || styleOpen) return;
    idleTimerRef.current = window.setTimeout(() => setIdle(true), 3000);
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
    }
  }, [session, focus, eff.sound, eff.volume]);

  const handleFinish = useCallback(() => {
    focus.finish();
    setAnnounce('Session completed');
    focusAudio.play('done', eff.sound, eff.volume);
    fieldRef.current?.triggerPulseBurst();
  }, [focus, eff.sound, eff.volume]);

  const handleLeave = useCallback(() => {
    focusAudio.play('leave', eff.sound, eff.volume);
    focus.commitLeave();
  }, [focus, eff.sound, eff.volume]);

  const handleNext = useCallback(() => {
    if (!nextHabit) return;
    focus.start(nextHabit.activity.id);
  }, [nextHabit, focus]);

  const handleToggleSound = useCallback(() => {
    onUpdateFx({ ...fx, sound: !fx.sound, preset: 'custom' });
  }, [fx, onUpdateFx]);

  // Keyboard shortcuts + Focus trap while overlay is open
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

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const ox = origin?.x ?? vw / 2;
  const oy = origin?.y ?? vh / 2;
  const maxR = Math.ceil(Math.hypot(Math.max(ox, vw - ox), Math.max(oy, vh - oy)));

  const entryStyle: React.CSSProperties =
    eff.entry === 'wipe'
      ? {
          clipPath: entered ? `circle(${maxR}px at ${ox}px ${oy}px)` : `circle(0px at ${ox}px ${oy}px)`,
        }
      : eff.entry === 'flip' && origin?.rect && !entered
        ? {
            transform: `translate(${origin.rect.left + origin.rect.width / 2 - vw / 2}px, ${origin.rect.top + origin.rect.height / 2 - vh / 2}px) scale(0.92)`,
            opacity: 0,
          }
        : {};

  const words = currentItem.activity.name.split(/\s+/);
  const todayDone = dayQ.data?.progress.done ?? session.pb?.done ?? 0;
  const todayTotal = dayQ.data?.progress.total ?? session.pb?.total ?? 0;

  return createPortal(
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Focus on ${currentItem.activity.name}`}
      className={
        'fx-ov' +
        (entered ? ' fx-in' : '') +
        (idle ? ' fx-idle' : '') +
        ` fx-entry-${eff.entry}` +
        ` fx-acc-${eff.accent}`
      }
      style={entryStyle}
      onPointerMove={(e) => {
        bumpIdle();
        fieldRef.current?.setPointer(e.clientX, e.clientY, true);
        if (eff.titleReveal && !reducedMotion) {
          setTilt({
            x: ((e.clientX / Math.max(1, vw)) - 0.5) * 10,
            y: ((e.clientY / Math.max(1, vh)) - 0.5) * 6,
          });
        }
      }}
      onPointerLeave={() => {
        fieldRef.current?.setPointer(-9999, -9999, false);
        setTilt({ x: 0, y: 0 });
      }}
      onPointerDown={(e) => {
        bumpIdle();
        fieldRef.current?.triggerShock(e.clientX, e.clientY);
      }}
    >
      {eff.field === 'ridgeline' && eff.fieldIntensity > 0 ? (
        <canvas ref={canvasRef} className="fx-canvas" aria-hidden="true" />
      ) : null}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>

      {/* Top chrome */}
      <header className="fx-top">
        <button type="button" className="btn fx-ghost" onClick={handleLeave}>
          <Icon n="left" s={15} /> Today <span className="kbd">Esc</span>
        </button>

        <div className="fx-crumb">
          <CatDot c={currentItem.activity.category} />
          <span>{currentItem.activity.category}</span>
          {session.phase === 'paused' ? <span className="fx-badge">Paused</span> : null}
        </div>

        <div className="fx-top-r">
          {session.phase !== 'done' ? (
            <div className="fx-targets" role="group" aria-label="Session target">
              {TARGETS.map((t) => (
                <button
                  key={String(t)}
                  type="button"
                  className={session.target === t ? 'on' : ''}
                  aria-pressed={session.target === t}
                  onClick={() => focus.setTarget(t)}
                >
                  {t ? `${t}m` : 'Open'}
                </button>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            className="ib fx-ib"
            aria-label={fx.sound ? 'Mute focus sound' : 'Unmute focus sound'}
            title="Toggle sound  M"
            onClick={handleToggleSound}
          >
            <Icon n={fx.sound ? 'sound' : 'mute'} s={17} />
          </button>

          <div className="fx-style-wrap">
            <button
              type="button"
              className={'btn fx-ghost' + (styleOpen ? ' on' : '')}
              aria-expanded={styleOpen}
              onClick={() => setStyleOpen((v) => !v)}
            >
              <Icon n="sliders" s={14} /> Style <span className="kbd">S</span>
            </button>
            <FocusStylePopover
              open={styleOpen}
              fx={fx}
              reducedMotion={reducedMotion}
              onChange={onUpdateFx}
              onClose={() => setStyleOpen(false)}
            />
          </div>
        </div>
      </header>

      {/* Main stage */}
      <div className="fx-stage">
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
            <h1
              className={'fx-title' + (eff.titleReveal ? ' reveal' : '')}
              style={
                eff.titleReveal
                  ? { transform: `translate3d(${tilt.x.toFixed(1)}px, ${tilt.y.toFixed(1)}px, 0)` }
                  : undefined
              }
            >
              {words.map((w, i) => (
                <span key={`${currentItem.activity.id}-${i}`} className="fx-word-wrap">
                  <span className="fx-word" style={{ transitionDelay: `${i * 55}ms` }}>
                    {w}
                  </span>
                </span>
              ))}
            </h1>

            <div className="fx-clock-wrap">
              {eff.sonar && session.phase === 'active' ? (
                <div className="fx-sonar" aria-hidden="true">
                  <span key={`s-${sonarTick}`} className="fx-ring sec" />
                  {sonarMin > 0 ? <span key={`m-${sonarMin}`} className="fx-ring min" /> : null}
                </div>
              ) : null}
              <FocusClock secs={secs} mode={eff.timer} />
            </div>

            <div className="fx-sub mono">
              {tState ? (
                tState.reached ? (
                  <span className="fx-over">TARGET REACHED · +{clock(tState.over)}</span>
                ) : (
                  <span>{clock(tState.left)} remaining</span>
                )
              ) : (
                <span>{session.phase === 'paused' ? 'Paused' : 'In focus'}</span>
              )}
            </div>

            <MinuteRuler secs={secs} target={session.target} />

            <div className="fx-actions">
              <button type="button" className="btn fx-pause" onClick={handlePauseResume}>
                <Icon n={session.phase === 'active' ? 'pause' : 'play'} s={14} />
                {session.phase === 'active' ? 'Pause' : 'Resume'}
                <span className="kbd">Space</span>
              </button>

              <HoldFinishButton
                mode={eff.finish}
                holdMs={eff.holdMs}
                label={finishHint}
                onFinish={handleFinish}
              />
            </div>
          </>
        )}
      </div>

      {/* Subtle footer shortcut bar */}
      <footer className="fx-foot">
        {session.phase === 'done' ? (
          <span>
            <span className="kbd">Z</span> Undo · {nextHabit ? <><span className="kbd">N</span> Next · </> : null}
            <span className="kbd">Enter</span> Back to Today
          </span>
        ) : (
          <span>
            <span className="kbd">Space</span> Pause · <span className="kbd">D</span> Done ·{' '}
            <span className="kbd">T</span> Target · <span className="kbd">M</span> Sound ·{' '}
            <span className="kbd">S</span> Style
          </span>
        )}
      </footer>
    </div>,
    document.body,
  );
}
