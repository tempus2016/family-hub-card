import { logFailure } from '../data/log.js';
import { localParts } from '../data/time.js';

/**
 * Changing and removing calendar events. Offered only where the calendar
 * says it can (Local Calendar, CalDAV and Google do; TaskMate's do not), and
 * only for events the API returned a uid for.
 */

const DELETE_EVENT = 2; // CalendarEntityFeature.DELETE_EVENT
const UPDATE_EVENT = 4; // CalendarEntityFeature.UPDATE_EVENT

const features = (hass, entityId) => hass?.states?.[entityId]?.attributes?.supported_features || 0;

export function canUpdate(hass, event) {
  return Boolean(event?.uid && (features(hass, event.calendar) & UPDATE_EVENT));
}

export function canDelete(hass, event) {
  return Boolean(event?.uid && (features(hass, event.calendar) & DELETE_EVENT));
}

const pad = (n) => String(n).padStart(2, '0');

/** Form fields for an existing event, in HA's timezone. */
export function fieldsFrom(event, tz) {
  const s = localParts(event.start, tz);
  const date = `${s.year}-${pad(s.month + 1)}-${pad(s.day)}`;
  if (event.allDay) {
    return { entityId: event.calendar, title: event.summary, date, allDay: true, start: '', end: '', location: event.location || '', description: event.description || '' };
  }
  const e = localParts(event.end, tz);
  return {
    entityId: event.calendar, title: event.summary, date, allDay: false,
    start: `${pad(s.hour)}:${pad(s.minute)}`, end: `${pad(e.hour)}:${pad(e.minute)}`,
    location: event.location || '', description: event.description || '',
  };
}

function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * `calendar/event/update` message. A recurring event changes this
 * occurrence only. Times are local wall-clock strings; HA reads them in its
 * own timezone. An end before the start rolls to the next day.
 */
export function updateMessage(event, f) {
  const ev = { summary: f.title };
  if (f.allDay || !f.start) {
    ev.dtstart = f.date;
    ev.dtend = addDays(f.date, 1);
  } else {
    const end = f.end || `${pad((Number(f.start.slice(0, 2)) + 1) % 24)}:${f.start.slice(3, 5)}`;
    const endDate = end <= f.start ? addDays(f.date, 1) : f.date;
    ev.dtstart = `${f.date}T${f.start}:00`;
    ev.dtend = `${endDate}T${end}:00`;
  }
  ev.description = f.description || '';
  ev.location = f.location || '';
  const msg = { type: 'calendar/event/update', entity_id: event.calendar, uid: event.uid, event: ev };
  if (event.recurrenceId) msg.recurrence_id = event.recurrenceId;
  return msg;
}

export function deleteMessage(event) {
  const msg = { type: 'calendar/event/delete', entity_id: event.calendar, uid: event.uid };
  if (event.recurrenceId) msg.recurrence_id = event.recurrenceId;
  return msg;
}

async function send(hass, msg, key) {
  try {
    await hass.callWS(msg);
    return { ok: true };
  } catch (err) {
    logFailure(key, `could not change ${msg.entity_id}`, err);
    return { ok: false, error: err?.message || String(err) };
  }
}

export const updateEvent = (hass, event, fields) => send(hass, updateMessage(event, fields), `edit:event:${event.calendar}`);
export const deleteEvent = (hass, event) => send(hass, deleteMessage(event), `delete:event:${event.calendar}`);
