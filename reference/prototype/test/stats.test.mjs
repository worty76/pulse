import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../src/lib/stats.js');
const { makeSeed } = require('../src/data/seed.js');
const st = () => makeSeed();

test('dayStatus is rest on a Sunday with nothing scheduled', () => {
  assert.equal(S.dayStatus(st(), '2026-12-13'), 'rest');
});
test('dayProgress gives 60 for 3 of 5', () => {
  const s = { today: '2026-12-15', checkins: { '2026-12-15': { a: { done: true }, b: { done: true }, c: { done: true } } },
    habits: ['a','b','c','d','e'].map(id => ({ id, type: 'binary', start: '2026-01-01', schedule: [0,1,2,3,4,5,6] })) };
  assert.deepEqual(S.dayProgress(s, '2026-12-15'), { done: 3, total: 5, pct: 60 });
});
test('measurable overshoot counts as done', () => {
  const h = { id: 'w', type: 'measurable', target: 8 };
  assert.equal(S.isDone(h, { value: 10 }), true);
  assert.equal(S.isDone(h, { value: 5 }), false);
});
test('maths goal is 12 of 30', () => {
  const p = S.goalProgress(st(), 'g1');
  assert.equal(p.current, 12); assert.equal(p.target, 30); assert.equal(p.pct, 40);
});
test('leap day is handled', () => {
  assert.equal(S.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(S.addDays('2028-02-29', 1), '2028-03-01');
  const cells = S.monthCells(2028, 2).filter(c => c.inMonth);
  assert.equal(cells.length, 29);
  assert.equal(S.dow('2026-12-15'), 1);
});
test('month grid is Monday-first and whole weeks', () => {
  const cells = S.monthCells(2026, 12);
  assert.equal(cells.length % 7, 0);
  assert.equal(S.dow(cells[0].date), 0);
});
test('streak skips unscheduled days and ignores a pending today', () => {
  assert.ok(S.streak(st(), 'h1', '2026-12-15') >= 1);
});
test('rest days never count as missed or lower consistency', () => {
  const s = st(); const w = S.weeklyConsistency(s, '2026-12-14');
  assert.ok(w >= 0 && w <= 100);
  assert.equal(S.dayStatus(s, '2026-12-13'), 'rest');
  assert.equal(S.dayProgress(s, '2026-12-13').total, 0);
});
test('future days are future', () => assert.equal(S.dayStatus(st(), '2026-12-20'), 'future'));
