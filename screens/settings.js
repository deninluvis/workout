import { VERSION, CHANGELOG_URL } from '../lib/changes.js';
import { EQUIPMENT } from '../lib/catalog.js';
import { parseNum } from '../lib/calc.js';
import { parts, pausedBy, dayKey, addDays, mondayOf, planEnd, expirePlan, ownPlan } from '../lib/plan.js';
import { readFile, exportBackup, exportWorkouts, importWorkouts, importProgram, isUpdate, shareOrDownload } from '../lib/files.js';
import { h, autosave, button, field, text, number, select, seg, nav, back, icon, ask, dialog, toast } from '../ui.js';
import * as show from '../format.js';
import { MAX_MS } from '../lib/store.js';
import { profileForm } from './setup.js';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const PLAN = { none: 'No plan', day: 'By day', order: 'In order' };
const niceDate = key => new Date(key + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

const filePicker = (label, look, onfile) => h('label', { class: 'file ' + look[0] }, look[1], h('input', { type: 'file', accept: '.json,application/json', 'aria-label': label, onchange: async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try { if (file.size > 2e7) throw new Error('This file is too large.'); await onfile(await file.text()); } catch (err) { toast(err.message); }
} }));

export async function backUp(ctx) {
  if (await shareOrDownload(`workout-backup-${dayKey(Date.now())}.json`, exportBackup(ctx.state))) { ctx.save(d => { d.lastBackup = Date.now(); }); ctx.refresh(); }
}

export const restorePicker = (ctx, look) => filePicker('Restore a backup', look, async content => {
  const file = readFile(content, ctx.catalog.ids);
  if (file.type !== 'backup') throw new Error('This is a workout file, not a backup. Use Import a file instead.');
  if (ctx.state.profile.done && !(await ask(`Replace everything on this phone with this backup? It has ${show.plural(file.state.sessions.length, 'logged workout')} and ${show.plural(file.state.workouts.length, 'saved workout')}.`, 'Restore'))) return;
  if (ctx.save(d => { Object.assign(d, file.state); d.profile.done = true; d.seenVersion = VERSION; expirePlan(d, Date.now()); })) { ctx.go('home'); toast('Backup restored.'); }
});

const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const phone = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'apple' : /Android/.test(navigator.userAgent) ? 'android' : null;
export const installDue = s => !installed && phone !== null && !s.active && Date.now() >= s.installAsk;

// How to add the app to the Home Screen. remind: it came up by itself, so it can be put off.
export async function showInstall(ctx, remind) {
  const move = phone === 'apple' && ctx.state.profile.done; // on iPhone the icon and the browser keep separate data
  const steps = {
    apple: [['Tap the Share button ', icon('share'), '. In newer Safari it can be inside the ••• menu.'], 'Scroll down and tap Add to Home Screen, then Add.', 'Open the app from its new icon.'],
    android: ['Tap the menu with three dots.', 'Tap Add to Home screen, then follow the steps.', 'Open the app from its new icon.'],
  }[phone];
  const never = await dialog('Add to Home Screen', close => [
    h('h1', null, 'Add this app to your Home Screen'),
    h('p', { style: 'margin-bottom:14px' }, steps ? 'It opens like a normal app, with more room on the screen.' : 'Open this page on your phone, then come back to Settings there to see the steps.'),
    move && h('div', { class: 'card', style: 'margin-bottom:14px' }, h('p', { style: 'margin-bottom:12px' }, 'Do this first: your workouts do not move to the icon by themselves. Save a backup to Files, then choose Restore a backup when the new app opens.'), button('Back up everything', () => backUp(ctx), 'btn soft')),
    steps && h('ol', { class: 'steps' }, steps.map(s => h('li', null, s))),
    phone === 'apple' && !move && h('p', { class: 'm', style: 'margin-bottom:14px' }, 'Do this before you start. The icon and this page keep separate data.'),
    remind ? [button('Remind me later', () => close(), 'btn'), button("Don't show again", () => close(true), 'btn soft gap')] : button('Close', () => close(), 'btn'),
  ].flat());
  if (remind) ctx.save(s => { s.installAsk = never ? MAX_MS : Date.now() + 3 * 864e5; });
}

