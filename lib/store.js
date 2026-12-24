const KEY = 'workout';

export const noPlan = () => ({ kind: 'none', days: Array(7).fill(null), order: [], next: 0, start: null, weeks: null });
export const blank = () => ({
  v: 1,
  profile: { done: false, name: '', birthYear: null, sex: null, units: 'kg', goal: 4, rest: 90, awake: true, beep: true, equipment: [], filter: 'gym', sort: 'known' },
  body: [], workouts: [], pinned: [], programs: [], custom: [], sessions: [], active: null, plan: noPlan(), earlierPlans: [], lastBackup: null, seenVersion: null, installAsk: 0,
});
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function createStore(storage) {
  const errorCbs = [];
  let state = blank(), rev = 0;

  function read() {
    let text = null;
    try { text = storage.getItem(KEY); } catch { return null; }
    if (!text) return null;
    try {
      const saved = JSON.parse(text);
      return { rev: saved.rev, state: checkState(saved.state) };
    } catch {
      try { storage.setItem(KEY + '-broken', text); } catch { /* nothing more we can do */ }
      return null;
    }
  }
  function reload() { const saved = read(); if (saved) ({ rev, state } = saved); }
  reload();

  return {
    get state() { return state; },
    reload,
    onError(cb) { errorCbs.push(cb); },
    // Returns true when saved. On failure the change stays in memory.
    update(fn) {
      const saved = read();
      if (saved && saved.rev > rev) ({ rev, state } = saved);
      const next = structuredClone(state);
      fn(next);
      state = checkState(next); // refuse anything we could not read back later
      try {
        storage.setItem(KEY, JSON.stringify({ rev: rev + 1, state }));
        rev++;
        return true;
      } catch (e) {
        errorCbs.forEach(cb => cb(e));
        return false;
      }
    },
  };
}

// --- checks: rebuild known fields only, so nothing unexpected gets in ---
const fail = what => { throw new Error(`There is a problem with ${what}.`); };
const obj = (v, what) => (v && typeof v === 'object' && !Array.isArray(v) ? v : fail(what));
export const list = (v, what, fn, max = 1000) => (Array.isArray(v) && v.length <= max ? v.map(fn) : fail(what));
export const str = (v, what, max = 200) => (typeof v === 'string' && v.length <= max ? v : fail(what));
export const num = (v, what, min, max) => (typeof v === 'number' && v >= min && v <= max ? v : fail(what));
export const int = (v, what, min, max) => (Number.isInteger(v) ? num(v, what, min, max) : fail(what));
const opt = (v, fn, ...a) => (v === null || v === undefined ? null : fn(v, ...a));
const one = (v, what, options) => (options.includes(v) ? v : fail(what));
const date = (v, what) => (/^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(v + 'T12:00')) ? v : fail(what));
export const MAX_MS = 8e15;

