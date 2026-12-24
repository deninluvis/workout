import test from 'node:test';
import assert from 'node:assert/strict';
import { blank } from '../lib/store.js';
import * as p from '../lib/plan.js';

const at = (s) => new Date(s).getTime();
const kindOf = () => 'weight';
const session = (id, start, sets, workoutId = null) => ({ id, name: id, workoutId, start: at(start), mins: 30, effort: 'moderate', kcal: 200, items: [{ ex: 'bench', rest: null, sets }] });
const set = (kg, reps, done = true) => ({ kg, reps, done });

test('plan by day', () => {
  const d = blank(); d.plan = { ...d.plan, kind: 'day', days: ['a', null, null, 'push', null, null, null] };
  assert.equal(p.todaysWorkout(d, at('2026-12-24T09:00')), 'push');
  assert.equal(p.todaysWorkout(d, at('2026-12-25T09:00')), null);
});

test('plan in order only moves on after the current workout', () => {
  const d = blank(); d.plan = { ...d.plan, kind: 'order', order: ['a', 'b'], next: 0 };
  p.afterFinish(d, { workoutId: 'b' }); assert.equal(p.todaysWorkout(d, 0), 'a');
  p.afterFinish(d, { workoutId: 'a' }); assert.equal(p.todaysWorkout(d, 0), 'b');
  p.afterFinish(d, { workoutId: 'b' }); assert.equal(p.todaysWorkout(d, 0), 'a');
});

test('a workout past midnight counts on its start day', () => {
  const d = blank(); d.sessions = [session('s', '2026-12-22T23:50', [set(20, 5)])];
  const w = p.weekSummary(d, at('2026-12-24T09:00'));
  assert.deepEqual(w.days, ['none', 'done', 'none', 'none', 'none', 'none', 'none']);
  assert.deepEqual([w.count, w.mins, w.kcal], [1, 30, 200]);
});

test('a six week program ends and the old plan returns', () => {
  const d = blank();
  d.earlierPlans = [{ ...d.plan, kind: 'day', days: Array(7).fill('old') }];
  d.plan = { ...d.plan, kind: 'day', days: Array(7).fill('new'), start: '2026-12-28', weeks: 6 };
  assert.equal(p.todaysWorkout(d, at('2026-12-24T09:00')), 'old', 'old plan runs until the start date');
  p.expirePlan(d, at('2027-02-07T23:00')); assert.equal(p.todaysWorkout(d, at('2027-02-07T23:00')), 'new');
  p.expirePlan(d, at('2027-02-08T00:10')); assert.equal(p.todaysWorkout(d, at('2027-02-08T00:10')), 'old');
  assert.deepEqual(d.earlierPlans, []);
});

test('last sets and bests', () => {
  const d = blank();
  d.sessions = [session('1', '2026-12-01T10:00', [set(20, 10), set(50, 1, false)])];
  assert.deepEqual(p.newBests(d, d.sessions[0], kindOf), [], 'a first result is not a best');
  d.sessions.push(session('2', '2026-12-08T10:00', [set(22.5, 8)]));
  assert.deepEqual(p.newBests(d, d.sessions[1], kindOf), [{ ex: 'bench', key: 'kg', now: 22.5, was: 20 }]);
  assert.deepEqual(p.lastSets(d, 'bench'), [set(22.5, 8)]);
  assert.equal(p.lastSets(d, 'nope'), null);
  d.sessions.push(session('3', '2026-12-09T10:00', [set(10, 8)]));
  assert.equal(p.latestBest(d, kindOf).now, 22.5);
});

test('removing a workout clears it from the plans', () => {
  const d = blank(); d.workouts = [{ id: 'a' }, { id: 'b' }];
  d.plan = { ...d.plan, kind: 'order', days: ['a', 'b', null, null, null, null, null], order: ['a', 'b'], next: 1 };
  p.removeWorkout(d, 'a');
  assert.deepEqual(d.plan.order, ['b']); assert.equal(d.plan.next, 0); assert.equal(d.plan.days[0], null);
  assert.equal(d.workouts.length, 1);
});

test('a program keeps running until the next one starts', () => {
  const d = blank(), day = x => ({ ...blank().plan, kind: 'day', days: Array(7).fill(x) });
  d.earlierPlans = [day('own'), { ...day('A'), start: '2026-12-01', weeks: 6 }];
  d.plan = { ...day('B'), start: '2026-12-28', weeks: 1 };
  assert.equal(p.todaysWorkout(d, at('2026-12-24T09:00')), 'A');
  assert.equal(p.todaysWorkout(d, at('2026-12-28T09:00')), 'B');
  p.expirePlan(d, at('2027-01-04T09:00')); assert.equal(p.todaysWorkout(d, at('2027-01-04T09:00')), 'A');
  p.expirePlan(d, at('2027-02-01T09:00')); assert.equal(p.todaysWorkout(d, at('2027-02-01T09:00')), 'own');
});

