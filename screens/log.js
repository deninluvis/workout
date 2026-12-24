import { parseNum, toKg, fromKg, sessionKcal } from '../lib/calc.js';
import { cardioMet, partOf } from '../lib/catalog.js';
import { nextSet, lastNote, lastSets, newBests, afterFinish, bodyFacts } from '../lib/plan.js';
import { newId } from '../lib/store.js';
import { h, icon, button, field, number, seg, line, best, ask, dialog, toast, back, photo, foot, steady } from '../ui.js';
import * as show from '../format.js';
import { pickExercise, exerciseInfo } from './picker.js';

const EMPTY = { kg: null, reps: null, secs: null, mins: null, km: null, done: false };
const FIELDS = { weight: ['kg', 'reps'], body: ['reps', 'kg'], time: ['secs'], cardio: ['mins', 'km'] };
const NEEDED = { weight: 'reps', body: 'reps', time: 'secs', cardio: 'mins' };
const unitOf = (key, kind, u) => ({ kg: u, reps: 'reps', secs: 's', mins: 'min', km: show.distUnit(u) })[key];
const toShown = (key, v, u) => (v === null ? '' : key === 'kg' ? fromKg(v, u) : key === 'km' ? show.fromKm(v, u) : v);
const toStored = (key, n, u) => (n === null ? null : key === 'kg' ? toKg(n, u) : key === 'km' ? show.toKm(n, u) : n);
const metOf = ctx => id => (ctx.kindOf(id) === 'cardio' ? cardioMet(id) : null);
// The box being typed in. Anything that redraws or moves on calls flush() first, because
// tapping a button on a phone does not always end the typing.
let typing = null;
export function flush() { const save = typing; typing = null; return !save || save(); }

export function noteBox(ctx, find, label) {
  const save = () => { ctx.save(s => { find(s).note = box.value.trim(); }); return true; };
  const box = h('textarea', { id: 'note', maxlength: 1000, oninput: () => { typing = save; }, onchange: () => { if (typing === save) flush(); } });
  box.value = find(ctx.state).note;
  return h('div', { class: 'gap' }, field(label, box));
}

export const burned = (ctx, session) => { const k = sessionKcal(session, bodyFacts(ctx.state, session.start), metOf(ctx)); return k === null ? null : Math.round(k); };

// New sets start from last time's numbers, else from the workout's target
function newItem(ctx, ex, target) {
  const last = lastSets(ctx.state, ex), kind = ctx.kindOf(ex), reps = parseInt(target?.reps) || null;
  const fallback = { ...EMPTY, reps, secs: kind === 'time' ? target?.secs ?? null : null, mins: kind === 'cardio' && target?.secs ? Math.round(target.secs / 60) : null };
  const count = target?.sets ?? last?.length ?? (kind === 'cardio' ? 1 : 3);
  return { ex, rest: target?.rest ?? null, target: target?.reps || target?.secs ? show.target(target, kind) : null, sets: [...Array(count)].map((_, i) => ({ ...fallback, ...(last && { ...(last[i] ?? last.at(-1)) }), done: false })) };
}

export async function startWorkout(ctx, workout) {
  if (ctx.state.active && !(await ask(`You have a workout in progress: ${ctx.state.active.name}. Starting another discards it.`, 'Discard and start', 'Keep it'))) return;
  const own = workout && ctx.state.workouts.some(w => w.id === workout.id);
  const active = { id: newId(), name: workout?.name ?? 'Workout', workoutId: own ? workout.id : null, start: Date.now(), mins: 0, effort: 'moderate', kcal: null, items: (workout?.items ?? []).map(i => newItem(ctx, i.ex, i)) };
  setRest(ctx, null); at = null;
  if (ctx.save(s => { s.active = active; })) ctx.go('log');
}

function hasNeeded(values, kind, inputs) {
  const key = NEEDED[kind];
  if (values[key]) return true;
  inputs[FIELDS[kind].indexOf(key)].focus();
  toast(`Enter the ${{ reps: 'reps', secs: 'seconds', mins: 'minutes' }[key]} first.`);
  return false;
}

