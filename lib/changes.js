// Newest first. For each release, add an entry here, copy it to CHANGELOG.md and set VERSION in sw.js.
export const CHANGES = [
  { version: '1.1.0', date: '2026-12-24', items: [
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
