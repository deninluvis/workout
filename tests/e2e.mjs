// Browser run-through of the main flows: node tests/e2e.mjs [screenshot folder]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2], tmp = mkdtempSync(path.join(tmpdir(), 'workout-'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
// Served under a subpath, like GitHub Pages
const server = createServer(async (req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/workout\//, '/');
  try { const body = await readFile(path.join(root, p === '/' ? 'index.html' : p)); res.writeHead(200, { 'content-type': types[path.extname(p === '/' ? '.html' : p)] ?? 'text/html' }).end(body); } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/workout/`;
const browser = await chromium.launch();
const problems = [];
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// Opened from the Home Screen icon, unless a page is asked for
async function person({ page: inBrowser, ...opts } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, deviceScaleFactor: shots ? 2 : 1, ...opts });
  if (!shots) await context.route('https://raw.githubusercontent.com/**', r => r.fulfill({ body: PIXEL, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }));
  if (!inBrowser) await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  context.setDefaultTimeout(4000);
  const page = await context.newPage();
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET/.test(m.text())) problems.push(m.text()); });
  await page.goto(url);
  const b = (name, o = {}) => page.getByRole('button', { name, exact: true, ...o });
  const row = name => page.locator('main').getByRole('link', { name: new RegExp('^' + name) });
  return { context, page, b, row, start: async name => { await row(name).click(); await b('Start').click(); }, finish: async () => { await page.getByRole('link', { name: 'All exercises' }).click(); await b('Finish workout').click(); },
     text: () => page.locator('body').innerText(), tab: n => page.locator('#tabs').getByRole('link', { name: n, exact: true }).click(),
    shot: async n => { if (shots) { mkdirSync(shots, { recursive: true }); await page.waitForTimeout(700); await page.screenshot({ path: path.join(shots, n + '.png') }); } } };
}
async function setup(p, name, kg = '75', cm = '178') {
  await p.page.getByLabel('Your name').fill(name);
  await p.page.getByLabel('Weight').fill(kg); await p.page.getByLabel('Height').fill(cm); await p.page.getByLabel('Age').fill('32');
  await p.b('Get started').click();
}
async function has(p, ...parts) { for (const t of parts) await p.page.getByText(t).first().waitFor({ timeout: 4000 }).catch(() => { throw new Error('missing on page: ' + t); }); }
const state = p => p.page.evaluate(() => JSON.parse(localStorage.getItem('workout')).state);
const seed = (p, fn, arg) => p.page.evaluate(([src, arg]) => { const s = JSON.parse(localStorage.getItem('workout')); (0, eval)(`(${src})`)(s.state, arg); s.rev++; localStorage.setItem('workout', JSON.stringify(s)); }, [fn.toString(), arg]).then(() => p.page.reload());
async function download(p, click) { const [d] = await Promise.all([p.page.waitForEvent('download'), click()]); const f = path.join(tmp, Math.random() + '.json'); await d.saveAs(f); return f; }

const tests = {
  async 'setup and home'() {
    const p = await person();
    await p.shot('01-setup');
    await setup(p, 'Alex', '22,5'); // decimal comma is a number, 22.5 kg is allowed
    assert.equal((await state(p)).body[0].kg, 22.5);
    await seed(p, s => { s.body[0].kg = 75; });
    await has(p, /Good (morning|afternoon|evening|night), Alex/, '23.7', '59 to 79 kg');
    const q = await person(); await q.b('Skip for now').click();
    await has(q, /^Good (morning|afternoon|evening|night)$/); assert.ok(!(await q.text()).includes('BMI\n'));
    const lb = await person(); await lb.b('lb, ft').click(); await setup(lb, 'Lee', '165', "5'10"); await has(lb, '165 lb'); await lb.tab('Progress'); await lb.page.getByRole('link', { name: 'Body', exact: true }).click(); await has(lb, '165 lb', '5\'10"');
    const x = await person(); await setup(x, '<img src=x onerror=alert(1)>'); await has(x, /<img src=x/); assert.equal(await x.page.locator('img[src=x]').count(), 0);
    const y = await person(); await y.page.getByLabel('Weight').fill('900'); await y.b('Get started').click(); await has(y, /weight/i); assert.equal((await y.page.getByLabel('Your name').count()), 1);
  },
  async 'create, log, resume, finish'() {
    const p = await person(); await setup(p, 'Alex');
    await p.tab('Workouts'); await has(p, 'Common workouts', 'Gym legs');
    await p.b('Create new workout').click();
    await p.page.getByLabel('Workout name').fill('Home push day');
    for (const n of ['Dumbbell Bench Press', 'Pushups']) {
      await p.b('Add exercise').click(); await p.page.getByLabel('Search exercises').fill(n); await p.shot('03-picker');
      await p.page.getByRole('button', { name: new RegExp('^Add ' + n + '$') }).click();
    }
    await p.page.getByLabel('Move Pushups', { exact: true }).press('ArrowUp'); await p.shot('04-create');
    await p.b('Save workout').click(); await has(p, 'Home push day');
    const w = (await state(p)).workouts[0]; assert.deepEqual(w.items.map(i => i.ex), ['Pushups', 'Dumbbell_Bench_Press']);
    await p.row('Home push day').click(); await has(p, '3 sets of 10 reps'); await p.shot('23-preview'); await p.b('Start').click();
    await has(p, 'Set 1 of 3', 'Do this 10 times.'); await p.page.getByRole('link', { name: 'All exercises' }).click(); await p.b(/^Dumbbell Bench Press/).click();
    const kg = p.page.getByLabel('Dumbbell Bench Press set 1 kg'), reps = p.page.getByLabel('Dumbbell Bench Press set 1 reps');
    await kg.fill('22,5'); await reps.fill('10'); await p.b('Set done').click();
    await has(p, 'Rest', 'Dumbbell Bench Press, set 2 of 3', /Last set: 22.5 kg × 10/); await p.shot('24-rest');
    await p.page.reload(); await p.page.getByRole('link', { name: 'Home', exact: true }).click(); await has(p, 'Workout in progress'); await p.b('Resume workout').click();
    await p.b('Start next set').click(); assert.equal(await p.page.getByLabel('Dumbbell Bench Press set 2 kg').inputValue(), '22.5', 'the weight carries over');
    await p.b('Change sets').click(); assert.equal(await kg.inputValue(), '22.5'); assert.equal(await p.b('Dumbbell Bench Press set 1 done').getAttribute('aria-pressed'), 'true'); await p.b('Done').click(); await has(p, 'Set 2 of 3');
    await p.page.getByRole('link', { name: 'All exercises' }).click(); await has(p, '1 of 3 sets done', 'Not started'); await p.shot('25-all-exercises'); await p.b('Finish workout').click(); await has(p, 'How hard was it?');
    await p.page.getByLabel('Minutes', { exact: true }).fill('300'); await p.b('Save workout').click(); await has(p, /300 minutes/); await p.b('Cancel').click();
    await p.page.getByLabel('Minutes', { exact: true }).fill('48'); await p.shot('06-finish'); await p.b('Save workout').click();
    const s = (await state(p)).sessions[0]; assert.equal(s.mins, 48); assert.ok(s.kcal > 200); assert.equal(s.items.length, 1); assert.equal((await state(p)).active, null);
    // second time shows last numbers, and beating them is a best
    await seed(p, s => { s.sessions[0].start -= 864e5; });
    await p.tab('Workouts'); await p.start('Home push day'); await p.page.getByRole('link', { name: 'All exercises' }).click(); await p.b(/^Dumbbell Bench Press/).click(); await has(p, /Last time: 22.5 kg × 10/);
    assert.equal(await kg.inputValue(), '22.5'); await p.b('More weight').click(); assert.equal(await kg.inputValue(), '25'); await p.shot('05-logging'); await p.b('Set done').click();
    await p.finish(); await has(p, 'Personal best'); await p.b('Save workout').click(); await has(p, 'Latest improvement');
    // a workout can be cancelled from every screen, but asks twice
    await p.tab('Workouts'); await p.b('Start an empty workout').click(); await p.b('Cancel workout').click(); await p.b('Keep going').click(); assert.ok((await state(p)).active);
    await p.b('Cancel workout').click(); await p.b('Yes, cancel it').click(); await p.b('Yes, delete it').click(); await has(p, 'This week'); assert.equal((await state(p)).active, null);
  },
  async 'own exercise, time and cardio'() {
    const p = await person(); await setup(p, 'Alex'); await p.tab('Workouts'); await p.b('Start an empty workout').click();
    await p.b('Add exercise').click(); await p.b('Create my own exercise').click(); await p.page.getByLabel('Exercise name').fill('Garden sprint'); await p.page.getByLabel('What to record').selectOption('cardio'); await p.b('Save exercise').click();
    await p.page.getByLabel('Garden sprint set 1 min').fill('31'); await p.page.getByLabel('Garden sprint set 1 km').fill('5.2'); await p.b('Set done').click(); await has(p, 'Save your workout', 'Not saved yet'); await p.b('Save workout').click();
    const s = (await state(p)).sessions[0]; assert.deepEqual([s.items[0].sets[0].mins, s.items[0].sets[0].km], [31, 5.2]);
  },
  async 'history and progress'() {
    const p = await person(); await setup(p, 'Alex');
    await seed(p, s => { const day = 864e5, now = Date.now(); s.body = [];
      for (let i = 9; i >= 0; i--) { const d = new Date(now - i * 7 * day - (i ? 0 : day)); s.body.push({ date: d.toLocaleDateString('sv'), kg: 75 + i * 0.35, cm: i === 9 ? 178 : null });
        s.sessions.push({ id: 's' + i, name: 'Home push day', workoutId: null, start: +d - day, mins: 45, effort: 'moderate', kcal: 225, items: [{ ex: 'Dumbbell_Bench_Press', rest: 90, sets: [{ kg: 15 + Math.floor((9 - i) / 2) * 2.5, reps: 9, done: true }] }] }); } });
    await p.tab('Progress'); await p.shot('07-history'); await p.page.getByRole('link', { name: /Home push day/ }).first().click();
    await p.page.getByLabel('Dumbbell Bench Press set 1 kg').fill('30'); await p.page.getByLabel('Dumbbell Bench Press set 1 kg').blur();
    await p.b('Delete workout').click(); await p.b('Cancel').click(); assert.equal((await state(p)).sessions.length, 10);
    await p.tab('Progress'); await p.page.getByRole('link', { name: 'Exercises', exact: true }).click(); await has(p, '30 kg × 9'); await p.shot('08-progress');
    await p.page.getByRole('link', { name: 'Body', exact: true }).click(); assert.equal(await p.page.locator('main input').count(), 0, 'body card only shows');
    await p.b('Log new weight or height').click(); await p.shot('10-log-body'); await p.page.getByLabel('New weight').fill('74,2'); await p.b('Save entry').click(); await has(p, '74.2 kg', '178 cm');
    const n = (await state(p)).body.length; await p.b('Log new weight or height').click(); await p.page.getByLabel('New weight').fill('74'); await p.b('Save entry').click(); await has(p, '74 kg');
    assert.equal((await state(p)).body.length, n); await p.shot('09-body');
    await p.tab('Home'); await p.shot('02-home');
    await p.tab('Progress'); await p.page.getByRole('link', { name: /Home push day/ }).first().click(); await p.b('Do it again').click(); assert.equal((await state(p)).active.items[0].ex, 'Dumbbell_Bench_Press');
  },
  async 'units, sharing and backup'() {
    const p = await person(); await setup(p, 'Sam');
    const item = { ex: 'Pushups', sets: 3, reps: '10', secs: null, rest: 60 };
    await seed(p, (s, item) => { s.workouts = [{ id: 'a', name: 'Upper A', note: '', items: [item] }, { id: 'b', name: 'Lower A', note: '', items: [item] }]; s.body[0].kg = 60; }, item);
    await p.tab('Settings'); await p.shot('11-settings'); await p.page.getByRole('link', { name: /Profile/ }).click(); await p.b('lb, ft').click(); assert.equal(await p.page.getByLabel('Your name').inputValue(), 'Sam');
    await p.tab('Home'); await has(p, '132.3 lb'); assert.equal((await state(p)).body[0].kg, 60);
    await p.tab('Settings'); await p.page.getByRole('link', { name: /Share my workouts/ }).click(); const file = await download(p, () => p.b('Make file').click());
    const q = await person(); await setup(q, 'Kim'); await q.tab('Settings'); await q.page.getByRole('link', { name: /Import a file/ }).click(); await q.page.getByLabel('Choose a file').setInputFiles(file);
    await q.page.getByRole('checkbox', { name: /Lower A/ }).uncheck(); await q.b('Add 1 workout').click(); await has(q, 'Upper A'); assert.deepEqual((await state(q)).workouts.map(w => w.name), ['Upper A']);
    await p.tab('Settings'); const backup = await download(p, () => p.b(/Back up everything/, { exact: false }).click()); const before = await state(p);
    const r = await person(); await r.b('Skip for now').click(); await r.tab('Settings'); await r.page.getByLabel('Restore a backup').setInputFiles(file); await has(r, /not a backup/i);
    await r.page.getByLabel('Restore a backup').setInputFiles(backup); await has(r, /replace/i); await r.b('Restore').click(); await has(r, /Sam/); const after = await state(r); assert.deepEqual(after.workouts, before.workouts); assert.deepEqual(after.body, before.body);
    const junk = path.join(tmp, 'junk.json'); writeFileSync(junk, '{oops'); await q.tab('Settings'); await q.page.getByRole('link', { name: /Import a file/ }).click(); await q.page.getByLabel('Choose a file').setInputFiles(junk); await has(q, /not a workout file/i);
  },
  async 'trainer program reaches a client'() {
    const t = await person(); await setup(t, 'Sam'); const own = await state(t);
    await t.tab('Settings'); await t.page.getByRole('link', { name: /Client programs/ }).click(); await t.b('Create new program').click();
    await t.page.getByLabel('Program name').fill('Beginner strength'); await t.page.getByLabel('Client', { exact: true }).fill('Maya'); await t.page.getByLabel('Weeks').fill('6'); await t.page.getByLabel('Message to client').fill('Start light.');
    await t.page.getByLabel('Monday').selectOption({ label: 'Build a new workout' });
    await t.page.getByLabel('Workout name').fill('Full body A'); await t.b('Add exercise').click(); await t.page.getByLabel('Search exercises').fill('Bodyweight Squat'); await t.page.getByRole('button', { name: 'Add Bodyweight Squat', exact: true }).click(); await t.b('Save workout').click();
    for (const d of ['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) await t.page.getByLabel(d).selectOption({ label: 'Full body A' });
    await t.shot('13-program'); await t.b('Save program').click(); await has(t, 'Beginner strength'); await t.shot('12-client-programs');
    const file = await download(t, () => t.b('Send Beginner strength').click());
    const s = await state(t); assert.deepEqual([s.workouts, s.plan, s.sessions], [own.workouts, own.plan, own.sessions]); assert.ok(s.programs[0].sent);
    const c = await person(); await setup(c, 'Maya'); await c.tab('Settings'); await c.page.getByRole('link', { name: /Import a file/ }).click(); await c.page.getByLabel('Choose a file').setInputFiles(file);
    await has(c, 'Start light.', /6 week program from Sam/); await c.b('Today').click(); await c.shot('14-client-import'); await c.b('Use as my plan').click(); await has(c, "Today's plan", 'Full body A');
    await c.tab('Workouts'); await has(c, 'From your trainer Sam', 'Beginner strength'); assert.equal(await c.page.getByRole('heading', { name: 'My workouts' }).count(), 0); await c.shot('33-from-trainer');
    await c.row('Full body A').click(); await has(c, 'From your trainer Sam'); await c.shot('34-trainer-preview'); await c.page.getByRole('link', { name: 'Workouts', exact: true }).click();
    // sent again: replaces, says so, and does not add a second copy
    await c.tab('Settings'); await c.page.getByRole('link', { name: /Import a file/ }).click(); await c.page.getByLabel('Choose a file').setInputFiles(file); await has(c, /You already have this program/); await c.shot('35-newer-version'); await c.b('Only save the workouts').click(); await has(c, 'From your trainer Sam'); assert.equal((await state(c)).workouts.length, 1);
    await c.page.getByRole('link', { name: /My plan/ }).click(); await c.shot('15-plan'); await c.b('Go back to my own plan').click(); assert.equal((await state(c)).plan.kind, 'none'); assert.equal((await state(c)).workouts.length, 1);
  },
  async 'plan by day and in order, delete clears it'() {
    const p = await person(); await setup(p, 'Alex'); const item = { ex: 'Pushups', sets: 1, reps: '10', secs: null, rest: 0 };
    await seed(p, (s, item) => { s.workouts = ['A', 'B'].map(n => ({ id: n, name: 'Day ' + n, note: '', items: [item] })); }, item);
    await p.tab('Workouts'); await p.page.getByRole('link', { name: /My plan/ }).click(); await p.b('In order').click();
    for (const n of ['Day A', 'Day B']) await p.page.getByLabel('Add a workout to the order').selectOption({ label: n });
    await p.tab('Workouts'); await p.shot('16-choose'); await p.tab('Home'); await has(p, 'Day A'); await p.b('Start workout').click(); await has(p, '1 set of 10 reps'); await p.b('Start').click(); await p.b('Set done').click(); await p.b('Save workout').click(); await has(p, 'Day B');
    await p.tab('Workouts'); await p.row('Day B').click(); await p.b('Delete').click(); await p.b('Delete workout').click(); await has(p, 'Common workouts'); assert.equal(await p.row('Day B').count(), 0); assert.deepEqual((await state(p)).plan.order, ['A']);
  },
  async 'nothing typed is lost'() {
    const p = await person(); await setup(p, 'Alex'); await p.tab('Workouts'); await p.start('Dumbbell full body');
    const kg = n => p.page.getByLabel(`Dumbbell Lunges set ${n} kg`), press = n => p.b(n).evaluate(e => e.click()); // a tap that does not move focus, as on iPhone
    await has(p, 'Do this 10 times.'); await p.b('Less weight').click(); assert.equal(await kg(1).inputValue(), '');
    await kg(1).pressSequentially('37,5'); await p.b('More weight').evaluate(e => e.click()); await p.page.waitForTimeout(400); await press('Set done'); await p.b('Change').click(); assert.equal(await kg(1).inputValue(), '40'); assert.equal(await kg(2).inputValue(), '40');
    await kg(3).fill('42'); await p.page.locator('#add-0').evaluate(e => e.click()); assert.equal(await kg(3).inputValue(), '42'); assert.equal(await kg(4).inputValue(), '42');
    await p.b('Done').click(); await p.b('Start next set').click(); await p.finish(); await p.b('Save workout').click();
    await p.tab('Progress'); await p.page.getByRole('link', { name: /Dumbbell full body/ }).click(); await kg(1).click(); await p.page.keyboard.type('50');
    await p.page.getByLabel('Dumbbell Lunges set 1 reps').click(); await p.page.keyboard.type('12'); await p.page.locator('#add-0').click(); await p.page.getByLabel('Minutes', { exact: true }).fill('45'); await p.tab('Home');
    const s = (await state(p)).sessions[0], first = s.items[0].sets[0]; assert.deepEqual([first.kg, first.reps, s.mins], [50, 12, 45]); assert.equal(s.items[0].sets.length, 2);
  },
  async 'leaving an editor asks first'() {
    const p = await person(); await setup(p, 'Alex'); await p.tab('Workouts'); await p.b('Create new workout').click(); await p.page.getByLabel('Workout name').fill('Draft');
    await p.page.goBack(); await has(p, /Discard your changes/); await p.b('Keep editing').click(); assert.equal(await p.page.getByLabel('Workout name').inputValue(), 'Draft');
    await p.page.keyboard.press('Escape'); await p.b('Keep editing').click(); await p.b('Cancel').click(); await p.b('Discard changes').click(); await p.page.getByLabel('Workout name').waitFor({ state: 'detached' }); await has(p, 'Common workouts');
    await p.b('Create new workout').click(); await p.b('Cancel').click(); await p.page.getByLabel('Workout name').waitFor({ state: 'detached' });
    await p.row('Core').click(); await has(p, 'Side Bridge'); await p.page.goBack(); await has(p, 'Common workouts');
  },
  async 'full storage is never called saved'() {
    const p = await person(); await setup(p, 'Alex'); await p.tab('Workouts'); await p.start('Core'); await p.b('Set done').click(); await p.finish();
    await p.page.evaluate(() => { window.real = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); }; });
    await p.b('Save workout').click(); await has(p, /Could not save/); await p.page.waitForTimeout(100); assert.ok(!(await p.text()).includes('Workout saved'));
    await p.page.evaluate(() => { Storage.prototype.setItem = window.real; }); await p.b('Save workout').click(); await has(p, 'This week'); assert.equal((await state(p)).sessions.length, 1);
  },
  async 'body log details'() {
    const p = await person(); await p.b('lb, ft').click(); await setup(p, 'Lee', '164', '5\u201910\u201d');
    await seed(p, s => { s.body.unshift({ date: new Date(Date.now() - 90 * 864e5).toLocaleDateString('sv'), kg: 165 / 2.2046226218, cm: null }); });
    await has(p, /^1 lb less than on /); await p.tab('Progress'); await p.page.locator('main').getByRole('link', { name: 'Body' }).click();
    await p.page.getByRole('button', { name: /^Edit/ }).last().click(); await p.page.getByLabel('Date').fill(new Date().toLocaleDateString('sv')); await p.b('Save entry').click(); await has(p, /already an entry/); await p.b('Cancel').last().click(); assert.equal((await state(p)).body.length, 2);
  },
  async 'whats new after an update'() {
    const p = await person(), top = async l => (await l.boundingBox()).y; assert.ok(await top(p.b('lb, ft')) < await top(p.page.getByLabel('Weight')), 'units come first'); await setup(p, 'Alex'); await p.page.reload(); await has(p, 'This week'); assert.equal(await p.page.locator('dialog').count(), 0, 'not shown to new people');
    await seed(p, s => { delete s.seenVersion; }); await has(p, "What's new", 'Version 1.8.1'); await p.shot('17-whats-new'); await p.b('Close').click();
    await p.page.reload(); await has(p, 'This week'); await p.page.waitForTimeout(200); assert.equal(await p.page.locator('dialog').count(), 0, 'shown once');
    await p.tab('Settings'); await has(p, 'Version 1.8.1'); const link = p.page.getByRole('link', { name: /Change log/ }); assert.equal(await link.getAttribute('href'), 'https://github.com/deninluvis/workout/blob/main/CHANGELOG.md');
    await link.scrollIntoViewIfNeeded(); await p.shot('18-version');
  },
  async 'menu stays at the bottom'() {
    const p = await person(); await setup(p, 'Alex');
    for (const n of ['Home', 'Progress', 'Workouts', 'Settings', 'Progress']) {
      await p.tab(n); await p.page.mouse.move(200, 400); await p.page.mouse.wheel(0, 900); await p.page.waitForTimeout(150);
      // The page itself must never scroll: that is what makes Safari shrink its address bar and misplace the menu
      assert.deepEqual(await p.page.evaluate(() => [scrollY, document.documentElement.scrollHeight - innerHeight, document.getElementById('tabs').getBoundingClientRect().bottom - innerHeight]), [0, 0, 0], n);
    }
    await p.tab('Settings'); await has(p, 'Version'); await p.page.getByText(/^Version/).scrollIntoViewIfNeeded();
    const gap = await p.page.evaluate(() => document.getElementById('tabs').getBoundingClientRect().top - [...document.querySelectorAll('main a')].at(-1).getBoundingClientRect().bottom); assert.ok(gap >= 0 || await p.page.evaluate(() => { const m = document.querySelector('main'); m.scrollTo(0, 1e6); return document.getElementById('tabs').getBoundingClientRect().top >= [...m.querySelectorAll('a')].at(-1).getBoundingClientRect().bottom; }));
    await seed(p, s => { s.sessions = [{ id: 'long', name: 'Long', workoutId: null, start: Date.now(), mins: 30, effort: 'moderate', kcal: null, items: ['Pushups', 'Plank', 'Barbell_Squat', 'Leg_Press', 'Face_Pull'].map(ex => ({ ex, rest: null, sets: Array(3).fill({ kg: null, reps: 5, secs: 5, mins: null, km: null, done: true }) })) }]; });
    await p.tab('Progress'); await p.row('Long').click(); await p.page.locator('#add-3').scrollIntoViewIfNeeded(); const before = await p.page.evaluate(() => document.querySelector('main').scrollTop);
    assert.ok(before > 0); await p.page.locator('#add-3').click(); assert.ok(Math.abs(await p.page.evaluate(() => document.querySelector('main').scrollTop) - before) < 5, 'adding a set keeps the place');
  },
  async 'notes, screen and beep'() {
    const p = await person();
    await p.context.addInitScript(() => {
      window.locks = 0; window.beeps = 0;
      Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { locks++; return { release: async () => { locks--; } }; } } });
      const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { beeps++; return start.apply(this, a); };
    });
    await p.page.reload(); await setup(p, 'Alex'); await seed(p, s => { s.profile.rest = 1; });
    const awake = () => p.page.evaluate(() => locks), beeps = () => p.page.evaluate(() => beeps);
    await seed(p, s => { s.workouts = [{ id: 'w1', name: 'Quick', note: '', items: [{ ex: 'Pushups', sets: 3, reps: '10', secs: null, rest: null }] }]; });
    await p.tab('Workouts'); await p.start('Quick'); await has(p, 'Set 1 of 3'); await p.page.waitForTimeout(50);
    assert.equal(await awake(), 1); await p.b('Set done').click(); await p.page.waitForTimeout(1800); assert.ok(await beeps() > 0, 'beeps when rest ends'); assert.equal(await awake(), 1, 'one lock, however often the page redraws');
    await has(p, 'Rest is over'); await p.b('Start next set').click(); await has(p, 'Set 2 of 3'); await p.page.getByRole('link', { name: 'All exercises' }).click(); assert.equal(await awake(), 1);
    await p.page.getByLabel('Note for next time').pressSequentially('Seat height 4'); await p.shot('19-note'); await p.page.waitForTimeout(400); await p.b('Finish workout').evaluate(e => e.click()); assert.equal(await p.page.getByLabel('Note for next time').inputValue(), 'Seat height 4'); await p.page.getByLabel('Note for next time').fill('Seat height 6'); await p.page.waitForTimeout(400); await p.b('Save workout').evaluate(e => e.click()); await has(p, 'This week'); assert.equal(await awake(), 0);
    assert.equal((await state(p)).sessions[0].note, 'Seat height 6');
    await p.tab('Progress'); await p.page.getByRole('link', { name: /Quick/ }).click(); const box = p.page.getByLabel('Note', { exact: true }); assert.equal(await box.inputValue(), 'Seat height 6'); await box.fill('Seat height 5'); await p.tab('Settings');
    await has(p, 'During a workout'); await p.page.getByLabel('Keep the screen on').uncheck(); await p.page.getByLabel('Beep when a timer ends').uncheck(); await p.shot('20-workout-settings');
    await p.page.reload(); await p.tab('Settings'); assert.equal(await p.page.getByLabel('Keep the screen on').isChecked(), false);
    await p.tab('Home'); await p.tab('Workouts'); await p.row('Quick').click(); await has(p, 'Seat height 5'); await p.b('Start').click(); await has(p, 'Set 1 of 3', 'Seat height 5'); await p.shot('21-last-note');
    await p.b('Set done').click(); await p.page.waitForTimeout(1800); assert.deepEqual([await awake(), await beeps()], [0, 0], 'both can be turned off');
  },
  async 'guided from first to last set'() {
    const p = await person({ viewport: { width: 375, height: 667 } }); await setup(p, 'Alex'); await p.tab('Workouts'); await p.start('Full body stretch');
    // no rest in this one: 16 taps, then done, and a double tap counts once
    await p.b('Set done').dblclick(); await has(p, 'Set 2 of 2'); await p.b('Set done').click(); await has(p, "Child's Pose");
    for (let i = 2; i < 16; i++) await p.b('Set done').click();
    await has(p, 'Save your workout', 'Not saved yet'); await p.page.getByRole('link', { name: 'Back' }).click(); await has(p, 'All exercises'); await p.b(/^Cat Stretch/).click(); await has(p, 'Cat Stretch');
    await p.b('Remove Cat Stretch').click(); await p.b('Remove').click(); await has(p, 'All exercises'); await p.b(/^Cat Stretch/).waitFor({ state: 'detached' });
    await p.b('Finish workout').click(); await p.b('Save workout').click(); await has(p, 'This week'); assert.equal((await state(p)).sessions[0].items.length, 7);
  },
  async 'cancelling a workout asks twice'() {
    const p = await person(); await setup(p, 'Alex'); await p.tab('Workouts'); await p.start('Full body, no equipment');
    // on the set screen, with a number still being typed
    await p.page.locator('main input').first().fill('7'); await p.b('Cancel workout').click(); await p.b('Yes, cancel it').click(); await has(p, 'No sets are done yet.'); await p.b('Keep going').click(); assert.ok((await state(p)).active);
    await p.b('Set done').click(); await has(p, 'Start next set'); await p.shot('30-cancel-rest');
    // a quick double tap never gets past the second question
    await p.b('Cancel workout').click(); await has(p, 'Cancel this workout?'); await p.shot('31-cancel-1'); await p.b('Yes, cancel it').dblclick(); await has(p, '1 set will be deleted'); await p.shot('32-cancel-2'); assert.ok((await state(p)).active);
    await p.page.keyboard.press('Escape'); assert.ok((await state(p)).active);
    await p.b('Cancel workout').click(); await p.b('Save what I did').click(); await has(p, 'Save your workout', 'Not saved yet'); await p.page.getByRole('link', { name: 'Back', exact: true }).click();
    await p.b('Cancel workout').click(); await p.b('Yes, cancel it').click(); await p.b('Yes, delete it').click(); await has(p, 'Workout cancelled.', 'This week');
    const s = await state(p); assert.equal(s.active, null); assert.equal(s.sessions.length, 0); await p.page.reload(); await has(p, 'Ready to train?');
  },
  async 'two trainers'() {
    const c = await person(); await setup(c, 'Maya'); const { exportProgram } = await import('../lib/files.js');
    const make = (id, from, name, weeks) => { const f = path.join(tmp, `two-${id}.json`); writeFileSync(f, exportProgram({ profile: { name: from }, custom: [] }, { id, name, weeks, message: '', days: Array(7).fill(0), workouts: [{ id: 'w', name: 'Full body A', note: '', items: [{ ex: 'Pushups', sets: 3, reps: '10', secs: null, rest: 60 }] }] })); return f; };
    const open = async file => { await c.tab('Settings'); await c.page.getByRole('link', { name: /Import a file/ }).click(); await c.page.getByLabel('Choose a file').setInputFiles(file); await c.b('Today').click(); };
    await open(make('a', 'Sam', 'Beginner strength', 6)); assert.equal(await c.page.getByText(/^This pauses/).count(), 0); await c.b('Use as my plan').click(); await has(c, "Today's plan");
    await open(make('b', 'Priya', 'Mobility', 2)); await has(c, /^This pauses Beginner strength from Sam until /); await c.page.getByText(/^This pauses/).scrollIntoViewIfNeeded(); await c.shot('36-pause-warning');
    await c.b('Only save the workouts').click(); await has(c, 'From your trainer Sam', 'From your trainer Priya'); await c.shot('37-two-trainers');
    await c.b('Remove Mobility from Priya').click(); await c.b('Cancel').click(); assert.equal((await state(c)).workouts.length, 2);
    await c.page.getByRole('link', { name: /My plan/ }).click(); await has(c, /^You are using Beginner strength from Sam/); await c.page.getByLabel('Tuesday').selectOption({ label: 'Full body A, Priya' }); await c.shot('38-two-plan');
    assert.equal((await state(c)).workouts.find(w => w.from.coach === 'Priya').id, (await state(c)).plan.days[1]);
    for (const n of ['Mobility from Priya', 'Beginner strength from Sam']) { await c.tab('Workouts'); await c.b('Remove ' + n).click(); await has(c, /Your history stays/); await c.b('Remove program').click(); await c.b('Remove ' + n).waitFor({ state: 'detached' }); }
    const s = await state(c); assert.deepEqual([s.workouts, s.plan.start, s.plan.kind], [[], null, 'none']);
  },
  async 'countdown for timed sets'() {
    const p = await person(); await setup(p, 'Alex');
    await seed(p, s => { s.profile.rest = 60; s.workouts = [{ id: 'w', name: 'Holds', note: '', items: [{ ex: 'Plank', sets: 3, reps: null, secs: 2, rest: null }] }]; });
    await p.tab('Workouts'); await p.start('Holds'); await has(p, 'Do this for 2 seconds.'); await p.shot('39-timed');
    await p.b('Start timer').click(); await has(p, 'Get ready'); await p.shot('40-get-ready'); await p.b('Cancel timer').click(); await has(p, 'Set 1 of 3'); assert.equal((await state(p)).active.items[0].sets[0].done, false);
    // runs to the end: the set is done and the rest starts, without a tap
    await p.b('Start timer').click(); await p.page.waitForTimeout(5300); await has(p, 'Go'); await p.shot('41-go'); await p.b('Start next set').waitFor({ timeout: 4000 }); await has(p, 'Last set: 2 s');
    // stopping early saves the time done; leaving the screen saves nothing
    await p.b('Start next set').click(); await p.page.locator('main input').first().fill('30'); await p.b('Start timer').click(); await p.page.waitForTimeout(6300); await p.b('Stop and save').click(); await has(p, 'Last set: 1 s');
    await p.b('Start next set').click(); await p.b('Start timer').click(); await has(p, 'Get ready'); await p.page.getByRole('link', { name: 'Home', exact: true }).click(); await p.b('Resume workout').click(); await has(p, 'Set 3 of 3');
    assert.deepEqual((await state(p)).active.items[0].sets.map(s => [s.secs, s.done]), [[2, true], [1, true], [2, false]]);
    await p.b('Set done').click(); await has(p, 'Save your workout');
  },
  async 'swap an exercise'() {
    const p = await person(); await setup(p, 'Alex');
    await seed(p, s => { s.profile.rest = 0; s.workouts = [{ id: 'w', name: 'Chest', note: '', items: [{ ex: 'Machine_Bench_Press', sets: 3, reps: '8', secs: null, rest: null }, { ex: 'Plank', sets: 1, reps: null, secs: 30, rest: null }] }]; });
    await p.tab('Workouts'); await p.start('Chest'); await p.b('Swap exercise').click(); await has(p, 'Filter: Chest'); await p.shot('42-swap'); assert.equal(await p.b('Add Machine Bench Press').count(), 0);
    await p.b('Cancel').click(); await has(p, 'Machine Bench Press'); await p.b('Swap exercise').click(); await p.b('Add Dumbbell Bench Press').click(); await has(p, 'Dumbbell Bench Press', 'Set 1 of 3', 'Do this 8 times.');
    // after a set is done, that set stays and the rest are swapped
    await p.b('Set done').click(); await has(p, 'Set 2 of 3'); await p.b('Swap exercise').click(); await p.b('Add Pushups').click(); await has(p, 'Pushups', 'Set 1 of 2', 'Exercise 2 of 3');
    const s = await state(p); assert.deepEqual(s.active.items.map(i => [i.ex, i.sets.length]), [['Dumbbell_Bench_Press', 1], ['Pushups', 2], ['Plank', 1]]); assert.equal(s.workouts[0].items[0].ex, 'Machine_Bench_Press');
  },
  async 'home screen reminder'() {
    const { devices } = createRequire(import.meta.url)('playwright'), { defaultBrowserType, ...iphone } = devices['iPhone 14'];
    const open = () => p.page.locator('dialog').count(), quiet = async () => { await p.page.waitForTimeout(300); assert.equal(await open(), 0); };
    // a new person sees it before typing anything
    let p = await person({ page: true, ...iphone }); await has(p, 'Add this app to your Home Screen', 'Remind me later'); assert.equal(await p.b('Back up everything').count(), 0); await p.shot('43-install-new');
    await p.b('Remind me later').click(); await setup(p, 'Alex'); await p.page.reload(); await has(p, 'This week'); await quiet();
    // three days later it returns, and now says how to bring the data along
    await seed(p, s => { s.installAsk -= 3 * 864e5; }); await has(p, 'Remind me later', 'Back up everything'); await p.shot('44-install-data'); await download(p, () => p.b('Back up everything').click());
    await p.b("Don't show again").click(); await seed(p, s => { s.lastBackup = null; }); await has(p, 'This week'); await quiet();
    await p.tab('Settings'); await p.shot('45-install-settings'); await p.b(/^Add to Home Screen/).click(); await has(p, 'Add this app to your Home Screen'); assert.equal(await p.b('Remind me later').count(), 0); await p.b('Close').click();
    // after an update it waits for What's new, and it never interrupts a workout
    await seed(p, s => { s.installAsk = 0; delete s.seenVersion; }); await has(p, "What's new"); assert.equal(await open(), 1); await p.b('Close').click(); await has(p, 'Remind me later'); await p.b('Remind me later').click();
    await p.tab('Workouts'); await p.start('Core'); await seed(p, s => { s.installAsk = 0; }); await has(p, 'Set 1 of 3'); await quiet();
    // Android keeps one set of data, so no backup is needed
    const { defaultBrowserType: _, ...pixel } = devices['Pixel 7']; p = await person({ page: true, ...pixel }); await has(p, /three dots/); await p.b('Remind me later').click(); await setup(p, 'Alex'); await p.tab('Settings'); await p.b(/^Add to Home Screen/).click(); await has(p, /three dots/); assert.equal(await p.b('Back up everything').count(), 0);
    // a computer is only told in Settings, and the icon never is
    p = await person({ page: true }); await quiet(); await setup(p, 'Alex'); await p.tab('Settings'); await p.b(/^Add to Home Screen/).click(); await has(p, /on your phone/);
    p = await person(iphone); await quiet(); await setup(p, 'Alex'); await p.tab('Settings'); await has(p, 'My data'); assert.equal(await p.b(/^Add to Home Screen/).count(), 0);
  },
  async 'about page'() {
    const p = await person(); await p.page.evaluate(() => navigator.serviceWorker.ready); await p.page.reload(); await p.page.getByRole('link', { name: 'About this app' }).click(); await has(p, 'A free workout log for gym and home', 'For personal trainers');
    assert.equal(await p.page.locator('h1').count(), 1); assert.equal(await p.page.evaluate(() => [...document.images].every(i => i.naturalWidth === i.width || i.naturalWidth === 585)), true); await p.shot('53-about');
    await p.page.locator('main').evaluate(m => { m.scrollTop = 1e6; }); await p.page.getByRole('link', { name: 'Open the app' }).last().click(); await has(p, "Let's set up your app");
    await p.context.setOffline(true); await p.page.goto(url + 'about.html'); await has(p, "Let's set up your app");
  },
  async 'pinned order'() {
    const p = await person(); await setup(p, 'Alex'); await seed(p, s => { s.pinned = ['A', 'B', 'C']; s.workouts = s.pinned.map(id => ({ id, name: 'Day ' + id, note: '', items: [{ ex: 'Pushups', sets: 1, reps: '10', secs: null, rest: 0 }] })); });
    await p.tab('Workouts'); const pins = async () => (await state(p)).pinned.join(''), grip = n => p.page.getByLabel(`Move Day ${n}`, { exact: true });
    await p.shot('50-pin-order'); const from = await grip('A').boundingBox(), to = await grip('C').boundingBox(), x = from.x + 10;
    await p.page.mouse.move(x, from.y + 10); await p.page.mouse.down(); for (let i = 1; i <= 8; i++) await p.page.mouse.move(x, from.y + 10 + (to.y - from.y + 30) * i / 8); await p.page.mouse.up(); assert.equal(await pins(), 'BCA');
    await grip('A').press('ArrowUp'); assert.equal(await pins(), 'BAC'); await p.b('Move Day C up').evaluate(e => e.click()); assert.equal(await pins(), 'BCA');
    await p.page.reload(); assert.deepEqual(await p.page.locator('main .sort a .grow').evaluateAll(x => x.map(e => e.firstChild.textContent)), ['Day B', 'Day C', 'Day A']); await p.row('Day B').click(); await has(p, 'Unpin');
  },
  async 'weeks that differ'() {
    const t = await person(); await setup(t, 'Sam'); await seed(t, s => { s.workouts = [{ id: 'w', name: 'Full body', note: '', items: [{ ex: 'Barbell_Squat', sets: 3, reps: '10', secs: null, rest: 60 }] }]; });
    await t.tab('Settings'); await t.page.getByRole('link', { name: /Client programs/ }).click(); await t.b('Create new program').click(); await t.page.getByLabel('Program name').fill('Strength');
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) await t.page.getByLabel(d, { exact: true }).selectOption({ label: d === 'Monday' ? 'Copy mine: Full body' : 'Full body' });
    await t.b('Change from a later week').click(); await has(t, 'Weeks 1 to 2', 'Weeks 3 to 4'); await t.b('Edit Full body, week 3').click(); await t.page.getByLabel('Barbell Squat sets').fill('5'); await t.b('Save workout').click(); await t.b('Save workout').waitFor({ state: 'detached' }); await t.page.waitForTimeout(100); await t.shot('51-weeks');
    await t.page.getByLabel('Starts in week').fill('9'); await t.page.getByLabel('Starts in week').blur(); await has(t, /between 2 and 4/); await t.page.getByLabel('Starts in week').fill('2'); await t.page.getByLabel('Starts in week').blur(); await has(t, 'Week 1', 'Weeks 2 to 4'); await t.b('Edit Full body, week 2').waitFor();
    await t.page.getByLabel('Weeks', { exact: true }).fill('1'); await t.b('Save program').click(); await has(t, /only has 1 week/); await t.page.getByLabel('Weeks', { exact: true }).fill('4'); await t.b('Save program').click(); await has(t, 'Program saved. It is ready to send.');
    const file = await download(t, () => t.b('Send Strength').click()), c = await person(); await setup(c, 'Maya'); await c.tab('Settings'); await c.page.getByRole('link', { name: /Import a file/ }).click(); await c.page.getByLabel('Choose a file').setInputFiles(file);
    await has(c, 'Week 1', 'Weeks 2 to 4'); await c.b('Today').click(); await c.b('Use as my plan').click(); await has(c, "Today's plan", 'Full body'); await c.tab('Workouts'); await c.page.getByRole('link', { name: /My plan/ }).click(); await has(c, 'Weeks 2 to 4'); await c.shot('52-plan-weeks');
    await seed(c, s => { const d = new Date(s.plan.start + 'T12:00'); d.setDate(d.getDate() - 7); s.plan.start = d.toLocaleDateString('sv'); }); await c.tab('Home'); await c.b('Start workout').click(); await has(c, '5 sets of 10 reps');
    // taking the later weeks away also takes their workouts away
    await t.b(/^Strength/).click(); await t.b('Edit').click(); await t.b('Remove weeks 2 to 4').click(); await t.b('Edit Full body, week 2').waitFor({ state: 'detached' }); await t.b('Save program').click(); await t.b('Save program').waitFor({ state: 'detached' }); await t.page.waitForTimeout(100); assert.equal((await state(t)).programs[0].workouts.length, 1); assert.equal((await state(t)).programs[0].later, undefined);
  },
  async 'pin and repeat'() {
    const p = await person(); await setup(p, 'Alex'); await p.tab('Workouts');
    const names = () => p.page.locator('main .list a .grow').evaluateAll(x => x.map(e => e.firstChild.textContent)), first = await names();
    await p.row('Core').click(); await p.b('Pin to top').click(); await has(p, 'Unpin'); await p.shot('46-pin'); await p.page.getByRole('link', { name: 'Workouts', exact: true }).click(); await has(p, 'Pinned');
    assert.equal((await names())[1], 'Core'); assert.equal((await names()).filter(n => n === 'Core').length, 1, 'listed once'); await p.page.reload(); await has(p, 'Pinned'); await p.shot('47-pinned');
    // Home offers the last one again
    await p.start('Core'); await p.b('Set done').click(); await p.b('Cancel workout').click(); await p.b('Save what I did').click(); await p.b('Save workout').click(); await has(p, 'Repeat last workout'); await p.shot('48-repeat'); await p.b('Repeat last workout').click(); await has(p, 'Unpin');
    await p.b('Unpin').click(); await has(p, 'Pin to top'); await p.page.getByRole('link', { name: 'Workouts', exact: true }).click(); await has(p, 'Common workouts'); assert.deepEqual(await names(), first);
  },
  async 'restore on the first screen'() {
    const a = await person(); await setup(a, 'Robin'); await a.tab('Settings'); const file = await download(a, () => a.b(/^Back up everything/).click());
    const b = await person(); await has(b, 'Restore a backup'); await b.shot('49-first-screen');
    const bad = path.join(tmp, 'bad.json'); writeFileSync(bad, '{}'); await b.page.getByLabel('Restore a backup').setInputFiles(bad); await has(b, /not a workout file/); await b.page.getByLabel('Your name').waitFor();
    await b.page.getByLabel('Restore a backup').setInputFiles(file); await has(b, /, Robin/, 'Backup restored.');
  },
  async 'design rules'() {
    const p = await person(); await setup(p, 'Alex', '75', ''); await has(p, 'Add your height to see your BMI.'); await p.b('Choose a workout').click(); await has(p, 'Common workouts');
    // settings save by themselves, also when leaving with the keyboard open
    await p.tab('Settings'); await p.page.getByRole('link', { name: /Profile/ }).click(); await p.page.getByLabel('Your name').fill('Robin'); await p.page.locator('#tabs a').first().evaluate(e => e.click()); await has(p, /, Robin/);
    await p.tab('Settings'); await p.page.getByRole('link', { name: /Rest timer/ }).click(); await p.page.getByLabel('Seconds between sets').fill('45'); await p.tab('Settings'); await has(p, '45 seconds');
    // the planned workout opens itself, and the week lines up
    await seed(p, s => { s.workouts = [{ id: 'w', name: 'Push', note: '', items: [{ ex: 'Pushups', sets: 2, reps: '10', secs: null, rest: 0 }] }]; const days = Array(7).fill('w'); days[(new Date().getDay() + 1) % 7] = null; s.plan = { ...s.plan, kind: 'day', days }; });
    await p.tab('Home'); const tops = await p.page.locator('.day').evaluateAll(x => x.map(e => e.getBoundingClientRect().top)); assert.equal(new Set(tops).size, 1, 'days line up: ' + tops); await p.shot('26-home-plan');
    await p.b('Start workout').click(); await has(p, '2 sets of 10 reps'); await p.b('Start').click(); await has(p, 'Exercise 1 of 1'); assert.equal(await p.page.getByLabel('Pushups set 1 kg').count(), 0);
    await p.b('Add weight').click(); await p.b('More weight').click(); await p.b('Set done').click(); await has(p, 'Set 2 of 2'); assert.equal(await p.page.getByLabel('Pushups set 2 kg').inputValue(), '2.5'); await p.b('Set done').click(); await has(p, 'Not saved yet');
    await p.b('Save workout').click(); await p.tab('Workouts'); await has(p, /usually 1 min/);
  },
  async 'filter and sort'() {
    const p = await person(); await setup(p, 'Alex'); await p.tab('Workouts'); await p.b('Create new workout').click(); await p.b('Add exercise').click();
    const names = () => p.page.locator('dialog').last().getByRole('button', { name: /^Add (?!exercise)/ }).evaluateAll(x => x.slice(0, 3).map(e => e.ariaLabel.slice(4)));
    assert.deepEqual(await names(), ['Pushups', 'Bodyweight Squat', 'Plank']); await p.shot('27-picker');
    await p.b(/^Filter/).click(); await p.b('Chest').click(); await p.b('No equipment').click(); await p.shot('28-filter'); await p.b(/^Show \d+ exercises/).click(); await has(p, 'Filter: Chest, No equipment');
    for (const n of await p.page.locator('dialog .list .m').allInnerTexts()) assert.match(n, /^Chest, no equipment$/);
    await p.b(/^Sort by/).click(); await p.shot('29-sort'); await p.b('A to Z').click(); await has(p, 'Sort by: A to Z'); const az = await names(); assert.deepEqual(az, [...az].sort());
    await p.b(/^Filter/).click(); await p.b('Clear filter').click(); await has(p, '3/4 Sit-Up'); assert.equal((await names())[0], '3/4 Sit-Up');
    await p.page.goBack(); await p.b(/^Discard/).waitFor({ timeout: 300 }).then(() => p.b(/^Discard/).click()).catch(() => {}); await p.page.reload(); await p.tab('Workouts'); await p.b('Create new workout').click(); await p.b('Add exercise').click(); await has(p, 'Sort by: A to Z');
  },
  async 'large text fits'() {
    const p = await person({ viewport: { width: 375, height: 667 } }); await setup(p, 'Alexandria'); await p.tab('Workouts'); await p.start('Dumbbell full body'); await p.b('More weight').click(); await p.b('Set done').click();
    const px = () => p.page.locator('h2, h1').first().evaluate(e => parseFloat(getComputedStyle(e).fontSize));
    for (const r of ['home', 'workouts', 'preview/c-body', 'log', 'exercises', 'sets/0', 'finish', 'history', 'progress', 'body', 'settings', 'profile', 'plan', 'rest']) {
      await p.page.goto(url + '#/' + r); await p.page.evaluate(() => { document.documentElement.style.fontSize = '17px'; }); const normal = await px(); await p.page.evaluate(() => { document.documentElement.style.fontSize = '25.5px'; });
      assert.ok(await px() > normal * 1.4, r + ' text grows'); assert.ok(await p.page.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth <= m.clientWidth; }), r + ' too wide');
      await p.shot('big-' + r.replace('/', '-')); }
  },
  async 'streak and backup reminder'() {
    const p = await person(); await setup(p, 'Alex'); assert.ok(!(await p.text()).includes('Back up'));
    await seed(p, s => { s.profile.goal = 1; for (const d of [35, 28, 21, 14, 7]) s.sessions.push({ id: 's' + d, name: 'Core', workoutId: null, start: Date.now() - d * 864e5, mins: 30, effort: 'moderate', kcal: 200, items: [{ ex: 'Plank', rest: null, sets: [{ kg: null, reps: null, secs: 45, mins: null, km: null, done: true }] }] }); });
    await has(p, '5 weeks in a row'); await p.shot('22-streak'); await has(p, /30 days/); await download(p, () => p.b('Back up now').click());
    await p.b('Back up now').waitFor({ state: 'detached' }); assert.ok((await state(p)).lastBackup > 0);
  },
  async 'works offline'() {
    const p = await person(); await setup(p, 'Alex'); await p.page.evaluate(() => navigator.serviceWorker.ready); await p.page.reload(); await p.page.waitForTimeout(500);
    await p.tab('Workouts'); await p.row('Full body, no equipment').click(); await has(p, 'Mountain Climbers'); await p.page.goBack();
    await p.context.setOffline(true); await p.page.reload(); await has(p, 'Common workouts');
    await p.start('Full body, no equipment'); await p.b('Set done').click(); await p.finish(); await p.b('Save workout').click(); await has(p, 'This week'); assert.equal((await state(p)).sessions.length, 1);
    await p.context.setOffline(false);
  },
};
let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) continue;
  try { await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no(new Error('timed out')), 40000))]); if (problems.length) throw new Error('page errors: ' + problems.splice(0).join(' | ')); console.log('ok   ' + name); }
  catch (e) { failed++; problems.length = 0; console.log(`FAIL ${name}\n     ${String(e.stack).split('\n').filter(l => !l.includes('node_modules')).slice(0, 14).join('\n     ')}`); }
}
await browser.close(); server.close();
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
