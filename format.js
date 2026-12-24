// How numbers and dates are shown
import { fromKg, showHeight } from './lib/calc.js';
import { dayKey, addDays, howLong } from './lib/plan.js';

const KM_PER_MI = 1.609344;
export const distUnit = u => (u === 'lb' ? 'mi' : 'km');
export const fromKm = (km, u) => Math.round((u === 'lb' ? km / KM_PER_MI : km) * 100) / 100;
export const toKm = (n, u) => (u === 'lb' ? n * KM_PER_MI : n);
export const kg = (v, u) => `${fromKg(v, u)} ${u}`;
export const height = showHeight;
export const kcal = v => (v === null ? 'no calorie estimate' : `about ${(Math.round(v / 5) * 5).toLocaleString()} kcal`);
export const mins = m => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`);
// "Weeks 3 to 4" for one part of a schedule. list is what parts() gave.
export function weeksOf(list, i, weeks) {
  const { from } = list[i], to = (list[i + 1]?.from ?? weeks + 1) - 1;
  return from >= to ? `Week ${from}` : `Weeks ${from} to ${to}`;
}
export const by = from => (from.coach ? `${from.program} from ${from.coach}` : from.program);
// Tells apart workouts with the same name from different trainers
export const named = w => w.name + (w.from ? `, ${w.from.coach || 'trainer'}` : '');
export const time = (state, workout) => { const t = howLong(state, workout); return `${t.usual ? 'usually' : 'about'} ${mins(t.mins)}`; };
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function day(ms) {
  const key = dayKey(ms), today = dayKey(Date.now());
  if (key === today) return 'Today';
  if (key === addDays(today, -1)) return 'Yesterday';
  const d = new Date(ms), recent = key > addDays(today, -7) && key < today;
  return d.toLocaleDateString(undefined, recent ? { weekday: 'long' } : { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

export function set(s, u) {
  const parts = [];
  if (s.kg && s.reps) parts.push(`${kg(s.kg, u)} × ${s.reps}`);
  else if (s.kg) parts.push(kg(s.kg, u));
  else if (s.reps) parts.push(plural(s.reps, 'rep'));
  if (s.secs) parts.push(`${s.secs} s`);
  if (s.mins) parts.push(`${s.mins} min`);
  if (s.km) parts.push(`${fromKm(s.km, u)} ${distUnit(u)}`);
  return parts.join(', ');
}
// What a workout asks for, such as "3 sets of 8 to 10 reps"
export function target(item, kind) {
  const count = plural(item.sets, 'set');
  if (item.secs) return `${count} of ${kind === 'cardio' ? mins(item.secs / 60) : item.secs + ' s'}`;
  return item.reps ? `${count} of ${item.reps.replace('-', ' to ')} reps` : count;
}
// The same target as a plain instruction. Takes what target() made.
export function doThis(text) {
  const goal = text?.split(' of ')[1];
  if (!goal) return 'Enter what you did.';
  if (!goal.endsWith(' reps')) return `Do this for ${goal.replace(/ s$/, ' seconds')}.`;
  const reps = goal.slice(0, -5);
  return /^\d/.test(reps) ? `Do this ${reps} ${reps === '1' ? 'time' : 'times'}.` : `Goal: ${goal}.`;
}
export const sets = (list, u) => list.map(s => set(s, u)).join(list.some(s => s.mins) ? '; ' : ', ');

const BEST = { kg: kg, max: (v, u) => kg(v, u) + ' estimated max', reps: v => plural(v, 'rep'), secs: v => `${v} s`, mins: v => `${v} min`, km: (v, u) => `${fromKm(v, u)} ${distUnit(u)}` };
export const best = (b, u) => `${BEST[b.key](b.now, u)}, was ${BEST[b.key](b.was, u)}`;
