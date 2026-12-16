/** Focus appearance configuration, presets, validation/clamping, and reduced-motion rules. */

export type FocusPreset = 'calm' | 'cinematic' | 'custom';
export type FocusEntryFx = 'flip' | 'wipe' | 'fade';
export type FocusFieldFx = 'off' | 'ridgeline';
export type FocusTimerFx = 'static' | 'odometer';
export type FocusFinishFx = 'press' | 'hold';
export type FocusDoneSeqFx = 'simple' | 'full';
export type FocusAccentFx = 'lime' | 'blue' | 'ink';

export type FocusFx = {
  preset: FocusPreset;
  entry: FocusEntryFx;
  field: FocusFieldFx;
  fieldIntensity: number; // 0..1
  pulseSpikes: boolean;
  pointerReact: boolean;
  timer: FocusTimerFx;
  sonar: boolean;
  titleReveal: boolean;
  finish: FocusFinishFx;
  holdMs: number; // 400..1200
  doneSequence: FocusDoneSeqFx;
  sound: boolean;
  volume: number; // 0..1
  idleFade: boolean;
  accent: FocusAccentFx;
};

export const FX_STORAGE_KEY = 'pulse.focusFx';
export const CUSTOM_FX_STORAGE_KEY = 'pulse.focusFx.custom';

export const PRESET_CALM: FocusFx = {
  preset: 'calm',
  entry: 'flip',
  field: 'off',
  fieldIntensity: 0,
  pulseSpikes: false,
  pointerReact: false,
  timer: 'static',
  sonar: false,
  titleReveal: false,
  finish: 'press',
  holdMs: 720,
  doneSequence: 'simple',
  sound: false,
  volume: 0.65,
  idleFade: false,
  accent: 'lime',
};

export const PRESET_CINEMATIC: FocusFx = {
  preset: 'cinematic',
  entry: 'wipe',
  field: 'ridgeline',
  fieldIntensity: 0.75,
  pulseSpikes: true,
  pointerReact: true,
  timer: 'odometer',
  sonar: true,
  titleReveal: true,
  finish: 'hold',
  holdMs: 720,
  doneSequence: 'full',
  sound: true,
  volume: 0.65,
  idleFade: true,
  accent: 'lime',
};

export const DEFAULT_FOCUS_FX: FocusFx = PRESET_CINEMATIC;

export const REDUCED_MOTION_LOCKED_KEYS = [
  'entry',
  'field',
  'fieldIntensity',
  'pulseSpikes',
  'pointerReact',
  'timer',
  'sonar',
  'titleReveal',
  'doneSequence',
] as const;

const PRESETS = new Set<FocusPreset>(['calm', 'cinematic', 'custom']);
const ENTRIES = new Set<FocusEntryFx>(['flip', 'wipe', 'fade']);
const FIELDS = new Set<FocusFieldFx>(['off', 'ridgeline']);
const TIMERS = new Set<FocusTimerFx>(['static', 'odometer']);
const FINISHES = new Set<FocusFinishFx>(['press', 'hold']);
const DONE_SEQS = new Set<FocusDoneSeqFx>(['simple', 'full']);
const ACCENTS = new Set<FocusAccentFx>(['lime', 'blue', 'ink']);

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function pickEnum<T extends string>(val: unknown, allowed: Set<T>, fallback: T): T {
  return typeof val === 'string' && allowed.has(val as T) ? (val as T) : fallback;
}

function pickBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function pickNum(val: unknown, min: number, max: number, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? clamp(val, min, max) : fallback;
}

/**
 * Validates and normalizes an untrusted FocusFx object:
 * - Unknown keys are ignored
 * - Missing or invalid keys fall back to Cinematic defaults
 * - Out-of-range numbers are clamped
 */
export function normalizeFocusFx(raw: unknown): FocusFx {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_FOCUS_FX;
  return {
    preset: pickEnum(o.preset, PRESETS, d.preset),
    entry: pickEnum(o.entry, ENTRIES, d.entry),
    field: pickEnum(o.field, FIELDS, d.field),
    fieldIntensity: Math.round(pickNum(o.fieldIntensity, 0, 1, d.fieldIntensity) * 100) / 100,
    pulseSpikes: pickBool(o.pulseSpikes, d.pulseSpikes),
    pointerReact: pickBool(o.pointerReact, d.pointerReact),
    timer: pickEnum(o.timer, TIMERS, d.timer),
    sonar: pickBool(o.sonar, d.sonar),
    titleReveal: pickBool(o.titleReveal, d.titleReveal),
    finish: pickEnum(o.finish, FINISHES, d.finish),
    holdMs: Math.round(pickNum(o.holdMs, 400, 1200, d.holdMs)),
    doneSequence: pickEnum(o.doneSequence, DONE_SEQS, d.doneSequence),
    sound: pickBool(o.sound, d.sound),
    volume: Math.round(pickNum(o.volume, 0, 1, d.volume) * 100) / 100,
    idleFade: pickBool(o.idleFade, d.idleFade),
    accent: pickEnum(o.accent, ACCENTS, d.accent),
  };
}

/**
 * Returns the effective FocusFx when `prefers-reduced-motion: reduce` is active.
 * Never mutates the saved user preferences.
 */
export function applyReducedMotion(fx: FocusFx, reduced: boolean): FocusFx {
  if (!reduced) return fx;
  return {
    ...fx,
    entry: 'fade',
    field: 'off',
    timer: 'static',
    sonar: false,
    titleReveal: false,
    doneSequence: 'simple',
  };
}

export function readCachedFocusFx(): FocusFx {
  if (typeof window === 'undefined') return DEFAULT_FOCUS_FX;
  try {
    const raw = localStorage.getItem(FX_STORAGE_KEY);
    if (!raw) return DEFAULT_FOCUS_FX;
    return normalizeFocusFx(JSON.parse(raw));
  } catch {
    return DEFAULT_FOCUS_FX;
  }
}

export function writeCachedFocusFx(fx: FocusFx): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(fx));
  } catch {
    /* storage unavailable */
  }
}

export function readCustomFocusFx(): FocusFx | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CUSTOM_FX_STORAGE_KEY);
    if (!raw) return null;
    return normalizeFocusFx(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeCustomFocusFx(fx: FocusFx): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_FX_STORAGE_KEY, JSON.stringify({ ...fx, preset: 'custom' }));
  } catch {
    /* storage unavailable */
  }
}
