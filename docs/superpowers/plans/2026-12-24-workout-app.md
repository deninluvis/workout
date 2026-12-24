# Workout App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline phone web app that logs every kind of workout, shows progress, and lets friends and trainers exchange workouts as files.

**Architecture:** Static site. Pure logic in `lib/` (no DOM), one file per screen group in `screens/`, one state object saved to localStorage through `lib/store.js`. A hash router in `app.js` redraws the current screen.

**Tech Stack:** HTML, CSS, JavaScript modules, Node 22 test runner, pre-installed Playwright for the browser run-through.

**Spec:** `docs/superpowers/specs/2026-12-24-workout-app-design.md`

## Global Constraints

- No framework, build step or runtime dependency. All URLs relative, so it works under a GitHub Pages subpath.
- Weights stored in kg, heights in cm, distances in km. Convert only for display and input. 1 kg = 2.2046226218 lb; 1 mi = 1.609344 km.
- Dates of days are local `YYYY-MM-DD`; moments are epoch ms. Weeks run Monday to Sunday.
- Text from users and files reaches the page only through `textContent` or `.value`.
- A failed save shows an error and keeps the data in memory.
- Tap targets at least 44 px; every input labelled; light and dark follow the phone; `prefers-reduced-motion` respected.
- Look: Barlow and Barlow Condensed (bundled, OFL), page `#eef0f3`, card `#fff`, ink `#14171c`, accent `#0b57c9`, personal best `#f5b800`; dark page `#0f1216`, card `#1a1f26`, accent `#6ea5ff`.
- Push only to `claude/optimistic-gates-6n4es6`.

## Review Focus

1. Decimal comma ("22,5") typed as a weight: accepted as 22.5 (Task 1).
2. Finishing hours late: duration editable at finish; over 4 hours asks to confirm (Task 6).
3. A workout crossing midnight or a clock change belongs to its local start day (Task 3).
4. A shared file using an exercise id the receiver lacks: rejected with its name unless the file carries it (Task 4).
5. Two tabs open: the older tab reloads state instead of overwriting newer data (Task 2).

## State

```js
{ v: 1,
  profile: { done, name, birthYear, sex: 'm'|'f'|null, units: 'kg'|'lb', goal: 4, rest: 90, equipment: [], filter: 'gym'|'home'|'mine' },
  body: [{ date, kg, cm }],                      // sorted, one per date; a missing value carries forward
  workouts: [Workout], programs: [Program], custom: [Exercise], sessions: [Session],
  active: Session|null, plan: Plan, previousPlan: Plan|null, lastBackup: ms|null }
Exercise { id, name, kind: 'weight'|'body'|'time'|'cardio', equip, muscle, steps: [], img: [] }
Workout  { id, name, note, items: [{ ex, sets, reps: '8-10'|null, secs: n|null, rest: n|null }] }
Session  { id, name, workoutId, start, mins, effort: 'light'|'moderate'|'hard', kcal, items: [{ ex, rest, sets: [{ kg, reps, secs, mins, km, done }] }] }
Plan     { kind: 'none'|'day'|'order', days: [7 workoutId|null, Monday first], order: [workoutId], next: 0, start: date|null, weeks: n|null }
Program  { id, name, client, weeks, message, days: [7 index into workouts|null], workouts: [Workout], sent: ms|null }
```

---

### Task 1: Exercise list and calculations

**Files:** Create `package.json`, `scripts/import-exercises.mjs`, `data/exercises.json`, `lib/calc.js`, `lib/catalog.js`; Test `tests/calc.test.js`, `tests/catalog.test.js`

**Interfaces, produces:**
- `calc.js`: `parseNum(text) -> number|null`, `toKg(n, units)`, `fromKg(kg, units)`, `oneRepMax(kg, reps) -> number|null`, `bmi(kg, cm)`, `healthyRange(cm) -> [kg, kg]`, `restingKcal({kg, cm, age, sex}) -> number|null`, `sessionKcal(session, {kg, cm, age, sex}, metOf) -> number|null`, `bests(kind, sets) -> object`
- `catalog.js`: `kindOf(raw)`, `matches(exercise, filter, equipment)`, `search(list, text)`

- [ ] **Step 1: Write failing tests**