export const checkExercise = e => (obj(e, 'an exercise'), {
  id: str(e.id, 'an exercise id'), name: str(e.name, 'an exercise name', 80), kind: one(e.kind, 'an exercise type', ['weight', 'body', 'time', 'cardio']),
  equip: str(e.equip, 'exercise equipment', 40), muscle: str(e.muscle, 'an exercise muscle', 40), steps: list(e.steps, 'exercise steps', s => str(s, 'an exercise step', 2000), 40), img: [],
});
const checkFrom = f => ({ id: str(f.id, 'a program id'), program: str(f.program, 'a program name', 80), coach: str(f.coach, 'a trainer name', 80) });
export const checkWorkout = w => (obj(w, 'a workout'), {
  id: str(w.id, 'a workout id'), name: str(w.name, 'a workout name', 80), note: str(w.note ?? '', 'a workout note', 1000),
  items: list(w.items, 'the exercises in a workout', i => (obj(i, 'an exercise in a workout'), {
    ex: str(i.ex, 'an exercise id'), sets: int(i.sets, 'a number of sets', 1, 50), reps: opt(i.reps, str, 'a number of reps', 12),
    secs: opt(i.secs, num, 'a time', 1, 86400), rest: opt(i.rest, num, 'a rest time', 0, 3600),
  }), 100),
  // Set when a trainer sent it. workout is its id in the trainer's program
  ...(w.from && { from: { ...checkFrom(w.from), workout: str(w.from.workout, 'a workout id') } }),
});
const checkSession = s => (obj(s, 'a logged workout'), {
  id: str(s.id, 'a logged workout id'), name: str(s.name, 'a logged workout name', 80), workoutId: opt(s.workoutId, str, 'a workout id'),
  start: num(s.start, 'a start time', 0, MAX_MS), mins: num(s.mins, 'a duration', 0, 1440), effort: one(s.effort, 'an effort', ['light', 'moderate', 'hard']),
  kcal: opt(s.kcal, num, 'calories', 0, 1e5), note: str(s.note ?? '', 'a note', 1000),
  items: list(s.items, 'logged exercises', i => (obj(i, 'a logged exercise'), {
    ex: str(i.ex, 'an exercise id'), rest: opt(i.rest, num, 'a rest time', 0, 3600), target: opt(i.target, str, 'a target', 80), sets: list(i.sets, 'logged sets', t => (obj(t, 'a set'), {
      kg: opt(t.kg, num, 'a weight', 0, 99999), reps: opt(t.reps, num, 'reps', 0, 99999), secs: opt(t.secs, num, 'a time', 0, 99999),
      mins: opt(t.mins, num, 'minutes', 0, 99999), km: opt(t.km, num, 'a distance', 0, 199999), done: t.done === true,
    }), 100),
  }), 200),
});
// Different days from a later week on: [{ from: week number, days }], earliest first
const checkLater = (p, weeks, day) => p.later?.length > 0 && { later: list(p.later, 'the later weeks', (l, i) => (obj(l, 'a later week'), {
  from: int(l.from, 'a later week', i ? p.later[i - 1].from + 1 : 2, weeks), days: l.days?.length === 7 ? list(l.days, 'the later days', day, 7) : fail('the later days'),
}), 103) };
const checkPlan = p => (obj(p, 'the plan'), {
  kind: one(p.kind, 'the plan type', ['none', 'day', 'order']), days: list(p.days, 'the plan days', d => opt(d, str, 'a plan day'), 7),
  order: list(p.order, 'the plan order', o => str(o, 'a plan entry'), 100), next: int(p.next, 'the plan position', 0, 100),
  start: opt(p.start, date, 'the plan start'), weeks: opt(p.weeks, int, 'the plan length', 1, 104), ...(p.from && { from: checkFrom(p.from) }),
  ...checkLater(p, p.weeks, d => opt(d, str, 'a plan day')),
});
export const checkProgram = p => {
  obj(p, 'a program');
  const workouts = list(p.workouts, 'the program workouts', checkWorkout, 100), day = d => opt(d, int, 'a program day', 0, workouts.length - 1);
  if (!Array.isArray(p.days) || p.days.length !== 7) fail('the program days');
  return {
    id: str(p.id ?? '', 'a program id'), name: str(p.name, 'the program name', 80), client: str(p.client ?? '', 'a client name', 80),
    weeks: int(p.weeks, 'the program length', 1, 104), message: str(p.message ?? '', 'the program message', 2000),
    days: p.days.map(day), ...checkLater(p, p.weeks, day), workouts, sent: opt(p.sent, num, 'a sent date', 0, MAX_MS),
  };
};

export function checkState(d) {
  obj(d, 'its contents');
  if (d.v !== 1) throw new Error('This file is from a different version of the app.');
  const p = obj(d.profile, 'the profile');
  const plan = checkPlan(d.plan);
  if (plan.days.length !== 7) fail('the plan days');
  return {
    v: 1,
    profile: {
      done: p.done === true, name: str(p.name, 'the name', 60), birthYear: opt(p.birthYear, int, 'the birth year', 1900, 2200), sex: opt(p.sex, one, 'sex', ['m', 'f']),
      units: one(p.units, 'units', ['kg', 'lb']), goal: int(p.goal, 'the weekly goal', 1, 7), rest: num(p.rest, 'the rest time', 0, 3600), awake: p.awake !== false, beep: p.beep !== false,
      equipment: list(p.equipment, 'equipment', e => str(e, 'equipment', 40)), filter: one(p.filter, 'the filter', ['gym', 'home', 'mine']), sort: one(p.sort ?? 'known', 'the sort order', ['known', 'az', 'recent']),
    },
    body: list(d.body, 'the body log', b => (obj(b, 'a body entry'), { date: date(b.date, 'a body date'), kg: opt(b.kg, num, 'a body weight', 20, 500), cm: opt(b.cm, num, 'a height', 50, 280) }), 50000),
    workouts: list(d.workouts, 'workouts', checkWorkout), programs: list(d.programs, 'programs', checkProgram), custom: list(d.custom, 'your exercises', checkExercise), pinned: list(d.pinned ?? [], 'pinned workouts', id => str(id, 'a pinned workout')),
    sessions: list(d.sessions, 'the history', checkSession, 50000), active: opt(d.active, checkSession), plan, earlierPlans: list(d.earlierPlans, 'earlier plans', checkPlan, 50),
    lastBackup: opt(d.lastBackup, num, 'the backup date', 0, MAX_MS), seenVersion: opt(d.seenVersion, str, 'the app version', 20),
    installAsk: num(d.installAsk ?? 0, 'the Home Screen reminder', 0, MAX_MS), // when to suggest the Home Screen next
  };
}

export function latestBody(state) {
  const last = key => state.body.findLast(b => b[key])?.[key] ?? null;
  return { kg: last('kg'), cm: last('cm') };
}
