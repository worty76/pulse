import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../src/lib/stats.js');
const { makeSeed } = require('../src/data/seed.js');
const { reducer, load, save } = require('../src/lib/store.js');

test('toggle flips a binary check-in and keeps history', () => {
  let s = makeSeed();
  s = reducer(s, { type: 'toggle', habitId: 'h1', date: '2026-12-15' });
  assert.equal(S.isDone(s.habits.find(h => h.id === 'h1'), S.entry(s, '2026-12-15', 'h1')), true);
  assert.equal(s.checkins['2026-12-14'].h1.done, true);
  s = reducer(s, { type: 'toggle', habitId: 'h1', date: '2026-12-15' });
  assert.equal(S.isDone(s.habits.find(h => h.id === 'h1'), S.entry(s, '2026-12-15', 'h1')), false);
});
test('toggle on a measurable fills to target then clears', () => {
  let s = makeSeed();
  s = reducer(s, { type: 'toggle', habitId: 'h9', date: '2026-12-15' });
  assert.equal(S.entry(s, '2026-12-15', 'h9').value, 8);
  s = reducer(s, { type: 'toggle', habitId: 'h9', date: '2026-12-15' });
  assert.equal(S.entry(s, '2026-12-15', 'h9').value, 0);
});
test('setValue clamps at zero and keeps overshoot', () => {
  let s = makeSeed();
  s = reducer(s, { type: 'setValue', habitId: 'h9', date: '2026-12-15', value: -3 });
  assert.equal(S.entry(s, '2026-12-15', 'h9').value, 0);
  s = reducer(s, { type: 'setValue', habitId: 'h9', date: '2026-12-15', value: 10 });
  assert.equal(S.entry(s, '2026-12-15', 'h9').value, 10);
});
test('paused habits are not scheduled from the pause date on', () => {
  let s = makeSeed();
  s = reducer(s, { type: 'setStatus', id: 'h3', status: 'paused', date: '2026-12-16' });
  const h = s.habits.find(x => x.id === 'h3');
  assert.equal(S.isScheduled(h, '2026-12-16'), false);
  assert.equal(S.isScheduled(h, '2026-12-17'), false);
  assert.equal(S.isScheduled(h, '2026-12-15'), true);
  s = reducer(s, { type: 'setStatus', id: 'h3', status: 'active', date: '2026-12-18' });
  assert.equal(S.isScheduled(s.habits.find(x => x.id === 'h3'), '2026-12-17'), false);
  assert.equal(S.isScheduled(s.habits.find(x => x.id === 'h3'), '2026-12-18'), true);
});
test('addHabit assigns a fresh id', () => {
  let s = makeSeed(); const n = s.habits.length;
  s = reducer(s, { type: 'addHabit', habit: { name: 'Stretch', type: 'binary', category: 'Personal', schedule: [0,1,2,3,4,5,6], start: '2026-12-15' } });
  assert.equal(s.habits.length, n + 1);
  assert.equal(new Set(s.habits.map(h => h.id)).size, s.habits.length);
});
test('load falls back to seed on corrupt storage', () => {
  const mem = { getItem: () => '{not json', setItem() {} };
  assert.equal(load(mem).habits.length, makeSeed().habits.length);
  const bad = { getItem: () => JSON.stringify({ v: 0, habits: 'x' }), setItem() {} };
  assert.ok(Array.isArray(load(bad).habits));
});
test('save then load round-trips', () => {
  let box = {}; const mem = { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  let s = reducer(makeSeed(), { type: 'setTheme', theme: 'light' });
  save(mem, s); assert.equal(load(mem).theme, 'light');
});
test('saveJournal creates with a given id, then updates in place', () => {
  let s = reducer(makeSeed(), { type: 'saveJournal', entry: { id: 'j9', date: '2026-12-15', title: '', text: 'a', links: [] } });
  assert.equal(s.journal[0].id, 'j9');
  s = reducer(s, { type: 'saveJournal', entry: { id: 'j9', text: 'ab' } });
  assert.equal(s.journal.filter((x) => x.id === 'j9').length, 1); assert.equal(s.journal[0].text, 'ab');
});