test('unknown calories stay unknown', () => {
  const d = blank(); d.sessions = [{ ...session('s', '2026-12-22T10:00', [set(20, 5)]), kcal: null }];
  assert.equal(p.weekSummary(d, at('2026-12-24T09:00')).kcal, null);
});

test('weeks in a row at the goal', () => {
  const d = blank(); d.profile.goal = 2;
  const now = at('2026-12-24T09:00'), on = (...days) => { d.sessions = days.map((x, i) => session('s' + i, x + 'T10:00', [set(20, 5)])); return p.weekStreak(d, now); };
  assert.equal(on(), 0);
  assert.equal(on('2026-12-14', '2026-12-20', '2026-12-07', '2026-12-08'), 2, 'this week is not over, so it does not break the streak');
  assert.equal(on('2026-12-14', '2026-12-20', '2026-12-21', '2026-12-23'), 2);
  assert.equal(on('2026-12-14', '2026-12-07', '2026-12-08'), 0, 'one workout short last week');
});

test('backup reminder after 30 days, only when there is something new', () => {
  const d = blank(), due = when => p.backupDue(d, at(when));
  assert.equal(due('2026-12-24T09:00'), false);
  d.sessions = [session('s', '2026-11-01T10:00', [set(20, 5)])];
  assert.equal(due('2026-11-30T09:00'), false); assert.equal(due('2026-12-02T09:00'), true);
  d.lastBackup = at('2026-11-05T10:00'); assert.equal(due('2026-12-24T09:00'), false, 'nothing new since the backup');
  d.sessions.push(session('t', '2026-11-20T10:00', [set(20, 5)]));
  assert.equal(due('2026-11-30T09:00'), false); assert.equal(due('2026-12-06T09:00'), true);
});

test('the latest note for the same workout comes back', () => {
  const d = blank(), add = (id, start, workoutId, note, name = 'Push') => d.sessions.push({ ...session(id, start, [set(20, 5)], workoutId), name, note });
  add('a', '2026-12-01T10:00', 'w', 'Seat 4'); add('b', '2026-12-08T10:00', 'w', ''); add('c', '2026-12-09T10:00', 'x', 'Other'); add('d', '2026-12-02T10:00', null, 'Common', 'Core');
  assert.equal(p.lastNote(d, { workoutId: 'w', name: 'Renamed' }).note, 'Seat 4');
  assert.equal(p.lastNote(d, { workoutId: null, name: 'Core' }).note, 'Common');
  assert.equal(p.lastNote(d, { workoutId: null, name: 'Push' }), null);
});

test('the guide moves through sets, and carries on from where the person jumped', () => {
  const s = (...items) => ({ items: items.map(sets => ({ sets: [...sets].map(x => ({ done: x === 'x' })) })) });
  assert.deepEqual(p.nextSet(s('..', '..'), null), { item: 0, set: 0 });
  assert.deepEqual(p.nextSet(s('xx', 'x.', '..'), 0), { item: 1, set: 1 });
  assert.deepEqual(p.nextSet(s('..', '..', 'x.'), null), { item: 2, set: 1 }, 'after a restart, the exercise already begun');
  assert.deepEqual(p.nextSet(s('..', 'xx', 'xx'), 1), { item: 0, set: 0 }, 'skipped ones come back at the end');
  assert.deepEqual(p.nextSet(s('..', '..'), 9), { item: 0, set: 0 });
  assert.equal(p.nextSet(s('xx'), 0), null); assert.equal(p.nextSet(s(), null), null);
});

test('a workout says roughly how long it takes', () => {
  const w = (...items) => ({ items: items.map(([sets, secs, rest]) => ({ sets, secs, rest })) });
  assert.equal(p.aboutMins(w([3, null, 90], [3, null, 90], [3, null, 90], [3, null, 90], [3, null, 90], [2, null, 60]), 90), 35);
  assert.equal(p.aboutMins(w([1, 1800, 0]), 90), 30); assert.equal(p.aboutMins(w([1, 30, null]), 0), 5);
});

test('time taken uses the person\'s own average once there is one', () => {
  const d = blank(), w = { id: 'w', name: 'Push', items: [{ sets: 3, secs: null, rest: 90 }] };
  assert.deepEqual(p.howLong(d, w), { mins: 5, usual: false });
  const all = [set(20, 8), set(20, 8), set(20, 8)];
  d.sessions = [{ ...session('stopped', '2026-12-01T10:00', all.slice(0, 1), 'w'), mins: 1 }]; assert.equal(p.howLong(d, w).usual, false, 'one stopped early does not count');
  d.sessions.push({ ...session('a', '2026-12-01T10:00', all, 'w'), mins: 38 }, { ...session('b', '2026-12-02T10:00', all, 'w'), mins: 42 }, { ...session('c', '2026-12-02T10:00', all, 'x'), mins: 90 });
  assert.deepEqual(p.howLong(d, w), { mins: 40, usual: true });
});

