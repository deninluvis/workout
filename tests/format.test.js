import test from 'node:test';
import assert from 'node:assert/strict';
import { doThis, target } from '../format.js';

test('targets read as plain instructions', () => {
  const say = (item, kind) => doThis(target({ sets: 3, reps: null, secs: null, ...item }, kind));
  assert.equal(say({ reps: '8-12' }), 'Do this 8 to 12 times.');
  assert.equal(say({ reps: '1' }), 'Do this 1 time.');
  assert.equal(say({ reps: 'max' }), 'Goal: max reps.');
  assert.equal(say({ secs: 45 }, 'time'), 'Do this for 45 seconds.');
  assert.equal(say({ secs: 1200 }, 'cardio'), 'Do this for 20 min.');
  assert.equal(doThis(null), 'Enter what you did.');
});
