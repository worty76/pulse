import type { Activity, Checkin, DayStatus, GoalProgress, ISODate, State } from './types';

const DAY = 86400000;
export const toUTC = (iso: ISODate): number => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const fromUTC = (t: number): ISODate => new Date(t).toISOString().slice(0, 10);
export const addDays = (iso: ISODate, n: number): ISODate => fromUTC(toUTC(iso) + n * DAY);
export const diffDays = (a: ISODate, b: ISODate): number => Math.round((toUTC(b) - toUTC(a)) / DAY);
/** Monday = 0 */
export const dow = (iso: ISODate): number => (new Date(toUTC(iso)).getUTCDay() + 6) % 7;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const entry = (s: State, date: ISODate, id: string): Checkin | undefined => (s.checkins[date] || {})[id];
export const isDone = (h: Pick<Activity, 'type' | 'target'>, e?: Checkin): boolean =>
  !!e && (h.type === 'measurable' ? (e.value || 0) >= (h.target ?? 0) : !!e.done);

export function isScheduled(h: Activity, date: ISODate): boolean {
  if (h.once) return date === h.once;
  if (date < h.start) return false;
  for (const [f, t] of h.gaps || []) if (date >= f && (t == null || date < t)) return false;
  return h.schedule.includes(dow(date));
}
export const scheduledHabits = (s: State, date: ISODate) => s.habits.filter((h) => isScheduled(h, date));

export function dayProgress(s: State, date: ISODate) {
  const list = scheduledHabits(s, date);
  const done = list.filter((h) => isDone(h, entry(s, date, h.id))).length;
  return { done, total: list.length, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
}
export function dayStatus(s: State, date: ISODate): DayStatus {
  if (date > s.today) return 'future';
  const { done, total } = dayProgress(s, date);
  if (!total) return 'rest';
  if (done === total) return 'done';
  if (!done) return date === s.today ? 'open' : 'missed';
  return 'partial';
}
export const lastDays = (end: ISODate, n: number): ISODate[] => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
export const seriesDaily = (s: State, end: ISODate, n: number) =>
  lastDays(end, n).map((date) => ({ date, ...dayProgress(s, date), status: dayStatus(s, date) }));

function rate(s: State, dates: ISODate[]): number {
  let d = 0, t = 0;
  for (const date of dates) { if (date > s.today) continue; const p = dayProgress(s, date); d += p.done; t += p.total; }
  return t ? Math.round((d / t) * 100) : 0;
}
export const weeklyConsistency = (s: State, end: ISODate) => rate(s, lastDays(end, 7));
export function weeklySeries(s: State, end: ISODate, weeks: number) {
  return Array.from({ length: weeks }, (_, k) => {
    const e = addDays(end, -7 * (weeks - 1 - k));
    return { start: addDays(e, -6), end: e, pct: rate(s, lastDays(e, 7)) };
  });
}

export function streak(s: State, id: string, end: ISODate): number {
  const h = s.habits.find((x) => x.id === id); if (!h) return 0;
  let d = end, n = 0;
  if (isScheduled(h, d) && !isDone(h, entry(s, d, id))) d = addDays(d, -1);
  for (let i = 0; i < 400 && d >= h.start; i++, d = addDays(d, -1)) {
    if (!isScheduled(h, d)) continue;
    if (isDone(h, entry(s, d, id))) n++; else break;
  }
  return n;
}
export function habitConsistency(s: State, id: string, end: ISODate, days = 30) {
  const h = s.habits.find((x) => x.id === id)!; let d = 0, t = 0;
  for (const date of lastDays(end, days)) {
    if (date > s.today || !isScheduled(h, date)) continue;
    t++; if (isDone(h, entry(s, date, id))) d++;
  }
  return { done: d, total: t, pct: t ? Math.round((d / t) * 100) : 0 };
}
export function measurableSeries(s: State, id: string, end: ISODate, days = 30) {
  const h = s.habits.find((x) => x.id === id)!;
  return lastDays(end, days).map((date) => {
    const e = entry(s, date, id);
    return { date, scheduled: isScheduled(h, date) && date <= s.today, value: e && e.value != null ? e.value : null };
  });
}

export function goalProgress(s: State, goalId: string): GoalProgress {
  const g = s.goals.find((x) => x.id === goalId)!;
  const h = s.habits.find((x) => x.id === g.driver)!;
  let current = 0;
  for (let d = g.start; d <= s.today; d = addDays(d, 1)) {
    const e = entry(s, d, h.id); if (!e) continue;
    current += h.type === 'measurable' ? (e.value || 0) : (e.done ? 1 : 0);
  }
  const total = diffDays(g.start, g.deadline) + 1;
  const elapsed = clamp(diffDays(g.start, s.today) + 1, 0, total);
  const expected = (g.target * elapsed) / total;
  return {
    current, target: g.target, pct: Math.min(100, Math.round((current / g.target) * 100)),
    expected, paceDelta: Math.round((current - expected) * 10) / 10,
    daysLeft: Math.max(0, diffDays(s.today, g.deadline)), weeksLeft: Math.max(0.1, diffDays(s.today, g.deadline) / 7),
  };
}
export function goalStatus(p: GoalProgress): 'Complete' | 'Ahead of pace' | 'On pace' | 'Slightly behind' {
  if (p.current >= p.target) return 'Complete';
  const tol = p.target * 0.04;
  return p.paceDelta > tol ? 'Ahead of pace' : p.paceDelta >= -tol ? 'On pace' : 'Slightly behind';
}

export function categoryShare(s: State, end: ISODate, days = 30) {
  const m: Record<string, number> = {};
  for (const date of lastDays(end, days)) {
    if (date > s.today) continue;
    for (const h of scheduledHabits(s, date)) if (isDone(h, entry(s, date, h.id))) m[h.category] = (m[h.category] || 0) + 1;
  }
  const tot = Object.values(m).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(m).map(([category, count]) => ({ category, count, pct: Math.round((count / tot) * 100) }));
}
export function bestWeekday(s: State, end: ISODate, days = 56) {
  const d = Array(7).fill(0), t = Array(7).fill(0);
  for (const date of lastDays(end, days)) {
    if (date > s.today) continue; const p = dayProgress(s, date); d[dow(date)] += p.done; t[dow(date)] += p.total;
  }
  let best = -1, bi = 0;
  d.forEach((v, i) => { const r = t[i] ? v / t[i] : -1; if (r > best) { best = r; bi = i; } });
  return { index: bi, pct: Math.round(best * 100) };
}
export function heat(s: State, end: ISODate, weeks = 15) {
  const start = addDays(end, -dow(end) - 7 * (weeks - 1));
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const date = addDays(start, i); return { date, ...dayProgress(s, date), status: dayStatus(s, date) };
  });
}
/** month is 1-12, Monday-first, whole weeks */
export function monthCells(year: number, month: number) {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = dow(first), total = Math.ceil((lead + dim) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const date = addDays(first, i - lead); return { date, inMonth: date.slice(0, 7) === first.slice(0, 7) };
  });
}
export type { Activity, Checkin, DayStatus, GoalProgress, ISODate, State } from './types';
