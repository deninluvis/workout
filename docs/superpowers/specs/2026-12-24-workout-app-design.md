# Workout app: design

## Why
One person wants a single phone app to log every kind of workout (gym, home
without equipment, home with some equipment), see what they lifted last time,
and watch themselves improve.

## Goals
- Log any workout, including offline.
- Show last weight and reps while logging.
- Build and repeat custom workouts.
- History, personal bests and an improvement chart per exercise.
- Basic calorie estimate.
- Feel personal: a one-time setup, then a greeting by name.
- A home dashboard that sums up today, the week and the user's body.
- Log weight and height over time.
- Share workouts as files with friends.
- Let trainers build scheduled programs and send them to clients.

## Non-goals for now
Accounts, syncing between devices, social features, food tracking, coaching
plans, Apple Health (later stage, see below).

## Would make it a failure
Losing logged data; slow entry between sets; calories presented as exact.

## Approaches
1. **Web app, wrapped for iPhone later. Chosen by the user.** Soonest on the
   phone, no Mac to start. Health sync waits.
2. Native iPhone app. Best Health sync; needs a Mac.
3. React Native. iPhone and Android; more setup.

## Screens (bottom tabs: Home, History, Progress, Settings)
**Setup, shown once**: name, weight, height, age, sex (optional), units and
workouts per week. Can be skipped; everything is editable later. Skipping leaves
a greeting without a name and hides figures that lack their inputs.

**Home**, top to bottom
1. Date and greeting by name, matched to the time of day.
2. Today's planned workout and Start workout, which opens Choose a workout.
   An unfinished workout shows Resume instead.
3. This week, Monday to Sunday: days done, progress to the weekly goal, active
   time and estimated calories.
4. My body: weight and change, BMI on a scale, healthy weight range for the
   user's height, calories burned a day at rest. Log weight button.
5. Latest personal best.

**Choose a workout**
- Create new workout button at the top. No Gym / Home / Home + equipment bar.
- My workouts, with today's planned one first. Create, edit, delete, share: a
  name, an optional note and an ordered exercise list. Each exercise has target
  sets, optional target reps (one number or a range such as 8 to 10) or time, and
  its own rest time. Exercises can be reordered and removed.
- Common workouts underneath, each saying what it needs: full body without
  equipment, dumbbell full body, gym push, gym pull, gym legs, core, stretch.
  Start one directly, or save a copy to My workouts to change it.
- Start an empty workout.

**Add exercise**: search, plus filters for Gym, Home and My equipment.
The last choice is remembered.

**Logging**
- While logging:

      Bench Press                 Last: 60 kg x 8, 60 kg x 7
      Set 1   [ 60 ] kg  [ 8 ] reps   [done]
      Set 2   [ 60 ] kg  [   ] reps   [done]
      + Add set                       Rest 1:12

- Inputs start with last time's numbers. A set counts only once ticked done.
- Ticking a set starts a rest timer (default 90 s, changeable, can be off).
- An unfinished workout survives closing the app. Discard asks first.
- Exercises can be added or removed mid-workout.

**History**: newest first. Open to view, edit, delete (asks first) or repeat.
Duration is editable, in case the user forgets to press Finish.

**Progress**
- Exercises: choose one; see personal best, a chart and every past set.
- Body: the top card only shows current weight, height and BMI. A separate
  button, Log new weight or height, opens a panel with a date and empty boxes
  that hint at the last values. An empty box means unchanged. One entry per day,
  editable and deletable. Charts for weight, height and BMI.

**Settings**: Profile and units, My plan, My equipment, Rest timer; Share with
friends (share my workouts, import a file); For trainers (Client programs);
My data (backup, restore).

**My plan**: none, by day (each weekday has a workout or rest), or in order
(the next workout waits until the current one is finished). Deleting a workout
removes it from the plan.

## Workout files
- Share my workouts: choose which to put in one file. It uses the phone's share
  sheet where available, otherwise a download.
- The file holds the sender's chosen label, workout names, exercises, target
  sets, and any custom exercises used. No history or body data.
- Import checks the file, shows its contents and lets the user pick. It only
  adds: nothing is replaced, and a repeated name gets a number.
- A bad file changes nothing and says why. A workout file and a backup are told
  apart, so neither can be opened as the other.

## Trainer programs
- Client programs is a separate area. Its contents never appear in the trainer's
  own workouts, plan, history or dashboard.
