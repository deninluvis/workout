// Newest first. For each release, add an entry here, copy it to CHANGELOG.md and set VERSION in sw.js.
export const CHANGES = [
  { version: '1.8.1', date: '2026-12-24', items: [
    'New page about the app, so people can find it in search and see a preview when you share the link.',
  ] },
  { version: '1.8.0', date: '2026-12-24', items: [
    'Trainer programs can change from a later week, for example heavier sets in weeks 3 and 4.',
    'Drag your pinned workouts into the order you like.',
    'The usual time of a workout no longer counts the ones you stopped early.',
  ] },
  { version: '1.7.0', date: '2026-12-24', items: [
    'Pin your favourite workouts to the top of the Workouts tab.',
    'Home offers your last workout again when you have no plan.',
    'Restore a backup on the first screen, so moving to the Home Screen icon takes fewer steps.',
    'Remove everything from a trainer program in one tap. Your history stays.',
  ] },
  { version: '1.6.0', date: '2026-12-24', items: [
    'A reminder to add the app to your Home Screen, with the steps. You can put it off, and it is in Settings too.',
  ] },
  { version: '1.5.0', date: '2026-12-24', items: [
    'Countdown for timed exercises like Plank: 5 seconds to get ready, a beep at the start and end, and the set is saved for you.',
    'Swap an exercise during a workout, for example when a machine is taken.',
    'My plan shows which trainer each workout is from, and which program is running.',
    'You are told before a new program pauses the one you are using.',
  ] },
  { version: '1.4.0', date: '2026-12-24', items: [
    "Workouts from your trainer have their own section in the Workouts tab, with your trainer's name.",
    'When your trainer sends a newer version of a program, it replaces the old one instead of adding copies.',
    'Cancelling a workout now also offers to save the sets you did.',
  ] },
  { version: '1.3.1', date: '2026-12-24', items: [
    'Cancel a workout from any workout screen. It asks twice before anything is deleted.',
  ] },
  { version: '1.3.0', date: '2026-12-24', items: [
    'New Workouts tab: your workouts, common ones and your plan in one place. History moved into Progress.',
    'Adding an exercise: filter by body part and equipment, sort the list, and see well-known exercises first.',
    "Home opens today's planned workout directly.",
    'Profile and rest timer save by themselves.',
    'It is clearer that a finished workout still needs saving.',
    "Plainer words, larger tap areas, and text that follows your phone's text size.",
    'Fixed: the days in This week did not line up.',
  ] },
  { version: '1.2.0', date: '2026-12-24', items: [
    'Workouts now guide you one set at a time: photos, what to do, one big button, then a rest countdown.',
    'Choosing a workout shows a photo, how long it takes and what you need. See every exercise before you start.',
    'Plus and minus buttons for weight and reps. The weight carries over to your next set.',
    'All exercises lets you jump ahead, add an exercise or finish early.',
    'The beep now plays on any screen of the workout.',
  ] },
  { version: '1.1.0', date: '2026-12-24', items: [
    'Fixed: the menu at the bottom could move up on History and Progress in Safari.',
    'Add a note to a workout, and see it again the next time you do that workout.',
    'The screen stays on while you log, and a beep plays when rest ends. Turn either off in Settings.',
    'Home reminds you to back up after 30 days.',
    'Home shows how many weeks in a row you met your goal.',
    'Settings now shows the app version, with a link to the full change log.',
    "After an update, the app shows what's new, once.",
    'Updates now install as one complete set, so an interrupted update cannot leave the app half changed.',
    'Units now come before weight and height on the first screen.',
  ] },
  { version: '1.0.0', date: '2026-12-24', items: [
    'First version: log gym, home and cardio workouts, offline.',
    'Your own workouts, seven common ones, and a plan by day or in order.',
    'History, personal bests, charts, body log, BMI and calorie estimates.',
    'Share workouts with friends, and send programs to clients.',
    'Backup and restore.',
  ] },
];
export const VERSION = CHANGES[0].version;
export const CHANGELOG_URL = 'https://github.com/deninluvis/workout/blob/main/CHANGELOG.md';

// Version 1.0.0 did not record what was seen, so nothing recorded means 1.0.0
export function changesSince(seen, list = CHANGES) {
  const at = list.findIndex(c => c.version === (seen ?? '1.0.0'));
  return list.slice(0, at === -1 ? 1 : at);
}
