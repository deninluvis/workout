import { createStore } from './lib/store.js';
import { VERSION, changesSince } from './lib/changes.js';
import { expirePlan } from './lib/plan.js';
import { h, icon, button, dialog, toast, leaveDialog } from './ui.js';
import * as setup from './screens/setup.js';
import * as home from './screens/home.js';
import * as choose from './screens/choose.js';
import * as log from './screens/log.js';
import * as past from './screens/history.js';
import * as progress from './screens/progress.js';
import * as settings from './screens/settings.js';
import * as programs from './screens/programs.js';

// route: [screen, highlighted tab]
const ROUTES = {
  home: [home.render, 'home'], workouts: [choose.render, 'workouts'], preview: [choose.preview, null], log: [log.render, null], exercises: [log.exercises, null], sets: [log.sets, null], finish: [log.finish, null],
  history: [past.render, 'progress'], session: [past.session, 'progress'], progress: [progress.render, 'progress'], body: [progress.body, 'progress'],
  settings: [settings.render, 'settings'], profile: [settings.profile, 'settings'], plan: [settings.plan, 'workouts'], equipment: [settings.equipment, 'settings'],
  rest: [settings.rest, 'settings'], share: [settings.share, 'settings'], import: [settings.importFile, 'settings'], programs: [programs.render, 'settings'],
};
// tab: [id, name, route it opens]
const TABS = [['home', 'Home', 'home'], ['workouts', 'Workouts', 'workouts'], ['progress', 'Progress', 'history'], ['settings', 'Settings', 'settings']];
const main = document.getElementById('app'), tabs = document.getElementById('tabs');

const store = createStore(localStorage);
store.onError(() => toast('Could not save. Your phone may be out of storage. Make a backup in Settings now, before closing the app.'));
const [exercises, common] = await Promise.all(['data/exercises.json', 'data/common-workouts.json'].map(f => fetch(f).then(r => r.json())));
const byId = new Map(exercises.map(e => [e.id, e]));

const ctx = {
  store,
  get state() { return store.state; },
  common: common.map(w => ({ ...w, items: w.items.map(([ex, sets, target, rest]) => ({ ex, sets, reps: typeof target === 'string' ? target : null, secs: typeof target === 'number' ? target : null, rest })) })),
  catalog: {
    ids: new Set(byId.keys()),
    all: () => [...store.state.custom, ...exercises],
    get: id => byId.get(id) ?? store.state.custom.find(e => e.id === id) ?? { id, name: 'Unknown exercise', kind: 'weight', equip: 'other', muscle: '', steps: [], img: [] },
  },
  kindOf: id => ctx.catalog.get(id).kind,
  // Saves a change. Returns false when it was refused or could not be stored; the person has then been told.
  save(fn) { try { return store.update(fn); } catch (e) { toast(e.message); return false; } },
  go(route) { if (location.hash === '#/' + route) draw(); else location.hash = '#/' + route; },
  // The next step on the same page: redraws from the top, keeping focus
  next() { ctx.refresh(); main.scrollTop = 0; },
  // Redraws in place, keeping scroll and focus
  refresh() { const y = main.scrollTop, id = document.activeElement?.id; draw(); main.scrollTop = y; if (id) document.getElementById(id)?.focus({ preventScroll: true }); },
};

// Keeps the screen on while logging. The phone drops this by itself when the app is hidden, and may
// refuse until the first tap, so it is asked for again on every redraw.
let awake = null;
function stayAwake() {
  const want = /^#\/(log|exercises|sets)/.test(location.hash) && Boolean(store.state.active) && store.state.profile.awake && !document.hidden;
  if (want && !awake) awake = navigator.wakeLock?.request('screen').catch(() => { awake = null; });
  else if (!want && awake) { awake.then(lock => lock?.release()); awake = null; }
}

let stop = null;
function draw() {
  const [name = '', ...params] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const ready = store.state.profile.done;
  const [render, tab] = !ready ? [setup.render, null] : ROUTES[name] ?? ROUTES.home;
  stop?.(); stop = null;
  main.replaceChildren(...[render(Object.assign(ctx, { onleave: fn => { stop = fn; } }), ...params)].flat(9).filter(Boolean));
  tabs.hidden = !ready || tab === null;
  tabs.replaceChildren(...TABS.map(([id, label, route]) => h('a', { href: '#/' + route, 'aria-current': id === tab && 'page' }, icon(id, 24), label)));
  stayAwake();
}
let at = location.href;
addEventListener('hashchange', () => {
  if (leaveDialog()) return history.pushState(null, '', at); // stay on this page
  at = location.href; draw(); main.scrollTop = 0;
});
addEventListener('storage', () => { store.reload(); if (!document.querySelector('dialog[open]')) ctx.refresh(); });

const today = () => new Date().toDateString();
let drawnOn = today();
function checkDay() { if (expirePlan(structuredClone(store.state), Date.now())) ctx.save(s => { expirePlan(s, Date.now()); }); }
document.addEventListener('visibilitychange', () => {
  stayAwake();
  if (document.hidden) return log.flush();
  if (drawnOn === today()) return;
  drawnOn = today(); checkDay(); if (!document.querySelector('dialog[open]')) ctx.refresh();
});
checkDay();
draw();

navigator.serviceWorker?.register('sw.js').catch(() => {});

// Once after an update, but not in the middle of a workout
const news = changesSince(store.state.seenVersion);
if (store.state.profile.done && !store.state.active && news.length) {
  await dialog("What's new", close => [
    h('h1', null, "What's new"),
    news.map(c => [h('h2', null, `Version ${c.version}`), h('ul', { style: 'padding-left:20px' }, c.items.map(i => h('li', { style: 'margin-bottom:8px' }, i)))]),
    h('div', { class: 'gap' }, button('Close', () => close())),
  ].flat(3)).then(() => ctx.save(s => { s.seenVersion = VERSION; }));
}
if (settings.installDue(store.state)) settings.showInstall(ctx, true);
