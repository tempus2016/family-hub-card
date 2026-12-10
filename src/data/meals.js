import { localParts } from './time.js';
import { overlapsDay } from './calendar-grid.js';

/**
 * The meal planner's data side. Meals stay ordinary events on the meals
 * calendar: a slot is read from the event's time (or a "Lunch:" style
 * prefix), and a new meal is written at the slot's usual time, so any other
 * calendar app shows the same plan.
 */

export const SLOTS = ['breakfast', 'lunch', 'dinner'];
export const SLOT_TIMES = { breakfast: ['08:00', '08:30'], lunch: ['12:30', '13:00'], dinner: ['18:00', '19:00'] };

const PREFIX = {
  breakfast: ['breakfast', 'pequeno-almoço', 'pequeno almoço', 'frühstück', 'fruhstuck'],
  lunch: ['lunch', 'almoço', 'almoco', 'mittagessen', 'mittag'],
  dinner: ['dinner', 'tea', 'supper', 'jantar', 'abendessen', 'abendbrot'],
};

export function normaliseMealSlots(raw) {
  if (raw == null) return [...SLOTS];
  const list = Array.isArray(raw) ? raw : [raw];
  for (const s of list) {
    if (!SLOTS.includes(s)) {
      throw new Error(`family-hub-card: unknown meal slot "${s}" — expected ${SLOTS.join(', ')}`);
    }
  }
  if (!list.length) throw new Error('family-hub-card: `meal_slots` needs at least one slot');
  return SLOTS.filter((s) => list.includes(s));
}

export function normaliseFavourites(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('family-hub-card: `meal_favourites` must be a list of meal names');
  return raw.map((m) => String(m).trim()).filter(Boolean);
}

function prefixed(summary) {
  const s = String(summary || '').toLowerCase();
  for (const [slot, words] of Object.entries(PREFIX)) {
    if (words.some((w) => s.startsWith(`${w}:`) || s.startsWith(`${w} -`))) return slot;
  }
  return null;
}

/** The meal's name without a slot prefix. */
export function mealName(summary) {
  const s = String(summary || '');
  return prefixed(s) ? s.replace(/^[^:-]+\s*[:-]\s*/, '') : s;
}

/** Which slot an event fills: its prefix, else its local start time. All-day is dinner. */
export function slotOf(event, tz) {
  const p = prefixed(event.summary);
  if (p) return p;
  if (event.allDay) return 'dinner';
  const { hour } = localParts(event.start, tz);
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  return 'dinner';
}

/** Days with their meals by slot. A slot not shown on the planner folds into the nearest shown one. */
export function mealWeek(meals, days, tz, slots = SLOTS) {
  const fold = (slot) => {
    if (slots.includes(slot)) return slot;
    const i = SLOTS.indexOf(slot);
    return slots.reduce((best, s) => (Math.abs(SLOTS.indexOf(s) - i) < Math.abs(SLOTS.indexOf(best) - i) ? s : best), slots[0]);
  };
  return days.map((day) => {
    const bySlot = Object.fromEntries(slots.map((s) => [s, []]));
    for (const e of meals || []) {
      if (!overlapsDay(e, day.start, day.end)) continue;
      bySlot[fold(slotOf(e, tz))].push(e);
    }
    return { day, slots: bySlot };
  });
}

/** Configured favourites first, then the most planned meals in view, up to `max`. */
export function favourites(configured, meals, max = 8) {
  const counts = new Map();
  for (const e of meals || []) {
    const n = mealName(e.summary).trim();
    if (n) counts.set(n, (counts.get(n) || 0) + 1);
  }
  const seen = new Set();
  const out = [];
  const push = (n) => {
    const k = n.toLowerCase();
    if (seen.has(k) || out.length >= max) return;
    seen.add(k);
    out.push(n);
  };
  configured.forEach(push);
  [...counts.entries()].sort((a, b) => b[1] - a[1]).forEach(([n]) => push(n));
  return out;
}

/** Ingredient lines from a meal's description: one per line, bullets stripped. */
export function ingredients(event) {
  return String(event?.description || '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((l) => l && !/^(?:driver|notes?)\s*:/i.test(l));
}

/** `calendar.create_event` fields for a new meal in a slot. */
export function mealFields(date, slot, title, entityId) {
  const [start, end] = SLOT_TIMES[slot];
  return { entityId, title, date, allDay: false, start, end };
}
