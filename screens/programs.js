import { parseNum } from '../lib/calc.js';
import { newId } from '../lib/store.js';
import { copyWorkout, exportProgram, shareOrDownload } from '../lib/files.js';
import { h, button, field, text, number, select, back, dialog, ask, toast } from '../ui.js';
import * as show from '../format.js';
import { DAYS } from './settings.js';
import { editWorkout, blankWorkout } from './editor.js';

const blank = () => ({ id: newId(), name: '', client: '', weeks: 4, message: '', days: Array(7).fill(null), workouts: [], sent: null });

const editProgram = (ctx, original) => {
  const p = structuredClone(original), before = JSON.stringify(p);
  let current = () => p;
  return dialog('Program', (close, leave) => {
  const schedule = h('div', { class: 'list' }), used = h('div');
  const name = text({ value: p.name, placeholder: 'For example, Beginner strength' }), client = text({ value: p.client }), weeks = number({ value: p.weeks, inputmode: 'numeric', maxlength: 3 }), message = h('textarea', { maxlength: 2000, value: p.message });

  current = () => ({ ...p, name: name.value, client: client.value, weeks: parseNum(weeks.value), message: message.value });

  async function pick(day, value) {
    let workout = null;
    if (value === 'new') workout = await editWorkout(ctx, blankWorkout());
    else if (value.startsWith('copy:')) workout = copyWorkout(ctx.state.workouts.find(w => w.id === value.slice(5)));
    if (workout) p.days[day] = p.workouts.push(workout) - 1;
    else if (value === '') p.days[day] = null;
    else if (value.startsWith('at:')) p.days[day] = Number(value.slice(3));
    prune(); draw();
  }
  // Drops workouts no day uses any more
  function prune() {
    const keep = p.workouts.filter((_, i) => p.days.includes(i)), was = p.workouts;
    p.days = p.days.map(d => (d === null ? null : keep.indexOf(was[d]))); p.workouts = keep;
  }
  function draw() {
    schedule.replaceChildren(...DAYS.map((d, i) => h('label', { class: 'row' }, h('span', { class: 'grow' }, d), select([['', 'Rest'], ...p.workouts.map((w, n) => ['at:' + n, w.name]), ['new', 'Build a new workout'], ...ctx.state.workouts.map(w => ['copy:' + w.id, 'Copy mine: ' + w.name])], p.days[i] === null ? '' : 'at:' + p.days[i], { style: 'width:62%', onchange: e => pick(i, e.target.value) }))));
    used.replaceChildren(...(p.workouts.length ? [h('h2', null, 'Workouts in this program'), h('div', { class: 'list' }, p.workouts.map((w, i) => h('div', { class: 'row' }, h('div', { class: 'grow' }, w.name, h('div', { class: 'm' }, show.plural(w.items.length, 'exercise'))), button('Edit', async () => { const w2 = await editWorkout(ctx, w); if (w2) { p.workouts[i] = w2; draw(); } }, 'link', { 'aria-label': 'Edit ' + w.name }))))] : []));
  }
  draw();
  function save() {
    const n = parseNum(weeks.value);
    if (!name.value.trim()) { name.focus(); return toast('Give the program a name.'); }
    if (!(Number.isInteger(n) && n >= 1 && n <= 104)) { weeks.focus(); return toast('Weeks must be 1 to 104.'); }
    if (!p.workouts.length) return toast('Give at least one day a workout.');
    close(Object.assign(p, { name: name.value.trim(), client: client.value.trim(), weeks: n, message: message.value.trim() }));
  }
  return [
    h('div', { class: 'row' }, button('Cancel', leave, 'link'), button('Save', save, 'link')),
    h('h1', null, original.name ? 'Edit program' : 'New program'), field('Program name', name),
    h('div', { class: 'row gap' }, field('Client', client), field('Weeks', weeks)),
    h('h2', null, 'Weekly schedule'), schedule, h('p', { class: 'm', style: 'margin:10px 2px 0' }, 'The same week repeats for the whole program.'), used,
    h('div', { class: 'gap' }, field('Message to client', message)), h('p', { class: 'm', style: 'margin-top:8px' }, "The client's name stays on your phone. It is not in the file."),
    h('div', { class: 'gap' }, button('Save program', save)),
  ];
}, { full: true, dirty: () => JSON.stringify(current()) !== before });
};

export function render(ctx) {
  const list = ctx.state.programs;
  async function edit(program) {
    const saved = await editProgram(ctx, program);
    if (saved && ctx.save(s => { const at = s.programs.findIndex(p => p.id === saved.id); at === -1 ? s.programs.unshift(saved) : s.programs.splice(at, 1, saved); })) { ctx.refresh(); toast('Program saved. It is ready to send.'); }
  }
  async function send(p) {
    const file = (p.name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? ['program']).join('-') + '.json';
    if (await shareOrDownload(file, exportProgram(ctx.state, p))) { ctx.save(s => { const x = s.programs.find(x => x.id === p.id); if (x) x.sent = Date.now(); }); ctx.refresh(); }
  }
  const open = p => dialog(p.name, close => [
    h('h1', null, p.name), h('p', { class: 'm', style: 'margin-bottom:16px' }, `${p.client ? 'For ' + p.client + ', ' : ''}${show.plural(p.weeks, 'week')}`),
    button('Edit', () => { close(); edit(p); }), button('Copy for another client', () => { close(); edit({ ...structuredClone(p), id: newId(), client: '', sent: null }); }, 'btn soft gap'),
    button('Delete', async () => { if (await ask(`Delete ${p.name}? Clients keep what you already sent.`, 'Delete program')) { close(); ctx.save(s => { s.programs = s.programs.filter(x => x.id !== p.id); }); ctx.refresh(); } }, 'btn danger gap'), button('Close', () => close(), 'btn soft gap'),
  ]);
  return [
    back('#/settings', 'Settings'), h('h1', null, 'Client programs'),
    h('p', { class: 'm', style: 'font-size:16px;margin-bottom:16px' }, 'Programs stay here. They never appear in your own workouts, plan or history.'),
    button('Create new program', () => edit(blank())),
    list.length > 0 && [h('h2', null, "My clients' programs"), h('div', { class: 'list' }, list.map(p => h('div', { class: 'row' },
      h('button', { type: 'button', class: 'grow', style: 'text-align:left;padding:0;min-height:44px', onclick: () => open(p) }, p.name, h('div', { class: 'm' }, `${p.client ? 'For ' + p.client + ', ' : ''}${show.plural(p.weeks, 'week')}, ${p.sent ? 'sent ' + new Date(p.sent).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'not sent yet'}`)),
      button('Send', () => send(p), 'btn soft small', { 'aria-label': 'Send ' + p.name })))),
      h('p', { class: 'm gap' }, 'Tap a program to edit it or copy it for another client. If you change one, send it again.')],
  ];
}
