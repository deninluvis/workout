import { restorePicker } from './settings.js';
import { parseNum, toKg, parseHeight } from '../lib/calc.js';
import { VERSION } from '../lib/changes.js';
import { dayKey } from '../lib/plan.js';
import { h, button, field, text, number, select, seg, toast } from '../ui.js';

const SEX = [['', 'Not set'], ['f', 'Female'], ['m', 'Male']];

// Shared by the one-time setup and Settings > Profile
export function profileForm(state, { body }) {
  const p = state.profile;
  let units = p.units, goal = p.goal;
  const name = text({ value: p.name, maxlength: 60, autocomplete: 'given-name' });
  const kg = number(), cm = text({ maxlength: 8 });
  const hint = () => { kg.placeholder = units; cm.placeholder = units === 'kg' ? 'cm' : '5\'10"'; };
  hint();
  const age = number({ inputmode: 'numeric', placeholder: 'years', maxlength: 3, value: p.birthYear ? new Date().getFullYear() - p.birthYear : '' });
  const sex = select(SEX, p.sex ?? '');
  const el = [
    field('Your name', name),
    h('h2', null, 'Units'), seg('Units', [['kg', 'kg, cm'], ['lb', 'lb, ft']], units, v => { units = v; hint(); }),
    body && h('div', { class: 'row gap' }, field('Weight', kg), field('Height', cm)),
    h('div', { class: 'row gap' }, field('Age', age), field('Sex (optional)', sex)),
    h('p', { class: 'm', style: 'margin-top:10px' }, 'Height, age and sex only improve the calorie estimate.'),
    h('h2', null, 'Workouts per week'), seg('Workouts per week', [1, 2, 3, 4, 5, 6, 7].map(n => [n, String(n)]), goal, v => { goal = v; }),
  ];
  // Returns a function that applies the form, or null after explaining what is wrong
  function read() {
    const wrong = (input, message) => { toast(message); input.focus(); return null; };
    const years = parseNum(age.value), weight = parseNum(kg.value), height = parseHeight(cm.value, units);
    if (age.value.trim() && !(years >= 5 && years <= 110)) return wrong(age, 'Check your age.');
    const inKg = weight === null ? null : toKg(weight, units);
    if (kg.value.trim() && !(inKg >= 20 && inKg <= 500)) return wrong(kg, 'Check your weight.');
    if (cm.value.trim() && !(height >= 50 && height <= 280)) return wrong(cm, units === 'kg' ? 'Check your height, in cm.' : 'Check your height, like 5\'10".');
    return s => {
      Object.assign(s.profile, { done: true, name: name.value.trim(), units, goal, sex: sex.value || null, birthYear: years ? new Date().getFullYear() - Math.round(years) : null });
      if (inKg || height) s.body.push({ date: dayKey(Date.now()), kg: inKg, cm: height });
    };
  }
  return { el, read };
}

export function render(ctx) {
  const form = profileForm(ctx.state, { body: true });
  const finish = change => { if (ctx.save(s => { change(s); s.seenVersion = VERSION; })) { navigator.storage?.persist?.(); ctx.go('home'); } };
  return [
    h('h1', null, "Let's set up your app"),
    h('p', { class: 'm', style: 'font-size:calc(16 * var(--px));margin-bottom:20px' }, 'This stays on your phone. You can change it later in Settings.'),
    h('div', { class: 'card', style: 'margin-bottom:20px' }, h('p', { style: 'margin-bottom:12px' }, 'Used this app before? Bring your workouts and history back.'), restorePicker(ctx, ['btn soft', 'Restore a backup'])),
    form.el,
    button('Get started', () => { const change = form.read(); if (change) finish(change); }, 'btn', { style: 'margin-top:26px' }),
    button('Skip for now', () => finish(s => { s.profile.done = true; }), 'btn soft gap'),
    h('p', { style: 'text-align:center;margin-top:10px' }, h('a', { class: 'link', href: 'about.html' }, 'About this app')),
  ];
}
