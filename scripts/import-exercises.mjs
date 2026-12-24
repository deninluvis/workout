// Builds data/exercises.json from free-exercise-db (public domain).
// Usage: node scripts/import-exercises.mjs path/to/dist/exercises.json
import { readFileSync, writeFileSync } from 'node:fs';

const BAR = /pull[- ]?ups?\b|\bchins?\b(?! to)|muscle up|hanging|one handed hang/i;
const BENCH = /(?<!hyperextension )\bbench\b|\bdips?\b|parallel bar|^decline/i;
const FREE_CARDIO = /^(Burpees|Butt Kicks|High Knees|Hill Sprints|Jumping Jacks|Running, Outdoor|Shadow Boxing|Shuttle Runs|Sprints|Trail Running|Walking, Outdoor|Hiking)/;
const REPS_ONLY = ['body only', 'pull-up bar', 'bench or bars', 'bands', 'exercise ball'];

function equipOf(e) {
  if (e.category === 'cardio') return FREE_CARDIO.test(e.name) ? 'body only' : e.equipment;
  if (e.equipment === 'body only' || e.equipment === 'other') {
    if (BAR.test(e.name)) return 'pull-up bar';
    if (BENCH.test(e.name)) return 'bench or bars';
  }
  return e.equipment;
}

function kindOf(e, equip) {
  if (e.category === 'cardio') return 'cardio';
  if (e.category === 'stretching' || equip === 'foam roll') return 'time';
  if (e.force === 'static' && equip === 'body only') return 'time';
  if (REPS_ONLY.includes(equip) || e.category === 'plyometrics' || /suspended|ring dips|inverted row|rope climb|bodyweight/i.test(e.name)) return 'body';
  return 'weight';
}

const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const out = raw.map(e => {
  const equip = equipOf(e);
  return { id: e.id, name: e.name, kind: kindOf(e, equip), equip, muscle: e.primaryMuscles[0] ?? 'full body', steps: e.instructions, img: e.images };
}).sort((a, b) => a.name.localeCompare(b.name, 'en'));
writeFileSync(new URL('../data/exercises.json', import.meta.url), '[\n' + out.map(e => JSON.stringify(e)).join(',\n') + '\n]\n');
console.log(out.length, 'exercises');