export function render(ctx) {
  const s = ctx.state, p = s.profile;
  const toggle = (key, title, sub) => h('label', { class: 'row' }, h('div', { class: 'grow' }, title, sub && h('div', { class: 'm' }, sub)), h('input', { type: 'checkbox', checked: p[key], onchange: e => { const on = e.target.checked; ctx.save(d => { d.profile[key] = on; }); } }));
  return [
    h('h1', null, 'Settings'),
    !installed && h('div', { class: 'list', style: 'margin-bottom:14px' }, h('button', { type: 'button', onclick: () => showInstall(ctx) }, h('div', { class: 'grow' }, 'Add to Home Screen', h('div', { class: 'm' }, 'Use it like a normal app')), icon('next', 18))),
    h('div', { class: 'list' }, nav('#/profile', 'Profile', 'Name, age, sex, units, weekly goal'), nav('#/equipment', 'My equipment', p.equipment.map(e => EQUIPMENT[e]).join(', ') || 'None ticked')),
    h('h2', null, 'During a workout'),
    h('div', { class: 'list' }, nav('#/rest', 'Rest timer', p.rest ? `${p.rest} seconds` : 'Off'), toggle('awake', 'Keep the screen on', 'Uses more battery'), toggle('beep', 'Beep when a timer ends', 'Silent if your phone is on silent')),
    h('h2', null, 'Share with friends'),
    h('div', { class: 'list' }, nav('#/share', 'Share my workouts', 'Send one or more of your workouts'), nav('#/import', 'Import a file', 'From a friend or your trainer')),
    h('h2', null, 'For trainers'), h('div', { class: 'list' }, nav('#/programs', 'Client programs', 'Build schedules to send to clients')),
    h('h2', null, 'My data'),
    h('div', { class: 'list' },
      h('button', { type: 'button', onclick: () => backUp(ctx) }, h('div', { class: 'grow' }, 'Back up everything', h('div', { class: 'm' }, s.lastBackup ? 'Last backup: ' + show.day(s.lastBackup) : 'No backup yet')), icon('next', 18)),
      restorePicker(ctx, ['', h('div', { class: 'grow' }, 'Restore a backup', h('div', { class: 'm' }, 'Replaces what is on this phone'))])),
    h('p', { class: 'm gap' }, 'Everything is stored only on this phone. Make a backup about once a month.'),
    h('p', { class: 'm gap' }, 'Exercises and photos: free-exercise-db (public domain). Calories: Compendium of Physical Activities.'),
    h('p', { style: 'margin-top:20px' }, `Version ${VERSION}`),
    h('div', null, h('a', { class: 'link', href: 'about.html' }, 'About this app')),
    h('a', { class: 'link', href: CHANGELOG_URL, target: '_blank', rel: 'noopener' }, 'Change log on GitHub'),
  ];
}

export function profile(ctx) {
  const form = profileForm(ctx.state, {});
  return [back('#/settings', 'Settings'), h('h1', null, 'Profile'), autosave(ctx, form.el, () => { const change = form.read(); if (change) ctx.save(change); })];
}

export function equipment(ctx) {
  return [back('#/settings', 'Settings'), h('h1', null, 'My equipment'), h('p', { class: 'm', style: 'margin-bottom:14px' }, 'Tick what you have at home. Choose "My equipment" when adding exercises to see what fits.'),
    h('div', { class: 'list' }, Object.entries(EQUIPMENT).map(([id, name]) => h('label', { class: 'row' }, name, h('input', { type: 'checkbox', checked: ctx.state.profile.equipment.includes(id), onchange: e => { const on = e.target.checked; ctx.save(s => { s.profile.equipment = s.profile.equipment.filter(x => x !== id).concat(on ? id : []); }); } }))))];
}

export function rest(ctx) {
  const input = number({ value: ctx.state.profile.rest, inputmode: 'numeric', maxlength: 4 });
  return [back('#/settings', 'Settings'), h('h1', null, 'Rest timer'), autosave(ctx, [field('Seconds between sets', input), h('p', { class: 'm', style: 'margin-top:10px' }, 'Use 0 to turn it off. A workout can set its own rest for each exercise. Keep the app open to see the timer; it cannot alert you when the phone is locked.')],
    () => { const n = parseNum(input.value); if (n === null || n > 3600) return toast('Enter 0 to 3600 seconds.'); ctx.save(s => { s.profile.rest = Math.round(n); }); })];
}

