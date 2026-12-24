import { IMG_BASE } from './lib/catalog.js';

// Builds an element. Text always goes in as text, never as HTML.
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(9).filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

export function svg(tag, attrs, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children.flat());
  return el;
}
// The one main button of a screen, always in the same place. It ignores taps for a moment after
// appearing, so a double tap on the screen before does not press it too.
export const foot = (label, onclick, cls = 'btn big') => h('div', { class: 'foot' }, steady(label, onclick, cls, { id: 'main-button' }));
// Ignores taps for a moment, so a double tap on the button that was here before does not count
export function steady(label, onclick, cls, props) {
  const b = button(label, () => { if (b.ariaDisabled !== 'true') onclick(); }, cls, { ...props, 'aria-disabled': 'true' });
  setTimeout(() => { b.ariaDisabled = 'false'; }, 350);
  return b;
}
const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', workouts: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12', share: 'M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2', progress: 'M4 19V5M4 19h16M7 15l4-4 3 2 5-6',
  settings: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4M4 12h16', tick: 'M5 12l5 5L19 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', move: 'M5 9h14M5 15h14',
};
export const icon = (name, size = 22) => svg('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: PATHS[name] }));

export const button = (text, onclick, cls = 'btn', props = {}) => h('button', { type: 'button', class: cls, onclick, ...props }, text);
export const field = (label, input) => h('label', { class: 'field' }, h('span', null, label), input);
export const text = (props = {}) => h('input', { type: 'text', autocomplete: 'off', maxlength: 80, ...props });
export const number = (props = {}) => text({ inputmode: 'decimal', maxlength: 8, ...props });
export const select = (options, value, props = {}) => h('select', props, options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
export const seg = (label, options, value, onpick) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
  options.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: e => {
    for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    onpick(v);
    e.currentTarget.dispatchEvent(new Event('change', { bubbles: true })); // so autosave() notices
  } }, t)));
// Saves a settings form as it changes, also when leaving with the keyboard still open
export function autosave(ctx, content, save) {
  let typed = false;
  const now = () => { typed = false; save(); };
  ctx.onleave(() => { if (typed) now(); });
  return h('div', { oninput: () => { typed = true; }, onchange: now }, content, h('p', { class: 'm', style: 'margin-top:20px' }, 'Changes save by themselves.'));
}
export const nav = (href, title, sub) => h('a', { href }, h('div', { class: 'grow' }, title, sub && h('div', { class: 'm' }, sub)), icon('next', 18));
export const back = (href, label) => h('a', { class: 'link', href }, label);
export const line = (title, sub, ...end) => h('div', { class: 'row' }, h('div', { class: 'grow' }, title, h('div', { class: 'm' }, sub)), ...end);
// The pages under Progress
export const progressTabs = at => h('div', { class: 'seg', style: 'margin-bottom:14px' }, [['history', 'History'], ['progress', 'Exercises'], ['body', 'Body']].map(([route, name]) => h('a', { href: '#/' + route, 'aria-current': at === route && 'page' }, name)));
export const best = (t = 'Personal best') => h('span', { class: 'pb' }, t);

export function photo(exercise, n = 0, alt = '') {
  const none = () => h('div', { class: 'photo none' }, icon('workouts'));
  if (!exercise.img?.[n]) return none();
  return h('img', { class: 'photo', src: IMG_BASE + exercise.img[n], alt, loading: 'lazy', crossorigin: 'anonymous', width: 66, height: 50, onerror: e => e.target.replaceWith(none()) });
}

// Back closes the top dialog, if there is one
export function leaveDialog() { const top = [...document.querySelectorAll('dialog[open]')].at(-1); top?.leave(); return Boolean(top); }

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  // Dialogs sit above the page, so show the message inside the open one
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(el);
  el.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.textContent = ''; }, 5000);
}

