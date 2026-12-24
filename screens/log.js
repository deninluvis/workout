import { parseNum, toKg, fromKg, sessionKcal } from '../lib/calc.js';
import { cardioMet } from '../lib/catalog.js';
import { lastNote, lastSets, newBests, afterFinish, bodyFacts } from '../lib/plan.js';
import { newId } from '../lib/store.js';
import { h, icon, button, field, number, seg, line, best, ask, toast } from '../ui.js';
import * as show from '../format.js';
import { pickExercise, exerciseInfo } from './picker.js';

const EMPTY = { kg: null, reps: null, secs: null, mins: null, km: null, done: false };
const FIELDS = { weight: ['kg', 'reps'], body: ['reps', 'kg'], time: ['secs'], cardio: ['mins', 'km'] };
const NEEDED = { weight: 'reps', body: 'reps', time: 'secs', cardio: 'mins' };
const unitOf = (key, kind, u) => ({ kg: kind === 'body' ? '+' + u : u, reps: 'reps', secs: 's', mins: 'min', km: show.distUnit(u) })[key];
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
  const count = target?.sets ?? last?.length ?? 1;
  return { ex, rest: target?.rest ?? null, target: target?.reps || target?.secs ? show.target(target, kind) : null, sets: [...Array(count)].map((_, i) => ({ ...fallback, ...(last && { ...(last[i] ?? last.at(-1)) }), done: false })) };
}

export async function startWorkout(ctx, workout) {
  if (ctx.state.active && !(await ask(`You have a workout in progress: ${ctx.state.active.name}. Starting another discards it.`, 'Discard and start', 'Keep it'))) return;
  const own = workout && ctx.state.workouts.some(w => w.id === workout.id);
  const active = { id: newId(), name: workout?.name ?? 'Workout', workoutId: own ? workout.id : null, start: Date.now(), mins: 0, effort: 'moderate', kcal: null, items: (workout?.items ?? []).map(i => newItem(ctx, i.ex, i)) };
  setRest(null);
  if (ctx.save(s => { s.active = active; })) ctx.go('log');
}

// One exercise with its sets. find(state) returns the session, in progress or past.
export function exerciseCard(ctx, find, index, { live, onsaved = () => {} }) {
  const u = ctx.state.profile.units, session = find(ctx.state), item = session.items[index], e = ctx.catalog.get(item.ex), fields = FIELDS[e.kind];
  const change = fn => ctx.save(s => { const x = find(s); fn(x.items[index], x); if (!live) x.kcal = burned(ctx, x); });
  const press = fn => () => { if (flush()) { fn(); ctx.refresh(); } };
  const last = live && lastSets(ctx.state, item.ex);

  const row = (set, i) => {
    const label = `${e.name} set ${i + 1}`;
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
    const commit = extra => { const v = read(); if (!v) return false; change(it => Object.assign(it.sets[i], v, extra)); onsaved(); return true; };
    const tick = h('button', { type: 'button', class: 'tick', id: `tick-${index}-${i}`, 'aria-label': label + ' done', 'aria-pressed': String(set.done), onclick: () => {
      if (!flush()) return;
      const done = tick.getAttribute('aria-pressed') !== 'true', v = read();
      if (!v) return;
      if (done && !v[NEEDED[e.kind]]) { inputs[fields.indexOf(NEEDED[e.kind])].focus(); return toast(`Enter the ${{ reps: 'reps', secs: 'seconds', mins: 'minutes' }[NEEDED[e.kind]]} first.`); }
      commit({ done });
      if (live && done && ctx.state.profile.beep) allowSound();
      if (live) setRest(done ? item.rest ?? ctx.state.profile.rest : null);
      ctx.refresh();
    } }, icon('tick'));
    return h('div', { class: 'set' + (set.done ? ' done' : ''), style: fields.length === 1 && 'grid-template-columns:22px 1fr 48px' }, h('span', { class: 'n', style: 'font-size:20px' }, String(i + 1)),
      inputs.map((input, n) => h('div', { class: 'box' }, input, h('span', null, unitOf(fields[n], e.kind, u)))), tick);
  };
  return h('div', { class: 'card gap' },
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'grow', style: 'text-align:left;padding:0;font-weight:600;font-size:18px;min-height:44px', onclick: () => exerciseInfo(ctx, item.ex) }, e.name),
      h('button', { type: 'button', class: 'icon', 'aria-label': 'Remove ' + e.name, onclick: async () => {
        if (!flush()) return;
        if (item.sets.some(s => s.done) && !(await ask(`Remove ${e.name} and its sets?`, 'Remove'))) return;
        change((_, x) => { x.items.splice(index, 1); }); ctx.refresh();
      } }, icon('close', 18))),
    live && item.target && h('div', { class: 'm' }, 'Target: ' + item.target),
    last && h('div', { class: 'm' }, 'Last time: ' + show.sets(last, u)),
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
let restEnd = Number(sessionStorage.getItem('rest')) || null;
function setRest(seconds) { restEnd = seconds ? Date.now() + seconds * 1000 : null; restEnd ? sessionStorage.setItem('rest', restEnd) : sessionStorage.removeItem('rest'); }

// Phones only allow sound that a tap has started, so ticking a set gets it ready
let sound = null;
function allowSound() {
  if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // play over the person's music, do not stop it
  sound ??= window.AudioContext && new AudioContext();
  sound?.resume().catch(() => {});
}
function beep() {
  if (sound?.state !== 'running') return;
  for (const at of [0, .25, .5]) {
    const tone = sound.createOscillator(), volume = sound.createGain(), t = sound.currentTime + at;
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(.4, t); volume.gain.exponentialRampToValueAtTime(.001, t + .18);
    tone.connect(volume).connect(sound.destination);
    tone.start(t); tone.stop(t + .2);
  }
}

