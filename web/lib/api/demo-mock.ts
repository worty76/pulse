import * as S from '../stats';
import { DEFAULT_FOCUS_FX, normalizeFocusFx, type FocusFx } from '../focus';
import type {
  Activity,
  ActivityDetail,
  ActivityInput,
  Checkin,
  Day,
  DayItem,
  DaySummary,
  GoalDetail,
  GoalInput,
  GoalWithProgress,
  Insights,
  JournalEntry,
  JournalInput,
  Settings,
} from './client';

type GoalRec = Omit<GoalWithProgress, 'progress' | 'status'> & { target: number };

interface DemoDB {
  settings: Settings;
  activities: Activity[];
  goals: GoalRec[];
  checkins: Record<string, Record<string, Checkin>>;
  dayNotes: Record<string, string>;
  journal: JournalEntry[];
}

function localToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hash(n: number): number {
  let x = Math.imul(n, 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) % 100;
}

function buildSeedDB(): DemoDB {
  const today = localToday();
  const start = S.addDays(today, -69);
  const gMathStart = S.addDays(today, -45);
  const gAlgoStart = S.addDays(today, -55);
  const gJpStart = S.addDays(today, -40);

  const activities: Activity[] = [
    {
      id: 'a_math',
      name: 'Study one mathematics chapter',
      description: 'Linear algebra and probability fundamentals.',
      category: 'Mathematics',
      type: 'binary',
      schedule: [0, 1, 2, 3, 4],
      goalId: 'g_math',
      start,
      status: 'active',
    },
    {
      id: 'a_algo',
      name: 'Solve one algorithm problem',
      description: 'Timed practice without looking at hints for 25 minutes.',
      category: 'Problem-solving',
      type: 'binary',
      schedule: [0, 1, 2, 3, 4, 5],
      goalId: 'g_algo',
      start,
      status: 'active',
    },
    {
      id: 'a_jp',
      name: 'Learn Japanese vocabulary',
      description: 'New Anki cards + sentence review.',
      category: 'Japanese',
      type: 'measurable',
      schedule: [0, 1, 2, 3, 4, 5, 6],
      goalId: 'g_jp',
      start,
      status: 'active',
      target: 10,
      unit: 'words',
      step: 2,
    },
    {
      id: 'a_water',
      name: 'Drink water',
      description: 'Eight glasses spread through the day.',
      category: 'Health',
      type: 'measurable',
      schedule: [0, 1, 2, 3, 4, 5, 6],
      start,
      status: 'active',
      target: 8,
      unit: 'glasses',
      step: 1,
    },
    {
      id: 'a_obs',
      name: 'Review production metrics',
      description: 'Check request volume, latency, and error budget.',
      category: 'Work',
      type: 'observation',
      schedule: [0, 1, 2, 3, 4],
      start,
      status: 'active',
      unit: 'req/m',
    },
    {
      id: 'a_read',
      name: 'Read for 20 minutes',
      description: 'Paper book before sleep.',
      category: 'Reading',
      type: 'binary',
      schedule: [0, 1, 2, 3, 4, 5, 6],
      start,
      status: 'active',
    },
  ];

  const goals: GoalRec[] = [
    {
      id: 'g_math',
      title: 'Finish Mathematics Fundamentals',
      description: 'Complete all 30 chapters with worked exercises.',
      category: 'Mathematics',
      unit: 'chapters',
      start: gMathStart,
      deadline: S.addDays(today, 75),
      driver: 'a_math',
      target: 30,
    },
    {
      id: 'g_algo',
      title: 'Improve problem-solving skills',
      description: '120 medium-to-hard algorithm problems with written notes.',
      category: 'Problem-solving',
      unit: 'problems',
      start: gAlgoStart,
      deadline: S.addDays(today, 65),
      driver: 'a_algo',
      target: 120,
    },
    {
      id: 'g_jp',
      title: 'Build core Japanese vocabulary',
      description: 'Reach 500 active words reviewed in context.',
      category: 'Japanese',
      unit: 'words',
      start: gJpStart,
      deadline: S.addDays(today, 45),
      driver: 'a_jp',
      target: 500,
    },
  ];

  const checkins: Record<string, Record<string, Checkin>> = {};
  for (let offset = -69; offset < 0; offset++) {
    const d = S.addDays(today, offset);
    const dayMap: Record<string, Checkin> = {};
    activities.forEach((a, idx) => {
      if (!a.schedule.includes(S.dow(d))) return;
      const r = hash((offset + 100) * 31 + idx * 17);
      if (a.type === 'binary') {
        if (r > 22) dayMap[a.id] = { done: true };
      } else if (a.type === 'measurable') {
        const tgt = a.target ?? 10;
        const val = r > 28 ? tgt : Math.max(1, Math.round(tgt * (0.4 + (r / 100))));
        dayMap[a.id] = { done: val >= tgt, value: val };
      } else {
        if (r > 18) dayMap[a.id] = { done: true, value: 1180 + (r * 3), note: 'Latency steady' };
      }
    });
    if (Object.keys(dayMap).length > 0) checkins[d] = dayMap;
  }

  // Partially complete today so visitors immediately see progress in motion.
  checkins[today] = {
    a_algo: { done: true, note: 'Two pointers, then sliding window — clicked on the second try.' },
    a_jp: { done: true, value: 10 },
    a_water: { done: false, value: 5 },
    a_obs: { done: true, value: 1284, note: 'Steady after Monday release.' },
  };

  const dayNotes: Record<string, string> = {
    [today]: 'Calm morning block. Keep the evening screen-free and finish reading.',
    [S.addDays(today, -1)]: 'Good momentum on algorithms; took a walk between study blocks.',
  };

  const nowIso = new Date().toISOString();
  const threeDaysAgoIso = new Date(Date.now() - 3 * 86400000).toISOString();
  const journal: JournalEntry[] = [
    {
      id: 'j_1',
      title: 'What slowed me down this week, and what helped',
      body: 'Checking messages before the first study block broke focus twice. Moving the math chapter to 08:00 made the rest of the morning effortless.',
      date: today,
      createdAt: nowIso,
      updatedAt: nowIso,
      goalIds: ['g_math', 'g_algo'],
      activityIds: ['a_math', 'a_algo'],
    },
    {
      id: 'j_2',
      title: 'Small measurable targets beat heroic plans',
      body: 'Ten Japanese words a day feels almost too easy, which is why I have not missed a day in two weeks.',
      date: S.addDays(today, -3),
      createdAt: threeDaysAgoIso,
      updatedAt: threeDaysAgoIso,
      goalIds: ['g_jp'],
      activityIds: ['a_jp'],
    },
  ];

  return {
    settings: { name: 'Demo', theme: 'dark', timezone: 'UTC', weekStart: 'monday' },
    activities,
    goals,
    checkins,
    dayNotes,
    journal,
  };
}

