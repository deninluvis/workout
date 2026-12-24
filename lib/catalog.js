export const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

// MET per exercise, based on the Compendium of Physical Activities (pacompendium.com).
// Checked against the 2024 edition: jogging 7.5, self-paced walking 4, resistance training 3.5 / 5 / 6 (lib/calc.js).
// shortcut: the other values are general-effort figures not yet checked line by line; check before treating calories as more than an estimate.
const MET = {
  Aqua_Jogging: 6.8, Assault_Runner: 9.8, Bicycling: 7.5, Bicycling_Stationary: 7, Burpees: 8, Butt_Kicks: 8,
  Elliptical_Trainer: 5, Fan_Bike: 8.8, High_Knees: 8, Hiking: 5.3, Hill_Sprints: 11, Jogging_Treadmill: 7.5,
  Jumping_Jacks: 8, Kickboard_Swimming: 6, Prowler_Sprint: 9, Recumbent_Bike: 5, Rope_Jumping: 11, Rowing_On_Water: 5.8,
  Rowing_Stationary: 7, Rucking: 7, Running_Outdoor: 9.8, Running_Treadmill: 9.8, Shadow_Boxing: 7.8, Shuttle_Runs: 10,
  Skating: 7, Sprints: 12, Stairmaster: 9, Step_Mill: 9, Swimming_Backstroke: 4.8, Swimming_Breaststroke: 5.3,
  Swimming_Butterfly: 13.8, Swimming_Freestyle: 5.8, Trail_Running_Walking: 7, Walking_Outdoor: 4, Walking_Treadmill: 4,
};
export const cardioMet = id => MET[id] ?? 7;

export const EQUIPMENT = {
  dumbbell: 'Dumbbells', bands: 'Bands', kettlebells: 'Kettlebells', 'pull-up bar': 'Pull-up bar', 'bench or bars': 'Bench or bars',
  barbell: 'Barbell', 'e-z curl bar': 'EZ curl bar', 'exercise ball': 'Exercise ball', 'medicine ball': 'Medicine ball',
  'foam roll': 'Foam roller', cable: 'Cable machine', machine: 'Machines', other: 'Other',
};
export const equipLabel = e => EQUIPMENT[e] ?? 'No equipment';

export function matches(exercise, filter, owned) {
  if (filter === 'gym' || exercise.equip === 'body only') return true;
  return filter === 'mine' && owned.includes(exercise.equip);
}

export function search(list, text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = list.filter(e => { const t = `${e.name} ${e.muscle}`.toLowerCase(); return words.every(w => t.includes(w)); });
  const starts = e => (words[0] && e.name.toLowerCase().startsWith(words[0]) ? 0 : 1);
  return hits.sort((a, b) => starts(a) - starts(b) || (words[0] ? a.name.length - b.name.length : 0));
}