// The boxes of one set, with reading and saving. find(state) returns the session, in progress or past.
function setFields(ctx, find, index, i, onsaved = () => {}) {
  const u = ctx.state.profile.units, item = find(ctx.state).items[index], e = ctx.catalog.get(item.ex), fields = FIELDS[e.kind], set = item.sets[i], label = `${e.name} set ${i + 1}`;
  const inputs = fields.map(key => number({ id: `set-${index}-${i}-${key}`, 'aria-label': `${label} ${key === 'kg' ? u : key === 'secs' ? 'seconds' : unitOf(key, e.kind, u)}`, value: toShown(key, set[key], u), onfocus: ev => ev.target.select(), oninput: () => { typing = commit; }, onchange: () => { if (typing === commit) flush(); } }));
  // Reads every box, so a tick works even if the keyboard is still open
  function read() {
    const out = {};
    for (const [n, key] of fields.entries()) {
      const raw = inputs[n].value.trim(), v = raw === '' ? null : parseNum(raw), whole = key === 'reps' && v !== null && !Number.isInteger(v);
      if ((raw && v === null) || whole) { inputs[n].setAttribute('aria-invalid', 'true'); toast(whole ? 'Reps must be a whole number.' : `"${raw}" is not a number.`); return null; }
      inputs[n].removeAttribute('aria-invalid');
      const now = find(ctx.state).items[index].sets[i][key];
      out[key] = String(toShown(key, now, u)) === raw ? now : toStored(key, v, u); // untouched values keep full precision
    }
    return out;
  }
  const commit = extra => { const v = read(); if (!v) return false; ctx.save(s => { const x = find(s); Object.assign(x.items[index].sets[i], v, extra); if (x !== s.active) x.kcal = burned(ctx, x); }); onsaved(); return true; };
  return { fields, inputs, read, commit, label };
}

// One exercise with its sets
export function exerciseCard(ctx, find, index, { live, onsaved = () => {}, onremove = () => ctx.refresh() }) {
  const u = ctx.state.profile.units, session = find(ctx.state), item = session.items[index], e = ctx.catalog.get(item.ex), fields = FIELDS[e.kind];
  const change = fn => ctx.save(s => { const x = find(s); fn(x.items[index], x); if (!live) x.kcal = burned(ctx, x); });
  const press = fn => () => { if (flush()) { fn(); ctx.refresh(); } };
  const last = live && lastSets(ctx.state, item.ex);

  const row = (set, i) => {
    const { inputs, read, commit, label } = setFields(ctx, find, index, i, onsaved);
    const tick = h('button', { type: 'button', class: 'tick', id: `tick-${index}-${i}`, 'aria-label': label + ' done', 'aria-pressed': String(set.done), onclick: () => {
      if (!flush()) return;
      const done = tick.getAttribute('aria-pressed') !== 'true', v = read();
      if (!v) return;
      if (done && !hasNeeded(v, e.kind, inputs)) return;
      commit({ done });
      ctx.refresh();
    } }, icon('tick'));
    return h('div', { class: 'set' + (set.done ? ' done' : ''), style: fields.length === 1 && 'grid-template-columns:22px 1fr 48px' }, h('span', { class: 'n', style: 'font-size:calc(20 * var(--px))' }, String(i + 1)),
      inputs.map((input, n) => h('div', { class: 'box' }, input, h('span', null, unitOf(fields[n], e.kind, u)))), tick);
  };
  return h('div', { class: 'card gap' },
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'grow', style: 'text-align:left;padding:0;font-weight:600;font-size:calc(18 * var(--px));min-height:44px', onclick: () => exerciseInfo(ctx, item.ex) }, e.name),
      h('button', { type: 'button', class: 'icon', 'aria-label': 'Remove ' + e.name, onclick: async () => {
        if (!flush()) return;
        if (item.sets.some(s => s.done) && !(await ask(`Remove ${e.name} and its sets?`, 'Remove'))) return;
        change((_, x) => { x.items.splice(index, 1); }); onremove();
      } }, icon('close', 18))),
    live && item.target && h('div', { class: 'm' }, 'Target: ' + item.target),
    last && h('div', { class: 'm' }, 'Last time: ' + show.sets(last, u)),
    h('div', { class: 'set m', 'aria-hidden': 'true', style: `text-align:center;margin-bottom:-4px${fields.length === 1 ? ';grid-template-columns:22px 1fr 48px' : ''}` }, h('span'), fields.map(key => h('span', null, { kg: e.kind === 'body' ? 'Added weight' : 'Weight', reps: 'Reps', secs: 'Seconds', mins: 'Minutes', km: 'Distance' }[key])), h('span', null, 'Done')),
    item.sets.map(row),
    h('div', { class: 'row', style: 'margin-top:8px' },
      button('Add set', press(() => change(it => { it.sets.push({ ...(it.sets.at(-1) ?? EMPTY), done: false }); })), 'link', { id: `add-${index}` }),
      item.sets.length > 1 && button('Remove last set', press(() => change(it => { it.sets.pop(); })), 'link', { id: `less-${index}`, style: 'color:var(--mut)' })));
}

