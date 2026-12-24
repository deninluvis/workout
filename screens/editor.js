import { parseNum } from '../lib/calc.js';
import { newId } from '../lib/store.js';
import { h, button, field, text, number, icon, dialog, photo, sortable, toast } from '../ui.js';
import { pickExercise } from './picker.js';

export const blankWorkout = () => ({ id: newId(), name: '', note: '', items: [] });

// Edits a copy. Resolves with the finished workout, or null when cancelled.
export const editWorkout = (ctx, original) => {
  const w = structuredClone(original), before = JSON.stringify(w);
  let current = () => w;
  return dialog('Workout', (close, leave) => {
  const name = text({ value: w.name, placeholder: 'For example, Home push day' }), note = h('textarea', { maxlength: 1000, value: w.note });
  const rows = h('div', { class: 'list' });
  current = () => ({ ...w, name: name.value, note: note.value });

  const box = (label, unit, value, props, set) => h('label', { class: 'field' }, h('span', null, unit), number({ 'aria-label': label, value: value ?? '', ...props, oninput: e => set(e.target.value.trim()) }));
  // For screen readers, which cannot drag
  function step(item, by) { const from = w.items.indexOf(item), to = from + by; if (to >= 0 && to < w.items.length) { w.items.splice(to, 0, ...w.items.splice(from, 1)); draw(); rows.children[to].querySelectorAll('.sr button')[by < 0 ? 0 : 1].focus(); } }
  function draw() {
    rows.replaceChildren(...w.items.map(item => {
      const e = ctx.catalog.get(item.ex), timed = e.kind === 'time' || e.kind === 'cardio';
      return h('div', { class: 'sort' },
        h('span', { class: 'sr' }, button('Up', () => step(item, -1), '', { 'aria-label': `Move ${e.name} up` }), button('Down', () => step(item, 1), '', { 'aria-label': `Move ${e.name} down` })),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'icon handle', 'aria-label': 'Move ' + e.name, title: 'Drag, or use the arrow keys' }, icon('move', 20)), photo(e), h('div', { class: 'grow' }, e.name),
          h('button', { type: 'button', class: 'icon', 'aria-label': 'Remove ' + e.name, onclick: () => { w.items.splice(w.items.indexOf(item), 1); draw(); } }, icon('close', 18))),
        h('div', { class: 'trio' },
          box(e.name + ' sets', 'Sets', item.sets, { inputmode: 'numeric', maxlength: 2 }, v => { item.sets = v; }),
          timed ? box(e.name + (e.kind === 'time' ? ' seconds' : ' minutes'), e.kind === 'time' ? 'Seconds' : 'Minutes', item.secs && (e.kind === 'time' ? item.secs : item.secs / 60), {}, v => { item.secs = v === '' ? null : (parseNum(v) ?? NaN) * (e.kind === 'time' ? 1 : 60); })
            : box(e.name + ' reps', 'Reps', item.reps, { inputmode: 'text', placeholder: '8-12', maxlength: 12 }, v => { item.reps = v || null; }),
          box(e.name + ' rest', 'Rest (s)', item.rest, { inputmode: 'numeric', maxlength: 4, placeholder: String(ctx.state.profile.rest) }, v => { item.rest = v === '' ? null : parseNum(v) ?? NaN; })));
    }));
    rows.hidden = !w.items.length;
  }
  sortable(rows, (from, to) => w.items.splice(to, 0, ...w.items.splice(from, 1)));
  draw();

  function save() {
    w.name = name.value.trim(); w.note = note.value.trim();
    if (!w.name) { name.focus(); return toast('Give the workout a name.'); }
    if (!w.items.length) return toast('Add at least one exercise.');
    for (const i of w.items) {
      const label = ctx.catalog.get(i.ex).name; i.sets = parseNum(i.sets);
      if (!(Number.isInteger(i.sets) && i.sets >= 1 && i.sets <= 50)) return toast(`Check the sets for ${label}: 1 to 50.`);
      if (i.secs !== null && !(i.secs >= 1 && i.secs <= 86400)) return toast(`Check the time for ${label}.`);
      if (i.rest !== null && !(i.rest >= 0 && i.rest <= 3600)) return toast(`Check the rest for ${label}: up to 3600 seconds.`);
    }
    close(w);
  }
  return [
    h('div', { class: 'row' }, button('Cancel', leave, 'link'), button('Save', save, 'link')),
    h('h1', null, original.name ? 'Edit workout' : 'New workout'), field('Workout name', name),
    h('h2', null, 'Exercises'), rows,
    button('Add exercise', async () => {
      const id = await pickExercise(ctx);
      if (!id) return;
      const kind = ctx.catalog.get(id).kind;
      w.items.push({ ex: id, sets: kind === 'cardio' ? 1 : 3, reps: kind === 'weight' || kind === 'body' ? '10' : null, secs: kind === 'time' ? 30 : null, rest: null });
      draw(); rows.lastElementChild.scrollIntoView({ block: 'nearest' });
    }, 'btn soft gap'),
    h('div', { class: 'gap' }, field('Note (optional)', note)),
    h('div', { class: 'gap' }, button('Save workout', save)),
  ];
}, { full: true, dirty: () => JSON.stringify(current()) !== before });
};
