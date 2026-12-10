import { localIso } from './forecast.js';

/**
 * Shared lists, the notes board and family jobs. All three are ordinary
 * `todo.*` lists, so a phone, a voice assistant or an automation can add to
 * them too. Who wrote a note, and who did a job and when, ride in the item's
 * description.
 */

const ENTITY_RE = /^todo\.[a-z0-9_]+$/;

export const TODO = { CREATE: 1, DELETE: 2, UPDATE: 4, MOVE: 8, DUE_DATE: 16, DUE_DATETIME: 32, DESCRIPTION: 64 };

export function supportsTodo(hass, entityId, bit) {
  return Boolean((hass?.states?.[entityId]?.attributes?.supported_features || 0) & bit);
}

function entityOf(raw, key) {
  const item = typeof raw === 'string' ? { entity: raw } : raw || {};
  if (!ENTITY_RE.test(String(item.entity || ''))) {
    throw new Error(`family-hub-card: \`${key}\` needs a todo.* entity (got "${item.entity}")`);
  }
  return item;
}

/** `lists:` — each a todo entity, or `{ entity, name, icon }`. */
export function normaliseLists(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('family-hub-card: `lists` must be a list of todo.* entities');
  return raw.map((r, i) => {
    const item = entityOf(r, `lists item ${i + 1}`);
    return { entity: item.entity, name: item.name ? String(item.name) : null, icon: item.icon ? String(item.icon) : 'mdi:format-list-checks' };
  });
}

/** `notes:` — a todo entity, or `{ entity, name }`. */
export function normaliseNotes(raw) {
  if (raw == null) return null;
  const item = entityOf(raw, 'notes');
  return { entity: item.entity, name: item.name ? String(item.name) : null };
}

/** `family_jobs:` — a todo entity, or `{ entity, name, reset_daily }`. */
export function normaliseJobs(raw) {
  if (raw == null) return null;
  const item = entityOf(raw, 'family_jobs');
  return { entity: item.entity, name: item.name ? String(item.name) : null, resetDaily: item.reset_daily === true };
}

/** Open items first in their own order, then done ones. */
export function sortItems(items) {
  const open = (items || []).filter((i) => i.status !== 'completed');
  const done = (items || []).filter((i) => i.status === 'completed');
  return [...open, ...done];
}

// ── family jobs ────────────────────────────────────────────────────────────

const DONE_RE = /^Done by (.+?) · (\d{4}-\d{2}-\d{2}T[\d:.]+Z)$/m;

export function doneByDescription(name, when) {
  return `Done by ${name} · ${when.toISOString()}`;
}

/** `{ name, at }` from a job's description, else null. */
export function parseDoneBy(description) {
  const m = DONE_RE.exec(String(description || ''));
  if (!m) return null;
  const at = new Date(m[2]);
  return Number.isNaN(at.getTime()) ? null : { name: m[1], at };
}

/** Jobs to reopen: done on an earlier day than today. */
export function staleJobs(items, now, tz) {
  const today = localIso(now, tz);
  return (items || []).filter((i) => {
    if (i.status !== 'completed') return false;
    const d = parseDoneBy(i.description);
    return d ? localIso(d.at, tz) < today : false;
  });
}

// ── notes ──────────────────────────────────────────────────────────────────

const NOTE_RE = /^(.+?) · (\d{4}-\d{2}-\d{2}T[\d:.]+Z)$/m;

export function noteDescription(name, when) {
  return `${name} · ${when.toISOString()}`;
}

/** `{ author, at }` for a note; notes left elsewhere have neither. */
export function parseNote(description) {
  const m = NOTE_RE.exec(String(description || ''));
  if (!m) return { author: null, at: null };
  const at = new Date(m[2]);
  return { author: m[1], at: Number.isNaN(at.getTime()) ? null : at };
}

/** Notes still showing: open, and not past their "just today" due date. */
export function visibleNotes(items, now, tz) {
  const today = localIso(now, tz);
  return (items || []).filter((i) => i.status !== 'completed' && !(i.due && String(i.due).slice(0, 10) < today));
}