export async function addExercise(ctx, find) {
  if (!flush()) return;
  const id = await pickExercise(ctx);
  if (id && ctx.save(s => { find(s).items.push(newItem(ctx, id)); })) ctx.refresh();
}

// The rest timer keeps its end time, so it is right after the phone sleeps
let restEnd = Number(sessionStorage.getItem('rest')) || null, alarm;
function setRest(ctx, seconds) {
  restEnd = seconds ? Date.now() + seconds * 1000 : null;
  restEnd ? sessionStorage.setItem('rest', restEnd) : sessionStorage.removeItem('rest');
  clearTimeout(alarm);
  if (restEnd) alarm = setTimeout(() => {
    if (Date.now() - restEnd > 5000) return; // the phone was asleep, too late to be useful
    navigator.vibrate?.([200, 100, 200]);
    if (ctx.state.profile.beep) beep();
  }, seconds * 1000);
}

// Phones only allow sound that a tap has started, so ticking a set gets it ready
let sound = null;
function allowSound() {
  if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // play over the person's music, do not stop it
  sound ??= window.AudioContext && new AudioContext();
  sound?.resume().catch(() => {});
}
function beep(times = 3) {
  if (sound?.state !== 'running') return;
  for (const at of [0, .25, .5].slice(0, times)) {
    const tone = sound.createOscillator(), volume = sound.createGain(), t = sound.currentTime + at;
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(.4, t); volume.gain.exponentialRampToValueAtTime(.001, t + .18);
    tone.connect(volume).connect(sound.destination);
    tone.start(t); tone.stop(t + .2);
  }
}

const active = s => s.active;

// The exercise being done, by position. Null after a restart, when nextSet() works it out.
let at = null;
const home = ctx => { queueMicrotask(() => ctx.go('home')); return []; };
const top = () => h('div', { class: 'row' }, h('a', { class: 'link', href: '#/home' }, 'Home'), h('a', { class: 'link', href: '#/exercises' }, 'All exercises'));
const doneIn = item => item.sets.filter(s => s.done).length;
const bar = (a, now) => [h('div', { class: 'm', style: 'margin-top:4px' }, `Exercise ${now + 1} of ${a.items.length}`), h('div', { class: 'bar', 'aria-hidden': 'true' }, a.items.map((i, n) => h('i', { class: n === now && 'now', style: `--done:${doneIn(i) / i.sets.length * 100}%` })))];

