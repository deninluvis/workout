import { bests, bmi, parseNum, toKg, fromKg, parseHeight } from '../lib/calc.js';
import { setsOf, dayKey } from '../lib/plan.js';
import { latestBody } from '../lib/store.js';
import { h, button, field, text, number, select, line, lineChart, dialog, ask, toast } from '../ui.js';
import * as show from '../format.js';

const tabs = at => h('div', { class: 'seg', style: 'margin-bottom:14px' }, h('a', { href: '#/progress', 'aria-current': at === 'ex' && 'page' }, 'Exercises'), h('a', { href: '#/body', 'aria-current': at === 'body' && 'page' }, 'Body'));
const stat = (label, value) => h('div', { class: 'card grow' }, h('div', { class: 'm' }, label), h('div', { class: 'n big', style: 'font-size:28px;margin-top:4px' }, value));

const CHART = { weight: ['Heaviest set per workout', 'kg'], body: ['Most reps per workout', 'reps'], time: ['Longest set per workout, seconds', 'secs'], cardio: ['Longest effort per workout, minutes', 'mins'] };

export function render(ctx, picked) {
  const s = ctx.state, u = s.profile.units, sessions = [...s.sessions].sort((a, b) => a.start - b.start);
  const recent = [...new Set(sessions.toReversed().flatMap(x => x.items.filter(i => i.sets.some(t => t.done)).map(i => i.ex)))];
  if (!recent.length) return [h('h1', null, 'Progress'), tabs('ex'), h('p', { class: 'card' }, 'Finish a workout and your progress for each exercise appears here.')];
  const ex = recent.includes(picked) ? picked : recent[0], kind = ctx.kindOf(ex), done = sessions.map(x => ({ start: x.start, sets: setsOf(x, ex) })).filter(x => x.sets.length);
  const b = bests(kind, done.flatMap(x => x.sets)), [label, key] = CHART[kind], points = done.map(x => ({ t: x.start, v: key === 'kg' ? fromKg(bests(kind, x.sets).kg, u) : bests(kind, x.sets)[key] }));
  const stats = { weight: () => [stat('Heaviest set', show.set(b, u)), b.max > 0 && stat('Est. one-rep max', show.kg(b.max, u))], body: () => [stat('Most reps', String(b.reps)), b.kg > 0 && stat('Most added weight', show.kg(b.kg, u))],
    time: () => [stat('Longest', `${b.secs} s`)], cardio: () => [stat('Longest time', `${b.mins} min`), b.km > 0 && stat('Longest distance', `${show.fromKm(b.km, u)} ${show.distUnit(u)}`)] };
  return [
    h('h1', null, 'Progress'), tabs('ex'),
    field('Exercise', select(recent.map(id => [id, ctx.catalog.get(id).name]), ex, { onchange: e => ctx.go('progress/' + encodeURIComponent(e.target.value)) })),
    h('div', { class: 'row gap', style: 'align-items:stretch' }, stats[kind]()),
    h('div', { class: 'card gap' }, h('div', { class: 'm' }, label + (key === 'kg' ? `, ${u}` : '')), lineChart(points, { label, format: v => (key === 'kg' ? `${v} ${u}` : key === 'secs' ? `${v} s` : key === 'mins' ? `${v} min` : show.plural(v, 'rep')) })),
    h('h2', null, 'Past sets'), h('div', { class: 'list' }, done.toReversed().slice(0, 50).map(x => h('div', null, show.day(x.start), h('div', { class: 'm' }, show.sets(x.sets, u))))),
    done.length > 50 && h('p', { class: 'm gap' }, 'Showing the latest 50. Older ones are in History.'),
  ];
}

