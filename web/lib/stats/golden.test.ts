import { describe, expect, it } from 'vitest';
import seed from '../fixtures/seed.json';
import golden from '../fixtures/golden.json';
import * as S from './index';
import type { State } from './types';

// golden.json is generated from the prototype's stats.js (api/internal/stats/testdata/gen_golden.mjs)
// and is the same file the Go port is tested against.
const st = seed as unknown as State;

describe('stats golden (shared with the Go port)', () => {
  it('days: progress, status and weekday', () => {
    for (const [d, want] of Object.entries(golden.days)) {
      expect(S.dayProgress(st, d), d).toEqual(want.progress);
      expect(S.dayStatus(st, d), d).toBe(want.status);
      expect(S.dow(d), d).toBe(want.dow);
    }
  });
  it('goals: progress and status', () => {
    for (const [id, want] of Object.entries(golden.perGoal)) {
      const p = S.goalProgress(st, id);
      expect(p, id).toEqual(want.progress);
      expect(S.goalStatus(p), id).toBe(want.status);
    }
  });
  it('series per end date', () => {
    for (const end of golden.ends) {
      const want = (golden.perEnd as Record<string, any>)[end];
      expect(S.weeklyConsistency(st, end)).toBe(want.weeklyConsistency);
      expect(S.weeklySeries(st, end, 8)).toEqual(want.weeklySeries);
      expect(S.categoryShare(st, end, 30)).toEqual(want.categoryShare);
      expect(S.bestWeekday(st, end, 56)).toEqual(want.bestWeekday);
      expect(S.seriesDaily(st, end, 14).map(({ date, done, total, pct, status }) => ({ date, done, total, pct, status }))).toEqual(want.seriesDaily);
      expect(S.heat(st, end, 15).map(({ date, done, total, pct, status }) => ({ date, done, total, pct, status }))).toEqual(want.heat);
    }
  });
  it('per habit streaks, consistency and measurable series', () => {
    for (const [id, byEnd] of Object.entries(golden.perHabit)) {
      for (const [end, want] of Object.entries(byEnd as Record<string, any>)) {
        expect(S.streak(st, id, end), `${id} ${end}`).toBe(want.streak);
        expect(S.habitConsistency(st, id, end, 30), `${id} ${end}`).toEqual(want.consistency);
        if (want.measurable) expect(S.measurableSeries(st, id, end, 30), `${id} ${end}`).toEqual(want.measurable);
      }
    }
  });
  it('month grids', () => {
    for (const [k, want] of Object.entries(golden.months)) {
      const [y, m] = k.split('-').map(Number);
      expect(S.monthCells(y, m), k).toEqual(want);
    }
  });
});