export function notes(ctx, session) {
  const own = ctx.state.workouts.find(w => w.id === session.workoutId)?.note, before = lastNote(ctx.state, session);
  return [
    own && h('p', { class: 'gap', style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, own),
    before && h('div', { class: 'card gap' }, h('div', { class: 'm' }, `Your note, ${show.day(before.start)}`), h('p', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, before.note)),
  ];
}

// One step at a time: the set to do now, or the rest after it
export function render(ctx) {
  const a = ctx.state.active;
  if (!a) return home(ctx);
  const next = nextSet(a, at);
  if (!next) return exercises(ctx);
  if (hold) return holding(ctx, a);
  if (restEnd && Date.now() - restEnd < 60000) return resting(ctx, a, next);
  at = next.item;
  return doSet(ctx, a, next);
}

const STEP = { kg: u => (u === 'lb' ? 5 : 2.5), reps: () => 1, secs: () => 5, mins: () => 1, km: () => 0.5 };
const ASK = { kg: 'Weight', reps: 'Times done', secs: 'Seconds', mins: 'Minutes', km: 'Distance (optional)' };

// Saves a finished set, then rests, moves on or finishes. was is the weight the set started with.
function complete(ctx, index, i, v, was) {
  const item = ctx.state.active.items[index];
  // The next sets start with this weight, unless they were planned with another
  ctx.save(s => { const { sets } = s.active.items[index]; Object.assign(sets[i], v, { done: true }); for (const t of sets) if (!t.done && t.kg === was) t.kg = v.kg; });
  const left = nextSet(ctx.state.active, at);
  setRest(ctx, left ? item.rest ?? ctx.state.profile.rest : null);
  left ? ctx.next() : ctx.go('finish');
}

// The countdown of a timed set, or null. Leaving the screen stops it.
let hold = null;
const READY = 5; // seconds to get into position
function holding(ctx, a) {
  const { index, set, secs, go } = hold, item = a.items[index], e = ctx.catalog.get(item.ex);
  const title = h('h1', { class: 'm', style: 'font:600 calc(24 * var(--px))/1.1 var(--head);margin:0' }), left = h('div', { class: 'clock', role: 'timer' });
  const did = () => Math.floor((Date.now() - go) / 1000);
  const stop = foot('Stop and save', () => { if (did() < 1) { hold = null; return ctx.next(); } complete(ctx, index, set, { ...item.sets[set], secs: Math.min(did(), secs) }); });
  let going = false;
  const tick = () => {
    const now = Date.now(), end = go + secs * 1000, on = now >= go;
    if (now >= end) {
      clearInterval(every);
      if (now - end < 5000) { navigator.vibrate?.([200, 100, 200]); if (ctx.state.profile.beep) beep(); }
      return complete(ctx, index, set, { ...item.sets[set], secs });
    }
    if (on && !going && ctx.state.profile.beep) beep(1);
    going = on;
    title.textContent = on ? 'Go' : 'Get ready'; stop.firstChild.textContent = on ? 'Stop and save' : 'Cancel timer';
    left.textContent = show.clock(Math.ceil(((on ? end : go) - now) / 1000));
  };
  const every = setInterval(tick, 100);
  tick();
  ctx.onleave(() => { clearInterval(every); hold = null; });
  return [
    top(), bar(a, index), h('div', { class: 'resting' }, title, left),
    h('div', { class: 'list' }, h('div', { class: 'row' }, photo(e), h('div', { class: 'grow' }, e.name, h('div', { class: 'm' }, `Set ${set + 1} of ${item.sets.length}, ${secs} s`)))),
    stop,
  ];
}

// Another exercise for the sets still to do. Sets already done stay, and so does the saved workout.
async function swap(ctx, index) {
  if (!flush()) return;
  const old = ctx.state.active.items[index], id = await pickExercise(ctx, { title: 'Swap exercise', part: partOf(ctx.catalog.get(old.ex)) ?? '', except: old.ex });
  if (!id) return;
  const kind = ctx.kindOf(id), done = old.sets.filter(s => s.done), next = old.sets.find(s => !s.done);
  const fresh = newItem(ctx, id, { sets: old.sets.length - done.length, reps: NEEDED[kind] === 'reps' ? String(next.reps ?? 10) : null, secs: kind === 'time' ? next.secs ?? 30 : null, rest: old.rest });
  at = index + (done.length ? 1 : 0);
  if (ctx.save(s => { s.active.items.splice(index, 1, ...(done.length ? [{ ...old, sets: done }] : []), fresh); })) { ctx.next(); toast('Swapped for this workout only.'); }
}

function doSet(ctx, a, { item: index, set: i }) {
  const u = ctx.state.profile.units, item = a.items[index], e = ctx.catalog.get(item.ex), { fields, inputs, read, commit } = setFields(ctx, active, index, i), last = lastSets(ctx.state, item.ex);
  ctx.onleave(flush);
  const label = key => (key !== 'kg' ? ASK[key] : e.kind === 'body' ? 'Added weight (optional)' : e.equip === 'dumbbell' ? 'Weight, each dumbbell' : ASK.kg);
  const step = (key, n) => {
    const by = dir => () => {
      if (!flush() || (dir < 0 && !inputs[n].value)) return;
      const now = parseNum(inputs[n].value);
      if (inputs[n].value && now === null) return commit(); // says what is wrong
      inputs[n].value = Math.max(0, Math.round((now + dir * STEP[key](u)) * 100) / 100);
      commit();
    };
    const said = ASK[key].toLowerCase();
    inputs[n].placeholder = '0';
    return h('div', { class: 'step' }, h('span', { class: 'm' }, label(key)), h('div', null, button('−', by(-1), '', { 'aria-label': 'Less ' + said }), h('div', { class: 'box' }, inputs[n], h('span', null, unitOf(key, 'weight', u))), button('+', by(1), '', { 'aria-label': 'More ' + said })));
  };
  const was = item.sets[i].kg;
  const done = () => {
    if (!flush()) return;
    const v = read();
    if (!v || !hasNeeded(v, e.kind, inputs)) return;
    if (ctx.state.profile.beep) allowSound();
    complete(ctx, index, i, v, was);
  };
  const time = () => {
    if (!flush()) return;
    const v = read();
    if (!v || !hasNeeded(v, e.kind, inputs)) return;
    if (ctx.state.profile.beep) allowSound();
    hold = { index, set: i, secs: v.secs, go: Date.now() + READY * 1000 };
    ctx.next();
  };
  return [
    top(), bar(a, index), h('h1', { style: 'font-size:calc(32 * var(--px));margin-bottom:12px' }, e.name),
    e.img.length > 0 && h('div', { class: 'photos', style: 'margin-bottom:2px' }, photo(e, 0, 'Start position'), photo(e, 1, 'Finish position')),
    h('div', { class: 'row' }, e.steps.length > 0 && button('How to do it', () => exerciseInfo(ctx, item.ex), 'link'), button('Swap exercise', () => swap(ctx, index), 'link')),
    h('div', { class: 'card', style: 'margin-top:6px' },
      h('div', { class: 'row' }, h('div', { class: 'n', style: 'font-size:calc(28 * var(--px))' }, `Set ${i + 1} of ${item.sets.length}`), button('Change sets', () => { if (flush()) ctx.go('sets/' + index); }, 'link')),
      h('p', null, show.doThis(item.target), last && ` Last time: ${show.set(last[i] ?? last.at(-1), u)}.`),
      fields.map((key, n) => {
        // Most people add no weight to these, so it stays out of the way until asked for
        if (e.kind !== 'body' || key !== 'kg' || inputs[n].value) return step(key, n);
        const add = button('Add weight', () => { add.replaceWith(step(key, n)); inputs[n].focus(); }, 'link', { style: 'margin-top:8px' });
        return add;
      })),
    e.kind === 'time' && steady('Set done', done, 'btn soft gap'),
    notes(ctx, a), cancel(ctx),
    e.kind === 'time' ? foot('Start timer', time) : foot('Set done', done),
  ];
}

function resting(ctx, a, next) {
  const u = ctx.state.profile.units, item = a.items[next.item], e = ctx.catalog.get(item.ex), said = show.set(item.sets[next.set], u), before = at !== null && a.items[at]?.sets.findLast(s => s.done);
  const title = h('h1', { class: 'm', style: 'font:600 calc(24 * var(--px))/1.1 var(--head);margin:0' }), left = h('div', { class: 'clock', role: 'timer' });
  const tick = () => { const s = Math.max(0, Math.ceil((restEnd - Date.now()) / 1000)); title.textContent = s ? 'Rest' : 'Rest is over'; left.textContent = show.clock(s); };
  tick();
  const every = setInterval(tick, 250);
  ctx.onleave(() => clearInterval(every));
  return [
    top(), bar(a, at ?? next.item),
    h('div', { class: 'resting' }, title, left, button('+15 s', () => { setRest(ctx, Math.max(0, (restEnd - Date.now()) / 1000) + 15); tick(); }, 'btn soft small', { style: 'margin:auto' })),
    h('h2', null, 'Next'), h('div', { class: 'list' }, h('div', { class: 'row' }, photo(e), h('div', { class: 'grow' }, `${e.name}, set ${next.set + 1} of ${item.sets.length}`, said && h('div', { class: 'm' }, said)))),
    before && h('div', { class: 'row', style: 'justify-content:flex-start;margin-top:8px' }, h('span', { class: 'm' }, `Last set: ${show.set(before, u)}`), button('Change', () => ctx.go('sets/' + at), 'link')),
    cancel(ctx),
    foot('Start next set', () => { setRest(ctx, null); ctx.next(); }),
  ];
}

// Asks twice, because the sets cannot be brought back
const cancel = ctx => button('Cancel workout', async () => {
  flush();
  const n = ctx.state.active.items.reduce((t, i) => t + doneIn(i), 0);
  const answer = await dialog('Cancel this workout?', close => [
    h('p', { style: 'font-size:calc(18 * var(--px));margin-bottom:18px' }, 'Cancel this workout?'),
    n > 0 && button('Save what I did', () => close('save')), button('Yes, cancel it', () => close('cancel'), n ? 'btn soft gap' : 'btn'), button('Keep going', () => close(), 'btn soft gap'),
  ]);
  if (answer === 'save') return ctx.go('finish');
  if (answer !== 'cancel') return;
  if (!(await ask(`Are you sure? ${n ? `${show.plural(n, 'set')} will be deleted and cannot be brought back.` : 'No sets are done yet.'}`, 'Yes, delete it', 'Keep going'))) return;
  setRest(ctx, null);
  if (ctx.save(s => { s.active = null; })) { ctx.go('home'); toast('Workout cancelled.'); }
}, 'btn danger gap');

// Every exercise, to jump around, add one, or stop early
export function exercises(ctx) {
  const a = ctx.state.active;
  if (!a) return home(ctx);
  const all = a.items.flatMap(i => i.sets), left = nextSet(a, at);
  ctx.onleave(flush);
  const jump = i => { if (!flush()) return; if (doneIn(a.items[i]) === a.items[i].sets.length) return ctx.go('sets/' + i); at = i; ctx.go('log'); };
  return [
    left ? back('#/log', 'Back') : back('#/home', 'Home'), h('h1', { style: 'margin-bottom:6px' }, 'All exercises'),
    h('p', { class: 'm', style: 'font-size:calc(16 * var(--px));margin-bottom:16px' }, a.items.length ? `${a.name}: ${all.filter(s => s.done).length} of ${show.plural(all.length, 'set')} done. Tap an exercise to jump to it.` : 'Add your first exercise to begin.'),
    a.items.length > 0 && h('div', { class: 'list' }, a.items.map((item, i) => {
      const e = ctx.catalog.get(item.ex), n = doneIn(item);
      return h('button', { type: 'button', onclick: () => jump(i) }, photo(e), h('div', { class: 'grow' }, e.name, h('div', { class: 'm' }, n ? `${n} of ${show.plural(item.sets.length, 'set')} done` : 'Not started')),
        n === item.sets.length ? h('span', { style: 'color:var(--blue)' }, icon('tick', 24)) : icon('next', 18));
    })),
    button('Add exercise', () => addExercise(ctx, active), 'btn gap' + (a.items.length ? ' soft' : '')),
    noteBox(ctx, active, 'Note for next time'),
    cancel(ctx),
    a.items.length > 0 && foot('Finish workout', () => {
      if (!flush()) return;
      if (!ctx.state.active.items.some(doneIn)) return toast('Do at least one set first.');
      ctx.go('finish');
    }, left ? 'btn big soft' : 'btn big'),
  ];
}

// Change, add or remove the sets of one exercise
export function sets(ctx, index) {
  if (!ctx.state.active?.items[index]) return home(ctx);
  ctx.onleave(flush);
  return [
    h('h1', null, 'Change sets'),
    exerciseCard(ctx, active, Number(index), { live: true, onremove: () => { at = null; ctx.go('exercises'); } }),
    foot('Done', () => { if (flush()) history.back(); }),
  ];
}

export function finish(ctx) {
  const a = ctx.state.active;
  if (!a) return home(ctx);
  const u = ctx.state.profile.units;
  const session = { ...a, items: a.items.map(i => ({ ...i, sets: i.sets.filter(s => s.done) })).filter(i => i.sets.length), mins: Math.min(1440, Math.max(1, Math.round((Date.now() - a.start) / 60000))) };
  const found = newBests(ctx.state, session, ctx.kindOf), burn = h('div', { class: 'n' });
  const minutes = number({ value: session.mins, inputmode: 'numeric', maxlength: 4, oninput: () => update() });
  function update() { session.mins = parseNum(minutes.value) ?? 0; session.kcal = burned(ctx, session); burn.textContent = session.kcal === null ? 'Not set' : show.kcal(session.kcal); }
  update();
  ctx.onleave(flush);
  const count = session.items.reduce((n, i) => n + i.sets.length, 0);
  return [
    h('a', { class: 'link', href: '#/exercises' }, 'Back'), h('h1', { style: 'margin-bottom:6px' }, 'Save your workout'), h('p', { class: 'm', style: 'font-size:calc(16 * var(--px));margin-bottom:16px' }, 'Not saved yet. Check it, then tap Save workout.'),
    h('div', { class: 'card' }, h('div', { class: 'm' }, a.name), h('div', { class: 'row', style: 'align-items:end;margin:8px 0 14px' }, field('Minutes', minutes)),
      h('div', { class: 'row' }, h('div', null, h('div', { class: 'n' }, String(count)), h('div', { class: 'm' }, count === 1 ? 'set' : 'sets')), h('div', null, h('div', { class: 'n' }, String(session.items.length)), h('div', { class: 'm' }, session.items.length === 1 ? 'exercise' : 'exercises')),
        h('div', { class: 'right' }, burn, h('div', { class: 'm' }, 'estimated burn')))),
    session.kcal === null && h('p', { class: 'm gap' }, 'Log your weight on the Home page to get a calorie estimate.'),
    h('h2', null, 'How hard was it?'), seg('Effort', [['light', 'Light'], ['moderate', 'Moderate'], ['hard', 'Hard']], session.effort, v => { session.effort = v; update(); }),
    h('p', { class: 'm', style: 'margin-top:10px' }, 'Used for the calorie estimate, with your body weight.'),
    found.length > 0 && [h('h2', null, 'Improvements'), h('div', { class: 'list' }, found.map(b => line(ctx.catalog.get(b.ex).name, show.best(b, u), best())))],
    noteBox(ctx, active, 'Note for next time'),
    foot('Save workout', async () => {
      if (!flush()) return;
      if (!(session.mins >= 1 && session.mins <= 1440)) return toast('Check the minutes: 1 to 1440.');
      if (session.mins > 240 && !(await ask(`Was this workout really ${session.mins} minutes long?`, 'Yes, save it'))) return;
      setRest(ctx, null);
      if (ctx.save(s => { if (s.active?.id !== session.id) return; s.sessions.push({ ...session, note: s.active.note }); s.active = null; afterFinish(s, session); })) { ctx.go('home'); toast('Workout saved.'); }
    }),
  ];
}
