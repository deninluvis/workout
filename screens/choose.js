import { todaysWorkout, removeWorkout } from '../lib/plan.js';
import { copyWorkout, exportWorkouts, shareOrDownload } from '../lib/files.js';
import { h, button, back, nav, icon, photo, foot, ask, toast } from '../ui.js';
import * as show from '../format.js';
import { editWorkout, blankWorkout } from './editor.js';
import { startWorkout, notes } from './log.js';
import { exerciseInfo } from './picker.js';

export const fromTrainer = w => `From your trainer${w.from.coach ? ' ' + w.from.coach : ''}`;

async function edit(ctx, w) {
  const saved = await editWorkout(ctx, w);
  if (!saved) return;
  const ok = ctx.save(s => { const at = s.workouts.findIndex(x => x.id === saved.id); at === -1 ? s.workouts.push(saved) : s.workouts.splice(at, 1, saved); });
  if (location.hash.startsWith('#/preview')) ctx.go('preview/' + encodeURIComponent(saved.id)); else ctx.refresh();
  if (ok) toast('Saved.');
}

export function render(ctx) {
  const s = ctx.state, today = todaysWorkout(s, Date.now()), last = id => Math.max(...s.sessions.filter(x => x.workoutId === id).map(x => x.start));
  const all = [...s.workouts].sort((a, b) => (b.id === today) - (a.id === today)), mine = all.filter(w => !w.from), programs = [...new Set(all.map(w => w.from?.id).filter(Boolean))].map(id => all.filter(w => w.from?.id === id));
  const when = w => (w.id === today ? 'planned today' : last(w.id) > 0 ? 'last done ' + show.day(last(w.id)) : 'not done yet').replace(/(Today|Yesterday)$/, d => d.toLowerCase());
  const row = (w, sub) => h('a', { href: '#/preview/' + encodeURIComponent(w.id) }, photo(w.items[0] ? ctx.catalog.get(w.items[0].ex) : {}), h('div', { class: 'grow' }, w.name, h('div', { class: 'm' }, sub)), icon('next', 18));
  const cap = t => t[0].toUpperCase() + t.slice(1), about = w => show.time(s, w), plan = { none: 'Choose which workout to do on which day', day: 'By day', order: 'In order' }[s.plan.kind];
  const own = w => row(w, `${cap(when(w))}, ${about(w)}`);
  return [
    h('h1', null, 'Workouts'),
    button('Create new workout', () => edit(ctx, blankWorkout()), 'btn soft'),
    h('div', { class: 'list gap' }, nav('#/plan', 'My plan', plan)),
    programs.map(sent => [h('h2', { style: 'margin-bottom:2px' }, fromTrainer(sent[0])), h('p', { class: 'm', style: 'margin-bottom:10px' }, sent[0].from.program), h('div', { class: 'list' }, sent.map(own))]),
    mine.length > 0 && [h('h2', null, 'My workouts'), h('div', { class: 'list' }, mine.map(own))],
    h('h2', null, 'Common workouts'), h('div', { class: 'list' }, ctx.common.map(w => row(w, `${cap(about(w))}, ${w.needs}`))),
    button('Start an empty workout', () => startWorkout(ctx, null), 'btn soft', { style: 'margin-top:20px' }),
  ];
}

// What the workout holds, before starting it
export function preview(ctx, id) {
  const own = ctx.state.workouts.find(w => w.id === id), w = own ?? ctx.common.find(w => w.id === id);
  if (!w) return [back('#/workouts', 'Workouts'), h('h1', null, 'Workout not found')];
  return [
    back('#/workouts', 'Workouts'), h('h1', { style: 'margin-bottom:6px' }, w.name),
    h('p', { class: 'm', style: 'font-size:calc(16 * var(--px))' }, `${show.plural(w.items.length, 'exercise')}, ${show.time(ctx.state, w)}${w.needs ? `, ${w.needs}` : ''}`),
    w.from && h('p', { class: 'm', style: 'font-size:calc(16 * var(--px))' }, `${fromTrainer(w)}, ${w.from.program}`),
    notes(ctx, { id: null, workoutId: own ? w.id : null, name: w.name }),
    h('div', { class: 'list', style: 'margin-top:16px' }, w.items.map(i => { const e = ctx.catalog.get(i.ex); return h('button', { type: 'button', onclick: () => exerciseInfo(ctx, i.ex) }, photo(e), h('div', { class: 'grow' }, e.name, h('div', { class: 'm' }, show.target(i, e.kind)))); })),
    own ? [
      h('div', { class: 'row gap' }, button('Edit', () => edit(ctx, w), 'btn soft'), button('Share', () => shareOrDownload('workout.json', exportWorkouts(ctx.state, [w.id], ctx.state.profile.name)), 'btn soft')),
      button('Delete', async () => { if (await ask(`Delete ${w.name}? Your history stays.`, 'Delete workout')) { ctx.save(s => removeWorkout(s, w.id)); ctx.go('workouts'); } }, 'btn danger gap'),
    ] : button('Save a copy to change', () => edit(ctx, copyWorkout(w)), 'btn soft gap'),
    foot('Start', () => startWorkout(ctx, w)),
  ];
}
