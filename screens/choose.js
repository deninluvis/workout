import { todaysWorkout, removeWorkout } from '../lib/plan.js';
import { copyWorkout } from '../lib/files.js';
import { h, button, back, dialog, ask, toast } from '../ui.js';
import * as show from '../format.js';
import { editWorkout, blankWorkout } from './editor.js';
import { startWorkout } from './log.js';

export function target(item, kind) {
  const sets = show.plural(item.sets, 'set');
  if (item.secs) return `${sets} of ${kind === 'cardio' ? show.mins(item.secs / 60) : item.secs + ' s'}`;
  return item.reps ? `${sets} of ${item.reps.replace('-', ' to ')} reps` : sets;
}

const open = (ctx, w, own) => dialog(w.name, close => [
  h('h1', null, w.name), w.note && h('p', { style: 'margin-bottom:14px;white-space:pre-wrap' }, w.note),
  h('div', { class: 'list' }, w.items.map(i => { const e = ctx.catalog.get(i.ex); return h('div', null, e.name, h('div', { class: 'm' }, target(i, e.kind))); })),
  h('div', { class: 'gap' }, button('Start', () => { close(); startWorkout(ctx, w); })),
  own ? [
    button('Edit', () => { close(); edit(ctx, w); }, 'btn soft gap'),
    button('Delete', async () => { if (await ask(`Delete ${w.name}? Your history stays.`, 'Delete workout')) { close(); ctx.save(s => removeWorkout(s, w.id)); ctx.refresh(); } }, 'btn danger gap'),
  ] : button('Save a copy to change', () => { close(); edit(ctx, copyWorkout(w)); }, 'btn soft gap'),
  button('Close', () => close(), 'btn soft gap'),
].flat());

async function edit(ctx, w) {
  const saved = await editWorkout(ctx, w);
  if (!saved) return;
  const ok = ctx.save(s => { const at = s.workouts.findIndex(x => x.id === saved.id); at === -1 ? s.workouts.push(saved) : s.workouts.splice(at, 1, saved); });
  if (ok) { ctx.refresh(); toast('Saved.'); }
}

export function render(ctx) {
  const s = ctx.state, today = todaysWorkout(s, Date.now()), last = id => Math.max(...s.sessions.filter(x => x.workoutId === id).map(x => x.start));
  const mine = [...s.workouts].sort((a, b) => (b.id === today) - (a.id === today));
  const when = w => (w.id === today ? 'planned today' : last(w.id) > 0 ? 'last done ' + show.day(last(w.id)) : 'not done yet').replace(/(Today|Yesterday)$/, d => d.toLowerCase());
  const row = (w, sub, own) => h('div', { class: 'row' },
    h('button', { type: 'button', class: 'grow', style: 'text-align:left;padding:0;min-height:44px', 'aria-label': 'Open ' + w.name, onclick: () => open(ctx, w, own) }, w.name, h('div', { class: 'm' }, `${show.plural(w.items.length, 'exercise')}, ${sub}`)),
    button('Start', () => startWorkout(ctx, w), 'btn small' + (w.id === today ? '' : ' soft'), { 'aria-label': 'Start ' + w.name }));
  return [
    back('#/home', 'Back'), h('h1', null, 'Choose a workout'),
    button('Create new workout', () => edit(ctx, blankWorkout())),
    mine.length > 0 && [h('h2', null, 'My workouts'), h('div', { class: 'list' }, mine.map(w => row(w, when(w), true)))],
    h('h2', null, 'Common workouts'), h('div', { class: 'list' }, ctx.common.map(w => row(w, w.needs, false))),
    button('Start an empty workout', () => startWorkout(ctx, null), 'btn soft', { style: 'margin-top:20px' }),
  ];
}
