(function (g) {
  const S = typeof require !== 'undefined' ? require('./stats.js') : g.PulseStats;
  const Seed = typeof require !== 'undefined' ? require('../data/seed.js') : g.PulseSeed;
  const KEY = 'pulse.v1';

  const nextId = (prefix, list) => prefix + (list.reduce((m, x) => Math.max(m, parseInt(String(x.id).slice(prefix.length), 10) || 0), 0) + 1);
  const setEntry = (s, date, id, fn) => {
    const day = { ...(s.checkins[date] || {}) };
    day[id] = fn(day[id] || {});
    return { ...s, checkins: { ...s.checkins, [date]: day } };
  };

  function reducer(s, a) {
    switch (a.type) {
      case 'toggle': {
        const h = s.habits.find((x) => x.id === a.habitId);
        return setEntry(s, a.date, a.habitId, (e) =>
          h.type === 'measurable' ? { ...e, value: S.isDone(h, e) ? 0 : h.target } : { ...e, done: !e.done });
      }
      case 'setValue':
        return setEntry(s, a.date, a.habitId, (e) => ({ ...e, value: Math.max(0, Number(a.value) || 0) }));
      case 'setEntry':
        return setEntry(s, a.date, a.habitId, (e) => ({ ...e, ...a.patch }));
      case 'setDayNote':
        return { ...s, dayNotes: { ...s.dayNotes, [a.date]: a.text } };
      case 'addHabit': {
        const habit = { status: 'active', gaps: [], goalId: null, desc: '', ...a.habit, id: a.habit.id || nextId('h', s.habits) };
        return { ...s, habits: [...s.habits, habit] };
      }
      case 'updateHabit':
        return { ...s, habits: s.habits.map((h) => (h.id === a.id ? { ...h, ...a.patch } : h)) };
      case 'setStatus':
        return { ...s, habits: s.habits.map((h) => {
          if (h.id !== a.id) return h;
          let gaps = (h.gaps || []).map((x) => [...x]);
          if (a.status === 'active') gaps = gaps.map(([f, t]) => (t == null ? [f, a.date] : [f, t]));
          else if (h.status === 'active') gaps.push([a.date, null]);
          return { ...h, status: a.status, gaps };
        }) };
      case 'addGoal':
        return { ...s, goals: [...s.goals, { ...a.goal, id: nextId('g', s.goals), start: a.goal.start || s.today }] };
      case 'saveJournal': {
        const e = a.entry;
        if (e.id && s.journal.some((x) => x.id === e.id)) return { ...s, journal: s.journal.map((x) => (x.id === e.id ? { ...x, ...e } : x)) };
        return { ...s, journal: [{ ...e, id: e.id || nextId('j', s.journal) }, ...s.journal] };
      }
      case 'deleteJournal':
        return { ...s, journal: s.journal.filter((x) => x.id !== a.id) };
      case 'setTheme': return { ...s, theme: a.theme };
      case 'setName': return { ...s, profile: { ...s.profile, name: a.name } };
      case 'reset': return Seed.makeSeed();
      default: return s;
    }
  }

  function load(storage) {
    try {
      const raw = JSON.parse(storage.getItem(KEY));
      if (raw && raw.v === 1 && Array.isArray(raw.habits) && Array.isArray(raw.goals) && raw.checkins && Array.isArray(raw.journal)) return { ...Seed.makeSeed(), ...raw };
    } catch (e) { /* fall through to seed */ }
    return Seed.makeSeed();
  }
  function save(storage, s) { try { storage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage unavailable */ } }

  const api = { reducer, load, save, nextId, KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.PulseStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