// Opens a dialog. build(close) returns its content; resolves with whatever close() was given.
// dirty() says whether leaving would lose something; then it asks first.
export function dialog(title, build, { full = false, dirty = () => false } = {}) {
  return new Promise(resolve => {
    const box = h('dialog', { 'aria-label': title, class: full && 'full' });
    let result = null, asking = false;
    box.leave = async () => {
      if (asking) return;
      asking = true;
      if (!dirty() || await ask('Discard your changes?', 'Discard changes', 'Keep editing')) box.close();
      asking = false;
    };
    box.append(...[build(value => { result = value ?? null; box.close(); }, box.leave)].flat().filter(Boolean));
    box.addEventListener('cancel', e => { if (e.target === box) { e.preventDefault(); box.leave(); } });
    box.addEventListener('close', () => {
      const t = document.getElementById('toast');
      if (box.contains(t)) document.body.append(t);
      box.remove();
      resolve(result);
    });
    document.body.append(box);
    box.showModal();
  });
}
export const ask = (message, yes, no = 'Cancel') => dialog(message, close => [
  h('p', { style: 'font-size:calc(18 * var(--px));margin-bottom:18px' }, message),
  steady(yes, () => close(true)), button(no, () => close(false), 'btn soft gap'),
]).then(Boolean);

const shortDate = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// points: [{ t: ms, v: number }] sorted by time
export function lineChart(points, { label, format = String }) {
  if (points.length < 2) return h('p', { class: 'm', style: 'padding:12px 0' }, 'The chart appears once you have two entries.');
  const vs = points.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs);
  const rough = Math.max(hi - lo, hi * 0.02, 0.4) / 3, mag = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= rough);
  const from = Math.floor(lo / step) * step, ticks = [];
  for (let i = 0; i === 0 || ticks.at(-1) < hi - 1e-9; i++) ticks.push(+(from + i * step).toFixed(6));
  const W = 340, H = 200, L = 40, R = 12, T = 26, B = 28, t0 = points[0].t, t1 = points.at(-1).t;
  const x = t => L + (t - t0) / (t1 - t0 || 1) * (W - L - R), y = v => H - B - (v - ticks[0]) / (ticks.at(-1) - ticks[0]) * (H - T - B);
  const read = svg('text', { x: W - R, y: 13, 'text-anchor': 'end', class: 'strong', 'font-size': 14 });
  const dots = points.map(p => svg('circle', { cx: x(p.t), cy: y(p.v), r: points.length > 40 ? 2.5 : 4 }));
  const show = i => { read.textContent = `${shortDate(points[i].t)}: ${format(points[i].v)}`; dots.forEach((d, j) => d.setAttribute('r', j === i ? 6 : points.length > 40 ? 2.5 : 4)); };
  const chart = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label}. From ${format(points[0].v)} on ${shortDate(t0)} to ${format(vs.at(-1))} on ${shortDate(t1)}.` },
    ticks.map(v => [svg('path', { d: `M${L} ${y(v)}H${W - R}`, class: 'grid' }), svg('text', { x: 0, y: y(v) + 4 }, String(v))]).flat(),
    svg('path', { class: 'line', d: 'M' + points.map(p => `${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('L') }), dots,
    svg('text', { x: L, y: H - 6 }, shortDate(t0)), svg('text', { x: W - R, y: H - 6, 'text-anchor': 'end' }, shortDate(t1)), read);
  const near = e => {
    const r = chart.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    show(points.reduce((b, p, i) => (Math.abs(x(p.t) - px) < Math.abs(x(points[b].t) - px) ? i : b), 0));
  };
  chart.addEventListener('pointermove', near); chart.addEventListener('pointerdown', near);
  show(points.length - 1);
  return chart;
}

// Lets a handle reorder rows by dragging, or with the arrow keys. onmove(from, to) reports the change.
export function sortable(listEl, onmove) {
  const rows = () => [...listEl.children];
  const shift = (row, dir) => {
    const other = dir < 0 ? row.previousElementSibling : row.nextElementSibling;
    if (!other) return;
    const from = rows().indexOf(row);
    dir < 0 ? row.after(other) : row.before(other); // move the neighbour, so the held row keeps the pointer and focus
    onmove(from, from + dir);
  };
  listEl.addEventListener('keydown', e => {
    if (!e.target.closest('.handle') || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); shift(e.target.closest('.sort'), e.key === 'ArrowUp' ? -1 : 1);
  });
  listEl.addEventListener('pointerdown', e => {
    if (!e.target.closest('.handle')) return;
    const row = e.target.closest('.sort');
    const move = ev => {
      const prev = row.previousElementSibling?.getBoundingClientRect(), next = row.nextElementSibling?.getBoundingClientRect();
      if (prev && ev.clientY < prev.top + prev.height / 2) shift(row, -1);
      else if (next && ev.clientY > next.top + next.height / 2) shift(row, 1);
    };
    const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); };
    addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  });
}