test('a new program says which running one it pauses', () => {
  const d = blank(), run = (id, start, weeks) => ({ ...d.plan, kind: 'day', start, weeks, from: { id, program: id, coach: 'Sam' } });
  assert.equal(p.pausedBy(d, 'b', '2026-12-28', 2), null, 'no program running');
  d.earlierPlans = [d.plan]; d.plan = run('a', '2026-12-28', 6); // ends 2027-02-08
  assert.deepEqual(p.pausedBy(d, 'b', '2027-01-04', 2), { from: d.plan.from, until: '2027-01-18' });
  assert.equal(p.pausedBy(d, 'b', '2027-01-04', 8).until, null, 'over before the new one ends');
  assert.equal(p.pausedBy(d, 'b', '2027-02-08', 2), null, 'starts after it ends');
  assert.equal(p.pausedBy(d, 'b', '2026-12-14', 2), null, 'ends before it starts');
  assert.equal(p.pausedBy(d, 'a', '2027-01-04', 2), null, 'a newer version of the same program');
});

test('removing a trainer program takes its workouts, pins and plan along', () => {
  const d = blank(), from = id => ({ id, program: id, coach: 'Sam', workout: 'x' }), wk = (id, f) => ({ id, name: id, note: '', items: [], ...(f && { from: from(f) }) });
  d.workouts = [wk('mine'), wk('a1', 'a'), wk('a2', 'a'), wk('b1', 'b')]; d.pinned = ['a1', 'mine'];
  const own = { ...d.plan, kind: 'day', days: ['mine', 'a1', null, null, null, null, null] }, run = days => ({ ...d.plan, kind: 'day', start: '2026-12-21', weeks: 4, from: from('a'), days });
  d.earlierPlans = [own]; d.plan = run(['a1', 'a2', null, null, null, null, null]);
  p.removeProgram(d, 'a');
  assert.deepEqual(d.workouts.map(w => w.id), ['mine', 'b1']); assert.deepEqual(d.pinned, ['mine']);
  assert.equal(d.plan.start, null); assert.deepEqual(d.plan.days.slice(0, 2), ['mine', null]); assert.equal(d.earlierPlans.length, 0);
  // a running plan that also holds other workouts stays, but no longer carries the program's name
  d.workouts.push(wk('a1', 'a')); d.earlierPlans = [own]; d.plan = run(['a1', 'b1', null, null, null, null, null]);
  p.removeProgram(d, 'a'); assert.deepEqual(d.plan.days.slice(0, 2), [null, 'b1']); assert.equal(d.plan.from, undefined); assert.equal(d.earlierPlans.length, 1);
});

test('the last workout that still exists can be repeated', () => {
  const d = blank(), common = [{ id: 'c-core', name: 'Core', items: [] }]; d.workouts = [{ id: 'w', name: 'Push', note: '', items: [] }];
  assert.equal(p.lastWorkout(d, common), null);
  d.sessions = [session('a', '2026-12-01T10:00', [], 'w'), session('b', '2026-12-03T10:00', [], 'gone')]; assert.equal(p.lastWorkout(d, common).id, 'w');
  d.sessions.unshift({ ...session('c', '2026-12-02T10:00', [], null), name: 'Core' }); assert.equal(p.lastWorkout(d, common).id, 'c-core');
});

test('a program can change from a later week', () => {
  const d = blank(), week = id => [id, null, null, null, null, null, null];
  d.plan = { ...d.plan, kind: 'day', start: '2026-12-28', weeks: 6, days: week('a'), later: [{ from: 3, days: week('b') }, { from: 5, days: week('c') }] };
  assert.deepEqual(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08'].map(k => p.todaysWorkout(d, at(k + 'T10:00'))), ['a', 'a', 'b', 'b', 'c', 'c', null]);
  // started on a Thursday: week 3 starts on a Thursday too
  const t = structuredClone(d); t.plan.start = '2026-12-31'; assert.equal(p.todaysWorkout(t, at('2027-01-11T10:00')), 'a'); assert.equal(p.todaysWorkout(t, at('2027-01-18T10:00')), 'b');
  d.workouts = [{ id: 'b', name: 'B', note: '', items: [] }]; p.removeWorkout(d, 'b'); assert.equal(p.todaysWorkout(d, at('2027-01-11T10:00')), null); assert.equal(p.todaysWorkout(d, at('2027-01-25T10:00')), 'c');
});