let db: DemoDB | null = null;
let demoFocusFx: FocusFx = { ...DEFAULT_FOCUS_FX };

function getDB(): DemoDB {
  if (!db) db = buildSeedDB();
  return db;
}

export function resetDemoDB(): void {
  db = buildSeedDB();
  demoFocusFx = { ...DEFAULT_FOCUS_FX };
}

function toState(d: DemoDB, today: string): S.State {
  return {
    today,
    habits: d.activities.map((a) => ({
      id: a.id,
      name: a.name,
      category: a.category,
      type: a.type,
      schedule: a.schedule,
      goalId: a.goalId ?? null,
      start: a.start,
      status: a.status,
      once: a.once,
      gaps: a.gaps as [S.ISODate, S.ISODate | null][] | undefined,
      target: a.target,
      unit: a.unit,
      step: a.step,
    })),
    goals: d.goals.map((g) => ({
      id: g.id,
      title: g.title,
      category: g.category,
      target: g.target,
      unit: g.unit,
      driver: g.driver,
      start: g.start,
      deadline: g.deadline,
    })),
    checkins: d.checkins,
  };
}

function goalWithProgress(s: S.State, g: GoalRec): GoalWithProgress {
  const p = S.goalProgress(s, g.id);
  const { target: _t, ...goal } = g;
  return { ...goal, progress: p, status: S.goalStatus(p) };
}

