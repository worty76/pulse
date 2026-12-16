import { describe, expect, it } from 'vitest';
import {
  TARGETS,
  elapsedMs,
  clock,
  nextTarget,
  ruler,
  targetState,
  isTimeUnit,
  finishPatch,
  snapshot,
  nextUndone,
  formatFocusMinutes,
  PRESET_CALM,
  PRESET_CINEMATIC,
  DEFAULT_FOCUS_FX,
  normalizeFocusFx,
  applyReducedMotion,
} from './index';

describe('Focus session logic', () => {
  it('1. elapsedMs derives wall-clock elapsed time and handles pauses & negative clock skew', () => {
    expect(elapsedMs(null, 1000)).toBe(0);
    expect(elapsedMs({ acc: 5000, since: null }, 9000)).toBe(5000);
    expect(elapsedMs({ acc: 5000, since: 8000 }, 10500)).toBe(7500);
    expect(elapsedMs({ acc: 5000, since: 12000 }, 10000)).toBe(5000);
  });

  it('2. clock formats MM:SS below 1 hour and H:MM:SS at or above 1 hour', () => {
    expect(clock(-5)).toBe('00:00');
    expect(clock(0)).toBe('00:00');
    expect(clock(65)).toBe('01:05');
    expect(clock(3599)).toBe('59:59');
    expect(clock(3600)).toBe('1:00:00');
    expect(clock(3661)).toBe('1:01:01');
  });

  it('3. nextTarget cycles through TARGETS cleanly', () => {
    expect(TARGETS).toEqual([null, 25, 45, 60, 90]);
    expect(nextTarget(null)).toBe(25);
    expect(nextTarget(25)).toBe(45);
    expect(nextTarget(45)).toBe(60);
    expect(nextTarget(60)).toBe(90);
    expect(nextTarget(90)).toBe(null);
  });

  it('4. ruler tracks hour window, minute progress, and target marker placement', () => {
    const r1 = ruler(15 * 60 + 30, 45);
    expect(r1).toEqual({ hour: 0, minute: 15, frac: 0.5, marker: 0.75 });

    // 60m target stays on hour 0 at 1.0
    expect(ruler(120, 60).marker).toBe(1);
    expect(ruler(3600, 60).marker).toBeNull();

    // 90m target appears on hour 1 at 0.5
    expect(ruler(120, 90).marker).toBeNull();
    expect(ruler(3700, 90)).toEqual({ hour: 1, minute: 1, frac: 40 / 60, marker: 0.5 });
  });

  it('5. targetState reports remaining time or overtime once target is reached', () => {
    expect(targetState(100, null)).toBeNull();
    expect(targetState(600, 25)).toEqual({ reached: false, left: 900 });
    expect(targetState(1500, 25)).toEqual({ reached: true, over: 0 });
    expect(targetState(1620, 25)).toEqual({ reached: true, over: 120 });
  });

  it('6. finishPatch handles binary, observation, counted measurable, and time-unit measurable', () => {
    // binary
    expect(finishPatch({ type: 'binary' }, null, 900)).toEqual({ done: true, focus: 900 });
    // observation accumulates previous focus seconds
    expect(finishPatch({ type: 'observation' }, { focus: 300 }, 600)).toEqual({ done: true, focus: 900 });
    // counted measurable reaches at least target
    expect(finishPatch({ type: 'measurable', target: 20, unit: 'pages' }, { value: 5 }, 600)).toEqual({
      value: 20,
      focus: 600,
    });
    expect(finishPatch({ type: 'measurable', target: 20, unit: 'pages' }, { value: 25, focus: 120 }, 600)).toEqual({
      value: 25,
      focus: 720,
    });
    // time-unit measurable adds rounded minutes (may be partial)
    expect(isTimeUnit({ type: 'measurable', unit: 'min' })).toBe(true);
    expect(isTimeUnit({ type: 'measurable', unit: 'Minutes' })).toBe(true);
    expect(isTimeUnit({ type: 'measurable', unit: 'pages' })).toBe(false);
    expect(finishPatch({ type: 'measurable', target: 60, unit: 'min' }, { value: 10, focus: 600 }, 1500)).toEqual({
      value: 35,
      focus: 2100,
    });
  });

  it('7. snapshot preserves prior fields for undo and nextUndone picks next eligible habit', () => {
    expect(snapshot(null)).toEqual({ done: undefined, value: undefined, focus: undefined });
    expect(snapshot({ done: false, value: 12, focus: 300 })).toEqual({ done: false, value: 12, focus: 300 });

    const habits = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const done = new Set(['b']);
    expect(nextUndone(habits, (h) => done.has(h.id), 'a')).toEqual({ id: 'c' });
    expect(nextUndone(habits, (h) => done.has(h.id) || h.id === 'c', 'a')).toBeNull();

    expect(formatFocusMinutes(59)).toBeNull();
    expect(formatFocusMinutes(60)).toBe('1m');
    expect(formatFocusMinutes(3600)).toBe('1h');
    expect(formatFocusMinutes(4320)).toBe('1h 12m');
  });
});

describe('FocusFx validation, clamping, and reduced motion', () => {
  it('fills missing keys with Cinematic defaults and strips unknown keys', () => {
    const out = normalizeFocusFx({ unknownKey: 'boom', preset: 'calm' });
    expect(out).toEqual({ ...DEFAULT_FOCUS_FX, preset: 'calm' });
    expect('unknownKey' in out).toBe(false);
  });

  it('clamps out-of-range numbers and rejects invalid enums', () => {
    const out = normalizeFocusFx({
      preset: 'ultra',
      entry: 'teleport',
      fieldIntensity: 9.5,
      holdMs: 100,
      volume: -2,
      accent: 'neon',
      sound: 'yes',
    });
    expect(out.preset).toBe(PRESET_CINEMATIC.preset);
    expect(out.entry).toBe(PRESET_CINEMATIC.entry);
    expect(out.fieldIntensity).toBe(1);
    expect(out.holdMs).toBe(400);
    expect(out.volume).toBe(0);
    expect(out.accent).toBe('lime');
    expect(out.sound).toBe(PRESET_CINEMATIC.sound);

    expect(normalizeFocusFx({ holdMs: 5000, fieldIntensity: -0.5, volume: 1.8 })).toMatchObject({
      holdMs: 1200,
      fieldIntensity: 0,
      volume: 1,
    });
  });

  it('applyReducedMotion forces static motion fields without mutating saved config', () => {
    const saved = { ...PRESET_CINEMATIC, sound: true, finish: 'hold' as const };
    const reduced = applyReducedMotion(saved, true);
    expect(reduced).toMatchObject({
      entry: 'fade',
      field: 'off',
      timer: 'static',
      sonar: false,
      titleReveal: false,
      doneSequence: 'simple',
      sound: true,
      finish: 'hold',
    });
    // Original object untouched
    expect(saved.entry).toBe('wipe');
    expect(saved.field).toBe('ridgeline');
    expect(applyReducedMotion(PRESET_CALM, false)).toBe(PRESET_CALM);
  });
});
