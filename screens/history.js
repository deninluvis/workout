import { dayKey, mondayOf, addDays, newBests } from '../lib/plan.js';
import { parseNum } from '../lib/calc.js';
import { h, button, field, number, seg, back, line, best, ask, toast } from '../ui.js';
import * as show from '../format.js';
import { exerciseCard, addExercise, burned, startWorkout } from './log.js';

let shown = 60;

function groupOf(start) {
  const monday = mondayOf(dayKey(Date.now())), key = dayKey(start);
  if (key >= monday) return 'This week';
  if (key >= addDays(monday, -7)) return 'Last week';
  return new Date(start).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function render(ctx) {
  const s = ctx.state, all = [...s.sessions].sort((a, b) => b.start - a.start), groups = new Map();
  for (const x of all.slice(0, shown)) { const g = groupOf(x.start); groups.set(g, [...(groups.get(g) ?? []), x]); }
  return [
    h('h1', null, 'History'),
    !all.length && h('p', { class: 'card' }, 'Your finished workouts appear here.'),
    [...groups].map(([name, list]) => [h('h2', null, name), h('div', { class: 'list' }, list.map(x => {
      const n = newBests(s, x, ctx.kindOf).length;
      return h('a', { href: '#/session/' + x.id }, h('div', { class: 'grow' }, line(x.name, `${show.day(x.start)}, ${show.mins(x.mins)}, ${show.kcal(x.kcal)}`, n > 0 && best(show.plural(n, 'best')))));
    }))]),
    all.length > shown && button('Show more', () => { shown += 60; ctx.refresh(); }, 'btn soft gap'),
  ];
}

export function session(ctx, id) {
  const find = s => s.sessions.find(x => x.id === id), x = find(ctx.state);
  if (!x) return [back('#/history', 'History'), h('h1', null, 'Workout not found')];
  const change = fn => { if (ctx.save(s => { const y = find(s); fn(y); y.kcal = burned(ctx, y); })) ctx.refresh(); };
  return [
    back('#/history', 'History'), h('h1', { style: 'margin-bottom:4px' }, x.name),
    h('p', { class: 'm', style: 'margin-bottom:14px' }, `${new Date(x.start).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })}, ${show.kcal(x.kcal)}`),
    field('Minutes', number({ id: 'mins', value: x.mins, inputmode: 'numeric', maxlength: 4, onchange: e => { const n = parseNum(e.target.value); if (!(n >= 1 && n <= 1440)) { e.target.value = x.mins; return toast('Check the minutes: 1 to 1440.'); } change(y => { y.mins = n; }); } })),
    h('div', { class: 'gap' }, seg('Effort', [['light', 'Light'], ['moderate', 'Moderate'], ['hard', 'Hard']], x.effort, v => change(y => { y.effort = v; }))),
    x.items.map((_, i) => exerciseCard(ctx, find, i, { live: false })),
    button('Add exercise', () => addExercise(ctx, find), 'btn soft gap'),
    button('Do it again', () => startWorkout(ctx, { id: x.workoutId, name: x.name, items: x.items.map(i => ({ ex: i.ex, sets: Math.max(1, i.sets.length), reps: null, secs: null, rest: i.rest })) }), 'btn gap'),
    button('Delete workout', async () => { if (await ask('Delete this workout from your history? This cannot be undone.', 'Delete')) { ctx.save(s => { s.sessions = s.sessions.filter(y => y.id !== id); }); ctx.go('history'); } }, 'btn danger gap'),
  ];
}
