import { overlapsDay } from './calendar-grid.js';
import { localIso } from './forecast.js';
import { iconFor } from './event-icons.js';

const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;

/**
 * `day_badges:` — small chips under a day's heading. Each item names an
 * entity. A calendar shows each of its events as a badge on the days it
 * covers (bin days, school holidays). Any other entity whose state is a date
 * or a timestamp (a bin-collection sensor, an input_datetime) shows one badge
 * on that date.
 */
export function normaliseBadges(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('family-hub-card: `day_badges` must be a list');
  return raw.map((b, i) => {
    const item = typeof b === 'string' ? { entity: b } : b || {};
    if (!ENTITY_RE.test(String(item.entity || ''))) {
      throw new Error(`family-hub-card: day_badges item ${i + 1} needs a valid \`entity\` (got "${item.entity}")`);
    }
    return {
      id: `badge-${i}`,
      entity: item.entity,
      name: item.name ? String(item.name) : null,
      icon: item.icon ? String(item.icon) : null,
      color: item.color ? String(item.color) : null,
      calendar: String(item.entity).startsWith('calendar.'),
    };
  });
}

/** The date an entity's state names, as a local ISO date, else null. */
export function stateDate(state, tz) {
  const s = String(state || '');
  if (!DATE_RE.test(s)) return null;
  if (s.length === 10) return s;
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? s.slice(0, 10) : localIso(d, tz);
}

/** The badges for one day: `{ label, icon, color }`. */
export function badgesOn(day, { badges = [], badgeEvents = [], hass, tz }) {
  const out = [];
  const iso = localIso(day.date, tz);
  for (const b of badges) {
    if (b.calendar) {
      for (const e of badgeEvents) {
        if (e.badge !== b.id || !overlapsDay(e, day.start, day.end)) continue;
        out.push({ label: b.name ? `${b.name}: ${e.summary}` : e.summary, icon: b.icon || iconFor(e.summary), color: b.color });
      }
      continue;
    }
    const st = hass?.states?.[b.entity];
    if (!st || stateDate(st.state, tz) !== iso) continue;
    out.push({ label: b.name || st.attributes?.friendly_name || b.entity, icon: b.icon || st.attributes?.icon || null, color: b.color });
  }
  return out;
}
