import { todaysWorkout, removeWorkout, removeProgram } from '../lib/plan.js';
import { copyWorkout, exportWorkouts, shareOrDownload } from '../lib/files.js';
import { h, button, back, nav, icon, photo, foot, sortable, ask, toast } from '../ui.js';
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
  const all = [...s.workouts].sort((a, b) => (b.id === today) - (a.id === today)), pins = s.pinned.map(id => all.find(w => w.id === id) ?? ctx.common.find(w => w.id === id)).filter(Boolean), loose = w => !pins.includes(w), mine = all.filter(w => !w.from && loose(w)), programs = [...new Set(all.map(w => w.from?.id).filter(Boolean))].map(id => all.filter(w => w.from?.id === id));
  const when = w => (w.id === today ? 'planned today' : last(w.id) > 0 ? 'last done ' + show.day(last(w.id)) : 'not done yet').replace(/(Today|Yesterday)$/, d => d.toLowerCase());
  const row = (w, sub) => h('a', { href: '#/preview/' + encodeURIComponent(w.id) }, photo(w.items[0] ? ctx.catalog.get(w.items[0].ex) : {}), h('div', { class: 'grow' }, w.name, h('div', { class: 'm' }, sub)), icon('next', 18));
  const cap = t => t[0].toUpperCase() + t.slice(1), about = w => show.time(s, w), plan = { none: 'Choose which workout to do on which day', day: 'By day', order: 'In order' }[s.plan.kind];
  const own = w => row(w, `${cap(when(w))}, ${about(w)}`);
  const remove = async sent => {
    if (!(await ask(`Remove ${show.by(sent[0].from)}? This deletes ${show.plural(sent.length, 'workout')} and takes the program out of your plan. Your history stays.`, 'Remove program'))) return;
    if (ctx.save(d => removeProgram(d, sent[0].from.id))) { ctx.refresh(); toast('Program removed.'); }
  };
  const movePin = (from, to) => ctx.save(d => { const ids = pins.map(w => w.id); ids.splice(to, 0, ...ids.splice(from, 1)); pins.splice(to, 0, ...pins.splice(from, 1)); d.pinned = ids; });
  const step = (w, by) => { const from = pins.indexOf(w), to = from + by; if (to >= 0 && to < pins.length && movePin(from, to)) ctx.refresh(); };
  const pinned = h('div', { class: 'list' }, pins.map(w => {
    const name = show.named(w), link = row({ ...w, name }, `${cap(when(w))}, ${about(w)}`);
    if (pins.length === 1) return link;
    link.className = 'row grow';
    return h('div', { class: 'sort' },
      h('span', { class: 'sr' }, button('Up', () => step(w, -1), '', { 'aria-label': `Move ${name} up`, id: `pin-up-${w.id}` }), button('Down', () => step(w, 1), '', { 'aria-label': `Move ${name} down`, id: `pin-down-${w.id}` })), // for screen readers, which cannot drag
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'icon handle', 'aria-label': 'Move ' + name, title: 'Drag, or use the arrow keys' }, icon('move', 20)), link));
  }));
  sortable(pinned, movePin);
  return [
    h('h1', null, 'Workouts'),
    button('Create new workout', () => edit(ctx, blankWorkout()), 'btn soft'),
    h('div', { class: 'list gap' }, nav('#/plan', 'My plan', plan)),
    pins.length > 0 && [h('h2', null, 'Pinned'), pinned],
    programs.map(sent => [
      h('div', { class: 'row', style: 'margin-top:14px' }, h('h2', { class: 'grow', style: 'margin:0' }, fromTrainer(sent[0])), button('Remove', () => remove(sent), 'link', { 'aria-label': 'Remove ' + show.by(sent[0].from) })),
      h('p', { class: 'm', style: 'margin-bottom:10px' }, sent[0].from.program), sent.some(loose) && h('div', { class: 'list' }, sent.filter(loose).map(own)),
    ]),
    mine.length > 0 && [h('h2', null, 'My workouts'), h('div', { class: 'list' }, mine.map(own))],
    h('h2', null, 'Common workouts'), h('div', { class: 'list' }, ctx.common.filter(loose).map(w => row(w, `${cap(about(w))}, ${w.needs}`))),
    button('Start an empty workout', () => startWorkout(ctx, null), 'btn soft', { style: 'margin-top:20px' }),
  ];
}

// What the workout holds, before starting it
export function preview(ctx, id) {
  const own = ctx.state.workouts.find(w => w.id === id), w = own ?? ctx.common.find(w => w.id === id);
  if (!w) return [back('#/workouts', 'Workouts'), h('h1', null, 'Workout not found')];
  const pinned = ctx.state.pinned.includes(w.id);
  return [
    back('#/workouts', 'Workouts'), h('h1', { style: 'margin-bottom:6px' }, w.name),
    h('p', { class: 'm', style: 'font-size:calc(16 * var(--px))' }, `${show.plural(w.items.length, 'exercise')}, ${show.time(ctx.state, w)}${w.needs ? `, ${w.needs}` : ''}`),
    w.from && h('p', { class: 'm', style: 'font-size:calc(16 * var(--px))' }, `${fromTrainer(w)}, ${w.from.program}`),
    notes(ctx, { id: null, workoutId: own ? w.id : null, name: w.name }),
    h('div', { class: 'list', style: 'margin-top:16px' }, w.items.map(i => { const e = ctx.catalog.get(i.ex); return h('button', { type: 'button', onclick: () => exerciseInfo(ctx, i.ex) }, photo(e), h('div', { class: 'grow' }, e.name, h('div', { class: 'm' }, show.target(i, e.kind)))); })),
    button(pinned ? 'Unpin' : 'Pin to top', () => { if (ctx.save(s => { s.pinned = pinned ? s.pinned.filter(id => id !== w.id) : [...s.pinned, w.id]; })) { ctx.refresh(); toast(pinned ? 'Unpinned.' : 'Pinned to the top of Workouts.'); } }, 'btn soft gap'),
    own ? [
      h('div', { class: 'row gap' }, button('Edit', () => edit(ctx, w), 'btn soft'), button('Share', () => shareOrDownload('workout.json', exportWorkouts(ctx.state, [w.id], ctx.state.profile.name)), 'btn soft')),
      button('Delete', async () => { if (await ask(`Delete ${w.name}? Your history stays.`, 'Delete workout')) { ctx.save(s => removeWorkout(s, w.id)); ctx.go('workouts'); } }, 'btn danger gap'),
    ] : button('Save a copy to change', () => edit(ctx, copyWorkout(w)), 'btn soft gap'),
    foot('Start', () => startWorkout(ctx, w)),
  ];
}
