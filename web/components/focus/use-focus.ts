'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDay, useGoals, usePutCheckin } from '../../lib/api/hooks';
import type { Checkin, DayItem } from '../../lib/api/client';
import {
  FOCUS_STORAGE_KEY,
  MIN_PAUSE_SECS,
  elapsedMs,
  finishPatch,
  isTimeUnit,
  nextUndone,
  snapshot,
  type FocusSession,
  type FocusTarget,
  type GoalProgressSnapshot,
} from '../../lib/focus';

export type FocusOrigin = {
  rect?: DOMRect;
  x: number;
  y: number;
  backEl?: HTMLElement | null;
};

export type StartFocusOptions = {
  el?: HTMLElement | null;
  x?: number;
  y?: number;
};

function readStoredSession(): FocusSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FOCUS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FocusSession;
    if (!parsed || typeof parsed.habitId !== 'string' || typeof parsed.date !== 'string') return null;
    // Restored sessions always resume paused so reload/crash never fabricates elapsed time.
    return {
      ...parsed,
      acc: Math.max(0, Number(parsed.acc) || 0),
      since: null,
      phase: 'paused',
    };
  } catch {
    return null;
  }
}

function writeStoredSession(s: FocusSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!s || s.phase === 'done') {
      localStorage.removeItem(FOCUS_STORAGE_KEY);
      return;
    }
    const acc = elapsedMs(s, Date.now());
    const persisted: FocusSession = { ...s, acc, since: null, phase: 'paused' };
    localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(persisted));
  } catch {
    /* storage unavailable */
  }
}

function measureOrigin(habitId: string, opts?: StartFocusOptions): FocusOrigin {
  const rowEl =
    opts?.el ??
    (typeof document !== 'undefined'
      ? (document.querySelector(`[data-hid="${habitId}"]`) as HTMLElement | null)
      : null);
  const rect = rowEl?.getBoundingClientRect();
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const x = opts?.x ?? (rect ? rect.left + rect.width / 2 : vw / 2);
  const y = opts?.y ?? (rect ? rect.top + rect.height / 2 : vh / 2);
  const backEl = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  return { rect, x, y, backEl };
}

