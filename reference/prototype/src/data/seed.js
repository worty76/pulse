(function (g) {
  const S = typeof require !== 'undefined' ? require('../lib/stats.js') : g.PulseStats;
  const TODAY = '2026-12-15';
  const roll = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0) % 100; };
  const BLACKOUT = ['2026-10-21', '2026-11-03', '2026-11-04', '2026-11-18'];
  const WK = [0, 1, 2, 3, 4, 5], MF = [0, 1, 2, 3, 4];

  function makeSeed() {
    const habits = [
      { id: 'h1', name: 'Study one mathematics chapter', desc: 'Linear algebra, one chapter a day', category: 'Learning', type: 'binary', schedule: WK, goalId: 'g1', start: '2026-11-30', status: 'active', miss: 0 },
      { id: 'h2', name: 'Review previous chapters', desc: 'Twice a week, redo two exercises from earlier chapters', category: 'Learning', type: 'binary', schedule: [1, 4], goalId: 'g1', start: '2026-11-30', status: 'active', miss: 15 },
      { id: 'h8', name: 'Learn 10 Japanese words', desc: 'Genki I vocabulary deck', category: 'Learning', type: 'measurable', target: 10, unit: 'words', step: 1, schedule: WK, goalId: 'g3', start: '2026-10-19', status: 'active', miss: 14 },
      { id: 'h3', name: 'Solve one algorithm problem', desc: 'Medium difficulty, write up the approach', category: 'Engineering', type: 'binary', schedule: MF, goalId: 'g2', start: '2026-10-05', status: 'active', miss: 16 },
      { id: 'h4', name: 'Review production metrics', desc: 'Registrations, errors and payment health', category: 'Work', type: 'observation', unit: 'registrations', schedule: MF, goalId: null, start: '2026-10-01', status: 'active', miss: 8 },
      { id: 'h5', name: 'Check newly released features', desc: 'Skim the changelog and the release channel', category: 'Work', type: 'binary', schedule: MF, goalId: null, start: '2026-10-12', status: 'active', miss: 22 },
      { id: 'h6', name: 'Read for 20 minutes', desc: 'Paper book, no screen', category: 'Personal', type: 'measurable', target: 20, unit: 'min', step: 5, schedule: WK, goalId: null, start: '2026-10-01', status: 'active', miss: 18 },
      { id: 'h9', name: 'Drink 8 glasses of water', desc: 'Tracked through the day', category: 'Personal', type: 'measurable', target: 8, unit: 'glasses', step: 1, schedule: WK, goalId: null, start: '2026-10-01', status: 'active', miss: 20 },
      { id: 'h7', name: 'Exercise', desc: '30 minutes of movement: run, lift or climb', category: 'Personal', type: 'binary', schedule: [0, 2, 4, 5], goalId: 'g4', start: '2026-10-01', status: 'active', miss: 24 },
      { id: 'h10', name: 'Evening stretch', desc: 'Ten minutes before bed', category: 'Personal', type: 'binary', schedule: WK, goalId: null, start: '2026-10-01', status: 'paused', gaps: [['2026-12-01', null]], miss: 35 },
      { id: 'h11', name: 'Cold shower', desc: 'Retired after a month', category: 'Personal', type: 'binary', schedule: WK, goalId: null, start: '2026-10-01', status: 'archived', gaps: [['2026-11-10', null]], miss: 40 },
    ];
    const goals = [
      { id: 'g1', title: 'Finish Mathematics Fundamentals', desc: 'Work through the whole textbook, one chapter per study day, with a review twice a week so earlier chapters stay fresh.', category: 'Learning', target: 30, unit: 'chapters', driver: 'h1', start: '2026-11-30', deadline: '2027-02-14' },
      { id: 'g2', title: 'Improve problem-solving skills', desc: 'Build a steady algorithm practice: one real problem a weekday, with the approach written down.', category: 'Engineering', target: 120, unit: 'problems', driver: 'h3', start: '2026-10-05', deadline: '2027-02-28' },
      { id: 'g3', title: 'Become proficient in Japanese', desc: 'Reach a working N4 vocabulary through ten new words every study day.', category: 'Learning', target: 2000, unit: 'words', driver: 'h8', start: '2026-10-19', deadline: '2027-09-30' },
      { id: 'g4', title: 'Improve physical fitness', desc: 'Four movement sessions a week through winter.', category: 'Personal', target: 60, unit: 'sessions', driver: 'h7', start: '2026-10-01', deadline: '2027-03-31' },
    ];
    const s = { v: 1, today: TODAY, theme: 'dark', profile: { name: 'Alex' }, habits, goals, checkins: {}, dayNotes: {}, journal: [] };

    for (let d = '2026-10-01'; d < TODAY; d = S.addDays(d, 1)) {
      for (const h of habits) {
        if (!S.isScheduled(h, d)) continue;
        const r = roll(h.id + d);
        if (BLACKOUT.includes(d)) continue;
        let done = r >= h.miss * 0.5;
        if (h.id === 'h1') done = d !== '2026-12-09';
        const e = (s.checkins[d] = s.checkins[d] || {});
        if (h.type === 'measurable') {
          if (done) e[h.id] = { value: h.target + (r % 4 === 0 ? Math.ceil(h.target * 0.1) : 0) };
          else if (r % 2 === 0) e[h.id] = { value: Math.max(1, Math.floor(h.target * 0.5)) };
        } else if (h.type === 'observation') {
          if (done) e[h.id] = { done: true, value: 1180 + (r * 7) % 160, note: '' };
        } else if (done) e[h.id] = { done: true };
      }
    }
    const t = (s.checkins[TODAY] = {});
    t.h8 = { value: 10 };
    t.h3 = { done: true };
    t.h4 = { done: true, value: 1284, note: 'Registrations up 4.2% on last Tuesday. Two failed payments, both expired cards.', detail: 'Dashboard: signups / payments' };
    t.h9 = { value: 5 };

    s.dayNotes = {
      '2026-12-09': 'Skipped the chapter. The late deploy ate the evening. Picked it up Thursday and did two chapters of exercises.',
      '2026-12-14': 'Chapter 12 felt like the first one where the ideas clicked.',
      '2026-12-13': 'Sunday. Rest day, no plans. Went for a long walk instead.',
      '2026-12-11': 'Good day. Solved the sliding window problem without hints.',
    };
    s.journal = [
      { id: 'j5', date: '2026-12-14', title: 'Where the chapters finally connect', text: 'Chapter 12 on eigenvalues made the previous six feel connected. I kept thinking of a matrix as something that moves space, and eigenvectors as the directions that only stretch. I want to redo the exercises from chapter 9 with that picture in mind.\n\nNext week: start the review sessions with a blank page and rebuild the idea from scratch before opening the book.', links: [{ type: 'goal', id: 'g1' }] },
      { id: 'j4', date: '2026-12-11', title: 'Sliding window, again', text: 'Solved the longest substring problem cleanly. The trick was to stop thinking about windows and think about the invariant: what must always be true inside the window. Once I wrote that down, the code was ten lines.', links: [{ type: 'goal', id: 'g2' }, { type: 'habit', id: 'h3' }] },
      { id: 'j3', date: '2026-12-09', title: 'A missed day', text: 'Skipped the chapter. A late deploy ate the evening and I was done by nine. No guilt about it. The plan already has slack and I am ahead of pace. What I want to notice is that I reached for the book anyway at ten and read three pages.', links: [{ type: 'habit', id: 'h1' }] },
      { id: 'j2', date: '2026-12-03', title: 'Ten words a day adds up', text: 'About 330 words so far. The deck is easier when I say each word out loud and make one sentence. Particles are still the hard part: は and が keep swapping in my head.', links: [{ type: 'goal', id: 'g3' }] },
      { id: 'j1', date: '2026-11-30', title: 'Starting the textbook', text: 'First chapter of the linear algebra book. Setting the deadline to mid February leaves room for exercises and a couple of bad weeks.', links: [{ type: 'goal', id: 'g1' }] },
    ];
    for (const h of habits) delete h.miss;
    return s;
  }
  const api = { makeSeed, TODAY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.PulseSeed = api;
})(typeof window !== 'undefined' ? window : globalThis);
