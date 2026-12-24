import { checkState, checkWorkout, checkExercise, checkProgram, list, str, newId, noPlan } from './store.js';

const NOT_OURS = 'This is not a workout file from this app.';
const wrap = (type, data) => JSON.stringify({ app: 'workout', type, v: 1, ...data }, null, 1);
const customIn = (state, workouts) => state.custom.filter(e => workouts.some(w => w.items.some(i => i.ex === e.id)));

export function exportWorkouts(state, ids, label) {
  const workouts = state.workouts.filter(w => ids.includes(w.id));
  return wrap('workouts', { label, workouts, exercises: customIn(state, workouts) });
}
// The client's name stays with the trainer
export function exportProgram(state, { name, weeks, message, days, workouts }) {
  return wrap('program', { from: state.profile.name, name, weeks, message, days, workouts, exercises: customIn(state, workouts) });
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

function freeName(state, name) {
  const taken = new Set(state.workouts.map(w => w.name));
  let out = name;
  for (let n = 2; taken.has(out); n++) out = `${name} (${n})`;
  return out;
}

export const copyWorkout = w => ({ ...structuredClone(w), id: newId() });

// Adds one workout from a file and returns its new id
function addWorkout(state, file, w) {
  const copy = copyWorkout(w);
  copy.name = freeName(state, w.name);
  for (const item of copy.items) {
    const carried = file.exercises.find(e => e.id === item.ex);
    if (!carried) continue;
    let mine = state.custom.find(e => e.name === carried.name && e.kind === carried.kind && e.equip === carried.equip);
    if (!mine) state.custom.push(mine = { ...carried, id: 'my-' + newId() });
    item.ex = mine.id;
  }
  state.workouts.push(copy);
  return copy.id;
}

export function importWorkouts(state, file, picks) {
  for (const i of picks) addWorkout(state, file, file.workouts[i]);
}

export function importProgram(state, file, { start, asPlan }) {
  const ids = file.workouts.map(w => addWorkout(state, file, w));
  if (!asPlan) return;
  // Keep the person's own plan to return to, even when one program replaces another
  if (!state.plan.start) state.previousPlan = state.plan;
  state.plan = { ...noPlan(), kind: 'day', days: file.days.map(d => (d === null ? null : ids[d])), start, weeks: file.weeks };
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
