import { matches, search, equipLabel, EQUIPMENT } from '../lib/catalog.js';
import { lastSets } from '../lib/plan.js';
import { newId } from '../lib/store.js';
import { h, button, field, text, select, dialog, photo, toast } from '../ui.js';
import * as show from '../format.js';

const FILTERS = [['gym', 'Gym'], ['home', 'Home'], ['mine', 'My equipment']];
const KINDS = [['weight', 'Weight and reps'], ['body', 'Reps'], ['time', 'Time'], ['cardio', 'Minutes and distance']];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export const exerciseInfo = (ctx, id) => dialog(ctx.catalog.get(id).name, close => {
  const e = ctx.catalog.get(id);
  return [
    h('h1', null, e.name),
    e.img.length > 0 && h('div', { class: 'photos' }, photo(e, 0, 'Start position'), photo(e, 1, 'Finish position')),
    h('p', { class: 'm' }, [cap(e.muscle), equipLabel(e.equip)].filter(Boolean).join(', ')),
    e.steps.length > 0 && h('ol', { style: 'padding-left:22px;margin:14px 0' }, e.steps.map(s => h('li', { style: 'margin-bottom:8px' }, s))),
    h('div', { class: 'gap' }, button('Close', () => close(), 'btn soft')),
  ];
});

const createOwn = ctx => dialog('Create my own exercise', close => {
  const name = text({ maxlength: 80 }), kind = select(KINDS, 'weight'), equip = select([['body only', 'No equipment'], ...Object.entries(EQUIPMENT)], 'body only');
  return [
    h('h1', null, 'My own exercise'), field('Exercise name', name),
    h('div', { class: 'gap' }, field('What to record', kind)), h('div', { class: 'gap' }, field('Equipment', equip)),
    h('div', { class: 'gap' }, button('Save exercise', () => {
      if (!name.value.trim()) return toast('Give the exercise a name.');
      const id = 'my-' + newId();
      if (ctx.save(s => { s.custom.push({ id, name: name.value.trim(), kind: kind.value, equip: equip.value, muscle: 'my exercise', steps: [], img: [] }); })) close(id);
    })),
    button('Cancel', () => close(), 'btn soft gap'),
  ];
});

// Resolves with an exercise id, or null
export const pickExercise = ctx => dialog('Add exercise', close => {
  const s = ctx.state, u = s.profile.units, results = h('div');
  let filter = s.profile.filter, shown = 40;
  const query = h('input', { type: 'search', placeholder: 'Search exercises', 'aria-label': 'Search exercises', autocomplete: 'off', oninput: () => { shown = 40; draw(); } });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Show exercises for' }, FILTERS.map(([v, t]) => h('button', { type: 'button', class: 'chip', 'data-v': v, onclick: () => { filter = v; shown = 40; ctx.save(d => { d.profile.filter = v; }); draw(); } }, t)));
  function draw() {
    for (const c of chips.children) c.setAttribute('aria-pressed', String(c.dataset.v === filter));
    const found = search(ctx.catalog.all().filter(e => matches(e, filter, s.profile.equipment)), query.value);
    results.replaceChildren(
      filter === 'mine' && !s.profile.equipment.length ? h('p', { class: 'm', style: 'margin-bottom:10px' }, 'Tick what you own in Settings, My equipment. Until then this shows exercises without equipment.') : '',
      found.length ? h('div', { class: 'list' }, found.slice(0, shown).map(e => {
        const last = lastSets(ctx.state, e.id);
        return h('div', { class: 'row', style: 'padding-right:6px' },
          h('button', { type: 'button', class: 'row grow', style: 'text-align:left;padding:0', 'aria-label': 'Add ' + e.name, onclick: () => close(e.id) },
            photo(e), h('div', { class: 'grow' }, e.name, h('div', { class: 'm' }, `${cap(e.muscle)}, ${equipLabel(e.equip).toLowerCase()}`)), last && h('span', { class: 'm right' }, show.set(last[0], u))),
          h('button', { type: 'button', class: 'icon', style: 'font-weight:600', 'aria-label': 'How to do ' + e.name, onclick: () => exerciseInfo(ctx, e.id) }, '?'));
      })) : h('p', { class: 'card m' }, 'Nothing found. Try another word, choose Gym to see everything, or create your own.'),
      found.length > shown ? button(`Show more (${found.length - shown} left)`, () => { shown += 60; draw(); }, 'btn soft gap') : '');
  }
  draw();
  return [
    h('div', { class: 'row' }, button('Cancel', () => close(), 'link'), button('Create my own exercise', async () => { const id = await createOwn(ctx); if (id) close(id); }, 'link')),
    h('h1', null, 'Add exercise'), query, chips, results,
  ];
}, { full: true });