- A program has a name, client name, length in weeks, a message, and a workout or
  rest for each weekday. The same week repeats for the whole program.
- A day is filled by building a workout or copying one of the trainer's own.
  Later edits to the original do not change the copy.
- Programs can be edited, copied for another client, deleted and sent. The list
  shows when each was last sent.
- The file leaves out the client's name. Changes need the file sent again.
- The client previews it, picks a start date, then uses it as their plan or only
  saves the workouts. Existing workouts and history are untouched. The previous
  plan is kept and can be switched back; it also returns when the program ends.
- Trainers cannot see client results; that needs accounts and a server.

## Body figures
- BMI: kg / height in m squared. Scale marks 18.5, 25 and 30, the standard adult
  bands. Healthy range is those limits applied to the user's height.
- Under 20, BMI is shown without adult bands or range, as they do not apply.
- A short note says BMI does not separate muscle from fat.
- Calories at rest: Mifflin-St Jeor. Needs weight, height, age and sex; hidden
  if any is missing.
- These are general estimates, not medical advice.

## Exercises
- A copy of free-exercise-db (897 exercises, public domain) ships with the app,
  so search and filtering work offline.
- The database's own photos are used, by the user's decision. They load from the
  internet when viewed and are kept once seen. The exercise page shows both the
  start and finish photo. 24 exercises have none; the app shows their text only.
- Exercise filter: Gym shows everything. Home shows `body only`. My equipment
  adds the types ticked in Settings.
- The data labels some exercises that need a bar, bench or similar as
  `body only`, and lumps 137 under `other`. A short correction list in the
  import script fixes the clear cases, adding "pull-up bar" as a type.
  Equipment-free cardio such as running is included in Home. "Show all" is
  always available, so the filter never blocks the user.
- Users can add their own exercises: name, equipment, and what to record.

## What each exercise records
| Kind | Fields | Personal best |
|---|---|---|
| Weights | weight, reps | heaviest set, and best estimated one-rep max |
| Bodyweight | reps, optional added weight | most reps; heaviest added weight |
| Timed (planks, stretches) | seconds | longest |
| Cardio | minutes, optional distance | longest time, longest distance |

Kind comes from the data's category, equipment and force fields.
One-rep max uses Epley: weight x (1 + reps / 30), only for sets of 1 to 12 reps;
a single rep counts as its own weight.

## Calories
`MET x body weight in kg x hours`, with MET (effort) values taken from the
Compendium of Physical Activities.
- Cardio uses its logged minutes and its own MET.
- The rest of the workout's duration uses one MET chosen by the user at finish:
  light, moderate or hard. Default moderate.
- Cardio time is subtracted first, so nothing is counted twice.
- With weight, height, age and sex all set, MET is multiplied by the user's own
  resting burn per hour instead of body weight.
- Shown as "about 240 kcal". With no body weight set, the app asks for it
  rather than guessing. The figure is saved with the workout, so a later change
  in body weight does not rewrite history.

## Data
- Kept in the browser's localStorage on the phone. Weights are stored in kg and
  converted for display. Data carries a version number.
- The app asks the browser for persistent storage. A failed save shows an error
  and never drops the workout silently.
- Backup downloads one JSON file. Restore checks the file fully before
  replacing anything, and asks first.
- Text from users and backup files is always shown as text, never as HTML.

## Build choices
- Plain HTML, CSS and JavaScript modules. No framework, build step or runtime
  dependencies. Calculations live apart from the screens.
- A service worker and manifest provide offline use and home screen install.
- Phone first; light and dark follow the phone; labelled controls and large
  tap targets.
- Tests: Node's built-in runner for calculations, filtering and file checks;
  a browser run-through of the main flow, including offline.
- Hosting: any static HTTPS host. GitHub Pages is the suggestion.

## Later: health sync
First test Google Health, which accepts workouts from web apps and is documented
as syncing exercise sessions with Apple Health on iPhone. Unconfirmed: whether it
passes on workouts from other apps, and whether sign-in needs a server. Sync must
be optional and off by default. If that route fails:

Wrap this app with Capacitor and a Health plugin. Building it needs a Mac with
Xcode or a cloud build service. Saved workouts already hold start, duration,
type and calories, which is what Health needs. The wrapped app has separate
storage, so data moves across through backup and restore.

## Left to the builder
Visual style, icon, exact wording, file layout.
