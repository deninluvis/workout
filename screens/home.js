import { bmi, healthyRange, restingKcal, fromKg } from '../lib/calc.js';
import { lastWorkout, todaysWorkout, weekSummary, weekStreak, backupDue, latestBest, bodyFacts, dayKey, addDays } from '../lib/plan.js';
import { h, svg, icon, button, line, best } from '../ui.js';
import * as show from '../format.js';
import { logBody } from './progress.js';
import { backUp } from './settings.js';

const greeting = hour => (hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');

export function bmiScale(value) {
  const W = 340, x = v => (Math.min(40, Math.max(15, v)) - 15) / 25 * W, bands = [[15, 18.5, 'Under'], [18.5, 25, 'Healthy'], [25, 30, 'Over'], [30, 40, 'Obese']];
  const here = bands.find(b => value < b[1]) ?? bands[3];
  return svg('svg', { class: 'scale', viewBox: `0 0 ${W} 72`, role: 'img', 'aria-label': `BMI ${value.toFixed(1)}, in the ${here[2].toLowerCase()} range` },
    bands.map(([a, b, name]) => svg('rect', { x: x(a), y: 14, width: x(b) - x(a) - (b < 40 ? 2 : 0), height: 12, rx: 4, style: name === 'Healthy' ? 'fill:var(--blue);opacity:.45' : 'fill:var(--line)' })),
    [18.5, 25, 30].map(v => svg('text', { x: x(v), y: 46, 'text-anchor': 'middle' }, String(v))),
    bands.map(b => svg('text', { x: (x(b[0]) + x(b[1])) / 2, y: 66, 'text-anchor': 'middle', class: b === here ? 'strong' : '' }, b[2])),
    svg('rect', { x: Math.min(W - 6, Math.max(0, x(value) - 3)), y: 7, width: 6, height: 26, rx: 3, style: 'fill:var(--ink);stroke:var(--card);stroke-width:2' }));
}

function todayCard(ctx, now) {
  const s = ctx.state;
  if (s.active) return h('div', { class: 'card' }, h('div', { class: 'm' }, 'Workout in progress'), h('div', { class: 'n big' }, s.active.name), h('div', { class: 'gap' }, button('Resume workout', () => ctx.go('log'))));
  const w = s.workouts.find(w => w.id === todaysWorkout(s, now));
  const again = !w && s.plan.kind !== 'day' ? lastWorkout(s, ctx.common) : null, shown = w ?? again, open = () => ctx.go('preview/' + encodeURIComponent(shown.id));
  const doneToday = s.sessions.some(x => dayKey(x.start) === dayKey(now) && (!w || x.workoutId === w.id));
  return h('div', { class: 'card' },
    h('div', { class: 'm' }, doneToday && s.plan.kind !== 'order' ? 'Done today' : w || s.plan.kind === 'day' ? "Today's plan" : 'Ready to train?'),
    h('div', { class: 'n big' }, shown ? shown.name : s.plan.kind === 'day' ? 'Rest day' : 'Pick any workout'),
    shown && h('div', { class: 'm' }, `${again ? 'Your last workout, ' : ''}${show.plural(shown.items.length, 'exercise')}, ${show.time(s, shown)}`),
    h('div', { class: 'gap' }, shown ? [button(w ? 'Start workout' : 'Repeat last workout', open), button('Choose another', () => ctx.go('workouts'), 'btn soft gap')] : button('Choose a workout', () => ctx.go('workouts'))));
}

function weekCard(s, now) {
  const w = weekSummary(s, now), streak = weekStreak(s, now), today = (new Date(now).getDay() + 6) % 7, names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const said = { done: 'done', plan: 'planned', rest: 'rest', none: 'no workout' };
  return [
    h('div', { class: 'row' }, h('h2', null, 'This week'), h('span', { class: 'm', style: 'margin-top:14px' }, `${w.count} of ${show.plural(s.profile.goal, 'workout')}`)),
    h('div', { class: 'card' },
      h('div', { class: 'week' }, w.days.map((d, i) => h('div', { class: i === today && 'now', role: 'img', 'aria-label': `${names[i]}: ${said[d]}` }, h('b', null, names[i][0]), h('div', { class: 'day ' + d }, d === 'done' ? icon('tick', 18) : d === 'plan' ? null : '–')))),
      h('div', { class: 'row split' }, h('div', null, h('div', { class: 'n' }, show.mins(w.mins)), h('div', { class: 'm' }, 'active time')),
        h('div', { class: 'right' }, h('div', { class: 'n' }, w.kcal === null ? 'Not set' : show.kcal(w.kcal)), h('div', { class: 'm' }, w.kcal === null ? 'log weight for calories' : 'estimated burn'))),
      streak > 1 && h('p', { class: 'split' }, `${streak} weeks in a row at your goal`)),
  ];
}

function bodyCard(ctx, now) {
  const s = ctx.state, u = s.profile.units, facts = bodyFacts(s, now), value = bmi(facts.kg, facts.cm), rest = restingKcal(facts), adult = facts.age === null || facts.age >= 20;
  const then = s.body.findLast(b => b.kg && b.date <= addDays(dayKey(now), -7)), diff = then && facts.kg ? Math.round((fromKg(facts.kg, u) - fromKg(then.kg, u)) * 10) / 10 : 0;
  const since = then && (then.date >= addDays(dayKey(now), -10) ? 'a week ago' : 'on ' + show.day(new Date(then.date + 'T12:00').getTime()));
  const change = diff ? `${Math.abs(diff)} ${u} ${diff < 0 ? 'less' : 'more'} than ${since}` : null;
  const range = facts.cm && healthyRange(facts.cm).map(k => (u === 'lb' ? Math.round(k * 2.2046226) : Math.round(k)));
  return [
    h('div', { class: 'row' }, h('h2', null, 'My body'), button('Log weight', () => logBody(ctx), 'link', { style: 'margin-top:14px' })),
    h('div', { class: 'card' },
      !facts.kg && h('p', { class: 'm' }, 'Log your weight to see calories' + (facts.cm ? ' and BMI.' : '. Add your height to see BMI.')),
      facts.kg && h('div', { class: 'row' }, value && h('div', null, h('div', { class: 'm' }, 'BMI'), h('div', { class: 'n big' }, value.toFixed(1))),
        h('div', { class: value && 'right' }, h('div', { class: 'n' }, show.kg(facts.kg, u)), change && h('div', { class: 'm' }, change))),
      facts.kg && !facts.cm && h('p', { class: 'm', style: 'margin-top:6px' }, 'Add your height to see your BMI.'),
      value && adult && bmiScale(value),
      ((adult && value) || rest) && h('div', { class: 'row split' },
        adult && range && h('div', null, h('div', { class: 'n' }, `${range[0]} to ${range[1]} ${u}`), h('div', { class: 'm' }, 'healthy range, your height')),
        rest && h('div', { class: 'right' }, h('div', { class: 'n' }, `about ${(Math.round(rest / 10) * 10).toLocaleString()} kcal`), h('div', { class: 'm' }, 'burned a day at rest'))),
      value && h('p', { class: 'm', style: 'margin-top:12px' }, adult ? "BMI can't tell muscle from fat, so it can read high if you lift. These are general estimates, not medical advice." : 'Adult BMI ranges do not apply under 20.')),
  ];
}

export function render(ctx) {
  const now = Date.now(), s = ctx.state, top = latestBest(s, ctx.kindOf);
  return [
    h('div', { class: 'm', style: 'font-size:calc(16 * var(--px))' }, new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })),
    h('h1', null, greeting(new Date(now).getHours()) + (s.profile.name ? ', ' + s.profile.name : '')),
    todayCard(ctx, now),
    backupDue(s, now) && h('div', { class: 'card gap row' }, h('p', { class: 'grow' }, 'No backup for 30 days. Your log is only on this phone.'), button('Back up now', () => backUp(ctx), 'btn soft small')),
    weekCard(s, now), bodyCard(ctx, now),
    top && [h('h2', null, 'Latest improvement'), h('a', { class: 'card', style: 'display:block', href: '#/progress/' + encodeURIComponent(top.ex) }, line(ctx.catalog.get(top.ex).name, show.best(top, s.profile.units), best()))],
  ];
}
