import { localIso } from './forecast.js';
import { stateDate } from './badges.js';
import { isBirthday } from './event-icons.js';

const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;
const FULL = /^\d{4}-\d{2}-\d{2}$/;
const YEARLY = /^\d{2}-\d{2}$/;

/**
 * `countdowns:` — days to go until the things that matter. An item is a
 * fixed date (`date: 2026-12-25`), a yearly one (`date: 12-25`), an entity
 * whose state is a date, or a calendar whose next events are counted down to.
 */
export function normaliseCountdowns(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('family-hub-card: `countdowns` must be a list');
  return raw.map((c, i) => {
    const item = c || {};
    if (item.entity != null) {
      if (!ENTITY_RE.test(String(item.entity))) {
        throw new Error(`family-hub-card: countdowns item ${i + 1} has an invalid \`entity\` "${item.entity}"`);
      }
    } else {
      if (!item.name) throw new Error(`family-hub-card: countdowns item ${i + 1} needs a \`name\``);
      if (!FULL.test(String(item.date || '')) && !YEARLY.test(String(item.date || ''))) {
        throw new Error(`family-hub-card: countdown "${item.name}" needs a \`date\` like 2026-12-25 or 12-25`);
      }
    }
    return {
      entity: item.entity || null,
      name: item.name ? String(item.name) : null,
      date: item.date ? String(item.date) : null,
      icon: item.icon ? String(item.icon) : null,
      color: item.color ? String(item.color) : null,
      calendar: String(item.entity || '').startsWith('calendar.'),
    };
  });
}

function dayNumber(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

/** Whole days from `todayIso` to `iso`. */
export function daysBetween(todayIso, iso) {
  return Math.round(dayNumber(iso) - dayNumber(todayIso));
}

/**
 * Upcoming countdowns, soonest first: `{ name, days, icon, color }`. Today
 * counts as 0; anything in the past is dropped (a yearly date rolls on to
 * next year). Calendar items contribute their next `perCalendar` events.
 */
export function countdownItems(items, { hass, events = [], now, tz, max = 4, perCalendar = 2 }) {
  const today = localIso(now, tz);
  const year = Number(today.slice(0, 4));
  const out = [];
  for (const c of items || []) {
    if (c.calendar) {
      const next = events
        .filter((e) => e.calendar === c.entity && daysBetween(today, localIso(e.start, tz)) >= 0)
        .sort((a, b) => a.start - b.start)
        .slice(0, perCalendar);
      for (const e of next) {
        out.push({
          name: e.summary, days: daysBetween(today, localIso(e.start, tz)),
          icon: c.icon || (isBirthday(e.summary) ? 'mdi:cake-variant' : null), color: c.color,
        });
      }
      continue;
    }
    let iso;
    let name = c.name;
    if (c.entity) {
      const st = hass?.states?.[c.entity];
      iso = st ? stateDate(st.state, tz) : null;
      name = name || st?.attributes?.friendly_name || c.entity;
    } else if (YEARLY.test(c.date)) {
      iso = `${year}-${c.date}`;
      if (daysBetween(today, iso) < 0) iso = `${year + 1}-${c.date}`;
    } else {
      iso = c.date;
    }
    if (!iso) continue;
    const days = daysBetween(today, iso);
    if (days < 0) continue;
    out.push({ name, days, icon: c.icon, color: c.color });
  }
  return out.sort((a, b) => a.days - b.days).slice(0, max);
}
