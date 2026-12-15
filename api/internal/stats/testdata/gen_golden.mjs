// Regenerates golden.json from the prototype's stats.js. Run: node gen_golden.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const S = require('../../../../reference/prototype/src/lib/stats.js');
const seed = JSON.parse(readFileSync(new URL('./seed.json', import.meta.url)));
const ends = ['2026-12-15', '2026-12-14', '2026-11-20'];
const out = { today: seed.today, ends, perEnd: {}, perHabit: {}, perGoal: {}, days: {}, months: {} };
for (const end of ends) {
  out.perEnd[end] = {
    weeklyConsistency: S.weeklyConsistency(seed, end),
    weeklySeries: S.weeklySeries(seed, end, 8),
    categoryShare: S.categoryShare(seed, end, 30),
    bestWeekday: S.bestWeekday(seed, end, 56),
    heat: S.heat(seed, end, 15).map(({ date, done, total, pct, status }) => ({ date, done, total, pct, status })),
    seriesDaily: S.seriesDaily(seed, end, 14),
  };
  for (const h of seed.habits) {
    (out.perHabit[h.id] ||= {})[end] = {
      streak: S.streak(seed, h.id, end),
      consistency: S.habitConsistency(seed, h.id, end, 30),
      measurable: h.type === 'measurable' ? S.measurableSeries(seed, h.id, end, 30) : null,
    };
  }
}
// Mirrors the detail screen in reference/prototype/src/ui/goals.js (contrib, weeks, recent, projection).
const contrib = (g, from, to) => {
  const h = seed.habits.find((x) => x.id === g.driver); let n = 0;
  for (let d = from; d <= to; d = S.addDays(d, 1)) { const e = S.entry(seed, d, h.id); if (e) n += h.type === 'measurable' ? e.value || 0 : e.done ? 1 : 0; }
  return n;
};
out.goalDetail = {};
for (const g of seed.goals) {
  const p = S.goalProgress(seed, g.id);
  out.perGoal[g.id] = { progress: p, status: S.goalStatus(p) };
  const remaining = Math.max(0, g.target - p.current), need = remaining / p.weeksLeft;
  const last28 = contrib(g, S.addDays(seed.today, -27), seed.today), rate = last28 / 28;
  const finish = rate > 0 && remaining > 0 ? S.addDays(seed.today, Math.ceil(remaining / rate)) : null;
  const weeks = Array.from({ length: 8 }, (_, k) => { const e = S.addDays(seed.today, -7 * (7 - k)); return { end: e, value: contrib(g, S.addDays(e, -6), e) }; }).filter((w, i, a) => w.end >= g.start || i === a.length - 1);
  const recent = []; for (let d = seed.today; d >= g.start && recent.length < 6; d = S.addDays(d, -1)) { const v = contrib(g, d, d); if (v) recent.push({ date: d, value: v }); }
  const linked = seed.habits.filter((h) => h.goalId === g.id || h.id === g.driver).map((h) => ({ id: h.id, drives: h.id === g.driver,
    consistency: S.habitConsistency(seed, h.id, seed.today, 30), streak: S.streak(seed, h.id, seed.today) }));
  out.goalDetail[g.id] = { remaining, neededPerWeek: need, last28, finish, daysBeforeDeadline: finish ? S.diffDays(finish, g.deadline) : null, weeks, recent, linked };
}
// Per-activity detail as the drawer and editor show it: 28 dots ending at `date`, consistency at today.
out.activityDetail = {};
for (const h of seed.habits) {
  for (const date of ['2026-12-15', '2026-12-10']) {
    const days = S.lastDays(date > seed.today ? seed.today : date, 28).map((d) => ({ date: d, scheduled: S.isScheduled(h, d), done: S.isDone(h, S.entry(seed, d, h.id)) }));
    (out.activityDetail[h.id] ||= {})[date] = { streak: S.streak(seed, h.id, date), consistency: S.habitConsistency(seed, h.id, seed.today, 30), days };
  }
}
for (let d = '2026-10-01'; d <= '2026-12-31'; d = S.addDays(d, 1)) {
  out.days[d] = { progress: S.dayProgress(seed, d), status: S.dayStatus(seed, d), dow: S.dow(d) };
}
for (const [y, m] of [[2026, 12], [2026, 11], [2028, 2], [2026, 2]]) out.months[`${y}-${m}`] = S.monthCells(y, m);
writeFileSync(new URL('./golden.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('golden.json written', Object.keys(out.days).length, 'days');
