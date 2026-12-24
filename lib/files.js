import { removeWorkout } from './plan.js';
import { checkState, checkWorkout, checkExercise, checkProgram, list, str, newId, noPlan } from './store.js';

const NOT_OURS = 'This is not a workout file from this app.';
const wrap = (type, data) => JSON.stringify({ app: 'workout', type, v: 1, ...data }, null, 1);
const customIn = (state, workouts) => state.custom.filter(e => workouts.some(w => w.items.some(i => i.ex === e.id)));

// Without who sent it
const plain = ({ from, ...w }) => w;

export function exportWorkouts(state, ids, label) {
  const workouts = state.workouts.filter(w => ids.includes(w.id)).map(plain);
  return wrap('workouts', { label, workouts, exercises: customIn(state, workouts) });
}
// Only what the client needs: no history, body data or client name
export function exportProgram(state, { id, name, weeks, message, days, later, workouts }) {
  return wrap('program', { id, from: state.profile.name, name, weeks, message, days, later, workouts: workouts.map(plain), exercises: customIn(state, workouts) });
}
export const exportBackup = state => wrap('backup', { state });

export function readFile(text, knownIds) {
  if (text.length > 1e7) throw new Error('This file is too large.');
  let d;
  try { d = JSON.parse(text); } catch { throw new Error(NOT_OURS); }
  if (d?.app !== 'workout') throw new Error(NOT_OURS);
  if (d.v !== 1) throw new Error('This file is from a different version of the app.');
  if (d.type === 'backup') return { type: 'backup', state: checkState(d.state) };
  if (text.length > 1e6) throw new Error('This file is too large.');
  if (d.type !== 'workouts' && d.type !== 'program') throw new Error(NOT_OURS);

  const exercises = list(d.exercises, 'its exercises', checkExercise);
  const file = d.type === 'program'
    ? { ...checkProgram(d), type: 'program', from: str(d.from ?? '', 'the sender', 80), exercises }
    : { type: 'workouts', label: str(d.label ?? '', 'the label', 80), workouts: list(d.workouts, 'its workouts', checkWorkout), exercises };
  const ids = new Set(exercises.map(e => e.id));
  for (const w of file.workouts) for (const i of w.items)
    if (!ids.has(i.ex) && !knownIds.has(i.ex)) throw new Error(`This file uses an exercise the app doesn't have: ${i.ex}.`);
  return file;
}

// Names only have to differ among the person's own workouts, or among one trainer's
function freeName(state, name, coach) {
  const taken = new Set(state.workouts.filter(w => w.from?.coach === coach).map(w => w.name));
  let out = name;
  for (let n = 2; taken.has(out); n++) out = `${name} (${n})`;
  return out;
}

export const copyWorkout = w => ({ ...structuredClone(plain(w)), id: newId() });

// Adds one workout from a file and returns its id. from says which trainer sent it, if one did.
function addWorkout(state, file, w, from) {
  const at = from ? state.workouts.findIndex(x => x.from?.id === from.id && x.from.workout === w.id) : -1, copy = copyWorkout(w);
  if (at !== -1) copy.id = state.workouts.splice(at, 1)[0].id; // a newer version keeps its id, so history stays linked
  if (from) copy.from = { ...from, workout: w.id };
  copy.name = freeName(state, w.name, from?.coach);
  for (const item of copy.items) {
    const carried = file.exercises.find(e => e.id === item.ex);
    if (!carried) continue;
    let mine = state.custom.find(e => e.name === carried.name && e.kind === carried.kind && e.equip === carried.equip);
    if (!mine) state.custom.push(mine = { ...carried, id: 'my-' + newId() });
    item.ex = mine.id;
  }
  state.workouts.splice(at === -1 ? state.workouts.length : at, 0, copy);
  return copy.id;
}

export function importWorkouts(state, file, picks) {
  for (const i of picks) addWorkout(state, file, file.workouts[i]);
}

// Files made before 1.4.0 have no program id, so they are always added as new
export const isUpdate = (state, file) => file.id !== '' && state.workouts.some(w => w.from?.id === file.id);

export function importProgram(state, file, { start, asPlan }) {
  const from = { id: file.id || newId(), program: file.name, coach: file.from };
  for (const w of state.workouts.filter(w => w.from?.id === from.id && !file.workouts.some(x => x.id === w.from.workout))) removeWorkout(state, w.id);
  const ids = file.workouts.map(w => addWorkout(state, file, w, from)), mine = days => days.map(d => (d === null ? null : ids[d]));
  if (!asPlan) return;
  state.earlierPlans.push(state.plan); // it runs until this program starts, and returns when it ends
  state.plan = { ...noPlan(), kind: 'day', days: mine(file.days), ...(file.later && { later: file.later.map(l => ({ ...l, days: mine(l.days) })) }), start, weeks: file.weeks, from };
}

export async function shareOrDownload(name, text) {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
