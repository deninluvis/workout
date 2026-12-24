import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, blank, checkState, latestBody } from '../lib/store.js';

export const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)) }; };

test('changes survive a restart', () => {
  const s = memory();
  assert.equal(createStore(s).update(d => { d.profile.name = 'Alex'; }), true);
  assert.equal(createStore(s).state.profile.name, 'Alex');
});

test('a failed save reports and keeps the change in memory', () => {
  const s = memory(), store = createStore(s); let told = 0;
  store.onError(() => told++);
  s.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(store.update(d => { d.profile.name = 'Alex'; }), false);
  assert.equal(told, 1);
  assert.equal(store.state.profile.name, 'Alex');
});

test('a change that throws leaves the state alone', () => {
  const store = createStore(memory());
  assert.throws(() => store.update(d => { d.profile.name = 'X'; throw new Error('no'); }));
  assert.equal(store.state.profile.name, '');
});

test('unreadable data is set aside, never erased', () => {
  const s = memory(); s.setItem('workout', '{oops');
  const store = createStore(s);
  assert.equal(s.getItem('workout-broken'), '{oops');
  assert.equal(store.state.profile.done, false);
});

test('an older tab does not overwrite newer data', () => {
  const s = memory(), a = createStore(s), b = createStore(s);
  b.update(d => { d.profile.name = 'New'; });
  a.update(d => { d.profile.goal = 5; });
  const now = createStore(s).state;
  assert.equal(now.profile.name, 'New'); assert.equal(now.profile.goal, 5);
});

test('checkState accepts its own data and rejects bad data', () => {
  assert.deepEqual(checkState(JSON.parse(JSON.stringify(blank()))), blank());
  const bad = f => { const d = blank(); f(d); return () => checkState(d); };
  assert.throws(bad(d => { d.v = 9; }), /version/i);
  assert.throws(bad(d => { d.sessions = {}; }));
  assert.throws(bad(d => { d.body = [{ date: '2026-12-24', kg: -4, cm: 178 }]; }));
  assert.throws(bad(d => { d.body = [{ date: '2026-12-24', kg: '75', cm: 178 }]; }));
  assert.throws(() => checkState(null));
});

test('latestBody carries a missing value forward', () => {
  const d = blank();
  d.body = [{ date: '2026-12-01', kg: 78, cm: 178 }, { date: '2026-12-24', kg: 75, cm: null }];
  assert.deepEqual(latestBody(d), { kg: 75, cm: 178 });
});

test('a change that could not be read back is refused', () => {
  const store = createStore(memory());
  assert.throws(() => store.update(d => { d.profile.name = 'x'.repeat(500); }), /name/);
  assert.equal(store.state.profile.name, '');
});
