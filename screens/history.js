import { dayKey, mondayOf, addDays, newBests } from '../lib/plan.js';
import { parseNum } from '../lib/calc.js';
import { h, button, field, number, seg, back, line, best, progressTabs, ask, toast } from '../ui.js';
import * as show from '../format.js';
import { exerciseCard, addExercise, burned, startWorkout, flush, noteBox } from './log.js';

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
    h('h1', null, 'Progress'), progressTabs('history'),
    !all.length && h('p', { class: 'card' }, 'Your finished workouts appear here.'),
    [...groups].map(([name, list]) => [h('h2', null, name), h('div', { class: 'list' }, list.map(x => {
      const n = newBests(s, x, ctx.kindOf).length;
      return h('a', { href: '#/session/' + x.id }, h('div', { class: 'grow' }, line(x.name, `${show.day(x.start)}, ${show.mins(x.mins)}, ${show.kcal(x.kcal)}`, n > 0 && best(n === 1 ? 'New best' : `${n} new bests`))));
    }))]),
    all.length > shown && button('Show more', () => { shown += 60; ctx.refresh(); }, 'btn soft gap'),
  ];
}

export function session(ctx, id) {
  const find = s => s.sessions.find(x => x.id === id), x = find(ctx.state);
  if (!x) return [back('#/history', 'History'), h('h1', null, 'Workout not found')];
  const about = h('p', { class: 'm', style: 'margin-bottom:14px' });
  // Updates only this line, so typing in the next box is never interrupted
  const describe = () => { const y = find(ctx.state); about.textContent = `${new Date(y.start).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })}, ${show.kcal(y.kcal)}`; };
  const change = fn => { ctx.save(s => { const y = find(s); fn(y); y.kcal = burned(ctx, y); }); describe(); };
  describe();
  ctx.onleave(flush);
  return [
    back('#/history', 'History'), h('h1', { style: 'margin-bottom:4px' }, x.name), about,
    field('Minutes', number({ id: 'mins', value: x.mins, inputmode: 'numeric', maxlength: 4, onchange: e => { const n = parseNum(e.target.value); if (!(n >= 1 && n <= 1440)) { e.target.value = find(ctx.state).mins; return toast('Check the minutes: 1 to 1440.'); } change(y => { y.mins = n; }); } })),
    h('div', { class: 'gap' }, seg('Effort', [['light', 'Light'], ['moderate', 'Moderate'], ['hard', 'Hard']], x.effort, v => change(y => { y.effort = v; }))),
    x.items.map((_, i) => exerciseCard(ctx, find, i, { live: false, onsaved: describe })),
    button('Add exercise', () => addExercise(ctx, find), 'btn soft gap'),
    noteBox(ctx, find, 'Note'),
    button('Do it again', () => flush() && startWorkout(ctx, { id: x.workoutId, name: x.name, items: find(ctx.state).items.map(i => ({ ex: i.ex, sets: Math.max(1, i.sets.length), reps: null, secs: null, rest: i.rest })) }), 'btn gap'),
    button('Delete workout', async () => { if (await ask('Delete this workout from your history? This cannot be undone.', 'Delete')) { ctx.save(s => { s.sessions = s.sessions.filter(y => y.id !== id); }); ctx.go('history'); } }, 'btn danger gap'),
  ];
}