const active = s => s.active;

export function render(ctx) {
  const a = ctx.state.active;
  if (!a) { queueMicrotask(() => ctx.go('home')); return []; }
  const all = a.items.flatMap(i => i.sets), status = h('div', { class: 'm', style: 'margin:4px 0 0' }), note = ctx.state.workouts.find(w => w.id === a.workoutId)?.note, before = lastNote(ctx.state, a);
  const left = h('div', { class: 'n', style: 'font-size:38px', role: 'timer' });
  const timer = h('div', { class: 'timer' }, h('div', { class: 'row' }, h('div', null, h('div', { class: 'm' }, 'Rest'), left),
    h('div', { class: 'row' }, button('+15 s', () => { setRest(Math.max(0, (restEnd - Date.now()) / 1000) + 15); tick(); }, 'btn soft small'), button('Skip', () => { setRest(null); tick(); }, 'btn soft small'))));
  let over = restEnd && restEnd < Date.now();
  function tick() {
    status.textContent = `${show.clock((Date.now() - a.start) / 1000)} elapsed, ${all.filter(s => s.done).length} of ${show.plural(all.length, 'set')} done`;
    const seconds = restEnd ? Math.ceil((restEnd - Date.now()) / 1000) : null;
    timer.hidden = seconds === null || seconds < -30;
    left.textContent = seconds > 0 ? show.clock(seconds) : 'Go';
    if (seconds !== null && seconds <= 0 && !over) { over = true; navigator.vibrate?.([200, 100, 200]); if (ctx.state.profile.beep && seconds > -5) beep(); }
    if (seconds > 0) over = false;
  }
  tick();
  const every = setInterval(tick, 500);
  ctx.onleave(() => { clearInterval(every); flush(); });
  return [
    h('div', { class: 'row' }, h('a', { class: 'link', href: '#/home' }, 'Home'), button('Finish', () => {
      if (!flush()) return;
      if (!ctx.state.active.items.some(i => i.sets.some(s => s.done))) return toast('Tick at least one set first.');
      ctx.go('finish');
    }, 'btn soft small')),
    h('h1', { style: 'margin:0' }, a.name), status, note && h('p', { style: 'margin-top:10px;white-space:pre-wrap' }, note),
    before && h('div', { class: 'card gap' }, h('div', { class: 'm' }, `Your note, ${show.day(before.start)}`), h('p', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, before.note)),
    a.items.map((_, i) => exerciseCard(ctx, active, i, { live: true })),
    button('Add exercise', () => addExercise(ctx, active), 'btn soft gap'),
    noteBox(ctx, active, 'Note for next time'),
    button('Discard workout', async () => { if (await ask('Discard this workout? Its sets are not saved.', 'Discard')) { setRest(null); ctx.save(s => { s.active = null; }); ctx.go('home'); } }, 'btn danger gap'),
    timer,
  ];
}

export function finish(ctx) {
  const a = ctx.state.active;
  if (!a) { queueMicrotask(() => ctx.go('home')); return []; }
  const u = ctx.state.profile.units;
  const session = { ...a, items: a.items.map(i => ({ ...i, sets: i.sets.filter(s => s.done) })).filter(i => i.sets.length), mins: Math.min(1440, Math.max(1, Math.round((Date.now() - a.start) / 60000))) };
  const found = newBests(ctx.state, session, ctx.kindOf), burn = h('div', { class: 'n' });
  const minutes = number({ value: session.mins, inputmode: 'numeric', maxlength: 4, oninput: () => update() });
  function update() { session.mins = parseNum(minutes.value) ?? 0; session.kcal = burned(ctx, session); burn.textContent = session.kcal === null ? 'Not set' : show.kcal(session.kcal); }
  update();
  const count = session.items.reduce((n, i) => n + i.sets.length, 0);
  return [
    h('a', { class: 'link', href: '#/log' }, 'Back'), h('h1', null, 'Workout done'),
    h('div', { class: 'card' }, h('div', { class: 'm' }, a.name), h('div', { class: 'row', style: 'align-items:end;margin:8px 0 14px' }, field('Minutes', minutes)),
      h('div', { class: 'row' }, h('div', null, h('div', { class: 'n' }, String(count)), h('div', { class: 'm' }, count === 1 ? 'set' : 'sets')), h('div', null, h('div', { class: 'n' }, String(session.items.length)), h('div', { class: 'm' }, session.items.length === 1 ? 'exercise' : 'exercises')),
        h('div', { class: 'right' }, burn, h('div', { class: 'm' }, 'estimated burn')))),
    session.kcal === null && h('p', { class: 'm gap' }, 'Log your weight on the Home page to get a calorie estimate.'),
    h('h2', null, 'How hard was it?'), seg('Effort', [['light', 'Light'], ['moderate', 'Moderate'], ['hard', 'Hard']], session.effort, v => { session.effort = v; update(); }),
    h('p', { class: 'm', style: 'margin-top:10px' }, 'Used for the calorie estimate, with your body weight.'),
    found.length > 0 && [h('h2', null, 'Improvements'), h('div', { class: 'list' }, found.map(b => line(ctx.catalog.get(b.ex).name, show.best(b, u), best())))],
    button('Save workout', async () => {
      if (!(session.mins >= 1 && session.mins <= 1440)) return toast('Check the minutes: 1 to 1440.');
      if (session.mins > 240 && !(await ask(`Was this workout really ${session.mins} minutes long?`, 'Yes, save it'))) return;
      setRest(null);
      if (ctx.save(s => { if (s.active?.id !== session.id) return; s.sessions.push(session); s.active = null; afterFinish(s, session); })) { ctx.go('home'); toast('Workout saved.'); }
    }, 'btn', { style: 'margin-top:24px' }),
  ];
}
