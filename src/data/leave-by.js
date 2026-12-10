/**
 * Leave-by times and drivers for events with a place.
 *
 * `leave_by:` sets how long it takes to get somewhere: a default number of
 * minutes, and per-place numbers or travel-time sensors (Waze, Google
 * Travel Time). A place matches when the event's location contains it.
 *
 * The driver lives in the event's own description as a `Driver: Name` line,
 * so it shows in every other calendar app and needs no storage of its own.
 */

const ENTITY_RE = /^sensor\.[a-z0-9_]+$/;
const DRIVER_RE = /^\s*(?:driver|motorista|fahrer(?:in)?)\s*:\s*(.+?)\s*$/im;

export function normaliseLeaveBy(raw) {
  if (raw == null || raw === false) return null;
  if (typeof raw === 'number') raw = { default: raw };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('family-hub-card: `leave_by` must be minutes or a map with `default` and `places`');
  }
  const def = raw.default == null ? null : Number(raw.default);
  if (def != null && (!Number.isFinite(def) || def < 0 || def > 600)) {
    throw new Error(`family-hub-card: leave_by \`default\` must be minutes from 0 to 600 (got "${raw.default}")`);
  }
  const places = [];
  for (const [place, v] of Object.entries(raw.places || {})) {
    if (typeof v === 'number' && v >= 0 && v <= 600) places.push({ place: place.toLowerCase(), minutes: v, sensor: null });
    else if (typeof v === 'string' && ENTITY_RE.test(v)) places.push({ place: place.toLowerCase(), minutes: null, sensor: v });
    else throw new Error(`family-hub-card: leave_by place "${place}" needs minutes or a sensor.* travel-time entity`);
  }
  // Longest names first, so "Leisure centre pool" wins over "Leisure centre".
  places.sort((a, b) => b.place.length - a.place.length);
  return { default: def, places };
}

/** Minutes of travel for an event, or null when there is nothing to go on. */
export function travelMinutes(event, leaveBy, hass) {
  if (!leaveBy || !event?.location || event.allDay) return null;
  const loc = event.location.toLowerCase();
  const hit = leaveBy.places.find((p) => loc.includes(p.place));
  if (hit?.sensor) {
    const v = Number(hass?.states?.[hit.sensor]?.state);
    if (Number.isFinite(v) && v >= 0) return Math.round(v);
  } else if (hit) return hit.minutes;
  return leaveBy.default;
}

/** When to leave: the event's start less the travel time. */
export function leaveTime(event, minutes) {
  if (minutes == null) return null;
  return new Date(event.start.getTime() - minutes * 60000);
}

export function driverOf(description) {
  const m = DRIVER_RE.exec(String(description || ''));
  return m ? m[1] : null;
}

/** The description with its driver line set, replaced or removed. */
export function withDriver(description, name) {
  const lines = String(description || '').split('\n').filter((l) => !DRIVER_RE.test(l));
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (name) lines.push(`Driver: ${name}`);
  return lines.join('\n').replace(/^\n+/, '');
}

/** The description without the driver line, for display. */
export function withoutDriver(description) {
  return withDriver(description, null);
}
