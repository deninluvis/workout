import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../lib/calc.js';

test('parseNum accepts a decimal comma and rejects junk', () => {
  assert.equal(c.parseNum('22,5'), 22.5);
  assert.equal(c.parseNum(' 60 '), 60);
  assert.equal(c.parseNum('0'), 0);
  for (const bad of ['', '-3', 'abc', '1,2,3', 'Infinity', '1e9']) assert.equal(c.parseNum(bad), null, bad);
});

test('unit conversion', () => {
  assert.equal(c.fromKg(60, 'lb'), 132.3);
  assert.equal(c.fromKg(c.toKg(135, 'lb'), 'lb'), 135);
  assert.equal(c.toKg(60, 'kg'), 60);
});

test('one-rep max', () => {
  assert.equal(c.oneRepMax(25, 9), 32.5);
  assert.equal(c.oneRepMax(100, 1), 100);
  assert.equal(c.oneRepMax(50, 13), null);
  assert.equal(c.oneRepMax(50, 0), null);
});

test('body figures', () => {
  assert.equal(c.bmi(75, 178).toFixed(1), '23.7');
  assert.equal(c.bmi(75, null), null);
  assert.deepEqual(c.healthyRange(178).map(Math.round), [59, 79]);
  assert.equal(c.restingKcal({ kg: 75, cm: 178, age: 32, sex: 'm' }), 1707.5);
  assert.equal(c.restingKcal({ kg: 75, cm: 178, age: 32, sex: 'f' }), 1541.5);
  assert.equal(c.restingKcal({ kg: 75, cm: 178, age: 32, sex: null }), null);
});

const rowAndLift = { mins: 60, effort: 'moderate', items: [
  { ex: 'row', sets: [{ mins: 20, done: true }, { mins: 30, done: false }] },
  { ex: 'bench', sets: [{ kg: 60, reps: 8, done: true }] }] };

test('session calories', () => {
  const met = id => (id === 'row' ? 7 : null);
  assert.equal(c.sessionKcal(rowAndLift, { kg: 75 }, met), 425);
  assert.equal(c.sessionKcal(rowAndLift, {}, met), null);
  const own = c.sessionKcal(rowAndLift, { kg: 75, cm: 178, age: 32, sex: 'm' }, met);
  assert.equal(Math.round(own), Math.round((1707.5 / 24) * (340 / 60)));
  // cardio longer than the workout never makes the rest negative
  assert.equal(c.sessionKcal({ ...rowAndLift, mins: 10 }, { kg: 60 }, met), 140);
});

test('bests by kind ignore sets not done', () => {
  const s = [{ kg: 20, reps: 12, done: true }, { kg: 25, reps: 9, done: true }, { kg: 99, reps: 1, done: false }];
  assert.deepEqual(c.bests('weight', s), { kg: 25, reps: 9, max: 32.5 });
  assert.deepEqual(c.bests('body', [{ reps: 8, kg: 10, done: true }, { reps: 15, done: true }]), { reps: 15, kg: 10 });
  assert.deepEqual(c.bests('time', [{ secs: 60, done: true }, { secs: 75, done: true }]), { secs: 75 });
  assert.deepEqual(c.bests('cardio', [{ mins: 31, km: 5.2, done: true }]), { mins: 31, km: 5.2 });
  assert.equal(c.bests('weight', []), null);
});

test('heights in feet and cm', () => {
  assert.equal(c.parseHeight('178', 'kg'), 178);
  assert.equal(c.parseHeight('5\'10"', 'lb'), 177.8);
  assert.equal(c.parseHeight('5 10', 'lb'), 177.8);
  assert.equal(c.parseHeight('70', 'lb'), 177.8);
  assert.equal(c.parseHeight('5’10”', 'lb'), 177.8, 'curly quotes from the iPhone keyboard');
  assert.equal(c.parseHeight('tall', 'lb'), null);
  assert.equal(c.showHeight(177.8, 'lb'), '5\'10"');
  assert.equal(c.showHeight(178, 'kg'), '178 cm');
});
