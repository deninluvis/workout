const LB = 2.2046226218;
const EFFORT = { light: 3.5, moderate: 5, hard: 6 };

export function parseNum(text) {
  const s = String(text).trim().replace(',', '.');
  return /^\d{1,5}(\.\d*)?$/.test(s) ? Number(s) : null;
}

const round1 = n => Math.round(n * 10) / 10;
export const toKg = (n, units) => (units === 'lb' ? n / LB : n);
export const fromKg = (kg, units) => (units === 'lb' ? round1(kg * LB) : Math.round(kg * 100) / 100);

// Epley, only trusted for 1 to 12 reps
export function oneRepMax(kg, reps) {
  if (!kg || !(reps >= 1 && reps <= 12)) return null;
  return reps === 1 ? kg : round1(kg * (1 + reps / 30));
}

export const bmi = (kg, cm) => (kg && cm ? kg / (cm / 100) ** 2 : null);
export const healthyRange = cm => [18.5, 24.9].map(b => b * (cm / 100) ** 2);

// Mifflin-St Jeor
export function restingKcal({ kg, cm, age, sex }) {
  if (!kg || !cm || !age || !sex) return null;
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'm' ? 5 : -161);
}

export function sessionKcal(session, body, metOf) {
  if (!body.kg) return null;
  const perHour = restingKcal(body) ? restingKcal(body) / 24 : body.kg;
  let cardioMins = 0, effort = 0;
  for (const item of session.items) {
    const met = metOf(item.ex);
    if (met) for (const s of item.sets) if (s.done && s.mins) { cardioMins += s.mins; effort += met * s.mins; }
  }
  effort += EFFORT[session.effort] * Math.max(0, session.mins - cardioMins);
  return perHour * effort / 60;
}

export function bests(kind, sets) {
  const done = sets.filter(s => s.done);
  if (!done.length) return null;
  const top = key => Math.max(0, ...done.map(s => s[key] ?? 0));
  if (kind === 'time') return { secs: top('secs') };
  if (kind === 'cardio') return { mins: top('mins'), km: top('km') };
  if (kind === 'body') return { reps: top('reps'), kg: top('kg') };
  const kg = top('kg');
  return { kg, reps: Math.max(...done.filter(s => (s.kg ?? 0) === kg).map(s => s.reps ?? 0)), max: Math.max(0, ...done.map(s => oneRepMax(s.kg, s.reps) ?? 0)) };
}

// Heights are typed as cm, or as 5'10 / 5 10 / 70 (inches) with lb
export function parseHeight(text, units) {
  if (units === 'kg') return parseNum(text);
  text = text.replace(/[’′]/g, "'").replace(/[”″]|''/g, '"'); // iPhone keyboards type curly quotes
  const m = /^\s*(\d)\s*(?:'|ft|\s)\s*(\d{1,2})?\s*(?:"|in)?\s*$/.exec(text);
  const inches = m ? m[1] * 12 + Number(m[2] ?? 0) : parseNum(text);
  return inches === null ? null : inches * 2.54;
}
export function showHeight(cm, units) {
  if (units === 'kg') return `${Math.round(cm * 10) / 10} cm`;
  const inches = Math.round(cm / 2.54);
  return `${Math.floor(inches / 12)}'${inches % 12}"`;
}