function contribution(s: S.State, g: GoalRec, from: string, to: string): number {
  const h = s.habits.find((x) => x.id === g.driver);
  if (!h) return 0;
  let n = 0;
  for (let d = from; d <= to; d = S.addDays(d, 1)) {
    const e = S.entry(s, d, h.id);
    if (!e) continue;
    n += h.type === 'measurable' ? (e.value || 0) : (e.done ? 1 : 0);
  }
  return n;
}

function jsonResp(data: unknown, status = 200): Response {
  if (status === 204) return new Response(null, { status: 204 });
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errResp(status: number, code: string, message: string): Response {
  return jsonResp({ error: { code, message } }, status);
}

export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const url = new URL(rawUrl, window.location.origin);
  const path = url.pathname.replace(/^\/api/, '') || '/';

  let body: unknown = undefined;
  if (method !== 'GET' && method !== 'DELETE') {
    const txt = init?.body ? String(init.body) : input instanceof Request ? await input.clone().text() : '';
    if (txt) body = JSON.parse(txt);
  }

  const d = getDB();
  const today = localToday();
  const s = toState(d, today);

  // /settings/focus-fx
  if (path === '/settings/focus-fx') {
    if (method === 'GET') return jsonResp(demoFocusFx);
    if (method === 'PUT') {
      demoFocusFx = normalizeFocusFx(body);
      return jsonResp(demoFocusFx);
    }
  }

  // /settings
  if (path === '/settings') {
    if (method === 'GET') return jsonResp(d.settings);
    if (method === 'PATCH') {
      d.settings = { ...d.settings, ...(body as Partial<Settings>) };
      return jsonResp(d.settings);
    }
  }

  // /day/{date} and /day/{date}/note
  const dayNoteM = path.match(/^\/day\/([^/]+)\/note$/);
  if (dayNoteM && method === 'PUT') {
    const date = dayNoteM[1];
    const note = String((body as { note?: string })?.note ?? '').trim();
    if (note) d.dayNotes[date] = note;
    else delete d.dayNotes[date];
    return jsonResp({ date, note });
  }
  const dayM = path.match(/^\/day\/([^/]+)$/);
  if (dayM && method === 'GET') {
    const date = dayM[1] === 'today' ? today : dayM[1];
    const items: DayItem[] = [];
    d.activities.forEach((act, i) => {
      const h = s.habits[i];
      if (!S.isScheduled(h, date)) return;
      const c = d.checkins[date]?.[act.id];
      items.push({
        activity: act,
        checkin: c,
        done: S.isDone(h, c),
        streak: S.streak(s, act.id, date),
      });
    });
    const wend = date > today ? today : date;
    const out: Day = {
      today,
      date,
      status: S.dayStatus(s, date),
      progress: S.dayProgress(s, date),
      note: d.dayNotes[date] ?? '',
      items,
      week: S.seriesDaily(s, S.addDays(date, 6 - S.dow(date)), 7),
      weeklyConsistency: S.weeklyConsistency(s, wend),
    };
    return jsonResp(out);
  }

  // /checkins/{activityId}/{date}
  const chkM = path.match(/^\/checkins\/([^/]+)\/([^/]+)$/);
  if (chkM) {
    const [, actId, date] = chkM;
    if (method === 'PUT') {
      const c = body as Checkin;
      if (!d.checkins[date]) d.checkins[date] = {};
      d.checkins[date][actId] = c;
      return jsonResp(c);
    }
    if (method === 'DELETE') {
      if (d.checkins[date]) delete d.checkins[date][actId];
      return jsonResp(null, 204);
    }
  }

  // /activities
  if (path === '/activities') {
    if (method === 'GET') return jsonResp(d.activities);
    if (method === 'POST') {
      const inp = body as ActivityInput;
      const act: Activity = {
        id: 'a_' + Math.random().toString(36).slice(2, 8),
        name: inp.name.trim(),
        description: inp.description ?? '',
        category: inp.category ?? 'General',
        type: inp.type,
        schedule: inp.schedule ?? [0, 1, 2, 3, 4, 5, 6],
        goalId: inp.goalId,
        start: inp.once || today,
        once: inp.once,
        status: 'active',
        target: inp.target,
        unit: inp.unit,
        step: inp.step,
      };
      d.activities.push(act);
      return jsonResp(act, 201);
    }
  }
  const actStatusM = path.match(/^\/activities\/([^/]+)\/status$/);
  if (actStatusM && method === 'POST') {
    const act = d.activities.find((a) => a.id === actStatusM[1]);
    if (!act) return errResp(404, 'not_found', 'That activity does not exist.');
    act.status = (body as { status: Activity['status'] }).status;
    return jsonResp(act);
  }
  const actM = path.match(/^\/activities\/([^/]+)$/);
  if (actM) {
    const act = d.activities.find((a) => a.id === actM[1]);
    if (!act) return errResp(404, 'not_found', 'That activity does not exist.');
    if (method === 'GET') {
      const date = url.searchParams.get('date') || today;
      const end = date > today ? today : date;
      const h = s.habits.find((x) => x.id === act.id)!;
      const out: ActivityDetail = {
        ...act,
        streak: S.streak(s, act.id, date),
        consistency: S.habitConsistency(s, act.id, today, 30),
        days: S.lastDays(end, 28).map((dt) => ({
          date: dt,
          scheduled: S.isScheduled(h, dt),
          done: S.isDone(h, S.entry(s, dt, act.id)),
        })),
      };
      return jsonResp(out);
    }
    if (method === 'PATCH') {
      Object.assign(act, body as Partial<ActivityInput>);
      return jsonResp(act);
    }
  }

  // /goals
  if (path === '/goals') {
    if (method === 'GET') return jsonResp(d.goals.map((g) => goalWithProgress(s, g)));
    if (method === 'POST') {
      const inp = body as GoalInput;
      const g: GoalRec = {
        id: 'g_' + Math.random().toString(36).slice(2, 8),
        title: inp.title.trim(),
        description: inp.description ?? '',
        category: inp.category ?? 'General',
        unit: inp.unit ?? '',
        start: today,
        deadline: inp.deadline,
        driver: inp.driver,
        target: inp.target,
      };
      d.goals.push(g);
      return jsonResp(goalWithProgress(toState(d, today), g), 201);
    }
  }
  const goalM = path.match(/^\/goals\/([^/]+)$/);
  if (goalM) {
    const g = d.goals.find((x) => x.id === goalM[1]);
    if (!g) return errResp(404, 'not_found', 'That goal does not exist.');
    if (method === 'PATCH') {
      Object.assign(g, body as Partial<GoalInput>);
      return jsonResp(goalWithProgress(toState(d, today), g));
    }
    if (method === 'GET') {
      const gp = goalWithProgress(s, g);
      const remaining = Math.max(0, g.target - gp.progress.current);
      const last28 = contribution(s, g, S.addDays(today, -27), today);
      const rate = last28 / 28;
      const finish = rate > 0 && remaining > 0 ? S.addDays(today, Math.ceil(remaining / rate)) : null;
      const daysBeforeDeadline = finish ? S.diffDays(finish, g.deadline) : null;
      const weeks = Array.from({ length: 8 }, (_, k) => {
        const e = S.addDays(today, -7 * (7 - k));
        return { end: e, value: contribution(s, g, S.addDays(e, -6), e) };
      }).filter((w, i, arr) => w.end >= g.start || i === arr.length - 1);
      const recent: { date: string; value: number }[] = [];
      for (let dt = today; dt >= g.start && recent.length < 6; dt = S.addDays(dt, -1)) {
        const v = contribution(s, g, dt, dt);
        if (v !== 0) recent.push({ date: dt, value: v });
      }
      const feeding = d.activities
        .filter((a) => a.id === g.driver || a.goalId === g.id)
        .map((a) => ({
          activity: a,
          drives: a.id === g.driver,
          consistency: S.habitConsistency(s, a.id, today, 30),
          streak: S.streak(s, a.id, today),
        }))
        .sort((a, b) => Number(b.drives) - Number(a.drives));

      const out: GoalDetail = {
        ...gp,
        remaining,
        neededPerWeek: remaining / gp.progress.weeksLeft,
        last28,
        finish,
        daysBeforeDeadline,
        weeks,
        recent,
        activities: feeding,
      };
      return jsonResp(out);
    }
  }

  // /history
  if (path === '/history' && method === 'GET') {
    const ym = url.searchParams.get('month') || today.slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const out: DaySummary[] = S.monthCells(y, m).map((c) => {
      const p = S.dayProgress(s, c.date);
      return { date: c.date, inMonth: c.inMonth, status: S.dayStatus(s, c.date), done: p.done, total: p.total, pct: p.pct };
    });
    return jsonResp(out);
  }

  // /insights
  if (path === '/insights' && method === 'GET') {
    const since = d.activities.reduce((acc, a) => (!a.once && a.start < acc ? a.start : acc), today);
    const active = d.activities.filter((a) => !a.once && a.status === 'active');
    const out: Insights = {
      since,
      today,
      week: S.seriesDaily(s, today, 7),
      weeklyConsistency: S.weeklyConsistency(s, today),
      trend: {
        current: S.weeklyConsistency(s, S.addDays(today, -1)),
        previous: S.weeklyConsistency(s, S.addDays(today, -8)),
      },
      weekly: S.weeklySeries(s, today, 10),
      heat: S.heat(s, today, 11),
      categories: S.categoryShare(s, today, 30),
      bestWeekday: S.bestWeekday(s, today, 56),
      habits: active
        .map((a) => ({
          id: a.id,
          name: a.name,
          category: a.category,
          consistency: S.habitConsistency(s, a.id, today, 30),
          streak: S.streak(s, a.id, today),
        }))
        .sort((a, b) => b.consistency.pct - a.consistency.pct),
      goals: d.goals.map((g) => {
        const gp = goalWithProgress(s, g);
        return { id: g.id, title: g.title, progress: gp.progress, status: gp.status };
      }),
      measurable: active
        .filter((a) => a.type === 'measurable' && a.target != null)
        .map((a) => ({
          id: a.id,
          name: a.name,
          target: a.target!,
          unit: a.unit ?? '',
          series: S.measurableSeries(s, a.id, today, 30),
        })),
    };
    return jsonResp(out);
  }

  // /journal
  if (path === '/journal') {
    if (method === 'GET') return jsonResp(d.journal);
    if (method === 'POST') {
      const inp = body as JournalInput;
      const ts = new Date().toISOString();
      const entry: JournalEntry = {
        id: 'j_' + Math.random().toString(36).slice(2, 8),
        title: inp.title.trim(),
        body: inp.body ?? '',
        date: inp.date || today,
        createdAt: ts,
        updatedAt: ts,
        goalIds: inp.goalIds ?? [],
        activityIds: inp.activityIds ?? [],
      };
      d.journal.unshift(entry);
      return jsonResp(entry, 201);
    }
  }
  const jM = path.match(/^\/journal\/([^/]+)$/);
  if (jM) {
    const idx = d.journal.findIndex((x) => x.id === jM[1]);
    if (idx === -1) return errResp(404, 'not_found', 'That entry does not exist.');
    if (method === 'PUT') {
      const inp = body as JournalInput;
      d.journal[idx] = { ...d.journal[idx], ...inp, title: inp.title.trim(), updatedAt: new Date().toISOString() };
      return jsonResp(d.journal[idx]);
    }
    if (method === 'DELETE') {
      d.journal.splice(idx, 1);
      return jsonResp(null, 204);
    }
  }

  return errResp(404, 'not_found', 'There is nothing at this address.');
}