// Opens the panel for logging weight or height. entry is an earlier one to change.
export async function logBody(ctx, entry) {
  const u = ctx.state.profile.units, last = latestBody(ctx.state), today = dayKey(Date.now());
  const saved = await dialog('Log your body', close => {
    const date = h('input', { type: 'date', value: entry?.date ?? today, max: today });
    const kg = number({ placeholder: last.kg ? 'Last: ' + fromKg(last.kg, u) : u, value: entry?.kg ? fromKg(entry.kg, u) : '' });
    const cm = text({ maxlength: 8, placeholder: last.cm ? 'Last: ' + show.height(last.cm, u) : u === 'kg' ? 'cm' : '5\'10"', value: entry?.cm ? show.height(entry.cm, u).replace(' cm', '') : '' });
    return [
      h('div', { class: 'row' }, h('h1', { style: 'margin:0' }, entry ? 'Change entry' : 'Log your body'), button('Cancel', () => close(), 'link')),
      h('p', { class: 'm', style: 'margin:6px 0 16px' }, "Type the new numbers. Leave a box empty if it hasn't changed."),
      field('Date', date), h('div', { class: 'row gap', style: 'margin-bottom:20px' }, field(`New weight, ${u}`, kg), field('New height' + (u === 'kg' ? ', cm' : ''), cm)),
      button('Save entry', async () => {
        const typed = parseNum(kg.value), w = kg.value.trim() ? (typed === null ? NaN : toKg(typed, u)) : null, t = cm.value.trim() ? parseHeight(cm.value, u) ?? NaN : null;
        if (!date.value || date.value > today) return toast('Choose today or an earlier date.');
        if (w === null && t === null) return toast('Enter a weight or a height.');
        if (w !== null && !(w >= 20 && w <= 500)) return toast('Check the weight.');
        if (t !== null && !(t >= 50 && t <= 280)) return toast('Check the height.');
        if (entry && date.value !== entry.date && ctx.state.body.some(b => b.date === date.value) && !(await ask('There is already an entry for that day. Replace it?', 'Replace'))) return;
        const ok = ctx.save(s => {
          // One entry a day. A box left empty keeps what was already logged that day.
          const was = s.body.find(b => b.date === date.value), keep = !entry && was;
          s.body = s.body.filter(b => b.date !== date.value && b.date !== entry?.date);
          s.body.push({ date: date.value, kg: w ?? (keep ? was.kg : null), cm: t ?? (keep ? was.cm : null) });
          s.body.sort((a, b) => (a.date < b.date ? -1 : 1));
        });
        if (ok) close(true);
      }),
      entry && button('Delete entry', async () => { if (await ask('Delete this entry?', 'Delete')) { ctx.save(s => { s.body = s.body.filter(b => b.date !== entry.date); }); close(true); } }, 'btn danger gap'),
    ];
  });
  if (saved) ctx.refresh();
}

let measure = 'kg';
export function body(ctx) {
  const s = ctx.state, u = s.profile.units, now = latestBody(s), value = bmi(now.kg, now.cm), t = b => new Date(b.date + 'T12:00').getTime();
  let height = null;
  const rows = s.body.map(b => { height = b.cm ?? height; return { t: t(b), kg: b.kg && fromKg(b.kg, u), cm: b.cm, bmi: b.kg && height ? Math.round(bmi(b.kg, height) * 10) / 10 : null }; });
  const points = rows.filter(r => r[measure]).map(r => ({ t: r.t, v: measure === 'cm' && u === 'lb' ? Math.round(r.cm / 2.54 * 10) / 10 : r[measure] }));
  const names = { kg: `Weight, ${u}`, cm: `Height, ${u === 'kg' ? 'cm' : 'inches'}`, bmi: 'BMI' };
  const now3 = (v, label) => h('div', null, h('div', { class: 'n big' }, v), h('div', { class: 'm' }, label));
  return [
    h('h1', null, 'Progress'), tabs('body'),
    h('div', { class: 'card' }, h('div', { class: 'm', style: 'margin-bottom:6px' }, 'Now'),
      now.kg || now.cm ? h('div', { class: 'row' }, now.kg && now3(show.kg(now.kg, u), 'weight'), now.cm && now3(show.height(now.cm, u), 'height'), value && now3(value.toFixed(1), 'BMI')) : 'Nothing logged yet.',
      s.body.length > 0 && h('div', { class: 'm', style: 'margin-top:8px' }, 'Last logged ' + show.day(t(s.body.at(-1))).replace(/^(Today|Yesterday)$/, d => d.toLowerCase()))),
    button('Log new weight or height', () => logBody(ctx), 'btn gap'),
    s.body.length > 0 && [
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Chart' }, [['kg', 'Weight'], ['cm', 'Height'], ['bmi', 'BMI']].map(([k, l]) => h('button', { type: 'button', class: 'chip', id: 'chip-' + k, 'aria-pressed': String(k === measure), onclick: () => { measure = k; ctx.refresh(); } }, l))),
      h('div', { class: 'card' }, h('div', { class: 'm' }, names[measure]), lineChart(points, { label: names[measure], format: v => (measure === 'kg' ? `${v} ${u}` : measure === 'cm' ? `${v} ${u === 'kg' ? 'cm' : 'in'}` : String(v)) })),
      h('h2', null, 'Past entries'), h('div', { class: 'list' }, s.body.toReversed().slice(0, 100).map(b => line(show.day(t(b)), [b.kg && show.kg(b.kg, u), b.cm && show.height(b.cm, u)].filter(Boolean).join(', '), button('Edit', () => logBody(ctx, b), 'link', { 'aria-label': 'Edit ' + show.day(t(b)) })))),
    ],
  ];
}
