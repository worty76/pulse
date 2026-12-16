/** Pure Focus session math and check-in rules. Framework-free and side-effect free. */

export const TARGETS = [null, 25, 45, 60, 90] as const;
export type FocusTarget = (typeof TARGETS)[number];
export type FocusPhase = 'active' | 'paused' | 'done';

export const FOCUS_STORAGE_KEY = 'pulse.focus';
export const MIN_PAUSE_SECS = 5;

export type FocusHabitLike = {
  id: string;
  type: 'binary' | 'measurable' | 'observation';
  target?: number;
  unit?: string;
};

export type FocusCheckinLike = {
  done?: boolean;
  value?: number | null;
  focus?: number;
};

export type FocusSnapshot = {
  done?: boolean;
  value?: number | null;
  focus?: number;
};

export type GoalProgressSnapshot = {
  id: string;
  title: string;
  current: number;
  target: number;
  unit: string;
};

export type DayProgressSnapshot = {
  done: number;
  total: number;
};

export type FocusSession = {
  habitId: string;
  date: string;
  /** Accumulated elapsed milliseconds before the current active segment. */
  acc: number;
  /** Timestamp (ms) when the current active segment started, or null while paused/done. */
  since: number | null;
  target: FocusTarget;
  phase: FocusPhase;
  /** Frozen elapsed seconds when phase === 'done'. */
  secs?: number;
  /** Pre-finish check-in snapshot for Undo. */
  prev?: FocusSnapshot;
  /** Goal progress before finish, for showing the delta on Done. */
  gb?: GoalProgressSnapshot | null;
  /** Day progress before finish. */
  pb?: DayProgressSnapshot | null;
  /** Whether finishing completed the habit (time-unit measurables may be partial). */
  complete?: boolean;
};

export function elapsedMs(s: Pick<FocusSession, 'acc' | 'since'> | null | undefined, now: number): number {
  if (!s) return 0;
  return s.acc + (s.since != null ? Math.max(0, now - s.since) : 0);
}

const pad = (n: number) => String(n).padStart(2, '0');

export function clock(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function nextTarget(t: FocusTarget): FocusTarget {
  const idx = TARGETS.indexOf(t);
  return TARGETS[(idx + 1) % TARGETS.length];
}

export type RulerState = {
  hour: number;
  minute: number;
  frac: number;
  marker: number | null;
};

/** One tick per minute across a 60-minute window. `marker` is the target's 0..1 position in that window, or null. */
export function ruler(secs: number, target: FocusTarget): RulerState {
  const safe = Math.max(0, secs);
  const hour = Math.floor(safe / 3600);
  const within = safe - hour * 3600;
  let marker: number | null = null;
  if (target) {
    const ts = target * 60;
    if (Math.floor((ts - 1) / 3600) === hour) {
      marker = (ts - hour * 3600) / 3600;
    }
  }
  return {
    hour,
    minute: Math.floor(within / 60),
    frac: (within % 60) / 60,
    marker,
  };
}

export type TargetState =
  | { reached: true; over: number }
  | { reached: false; left: number }
  | null;

export function targetState(secs: number, target: FocusTarget): TargetState {
  if (!target) return null;
  const targetSecs = target * 60;
  return secs >= targetSecs
    ? { reached: true, over: secs - targetSecs }
    : { reached: false, left: targetSecs - secs };
}

export function isTimeUnit(h: Pick<FocusHabitLike, 'type' | 'unit'>): boolean {
  return h.type === 'measurable' && /^min/i.test(h.unit || '');
}

/** Check-in patch written when a Focus session finishes. Time-based measurables log focused minutes. */
export function finishPatch(
  hb: Pick<FocusHabitLike, 'type' | 'target' | 'unit'>,
  entry: FocusCheckinLike | null | undefined,
  secs: number,
): Partial<FocusCheckinLike> {
  const e = entry ?? {};
  const focus = (e.focus ?? 0) + Math.max(0, Math.round(secs));
  if (hb.type === 'measurable') {
    const cur = e.value ?? 0;
    const value = isTimeUnit(hb)
      ? cur + Math.round(secs / 60)
      : Math.max(cur, hb.target ?? 1);
    return { value, focus };
  }
  return { done: true, focus };
}

export function snapshot(entry: FocusCheckinLike | null | undefined): FocusSnapshot {
  const e = entry ?? {};
  return { done: e.done, value: e.value, focus: e.focus };
}

export function nextUndone<T extends { id: string }>(
  habits: readonly T[],
  isDoneFn: (h: T) => boolean,
  currentId: string,
): T | null {
  return habits.find((h) => h.id !== currentId && !isDoneFn(h)) ?? null;
}

/** Formats stored focus seconds for Today rows (e.g. "25m", "1h 12m"), or null when under 1 minute. */
export function formatFocusMinutes(secs: number | null | undefined): string | null {
  if (!secs || secs < 60) return null;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
