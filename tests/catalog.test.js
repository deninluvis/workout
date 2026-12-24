import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matches, search, cardioMet } from '../lib/catalog.js';

const all = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url)));
const by = name => all.find(e => e.name === name) ?? assert.fail(name);

test('import keeps every exercise with a known kind and equipment', () => {
  assert.equal(all.length, 897);
  assert.equal(new Set(all.map(e => e.id)).size, 897);
  for (const e of all) assert.ok(['weight', 'body', 'time', 'cardio'].includes(e.kind) && e.equip, e.name);
});

test('kinds', () => {
  for (const [name, kind] of [['Plank', 'time'], ['Pushups', 'body'], ['Pullups', 'body'], ['Childs Pose', 'time'],
    ['Dumbbell Bench Press', 'weight'], ['Rowing, Stationary', 'cardio'], ['Weighted Pull Ups', 'body']])
    assert.equal((all.find(e => e.name === name) ?? all.find(e => e.name.replace("'", '') === name)).kind, kind, name);
});

test('filters respect what is really needed', () => {
  const pull = by('Pullups'), run = by('Running, Outdoor'), db = by('Dumbbell Bench Press');
  assert.equal(matches(pull, 'home', []), false);
  assert.equal(matches(pull, 'mine', ['pull-up bar']), true);
  assert.equal(matches(pull, 'mine', []), false);
  assert.equal(matches(run, 'home', []), true);
  assert.equal(matches(db, 'mine', ['dumbbell']), true);
  assert.equal(matches(db, 'gym', []), true);
  assert.equal(matches(by('Jogging, Treadmill'), 'home', []), false);
  assert.equal(matches(by('Hanging Leg Raise'), 'home', []), false);
  assert.equal(matches(by('Bench Dips'), 'home', []), false);
});

test('search needs every word and puts name starts first', () => {
  assert.equal(search(all, 'plank')[0].name, 'Plank');
  assert.ok(search(all, 'press dumbbell').some(e => e.name === 'Dumbbell Bench Press'));
  assert.equal(search(all, 'zzz').length, 0);
});

test('every cardio exercise has an effort value', () => {
  for (const e of all.filter(e => e.kind === 'cardio')) assert.ok(cardioMet(e.id) > 0, e.id);
});

test('common workouts only use exercises that suit them', () => {
  const common = JSON.parse(readFileSync(new URL('../data/common-workouts.json', import.meta.url)));
  assert.equal(common.length, 7);
  for (const w of common) for (const [id, , target] of w.items) {
    const e = all.find(e => e.id === id) ?? assert.fail(id);
    if (w.equip) assert.ok(matches(e, 'mine', w.equip), `${w.name}: ${id} needs ${e.equip}`);
    assert.equal(typeof target === 'number', e.kind === 'time', id);
  }
});

test('every exercise has a body part, and well-known ones exist', async () => {
  const { PARTS, partOf, KNOWN, sortBy } = await import('../lib/catalog.js');
  const all = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url)));
  assert.deepEqual(all.filter(e => !PARTS[partOf(e)]).map(e => e.id), []);
  assert.deepEqual(KNOWN.filter(id => !all.some(e => e.id === id)), []);
  for (const part of Object.keys(PARTS)) assert.ok(KNOWN.filter(id => partOf(all.find(e => e.id === id)) === part).length >= 3, part);
  assert.equal(sortBy(all, 'known')[0].id, KNOWN[0]);
  assert.equal(sortBy(all, 'az')[0].name, '3/4 Sit-Up');
  assert.equal(sortBy(all, 'recent', new Map([['Plank', 5], ['Pushups', 9]]))[1].id, 'Plank');
});