export function plan(ctx) {
  const s = ctx.state, p = s.plan, options = s.workouts.map(w => [w.id, show.named(w)]), end = planEnd(p);
  const change = fn => { ctx.save(d => fn(d.plan)); ctx.refresh(); };
  const nameOf = id => { const w = s.workouts.find(w => w.id === id); return w ? show.named(w) : 'Deleted workout'; };
  const move = (i, to) => change(q => { const now = q.order[q.next]; q.order.splice(to, 0, ...q.order.splice(i, 1)); q.next = Math.max(0, q.order.indexOf(now)); });
  return [
    back('#/workouts', 'Workouts'), h('h1', null, 'My plan'),
    p.start && h('div', { class: 'card', style: 'margin-bottom:14px' }, h('p', { style: 'margin-bottom:12px' }, `You are using ${p.from ? show.by(p.from) : 'a program'}: starts ${niceDate(p.start)}${end ? `, last day ${niceDate(addDays(end, -1))}` : ''}.`),
      button('Go back to my own plan', () => { ctx.save(ownPlan); ctx.refresh(); }, 'btn soft')),
    !p.start && seg('Plan', Object.entries(PLAN), p.kind, v => change(q => { q.kind = v; })),
    h('p', { class: 'm', style: 'margin:10px 2px 16px' }, { none: 'Pick any workout, any time.', day: 'Each day has a workout or rest.', order: 'Moves to the next workout only after you finish one, so a missed day never skips anything.' }[p.kind]),
    p.kind !== 'none' && !options.length && h('p', { class: 'card' }, 'Create a workout first: Workouts, Create new workout.'),
    p.kind === 'day' && options.length > 0 && parts(p).map(({ days }, n, all) => [
      all.length > 1 && h('h2', null, show.weeksOf(all, n, p.weeks)),
      h('div', { class: 'list' }, DAYS.map((d, i) => h('label', { class: 'row' }, h('span', { class: 'grow' }, d), select([['', 'Rest'], ...options], days[i] ?? '', { id: `day-${n}-${i}`, 'aria-label': n ? `${d}, ${show.weeksOf(all, n, p.weeks).toLowerCase()}` : d, style: 'width:62%', onchange: e => { const v = e.target.value || null; change(q => { parts(q)[n].days[i] = v; }); } })))),
    ]),
    p.kind === 'order' && options.length > 0 && [
      p.order.length > 0 && h('div', { class: 'list', style: 'margin-bottom:14px' }, p.order.map((id, i) => h('div', { class: 'row' }, h('div', { class: 'grow' }, `${i + 1}. ${nameOf(id)}`, i === p.next && h('div', { class: 'm' }, 'Next')),
        i > 0 && button('Up', () => move(i, i - 1), 'link', { id: `up-${i}`, 'aria-label': `Move ${nameOf(id)} up` }), i < p.order.length - 1 && button('Down', () => move(i, i + 1), 'link', { id: `down-${i}`, 'aria-label': `Move ${nameOf(id)} down` }),
        h('button', { type: 'button', class: 'icon', 'aria-label': `Remove ${nameOf(id)}`, onclick: () => change(q => { q.order.splice(i, 1); if (i < q.next || q.next >= q.order.length) q.next = Math.max(0, q.next - 1); }) }, icon('close', 18))))),
      field('Add a workout to the order', select([['', 'Choose'], ...options], '', { id: 'add-order', onchange: e => { const v = e.target.value; if (v) change(q => { q.order.push(v); }); } })),
    ],
  ];
}

export function share(ctx) {
  const s = ctx.state, picked = new Set(s.workouts.map(w => w.id)), label = text({ value: s.profile.name });
  if (!s.workouts.length) return [back('#/settings', 'Settings'), h('h1', null, 'Share my workouts'), h('p', { class: 'card' }, 'You have no saved workouts yet. Create one in Workouts.')];
  return [
    back('#/settings', 'Settings'), h('h1', null, 'Share my workouts'),
    h('div', { class: 'list' }, s.workouts.map(w => h('label', { class: 'row' }, h('span', { class: 'grow' }, show.named(w), h('span', { class: 'm', style: 'display:block' }, show.plural(w.items.length, 'exercise'))), h('input', { type: 'checkbox', checked: true, onchange: e => (e.target.checked ? picked.add(w.id) : picked.delete(w.id)) })))),
    h('div', { class: 'gap' }, field('From (shown to the other person)', label)),
    h('p', { class: 'm gap' }, 'The file holds these workouts only. Your history and body data stay on your phone.'),
    h('div', { class: 'gap' }, button('Make file', async () => { if (!picked.size) return toast('Tick at least one workout.'); await shareOrDownload('workouts.json', exportWorkouts(ctx.state, [...picked], label.value.trim())); })),
  ];
}