```js
assert.equal(parseNum('22,5'), 22.5); assert.equal(parseNum(''), null); assert.equal(parseNum('-3'), null);
assert.equal(oneRepMax(25, 9), 32.5); assert.equal(oneRepMax(100, 1), 100); assert.equal(oneRepMax(50, 13), null);
assert.equal(bmi(75, 178).toFixed(1), '23.7');
assert.equal(restingKcal({ kg: 75, cm: 178, age: 32, sex: 'm' }), 1707.5);
assert.equal(restingKcal({ kg: 75, cm: 178, age: 32, sex: null }), null);
// 60 min moderate, 20 of them rowing at MET 7: 75 * (7*20 + 5*40) / 60 = 425
assert.equal(sessionKcal(rowAndLift, { kg: 75 }, () => 7), 425);
assert.equal(sessionKcal(rowAndLift, {}, () => 7), null);
// catalog
assert.equal(matches(pullups, 'home', []), false); assert.equal(matches(pullups, 'mine', ['pull-up bar']), true);
assert.equal(matches(running, 'home', []), true);
assert.equal(byName('Plank').kind, 'time'); assert.equal(byName('Pushups').kind, 'body'); assert.equal(all.length, 897);
```

- [ ] **Step 2:** `node --test tests/` fails with module not found.
- [ ] **Step 3: Write the import script.** Reads the upstream `dist/exercises.json` path given as an argument, writes the slim `Exercise` list. Upstream equipment is kept, with a correction map by name: names matching `/pull-?up|chin|muscle up|hanging|one handed hang/i` tagged `body only` or `other` become `pull-up bar`; bench and dip names become `bench or bars`; running, walking, jumping jacks, burpees, high knees, butt kicks, sprints and shadow boxing become `body only` unless the name says treadmill. Kind: category cardio is `cardio`; stretching, foam roll or static hold is `time`; `body only`, `pull-up bar` and `bench or bars` are `body`; else `weight`.
- [ ] **Step 4: Implement both modules.** Light, moderate, hard are MET 3.5, 5, 6. Cardio METs live in one map by exercise id with 7 as fallback. Check every value against the Compendium of Physical Activities and cite it in one comment; if a value cannot be checked, list it in the task report. With all body fields present, replace `kg` by `restingKcal / 24`.
- [ ] **Step 5:** Tests pass. Commit.

### Task 2: Storage and backup

**Files:** Create `lib/store.js`; Test `tests/store.test.js`

**Interfaces, produces:** `createStore(storage) -> { state, update(fn) -> boolean, onError(cb), reload() }`, `blank() -> state`, `checkState(data) -> state` (throws `Error` with a readable message), `latestBody(state) -> {kg, cm}`

- [ ] **Step 1: Failing tests:** update survives a new `createStore`; storage that throws on `setItem` makes `update` return false, calls `onError` and keeps the change in memory; corrupt JSON is copied to key `workout-broken` and not erased; `checkState` rejects a wrong `v`, a non-array `sessions`, a negative weight, and a string where a number belongs; a stored revision newer than this tab's makes `update` reload first and apply the change to the newer state.
- [ ] **Step 2:** Run, fails. **Step 3:** Implement with key `workout` and a revision counter. **Step 4:** Passes. Commit.

### Task 3: Plan, week and records

**Files:** Create `lib/plan.js`; Test `tests/plan.test.js`

**Interfaces, produces:** `dayKey(ms)`, `todaysWorkout(state, now) -> workoutId|null`, `weekSummary(state, now) -> { days: [7 'done'|'plan'|'rest'|'none'], count, mins, kcal }`, `lastSets(state, exId) -> sets|null`, `newBests(state, session) -> [{ ex, label, was }]`, `latestBest(state)`, `afterFinish(state, session)` (moves `order` forward), `expirePlan(state, now)` (restores `previousPlan` after `weeks`)

- [ ] **Step 1: Failing tests:** by-day plan gives Thursday's workout on a Thursday; order advances only when the finished session used the current workout; a session from 23:50 to 00:20 counts on its start day; a 6 week program starting 2026-12-28 is active on 2027-02-07 and gone on 2027-02-08; a first-ever result is not announced as a best; sets not done never count.
- [ ] **Step 2:** Fails. **Step 3:** Implement. **Step 4:** Passes. Commit.

### Task 4: Workout and program files

**Files:** Create `lib/files.js`; Test `tests/files.test.js`

**Interfaces, produces:** `exportWorkouts(state, ids, label)`, `exportProgram(state, program)`, `exportBackup(state)`, each returning a JSON string with `app: 'workout'`, `type: 'workouts'|'program'|'backup'`, `v: 1`; `readFile(text, knownIds) -> { type, ... }` (throws readable errors); `importWorkouts(state, file, picks)`; `importProgram(state, file, { start, asPlan })`; `shareOrDownload(name, text)`

