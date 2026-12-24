import { matches, search, equipLabel, EQUIPMENT, PARTS, partOf, SORTS, sortBy } from '../lib/catalog.js';
import { lastSets } from '../lib/plan.js';
import { newId } from '../lib/store.js';
import { h, icon, button, field, text, select, dialog, photo, toast } from '../ui.js';
import * as show from '../format.js';

const EQUIP = [['gym', 'All'], ['home', 'No equipment'], ['mine', 'My equipment']];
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

const chips = (options, value, onpick) => { const box = h('div', { class: 'chips' }, options.map(([v, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === value), onclick: e => { for (const c of box.children) c.setAttribute('aria-pressed', String(c === e.currentTarget)); onpick(v); } }, t))); return box; };

// Resolves with { part, equip }. count says how many exercises a choice would show.
const pickFilter = (now, count) => dialog('Filter', close => {
  const next = { ...now }, show = button('', () => close(next)), say = () => { const n = count(next); show.textContent = `Show ${n} exercise${n === 1 ? '' : 's'}`; };
  say();
  return [
    h('h1', null, 'Filter'), h('h2', null, 'Body part'), chips([['', 'All'], ...Object.entries(PARTS)], next.part, v => { next.part = v; say(); }),
    h('h2', null, 'Equipment'), chips(EQUIP, next.equip, v => { next.equip = v; say(); }),
    h('div', { style: 'margin-top:20px' }, show), button('Clear filter', () => close({ part: '', equip: 'gym' }), 'btn soft gap'),
  ];
});
const pickSort = now => dialog('Sort by', close => [
  h('h1', null, 'Sort by'),
  h('div', { class: 'list' }, Object.entries(SORTS).map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === now), onclick: () => close(v) }, h('span', { class: 'grow' }, t), v === now && icon('tick')))),
  button('Close', () => close(), 'btn soft gap'),
]);

// Resolves with an exercise id, or null
export const pickExercise = (ctx, { title = 'Add exercise', part = '', except } = {}) => dialog(title, close => {
  const s = ctx.state, u = s.profile.units, results = h('div'), recent = new Map();
  for (const x of s.sessions) for (const i of x.items) recent.set(i.ex, Math.max(recent.get(i.ex) ?? 0, x.start));
  let filter = { part, equip: s.profile.filter }, sort = s.profile.sort, shown = 40;
  const query = h('input', { type: 'search', placeholder: 'Search exercises', 'aria-label': 'Search exercises', autocomplete: 'off', oninput: () => { shown = 40; draw(); } });
  const find = f => sortBy(search(ctx.catalog.all().filter(e => e.id !== except && (!f.part || partOf(e) === f.part) && matches(e, f.equip, s.profile.equipment)), query.value), sort, recent);
  const filterButton = button('', async () => {
    const next = await pickFilter(filter, f => find(f).length);
    if (!next) return;
    filter = next; shown = 40; ctx.save(d => { d.profile.filter = filter.equip; }); draw();
  }, 'btn soft small half');
  const sortButton = button('', async () => {
    const next = await pickSort(sort);
    if (!next) return;
    sort = next; shown = 40; ctx.save(d => { d.profile.sort = sort; }); draw();
  }, 'btn soft small half');
  function draw() {
    const on = [PARTS[filter.part], filter.equip !== 'gym' && Object.fromEntries(EQUIP)[filter.equip]].filter(Boolean);
    filterButton.textContent = 'Filter' + (on.length ? ': ' + on.join(', ') : '');
    sortButton.textContent = 'Sort by: ' + SORTS[sort];
    const found = find(filter);
    results.replaceChildren(
      filter.equip === 'mine' && !s.profile.equipment.length ? h('p', { class: 'm', style: 'margin-bottom:10px' }, 'Tick what you own in Settings, My equipment. Until then this shows exercises without equipment.') : '',
      found.length ? h('div', { class: 'list' }, found.slice(0, shown).map(e => {
        const last = lastSets(ctx.state, e.id);
        return h('div', { class: 'row', style: 'padding-right:6px' },
          h('button', { type: 'button', class: 'row grow', style: 'text-align:left;padding:0', 'aria-label': 'Add ' + e.name, onclick: () => close(e.id) },
            photo(e), h('div', { class: 'grow' }, e.name, h('div', { class: 'm' }, `${cap(e.muscle)}, ${equipLabel(e.equip).toLowerCase()}`)), last && h('span', { class: 'm right' }, show.set(last[0], u))),
          h('button', { type: 'button', class: 'icon', style: 'font-weight:600', 'aria-label': 'How to do ' + e.name, onclick: () => exerciseInfo(ctx, e.id) }, '?'));
      })) : h('p', { class: 'card m' }, 'Nothing found. Try another word, clear the filter, or create your own.'),
      found.length > shown ? button(`Show more (${found.length - shown} left)`, () => { shown += 60; draw(); }, 'btn soft gap') : '');
  }
  draw();
  return [
    h('div', { class: 'row' }, button('Cancel', () => close(), 'link'), button('Create my own exercise', async () => { const id = await createOwn(ctx); if (id) close(id); }, 'link')),
    h('h1', null, title), query, h('div', { class: 'row', style: 'margin:10px 0 14px;align-items:stretch' }, filterButton, sortButton), results,
  ];
}, { full: true });