export function useFocus(today: string | undefined, toast: (m: string) => void) {
  const dayQ = useDay('today');
  const goalsQ = useGoals();
  const putCheckin = usePutCheckin();

  const [session, setSession] = useState<FocusSession | null>(null);
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState<FocusOrigin | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const hydrated = useRef(false);
  const sessionRef = useRef<FocusSession | null>(null);
  sessionRef.current = session;

  const items: DayItem[] = useMemo(() => dayQ.data?.items ?? [], [dayQ.data]);
  const eligible = useMemo(() => items.filter((it) => !it.done), [items]);

  // Hydrate persisted paused session once today's date and items are known.
  useEffect(() => {
    if (hydrated.current || !today || !dayQ.data) return;
    hydrated.current = true;
    const saved = readStoredSession();
    if (!saved) return;
    if (saved.date !== today) {
      writeStoredSession(null);
      return;
    }
    const item = dayQ.data.items.find((it) => it.activity.id === saved.habitId);
    if (!item || item.done) {
      writeStoredSession(null);
      return;
    }
    setSession(saved);
  }, [today, dayQ.data]);

  // Periodically persist active sessions as paused so reload/crash preserves elapsed time.
  useEffect(() => {
    if (!session || session.phase === 'done') return;
    writeStoredSession(session);
    const id = window.setInterval(() => writeStoredSession(sessionRef.current), 4000);
    const onUnload = () => writeStoredSession(sessionRef.current);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [session?.habitId, session?.phase]);

  const currentItem = useMemo(
    () => (session ? items.find((it) => it.activity.id === session.habitId) ?? null : null),
    [items, session],
  );

  const currentGoal = useMemo(() => {
    if (!currentItem || !goalsQ.data) return null;
    const aid = currentItem.activity.id;
    const gid = currentItem.activity.goalId;
    return goalsQ.data.find((g) => g.driver === aid || (gid && g.id === gid)) ?? null;
  }, [currentItem, goalsQ.data]);

  const nextHabit = useMemo(() => {
    if (!session) return null;
    const found = nextUndone(
      items.map((it) => ({ id: it.activity.id, item: it })),
      (x) => x.item.done,
      session.habitId,
    );
    return found?.item ?? null;
  }, [items, session]);

  const start = useCallback(
    (habitId: string, opts?: StartFocusOptions) => {
      if (!today) return;
      const item = items.find((it) => it.activity.id === habitId);
      if (!item || item.done) {
        toast('That habit is already done today');
        return;
      }
      setOrigin(measureOrigin(habitId, opts));
      setSession((prev) => {
        if (prev && prev.habitId === habitId && prev.date === today && prev.phase !== 'done') {
          return { ...prev, phase: 'active', since: Date.now() };
        }
        return {
          habitId,
          date: today,
          acc: 0,
          since: Date.now(),
          target: null,
          phase: 'active',
        };
      });
      setOpen(true);
    },
    [today, items, toast],
  );

  const pause = useCallback(() => {
    setSession((prev) => {
      if (!prev || prev.phase !== 'active') return prev;
      const next: FocusSession = {
        ...prev,
        acc: elapsedMs(prev, Date.now()),
        since: null,
        phase: 'paused',
      };
      writeStoredSession(next);
      return next;
    });
  }, []);

  const resume = useCallback(
    (opts?: StartFocusOptions) => {
      const cur = sessionRef.current;
      if (!cur || cur.phase === 'done') return;
      if (!open) setOrigin(measureOrigin(cur.habitId, opts));
      setSession((prev) => (prev ? { ...prev, phase: 'active', since: Date.now() } : prev));
      setOpen(true);
    },
    [open],
  );

  const setTarget = useCallback((target: FocusTarget) => {
    setSession((prev) => (prev ? { ...prev, target } : prev));
  }, []);

  const finish = useCallback(() => {
    const cur = sessionRef.current;
    if (!cur || !currentItem || cur.phase === 'done') return;
    const secs = Math.max(1, Math.round(elapsedMs(cur, Date.now()) / 1000));
    const entry = currentItem.checkin;
    const prevSnap = snapshot(entry);
    const patch = finishPatch(currentItem.activity, entry, secs);
    const nextCheckin: Checkin = {
      ...(entry ?? {}),
      ...patch,
    };
    const isComplete =
      currentItem.activity.type === 'measurable'
        ? (nextCheckin.value ?? 0) >= (currentItem.activity.target ?? 1)
        : Boolean(nextCheckin.done);

    const gb: GoalProgressSnapshot | null = currentGoal
      ? {
          id: currentGoal.id,
          title: currentGoal.title,
          current: currentGoal.progress.current,
          target: currentGoal.progress.target,
          unit: currentGoal.unit,
        }
      : null;

    const pb = dayQ.data ? { done: dayQ.data.progress.done, total: dayQ.data.progress.total } : null;

    putCheckin.mutate({ activityId: cur.habitId, date: cur.date, checkin: nextCheckin });
    writeStoredSession(null);

    setSession({
      ...cur,
      acc: secs * 1000,
      since: null,
      phase: 'done',
      secs,
      prev: prevSnap,
      gb,
      pb,
      complete: isComplete,
    });
  }, [currentItem, currentGoal, dayQ.data, putCheckin]);

  const undo = useCallback(() => {
    const cur = sessionRef.current;
    if (!cur || cur.phase !== 'done' || !currentItem) return;
    const prev = cur.prev ?? {};
    const restored: Checkin = {
      ...(currentItem.checkin ?? {}),
      done: prev.done,
      value: prev.value,
      focus: prev.focus,
    };
    const empty = !restored.done && (restored.value == null || restored.value === 0) && !restored.note && !restored.detail && !restored.focus;
    putCheckin.mutate({ activityId: cur.habitId, date: cur.date, checkin: empty ? null : restored });
    setSession({
      habitId: cur.habitId,
      date: cur.date,
      acc: (cur.secs ?? 0) * 1000,
      since: Date.now(),
      target: cur.target,
      phase: 'active',
    });
  }, [currentItem, putCheckin]);

  const discard = useCallback(() => {
    writeStoredSession(null);
    setSession(null);
    setOpen(false);
  }, []);

  /** Called when leaving the overlay (Esc or Back to Today). */
  const commitLeave = useCallback(() => {
    const cur = sessionRef.current;
    const backEl = origin?.backEl;
    setOpen(false);
    if (!cur) return;

    if (cur.phase === 'done') {
      const doneId = cur.habitId;
      writeStoredSession(null);
      setSession(null);
      setFlash(doneId);
      window.setTimeout(() => setFlash((f) => (f === doneId ? null : f)), 1800);
    } else {
      const secs = Math.floor(elapsedMs(cur, Date.now()) / 1000);
      if (secs < MIN_PAUSE_SECS) {
        writeStoredSession(null);
        setSession(null);
      } else {
        const paused: FocusSession = { ...cur, acc: elapsedMs(cur, Date.now()), since: null, phase: 'paused' };
        writeStoredSession(paused);
        setSession(paused);
      }
    }
    if (backEl && document.contains(backEl)) {
      window.setTimeout(() => backEl.focus(), 40);
    }
  }, [origin]);

  /** Helper describing what finishing will record for the current habit. */
  const finishHint = useMemo(() => {
    if (!currentItem) return 'Mark done';
    if (isTimeUnit(currentItem.activity)) return 'Log minutes';
    return 'Mark done';
  }, [currentItem]);

  return {
    session,
    open,
    origin,
    flash,
    items,
    eligible,
    currentItem,
    currentGoal,
    nextHabit,
    finishHint,
    start,
    pause,
    resume,
    setTarget,
    finish,
    undo,
    discard,
    commitLeave,
  };
}

export type FocusController = ReturnType<typeof useFocus>;