- [ ] **Step 1: Failing tests:** round trip keeps sets, reps, rest and notes; the program file contains neither the client's name nor any history or body data; a repeated workout name becomes `Name (2)`; an unknown exercise without a definition is rejected and named; a carried custom exercise gets a fresh id; files over 1 MB (backups 10 MB), wrong `type`, and broken JSON are rejected and leave state unchanged; `importProgram` with `asPlan` keeps the old plan in `previousPlan`; editing a trainer's workout after copying it leaves the program unchanged.
- [ ] **Step 2:** Fails. **Step 3:** Implement. **Step 4:** Passes. Commit.

### Task 5: Shell, setup and Home

**Files:** Create `index.html`, `style.css`, `app.js`, `ui.js`, `screens/setup.js`, `screens/home.js`, `fonts/`; Test `tests/e2e.mjs`

**Interfaces, produces:** `ui.js`: `h(tag, props, ...children) -> Element`, `lineChart(points, { unit, label }) -> SVGElement`, `sheet(title, content)`, `ask(message) -> Promise<boolean>`, `toast(text)`; every screen exports `render(ctx, ...params) -> Element` with `ctx = { store, catalog, go }`.

- [ ] **Step 1: Failing browser test:** first visit shows setup; name "Alex", 75 kg, 178 cm leads to Home with a greeting containing "Alex" and BMI 23.7; reload skips setup; skipping setup shows a greeting without a name and no BMI; the name `<img src=x onerror=alert(1)>` appears as text.
- [ ] **Step 2:** Implement to match the approved mockups. BMI bands hidden under age 20, with the muscle note shown. **Step 3:** `node tests/e2e.mjs` passes. Commit.

### Task 6: Choose, create and log

**Files:** Create `data/common-workouts.json`, `screens/choose.js`, `screens/editor.js`, `screens/picker.js`, `screens/log.js`; Modify `app.js`, `tests/e2e.mjs`

**Interfaces, produces:** `editor.render(ctx, { workout, onSave })`, reused by Task 8.

- [ ] **Step 1: Failing tests:** every exercise in the seven common workouts exists and suits the stated equipment; browser: create a workout, start it, see last time's numbers on the second run, tick a set and see the rest timer, reload and get Resume, finish and see it saved with calories; discard asks first; a duration over 4 hours asks to confirm.
- [ ] **Step 2:** Implement. Reorder works by drag and by up and down buttons. The timer stores its end time, so it stays right after the phone sleeps. Finish shows duration (editable), effort and new bests. Users can add their own exercise in the picker. **Step 3:** Passes. Commit.

### Task 7: History and Progress

**Files:** Create `screens/history.js`, `screens/progress.js`; Modify `app.js`, `tests/e2e.mjs`

- [ ] **Step 1: Failing browser tests:** edit a past set and see the best change; delete asks first; repeat starts the same exercises; the Body card has no inputs; logging only weight keeps the last height; a second entry the same day replaces the first.
- [ ] **Step 2:** Implement. **Step 3:** Passes. Commit.

### Task 8: Settings, sharing and trainer programs

**Files:** Create `screens/settings.js`, `screens/programs.js`; Modify `app.js`, `tests/e2e.mjs`

- [ ] **Step 1: Failing browser tests:** switching to lb shows 60 kg as 132.3 lb and back unchanged; share then import adds only the ticked workouts; create a program, export it, import it in a second clean browser profile, and see today's workout on its Home; the trainer's own workouts, plan and Home are unchanged; backup then restore after clearing storage brings everything back; restore asks first.
- [ ] **Step 2:** Implement. Deleting a workout removes it from the plan. **Step 3:** Passes. Commit.

### Task 9: Offline, install and docs

**Files:** Create `sw.js`, `manifest.webmanifest`, `icons/`; Modify `index.html`, `README.md`, `tests/e2e.mjs`

- [ ] **Step 1: Failing browser test:** load once, go offline, reload, log and finish a workout; a photo seen online shows offline and an unseen one leaves a tidy placeholder.
- [ ] **Step 2:** Implement: app files cached by version, photos cached on view (newest 200 kept), `navigator.storage.persist()` requested after setup. README gives step-by-step phone setup, backup and trainer instructions. **Step 3:** All tests pass; screenshots at iPhone size in light and dark are checked by eye against the mockups. Commit and push.
