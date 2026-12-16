'use client';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, unwrap, type Activity, type ActivityInput, type Checkin, type Day, type DayStatus, type GoalInput, type JournalInput, type Settings } from './client';
import { isDone } from '../stats';
import { normalizeFocusFx, readCachedFocusFx, writeCachedFocusFx, type FocusFx } from '../focus';

const key = {
  settings: ['settings'] as const,
  focusFx: ['focusFx'] as const,
  day: (d: string) => ['day', d] as const,
  activities: ['activities'] as const,
  activity: (id: string, d: string) => ['activity', id, d] as const,
  goals: ['goals'] as const,
  goal: (id: string) => ['goal', id] as const,
  history: (m: string) => ['history', m] as const,
  insights: ['insights'] as const,
  journal: ['journal'] as const,
};

export const useSettings = () =>
  useQuery({ queryKey: key.settings, queryFn: () => unwrap(api.GET('/settings')), staleTime: 60_000 });

export const useFocusFx = () =>
  useQuery({
    queryKey: key.focusFx,
    queryFn: async () => {
      const fx = normalizeFocusFx(await unwrap(api.GET('/settings/focus-fx')));
      writeCachedFocusFx(fx);
      return fx;
    },
    initialData: () => readCachedFocusFx(),
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
  });

/** date is a YYYY-MM-DD string, or "today" for the server's today in the user's timezone. */
export const useDay = (date: string) =>
  useQuery({ queryKey: key.day(date), queryFn: () => unwrap(api.GET('/day/{date}', { params: { path: { date } } })) });

export const useActivities = () =>
  useQuery({ queryKey: key.activities, queryFn: () => unwrap(api.GET('/activities')) });

export const useActivity = (id: string | null, date: string) =>
  useQuery({
    queryKey: key.activity(id ?? '', date),
    enabled: !!id,
    queryFn: () => unwrap(api.GET('/activities/{activityId}', { params: { path: { activityId: id! }, query: { date } } })),
  });

export const useGoals = () => useQuery({ queryKey: key.goals, queryFn: () => unwrap(api.GET('/goals')) });

export const useGoal = (id: string) =>
  useQuery({ queryKey: key.goal(id), queryFn: () => unwrap(api.GET('/goals/{goalId}', { params: { path: { goalId: id } } })) });

export const useHistory = (month: string) =>
  useQuery({ queryKey: key.history(month), queryFn: () => unwrap(api.GET('/history', { params: { query: { month } } })) });

export const useInsights = () => useQuery({ queryKey: key.insights, queryFn: () => unwrap(api.GET('/insights')) });

export const useJournal = () => useQuery({ queryKey: key.journal, queryFn: () => unwrap(api.GET('/journal')) });

/** Anything derived on the server may have moved after a write. */
function refreshDerived(qc: QueryClient) {
  for (const k of ['day', 'goals', 'goal', 'activity', 'insights', 'history']) qc.invalidateQueries({ queryKey: [k] });
}

// ---- optimistic check-ins --------------------------------------------------

function statusOf(done: number, total: number, date: string, today: string): DayStatus {
  if (date > today) return 'future';
  if (!total) return 'rest';
  if (done === total) return 'done';
  if (!done) return date === today ? 'open' : 'missed';
  return 'partial';
}

/** Applies a check-in to a cached day: the same rules the server runs, so the UI answers instantly. */
export function applyCheckin(d: Day, activityId: string, c: Checkin | null): Day {
  const items = d.items.map((it) => {
    if (it.activity.id !== activityId) return it;
    const next = { ...it, checkin: c ?? undefined };
    next.done = isDone({ type: it.activity.type, target: it.activity.target }, c ?? undefined);
    return next;
  });
  const done = items.filter((i) => i.done).length;
  const total = items.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const status = statusOf(done, total, d.date, d.today);
  return { ...d, items, progress: { done, total, pct }, status, week: d.week.map((p) => (p.date === d.date ? { ...p, done, total, pct, status } : p)) };
}

