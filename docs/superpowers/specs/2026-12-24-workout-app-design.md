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

## Screens (bottom tabs: Workout, History, Progress, Settings)
**Workout**
- Choose Gym, Home, or Home + equipment. The last choice is remembered.
- Start an empty workout, or start one of "My workouts".
- Create, edit and delete My workouts: a name plus an ordered exercise list,
  each with a target number of sets.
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

**Progress**: choose an exercise; see personal best, a chart and every past set.

**Settings**: kg or lb, body weight, owned equipment, rest time, backup, restore.

## Exercises
- A copy of free-exercise-db (897 exercises, public domain) ships with the app,
  so search and filtering work offline.
- Pictures load from the internet when viewed and are kept once seen. 24
  exercises have none; the app shows their text only.
- Place filter: Gym shows everything. Home shows `body only`. Home + equipment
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
- Tests: Node's built-in runner for calculations, filtering and restore checks;
  a browser run-through of the main flow, including offline.
- Hosting: any static HTTPS host. GitHub Pages is the suggestion.

## Later: Apple Health
Wrap this app with Capacitor and a Health plugin. Building it needs a Mac with
Xcode or a cloud build service. Saved workouts already hold start, duration,
type and calories, which is what Health needs. The wrapped app has separate
storage, so data moves across through backup and restore.

## Left to the builder
Visual style, icon, exact wording, file layout.
