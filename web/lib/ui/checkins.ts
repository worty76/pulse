'use client';
import { useCallback, useEffect, useRef } from 'react';
import { usePutCheckin } from '../api/hooks';
import type { Checkin, DayItem } from '../api/client';

const isEmpty = (c: Checkin) => !c.done && (c.value == null || c.value === 0) && !c.note && !c.detail && !c.focus;

/** Check-in writes for one date, with the toggle and stepper rules of the prototype. */
export function useCheckinWriter(date: string | undefined) {
  const put = usePutCheckin();
  const write = useCallback((activityId: string, c: Checkin) => {
    if (!date) return;
    // A check-in with nothing in it is the same as none: remove it.
    put.mutate({ activityId, date, checkin: isEmpty(c) ? null : c });
  }, [date, put]);

  const toggle = useCallback((it: DayItem) => {
    const e = it.checkin ?? {};
    const a = it.activity;
    if (a.type === 'measurable') write(a.id, { ...e, value: it.done ? 0 : (a.target ?? 1) });
    else write(a.id, { ...e, done: !it.done });
  }, [write]);

  const setValue = useCallback((it: DayItem, v: number) => write(it.activity.id, { ...(it.checkin ?? {}), value: Math.max(0, v) }), [write]);
  const patch = useCallback((it: DayItem, p: Partial<Checkin>) => write(it.activity.id, { ...(it.checkin ?? {}), ...p }), [write]);
  return { toggle, setValue, patch };
}

/** Calls fn once the value has stopped changing for ms. */
export function useDebouncedEffect(fn: () => void, deps: unknown[], ms = 500, enabled = true) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(() => f.current(), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