type CheckinVars = { activityId: string; date: string; checkin: Checkin | null };

export function usePutCheckin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ activityId, date, checkin }: CheckinVars) => {
      if (checkin === null) {
        await unwrap(api.DELETE('/checkins/{activityId}/{date}', { params: { path: { activityId, date } } }) as never);
        return null;
      }
      return unwrap(api.PUT('/checkins/{activityId}/{date}', { params: { path: { activityId, date } }, body: checkin }));
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: ['day'] });
      const before = qc.getQueriesData<Day>({ queryKey: ['day'] });
      qc.setQueriesData<Day>({ queryKey: ['day'] }, (d) => (d && d.date === v.date ? applyCheckin(d, v.activityId, v.checkin) : d));
      return { before };
    },
    onError: (_e, _v, ctx) => ctx?.before.forEach(([k, d]) => qc.setQueryData(k, d)),
    onSettled: () => refreshDerived(qc),
  });
}

// ---- writes ---------------------------------------------------------------

export function useCreateActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ActivityInput) => unwrap(api.POST('/activities', { body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key.activities });
      refreshDerived(qc);
    },
  });
}

export function useUpdateActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ActivityInput }) =>
      unwrap(api.PATCH('/activities/{activityId}', { params: { path: { activityId: id } }, body })),
    onSuccess: (a: Activity) => {
      qc.setQueryData<Activity[]>(key.activities, (list) => list?.map((x) => (x.id === a.id ? a : x)));
      refreshDerived(qc);
    },
  });
}

export function useSetStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'paused' | 'archived' }) =>
      unwrap(api.POST('/activities/{activityId}/status', { params: { path: { activityId: id } }, body: { status } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key.activities });
      refreshDerived(qc);
    },
  });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: GoalInput) => unwrap(api.POST('/goals', { body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key.activities });
      refreshDerived(qc);
    },
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: GoalInput }) =>
      unwrap(api.PATCH('/goals/{goalId}', { params: { path: { goalId: id } }, body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key.activities });
      refreshDerived(qc);
    },
  });
}

export function usePutDayNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ date, note }: { date: string; note: string }) =>
      unwrap(api.PUT('/day/{date}/note', { params: { path: { date } }, body: { note } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['day'] }),
  });
}

export function useJournalWrites() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: key.journal });
  return {
    create: useMutation({ mutationFn: (body: JournalInput) => unwrap(api.POST('/journal', { body })), onSuccess: done }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: string; body: JournalInput }) => unwrap(api.PUT('/journal/{id}', { params: { path: { id } }, body })),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: (id: string) => unwrap(api.DELETE('/journal/{id}', { params: { path: { id } } }) as never),
      onSuccess: done,
    }),
  };
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Settings>) => unwrap(api.PATCH('/settings', { body: body as Settings })),
    // Theme and name change the page at once; the server confirms afterwards.
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: key.settings });
      const before = qc.getQueryData<Settings>(key.settings);
      qc.setQueryData<Settings>(key.settings, (s) => (s ? { ...s, ...patch } : s));
      return { before };
    },
    onError: (_e, _p, ctx) => ctx?.before && qc.setQueryData(key.settings, ctx.before),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: key.settings });
      refreshDerived(qc);
    },
  });
}

export function useUpdateFocusFx() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: FocusFx) => {
      const saved = normalizeFocusFx(await unwrap(api.PUT('/settings/focus-fx', { body })));
      writeCachedFocusFx(saved);
      return saved;
    },
    onMutate: async (next) => {
      const norm = normalizeFocusFx(next);
      writeCachedFocusFx(norm);
      await qc.cancelQueries({ queryKey: key.focusFx });
      const before = qc.getQueryData<FocusFx>(key.focusFx);
      qc.setQueryData<FocusFx>(key.focusFx, norm);
      return { before };
    },
    onError: (_e, _n, ctx) => {
      if (ctx?.before) {
        writeCachedFocusFx(ctx.before);
        qc.setQueryData(key.focusFx, ctx.before);
      }
    },
  });
}
