import test from 'node:test';
import assert from 'node:assert/strict';
import { blank } from '../lib/store.js';
import * as f from '../lib/files.js';

const known = new Set(['bench', 'plank']);
const wk = (id, name, ex = 'bench') => ({ id, name, note: 'slow', items: [{ ex, sets: 3, reps: '8-10', secs: null, rest: 90 }] });
function sender() {
  const d = blank();
  d.profile.name = 'Sam'; d.body = [{ date: '2026-12-24', kg: 81.7, cm: 190 }];
  d.custom = [{ id: 'c1', name: 'Band Row', kind: 'body', equip: 'bands', muscle: 'back', steps: ['Pull'], img: [] }];
  d.workouts = [wk('w1', 'Upper'), wk('w2', 'Rows', 'c1')];
  d.programs = [{ id: 'p1', name: 'Beginner', client: 'Maya Secret', weeks: 6, message: 'Go', days: [0, null, 1, null, 0, null, null], workouts: [wk('x', 'Upper'), wk('y', 'Rows', 'c1')], sent: null }];
  return d;
}

test('shared workouts round trip and only add', () => {
  const text = f.exportWorkouts(sender(), ['w1', 'w2'], 'Sam'), file = f.readFile(text, known), d = blank();
  d.workouts = [wk('mine', 'Upper')];
  f.importWorkouts(d, file, [0, 1]);
  assert.deepEqual(d.workouts.map(w => w.name), ['Upper', 'Upper (2)', 'Rows']);
  assert.deepEqual(d.workouts[1].items, wk('', '').items); assert.equal(d.workouts[1].note, 'slow');
  assert.equal(new Set(d.workouts.map(w => w.id)).size, 3);
  assert.notEqual(d.custom[0].id, 'c1'); assert.equal(d.workouts[2].items[0].ex, d.custom[0].id);
  f.importWorkouts(d, file, [1]); assert.equal(d.custom.length, 1, 'same custom exercise is reused');
});

test('only ticked workouts and their exercises arrive', () => {
  const d = blank(); f.importWorkouts(d, f.readFile(f.exportWorkouts(sender(), ['w1', 'w2'], ''), known), [0]);
  assert.equal(d.workouts.length, 1); assert.equal(d.custom.length, 0);
});

test('a program file is private and becomes the plan', () => {
  const s = sender(), text = f.exportProgram(s, s.programs[0]);
  assert.ok(!text.includes('Maya') && !text.includes('81.7') && !text.includes('sessions'));
  const d = blank(); d.plan = { ...d.plan, kind: 'day', days: Array(7).fill('old') };
  f.importProgram(d, f.readFile(text, known), { start: '2026-12-28', asPlan: true });
  assert.equal(d.earlierPlans[0].days[0], 'old'); assert.equal(d.plan.start, '2026-12-28'); assert.equal(d.plan.weeks, 6);
  assert.equal(d.plan.days[0], d.workouts[0].id); assert.equal(d.plan.days[4], d.workouts[0].id); assert.equal(d.plan.days[1], null);
  const e = blank(); f.importProgram(e, f.readFile(text, known), { asPlan: false });
  assert.equal(e.plan.kind, 'none'); assert.equal(e.workouts.length, 2);
  // a second program keeps the person's own plan to go back to
  f.importProgram(d, f.readFile(text, known), { start: '2027-01-04', asPlan: true });
  assert.equal(d.earlierPlans[0].days[0], 'old'); assert.equal(d.earlierPlans.length, 2);
});

test('backup round trip', () => {
  const s = sender(); assert.deepEqual(f.readFile(f.exportBackup(s), known).state, s);
});

test('bad files are refused with a reason', () => {
  const s = sender();
  assert.throws(() => f.readFile('{nope', known), /not a workout file/i);
  assert.throws(() => f.readFile('{"app":"other"}', known), /not a workout file/i);
  assert.throws(() => f.readFile('null', known), /not a workout file/i);
  assert.throws(() => f.readFile(' '.repeat(1.1e6) + f.exportWorkouts(s, ['w1'], ''), known), /too large/i);
  assert.throws(() => f.readFile(f.exportWorkouts(s, ['w1'], ''), new Set()), /bench/);
  const p = JSON.parse(f.exportProgram(s, s.programs[0])); p.days[0] = 9;
  assert.throws(() => f.readFile(JSON.stringify(p), known));
  const w = JSON.parse(f.exportWorkouts(s, ['w1'], '')); w.workouts[0].items[0].sets = 1e9;
  assert.throws(() => f.readFile(JSON.stringify(w), known));
});

test('a copied workout is independent', () => {
  const w = wk('a', 'A'), c = f.copyWorkout(w); w.items[0].sets = 9;
  assert.equal(c.items[0].sets, 3); assert.notEqual(c.id, 'a');
});
