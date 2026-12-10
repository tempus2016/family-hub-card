import { localIso } from './forecast.js';

/**
 * Turns that rotate on their own: "whose turn to feed the cat". The turn is
 * worked out from the date, so every tablet agrees and nothing is stored.
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;
// A Monday, so weekly turns change on Monday unless `start` says otherwise.
const DEFAULT_START = '2024-01-01';

export function normaliseRotations(list, names = []) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw new Error('family-hub-card: `rotations` must be a list');
  const known = new Set(names.map((n) => String(n).toLowerCase()));
  return list.map((r, i) => {
    const where = `rotations item ${i + 1}`;
    if (!r || typeof r !== 'object') throw new Error(`family-hub-card: ${where} must be a mapping with name and people`);
    if (!r.name) throw new Error(`family-hub-card: ${where} needs a \`name\``);
    if (!Array.isArray(r.people) || r.people.length < 2) {
      throw new Error(`family-hub-card: ${where} ("${r.name}") needs \`people\`: a list of at least two names`);
    }
    for (const p of r.people) {
      if (known.size && !known.has(String(p).toLowerCase())) {
        throw new Error(`family-hub-card: ${where} ("${r.name}") names "${p}", who is not in \`people\``);
      }
    }
    const every = r.every ?? 'day';
    if (!['day', 'week'].includes(every)) throw new Error(`family-hub-card: ${where} ("${r.name}") \`every\` must be day or week`);
    if (r.start != null && !ISO.test(String(r.start))) throw new Error(`family-hub-card: ${where} ("${r.name}") \`start\` must be a date like 2026-01-05`);
    return { name: String(r.name), people: r.people.map(String), every, start: r.start ? String(r.start) : DEFAULT_START, icon: r.icon || 'mdi:rotate-3d-variant' };
  });
}

const dayNumber = (iso) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);

/** `{ now, next }`: whose turn it is today and whose it is next time. */
export function whoseTurn(rotation, date, tz) {
  const days = dayNumber(localIso(date, tz)) - dayNumber(rotation.start);
  const step = Math.floor(days / (rotation.every === 'week' ? 7 : 1));
  const n = rotation.people.length;
  const i = ((step % n) + n) % n;
  return { now: rotation.people[i], next: rotation.people[(i + 1) % n] };
}