export function importFile(ctx) {
  const area = h('div');
  // The full contents, so people can see what they are adding
  const inside = (file, w) => h('details', null, h('summary', null, `See ${w.name}`), w.note && h('p', { style: 'white-space:pre-wrap;margin-bottom:8px' }, w.note), w.items.map(i => { const e = file.exercises.find(e => e.id === i.ex) ?? ctx.catalog.get(i.ex); return h('p', { style: 'margin-bottom:8px' }, e.name, h('span', { class: 'm', style: 'display:block' }, show.target(i, e.kind))); }));
  const done = (route, message) => { ctx.go(route); toast(message); };
  function workouts(file) {
    const picked = new Set(file.workouts.keys()), add = button('', () => { if (!picked.size) return toast('Tick at least one workout.'); if (ctx.save(s => importWorkouts(s, file, [...picked].sort((a, b) => a - b)))) { ctx.go('workouts'); toast('Added to your workouts.'); } });
    const count = () => { add.textContent = `Add ${show.plural(picked.size, 'workout')}`; };
    count();
    area.replaceChildren(h('h2', null, file.label ? 'Workouts from ' + file.label : 'In this file'),
      h('div', { class: 'list' }, file.workouts.map((w, i) => h('label', { class: 'row' }, h('span', { class: 'grow' }, w.name, h('span', { class: 'm', style: 'display:block' }, show.plural(w.items.length, 'exercise'))), h('input', { type: 'checkbox', checked: true, onchange: e => { e.target.checked ? picked.add(i) : picked.delete(i); count(); } })))),
      h('div', { class: 'list gap' }, file.workouts.map(w => inside(file, w))),
      h('p', { class: 'm', style: 'margin:12px 2px' }, 'These are added to your workouts. Nothing is replaced.'), add);
  }
  function program(file) {
    const today = dayKey(Date.now()), monday = today === mondayOf(today) ? addDays(today, 7) : addDays(mondayOf(today), 7);
    let start = monday;
    const other = h('input', { type: 'date', min: today, value: monday, 'aria-label': 'Start date', hidden: true, style: 'margin-top:10px', onchange: e => { start = e.target.value; warn(); } });
    const pauses = h('p', { class: 'card gap', role: 'status' });
    function warn() {
      const old = start && pausedBy(ctx.state, file.id, start, file.weeks);
      pauses.hidden = !old;
      if (old) pauses.textContent = `This ${old.until ? 'pauses' : 'replaces'} ${old.from ? show.by(old.from) : 'your current program'}${old.until ? ` until ${niceDate(old.until)}` : ''}. To use both, tap Only save the workouts, then choose their days in Workouts, My plan.`;
    }
    warn();
    const apply = asPlan => { if (asPlan && (!start || start < today)) return toast('Choose today or a later date.'); if (ctx.save(s => importProgram(s, file, { start, asPlan }))) done(asPlan ? 'home' : 'workouts', asPlan ? 'Program added as your plan.' : 'Workouts saved.'); };
    area.replaceChildren(h('h2', { style: 'font-size:calc(28 * var(--px))' }, file.name), h('p', { class: 'm', style: 'font-size:calc(16 * var(--px));margin-bottom:12px' }, `${file.weeks} week program${file.from ? ' from ' + file.from : ''}`),
      file.message ? h('p', { class: 'card', style: 'white-space:pre-wrap' }, file.message) : '',
      isUpdate(ctx.state, file) ? h('p', { class: 'card gap' }, 'You already have this program. This version replaces its workouts, including any changes you made to them. Your history stays.') : '',
      ...parts(file).flatMap(({ days }, n, all) => [h('h2', null, all.length > 1 ? show.weeksOf(all, n, file.weeks) : 'Each week'), h('div', { class: 'list' }, days.map((d, i) => h('div', { class: 'row' }, DAYS[i], h('span', { class: d === null ? 'm' : 'right' }, d === null ? 'Rest' : file.workouts[d].name))))]),
      h('div', { class: 'list gap' }, file.workouts.map(w => inside(file, w))),
      h('h2', null, 'Start on'), seg('Start on', [['today', 'Today'], ['monday', 'Next Monday'], ['other', 'Other day']], 'monday', v => { other.hidden = v !== 'other'; start = v === 'today' ? today : v === 'monday' ? monday : other.value; warn(); }), other, pauses,
      button('Use as my plan', () => apply(true), 'btn', { style: 'margin-top:20px' }), button('Only save the workouts', () => apply(false), 'btn soft gap'),
      h('p', { class: 'm gap' }, 'Your own workouts and history stay as they are. Your current plan runs until this one starts, and you can switch back in Workouts, My plan.'));
  }
  return [
    back('#/settings', 'Settings'), h('h1', null, 'Import a file'),
    filePicker('Choose a file', ['btn', 'Choose a file'], content => {
      const file = readFile(content, ctx.catalog.ids);
      if (file.type === 'backup') throw new Error('This is a full backup. Use Restore a backup in Settings instead.');
      file.type === 'program' ? program(file) : workouts(file);
    }),
    h('p', { class: 'm gap' }, 'Save the file from your message or email first, then choose it here.'), area,
  ];
}
