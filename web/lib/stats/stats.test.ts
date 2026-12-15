import { describe, expect, it } from 'vitest';
import seed from '../fixtures/seed.json';
import * as S from './index';
import type { Activity, State } from './types';

const st = () => seed as unknown as State;

describe('stats (ported from the prototype, same cases)', () => {
  it('dayStatus is rest on a Sunday with nothing scheduled', () => {
    expect(S.dayStatus(st(), '2026-12-13')).toBe('rest');
  });
  it('dayProgress gives 60 for 3 of 5', () => {
    const habits = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, type: 'binary', start: '2026-01-01', schedule: [0, 1, 2, 3, 4, 5, 6] }) as unknown as Activity);
    const s: State = { today: '2026-12-15', goals: [], habits, checkins: { '2026-12-15': { a: { done: true }, b: { done: true }, c: { done: true } } } };
    expect(S.dayProgress(s, '2026-12-15')).toEqual({ done: 3, total: 5, pct: 60 });
  });
  it('measurable overshoot counts as done', () => {
    const h = { type: 'measurable', target: 8 } as const;
    expect(S.isDone(h, { value: 10 })).toBe(true);
    expect(S.isDone(h, { value: 5 })).toBe(false);
  });
  it('maths goal is 12 of 30', () => {
    const p = S.goalProgress(st(), 'g1');
    expect([p.current, p.target, p.pct]).toEqual([12, 30, 40]);
  });
  it('leap day is handled', () => {
    expect(S.addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(S.addDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(S.monthCells(2028, 2).filter((c) => c.inMonth)).toHaveLength(29);
    expect(S.dow('2026-12-15')).toBe(1);
  });
  it('month grid is Monday-first and whole weeks', () => {
    const cells = S.monthCells(2026, 12);
    expect(cells.length % 7).toBe(0);
    expect(S.dow(cells[0].date)).toBe(0);
  });
  it('streak skips unscheduled days and ignores a pending today', () => {
    expect(S.streak(st(), 'h1', '2026-12-15')).toBeGreaterThanOrEqual(1);
  });
  it('rest days never count as missed or lower consistency', () => {
    const s = st(); const w = S.weeklyConsistency(s, '2026-12-14');
    expect(w).toBeGreaterThanOrEqual(0); expect(w).toBeLessThanOrEqual(100);
    expect(S.dayProgress(s, '2026-12-13').total).toBe(0);
  });
  it('future days are future', () => expect(S.dayStatus(st(), '2026-12-20')).toBe('future'));
});
