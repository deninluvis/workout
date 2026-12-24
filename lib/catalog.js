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

export const PARTS = { chest: 'Chest', back: 'Back', legs: 'Legs', shoulders: 'Shoulders', arms: 'Arms', core: 'Core', cardio: 'Cardio' };
const PART_OF = {
  chest: 'chest', 'middle back': 'back', lats: 'back', 'lower back': 'back', traps: 'back', shoulders: 'shoulders', neck: 'shoulders', biceps: 'arms', triceps: 'arms', forearms: 'arms',
  abdominals: 'core', quadriceps: 'legs', hamstrings: 'legs', calves: 'legs', glutes: 'legs', adductors: 'legs', abductors: 'legs',
};
export const partOf = e => (e.kind === 'cardio' ? 'cardio' : PART_OF[e.muscle]);

// Well-known exercises, most familiar first. Shown before the other 800.
export const KNOWN = [
  'Pushups', 'Bodyweight_Squat', 'Plank', 'Crunches', 'Sit-Up', 'Bodyweight_Walking_Lunge', 'Pullups', 'Chin-Up', 'Butt_Lift_Bridge', 'Burpees', 'Jumping_Jacks', 'Mountain_Climbers',
  'Dumbbell_Bench_Press', 'Dumbbell_Shoulder_Press', 'Dumbbell_Bicep_Curl', 'Hammer_Curls', 'Dumbbell_Lunges', 'Goblet_Squat', 'One-Arm_Dumbbell_Row', 'Side_Lateral_Raise', 'Dumbbell_Flyes', 'Incline_Dumbbell_Press', 'Dumbbell_Shrug',
  'Barbell_Bench_Press_-_Medium_Grip', 'Barbell_Squat', 'Barbell_Deadlift', 'Romanian_Deadlift', 'Bent_Over_Barbell_Row', 'Standing_Military_Press', 'Barbell_Curl', 'Barbell_Hip_Thrust',
  'Leg_Press', 'Wide-Grip_Lat_Pulldown', 'Seated_Cable_Rows', 'Triceps_Pushdown', 'Leg_Extensions', 'Lying_Leg_Curls', 'Standing_Calf_Raises', 'Machine_Bench_Press', 'Butterfly', 'Cable_Crossover', 'Face_Pull',
  'Bench_Dips', 'Dips_-_Chest_Version', 'Lying_Triceps_Press', 'Russian_Twist', 'Reverse_Crunch', 'Hanging_Leg_Raise', 'Dead_Bug', 'Superman', 'Hyperextensions_Back_Extensions',
  'Walking_Outdoor', 'Running_Outdoor', 'Running_Treadmill', 'Walking_Treadmill', 'Bicycling', 'Bicycling_Stationary', 'Rowing_Stationary', 'Elliptical_Trainer', 'Rope_Jumping', 'Swimming_Freestyle',
];
export const SORTS = { known: 'Well known first', az: 'A to Z', recent: 'Recently done' };
// recent maps an exercise id to when it was last done. Ties keep the order they came in.
export function sortBy(list, sort, recent = new Map()) {
  if (sort === 'az') return list.toSorted((a, b) => a.name.localeCompare(b.name));
  if (sort === 'recent') return list.toSorted((a, b) => (recent.get(b.id) ?? 0) - (recent.get(a.id) ?? 0));
  const rank = e => { const i = KNOWN.indexOf(e.id); return e.id.startsWith('my-') ? -1 : i === -1 ? KNOWN.length : i; }, ranks = new Map(list.map(e => [e, rank(e)]));
  return list.toSorted((a, b) => ranks.get(a) - ranks.get(b));
}
