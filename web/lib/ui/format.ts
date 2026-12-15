import { dow } from '../stats';

export const DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS1 = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const parts = (iso: string) => ({ y: +iso.slice(0, 4), m: +iso.slice(5, 7) - 1, d: +iso.slice(8, 10), w: dow(iso) });

export const fmt = {
  mono: (iso: string) => { const p = parts(iso); return `${DOW[p.w].slice(0, 3)} ${String(p.d).padStart(2, '0')} ${MON[p.m].slice(0, 3)} ${p.y}`.toUpperCase(); },
  long: (iso: string) => { const p = parts(iso); return `${DOW[p.w]}, ${p.d} ${MON[p.m]}`; },
  short: (iso: string) => { const p = parts(iso); return `${p.d} ${MON[p.m].slice(0, 3)}`; },
  full: (iso: string) => { const p = parts(iso); return `${p.d} ${MON[p.m]} ${p.y}`; },
  month: (y: number, m: number) => `${MON[m - 1]} ${y}`,
  wd: (iso: string) => DOW[dow(iso)],
  wd1: (iso: string) => DOW[dow(iso)][0],
  day: (iso: string) => +iso.slice(8, 10),
  num: (n: number) => n.toLocaleString('en-US'),
};

export const CATS = ['Learning', 'Engineering', 'Work', 'Personal'];
export const CAT_COLOR: Record<string, string> = { Learning: 'var(--blue)', Engineering: 'var(--lime)', Work: '#E3B866', Personal: '#C58BD9' };

export type ActivityType = 'binary' | 'measurable' | 'observation';
export const TYPES: Record<ActivityType, { label: string; hint: string; ico: string }> = {
  binary: { label: 'Binary', hint: 'Done or not done', ico: 'binary' },
  measurable: { label: 'Measurable', hint: 'Count toward a daily target', ico: 'measurable' },
  observation: { label: 'Observation', hint: 'Record what you inspected', ico: 'observation' },
};

type Schedulable = { once?: string; schedule: number[] };
export function scheduleText(h: Schedulable): string {
  if (h.once) return 'One-off';
  const s = [...h.schedule].sort().join('');
  if (s === '0123456') return 'Every day';
  if (s === '012345') return 'Mon to Sat';
  if (s === '01234') return 'Weekdays';
  return h.schedule.map((i) => DOW[i].slice(0, 3)).join(' ');
}

export function targetText(h: { type: string; target?: number; unit?: string }): string {
  return h.type === 'measurable' ? `${h.target} ${h.unit || ''}`.trim() : h.type === 'observation' ? 'Observation' : 'Binary';
}

/** The month after or before `ym`, rolling the year. */
export function shiftMonth(ym: { y: number; m: number }, n: number) {
  let m = ym.m + n, y = ym.y;
  if (m < 1) { m = 12; y--; }
  if (m > 12) { m = 1; y++; }
  return { y, m };
}
export const monthKey = (ym: { y: number; m: number }) => `${ym.y}-${String(ym.m).padStart(2, '0')}`;
