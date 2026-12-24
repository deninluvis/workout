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
