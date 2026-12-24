import { bests } from './calc.js';
import { noPlan, latestBody } from './store.js';

const pad = n => String(n).padStart(2, '0');
export function dayKey(ms) { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
// Calendar arithmetic at noon, so clock changes never move a day
export function addDays(key, n) { const d = new Date(key + 'T12:00'); d.setDate(d.getDate() + n); return dayKey(d); }
const weekday = key => (new Date(key + 'T12:00').getDay() + 6) % 7;
export const mondayOf = key => addDays(key, -weekday(key));

export function planEnd(plan) { return plan.start && plan.weeks ? addDays(plan.start, plan.weeks * 7) : null; }
const ended = (plan, key) => plan.start !== null && planEnd(plan) !== null && key >= planEnd(plan);

// earlierPlans holds what ran before, oldest first; the person's own plan is at the bottom.
// Until a program starts, and after it ends, the one below it runs.
function planOn(state, key) {
  return [...state.earlierPlans, state.plan].findLast(p => !p.start || (key >= p.start && !ended(p, key))) ?? noPlan();
}

// A schedule as its parts: the days from week 1, then each later change
export const parts = p => [{ from: 1, days: p.days }, ...(p.later ?? [])];
function daysOn(plan, key) {
  const week = plan.start ? Math.floor(Math.round((new Date(key + 'T12:00') - new Date(plan.start + 'T12:00')) / 864e5) / 7) + 1 : 1;
  return (parts(plan).findLast(p => p.from <= week) ?? plan).days;
}

// The running program that a new one would pause, and the day it continues (null if it is over by then)
export function pausedBy(state, id, start, weeks) {
  const end = addDays(start, weeks * 7), other = [...state.earlierPlans, state.plan].findLast(p => p.start && p.start < end && !ended(p, start));
  if (!other || other.from?.id === id) return null;
  return { from: other.from ?? null, until: ended(other, end) ? null : end };
}

export function todaysWorkout(state, now) {
  const key = dayKey(now), plan = planOn(state, key);
  if (plan.kind === 'day') return daysOn(plan, key)[weekday(key)];
  if (plan.kind === 'order') return plan.order[plan.next] ?? null;
  return null;
}

export function weekSummary(state, now) {
  const monday = mondayOf(dayKey(now)), keys = [...Array(7)].map((_, i) => addDays(monday, i));
  const sessions = state.sessions.filter(s => keys.includes(dayKey(s.start)));
  const did = new Set(sessions.map(s => dayKey(s.start)));
  const sum = key => sessions.reduce((t, s) => t + (s[key] ?? 0), 0);
  return {
    days: keys.map((k, i) => { const plan = planOn(state, k); return did.has(k) ? 'done' : plan.kind !== 'day' ? 'none' : daysOn(plan, k)[i] ? 'plan' : 'rest'; }),
    count: sessions.length, mins: sum('mins'), kcal: sessions.length && sessions.every(s => s.kcal === null) ? null : sum('kcal'),
  };
}

export function afterFinish(state, session) {
  const plan = planOn(state, dayKey(session.start ?? 0));
  if (plan.kind === 'order' && plan.order[plan.next] === session.workoutId) plan.next = (plan.next + 1) % plan.order.length;
}

// Drops finished programs. Returns whether anything changed.
export function expirePlan(state, now) {
  const all = [...state.earlierPlans, state.plan], left = all.filter(p => !ended(p, dayKey(now)));
  if (left.length === all.length) return false;
  state.plan = left.pop() ?? noPlan();
  state.earlierPlans = left;
  return true;
}
export function ownPlan(state) {
  state.plan = state.earlierPlans[0] ?? noPlan();
  state.earlierPlans = [];
}

export function removeWorkout(state, id) {
  state.workouts = state.workouts.filter(w => w.id !== id);
  state.pinned = state.pinned.filter(p => p !== id);
  for (const plan of [state.plan, ...state.earlierPlans]) {
    for (const { days } of parts(plan)) days.forEach((d, i) => { if (d === id) days[i] = null; });
    const at = plan.order.indexOf(id);
    if (at === -1) continue;
    const before = plan.order.slice(0, plan.next).filter(o => o === id).length;
    plan.order = plan.order.filter(o => o !== id);
    plan.next = plan.order.length ? (plan.next - before) % plan.order.length : 0;
  }
}

export const setsOf = (session, ex) => session.items.filter(i => i.ex === ex).flatMap(i => i.sets).filter(s => s.done);

export function lastSets(state, ex) {
  let best = null;
  for (const s of state.sessions) if ((!best || s.start > best.start) && setsOf(s, ex).length) best = s;
  return best && setsOf(best, ex);
}

const BEST_KEYS = { weight: ['kg', 'max'], body: ['reps', 'kg'], time: ['secs'], cardio: ['mins', 'km'] };

export function newBests(state, session, kindOf) {
  const earlier = state.sessions.filter(s => s.id !== session.id && s.start < session.start);
  const out = [];
  for (const ex of new Set(session.items.map(i => i.ex))) {
    const kind = kindOf(ex), now = bests(kind, setsOf(session, ex)), was = bests(kind, earlier.flatMap(s => setsOf(s, ex)));
    if (!now || !was) continue;
    const key = BEST_KEYS[kind].find(k => was[k] && now[k] > was[k]);
    if (key) out.push({ ex, key, now: now[key], was: was[key] });
  }
  return out;
}

export function latestBest(state, kindOf) {
  const recent = [...state.sessions].sort((a, b) => b.start - a.start).slice(0, 60);
  for (const s of recent) { const [best] = newBests(state, s, kindOf); if (best) return best; }
  return null;
}

// What the calorie formulas need, as it was on that day
export function bodyFacts(state, at) {
  const key = dayKey(at), then = state.body.filter(b => b.date <= key);
  const { sex, birthYear } = state.profile;
  return { ...latestBody(then.length ? { body: then } : state), sex, age: birthYear ? new Date(at).getFullYear() - birthYear : null };
}

// Weeks in a row that met the goal. This week counts once it is met, and does not break the streak before that.
// shortcut: past weeks are judged by today's goal, store the goal per week if people change it often
export function weekStreak(state, now) {
  const counts = new Map();
  for (const s of state.sessions) { const k = mondayOf(dayKey(s.start)); counts.set(k, (counts.get(k) ?? 0) + 1); }
  const met = monday => (counts.get(monday) ?? 0) >= state.profile.goal;
  const monday = mondayOf(dayKey(now));
  let n = met(monday) ? 1 : 0;
  for (let k = addDays(monday, -7); met(k); k = addDays(k, -7)) n++;
  return n;
}

const MONTH = 30 * 864e5;
// 30 days since the last backup (or the first workout), with workouts it does not hold
export function backupDue(state, now) {
  const starts = state.sessions.map(s => s.start).filter(t => t > (state.lastBackup ?? 0));
  return starts.length > 0 && now - (state.lastBackup ?? starts.reduce((a, b) => Math.min(a, b))) >= MONTH;
}

// The latest session of the same workout that has a note
export function lastNote(state, session) {
  const same = x => x.note && x.id !== session.id && (session.workoutId ? x.workoutId === session.workoutId : !x.workoutId && x.name === session.name);
  return state.sessions.filter(same).reduce((a, b) => (a && a.start > b.start ? a : b), null);
}

// The set to do next: from exercise `at` onwards, then back to any that were skipped.
// Without `at`, carries on with an exercise already begun. Null when everything is done.
export function nextSet(session, at) {
  const { items } = session, open = i => i.sets.some(s => !s.done);
  const from = items[at] ? at : Math.max(0, items.findIndex(i => open(i) && i.sets.some(s => s.done)));
  for (let n = 0; n < items.length; n++) {
    const item = (from + n) % items.length;
    if (open(items[item])) return { item, set: items[item].sets.findIndex(s => !s.done) };
  }
  return null;
}

// Counts 40 seconds for a set of reps, to the nearest 5 minutes
export function aboutMins(workout, defaultRest) {
  const secs = workout.items.reduce((t, i) => t + i.sets * ((i.secs ?? 40) + (i.rest ?? defaultRest)), 0);
  return Math.max(5, Math.round(secs / 300) * 5);
}

// The person's own average for this workout, or an estimate before they have done it
export function howLong(state, workout) {
  const own = state.workouts.some(w => w.id === workout.id) || state.sessions.some(s => s.workoutId === workout.id);
  // One stopped early says nothing about how long it takes, so at least three quarters of the sets must be done
  const planned = workout.items.reduce((t, i) => t + i.sets, 0), whole = s => s.items.reduce((t, i) => t + i.sets.filter(x => x.done).length, 0) >= planned * .75;
  const past = state.sessions.filter(s => whole(s) && (own ? s.workoutId === workout.id : !s.workoutId && s.name === workout.name));
  return past.length ? { mins: Math.round(past.reduce((t, s) => t + s.mins, 0) / past.length), usual: true } : { mins: aboutMins(workout, state.profile.rest), usual: false };
}

// Removes everything a trainer's program added. Its plan goes too, unless the person put other workouts in it.
export function removeProgram(state, id) {
  for (const w of state.workouts.filter(w => w.from?.id === id)) removeWorkout(state, w.id);
  const left = [...state.earlierPlans, state.plan].filter(p => !p.start || parts(p).some(x => x.days.some(Boolean)));
  for (const p of left) if (p.from?.id === id) delete p.from;
  state.plan = left.pop() ?? noPlan();
  state.earlierPlans = left;
}

// The workout done most recently, if it still exists. Common workouts are logged by name only.
export function lastWorkout(state, common) {
  for (const s of state.sessions.toSorted((a, b) => b.start - a.start)) {
    const w = s.workoutId ? state.workouts.find(w => w.id === s.workoutId) : common.find(w => w.name === s.name);
    if (w) return w;
  }
  return null;
}
