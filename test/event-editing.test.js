import { describe, it, expect, vi } from 'vitest';
import { parseLine } from '../src/add/quick-parse.js';
import { normaliseLeaveBy, travelMinutes, leaveTime, driverOf, withDriver, withoutDriver } from '../src/data/leave-by.js';
import { canUpdate, canDelete, fieldsFrom, updateMessage, deleteMessage, updateEvent } from '../src/add/event-edit.js';
import { normaliseEvent } from '../src/data/calendar-source.js';

const TZ = 'Europe/London';
const NOW = new Date('2026-12-10T10:00:00Z'); // Thursday
const people = [{ id: 'ana', name: 'Ana' }, { id: 'ben', name: 'Ben' }, { id: 'mum', name: 'Mary Jo' }];
const p = (s, o = {}) => parseLine(s, { now: NOW, tz: TZ, people, ...o });

describe('parseLine', () => {
  it('reads the mockup sentence', () => {
    expect(p('Dentist Friday 9:30 for Ana at Inverness')).toEqual({
      title: 'Dentist', date: '2026-12-11', start: '09:30', end: '10:30', allDay: false, personId: 'ana', location: 'Inverness',
    });
  });

  it('handles today, tomorrow, next weekday and same weekday', () => {
    expect(p('Swim today 4pm').date).toBe('2026-12-10');
    expect(p('Swim tomorrow 4pm').date).toBe('2026-12-11');
    expect(p('Swim Thursday 4pm').date).toBe('2026-12-10');
    expect(p('Swim next Thursday').date).toBe('2026-12-17');
    expect(p('Swim on Monday').date).toBe('2026-12-14');
    expect(p('Swim on Monday').title).toBe('Swim');
  });

  it('reads dates in several forms and rolls past ones to next year', () => {
    expect(p('Party 24/12').date).toBe('2026-12-24');
    expect(p('Party 3 Jan').date).toBe('2027-01-03');
    expect(p('Party Jan 3rd').date).toBe('2027-01-03');
    expect(p('Party 1/2/2027').date).toBe('2027-02-01');
  });

  it('reads times and ranges', () => {
    expect(p('Match 10am')).toMatchObject({ start: '10:00', end: '11:00' });
    expect(p('Match 10 am')).toMatchObject({ start: '10:00' });
    expect(p('Match at 5')).toMatchObject({ start: '17:00', title: 'Match' });
    expect(p('Flight 05:30')).toMatchObject({ start: '05:30' });
    expect(p('Flight 5:30am')).toMatchObject({ start: '05:30' });
    expect(p('Match 5-6pm')).toMatchObject({ start: '17:00', end: '18:00' });
    expect(p('Match 17:30 to 19:00')).toMatchObject({ start: '17:30', end: '19:00' });
    expect(p('Match 12pm').start).toBe('12:00');
    expect(p('Match 12am').start).toBe('00:00');
  });

  it('keeps a bare number in the title and is all day without a time', () => {
    expect(p('Year 5 assembly')).toMatchObject({ title: 'Year 5 assembly', allDay: true, start: null });
  });

  it('finds people by name, multi-word and possessive', () => {
    expect(p("Ben's party Saturday").personId).toBe('ben');
    expect(p('Haircut for Mary Jo tomorrow')).toMatchObject({ personId: 'mum', title: 'Haircut' });
    expect(p('Bananas').personId).toBeNull();
  });

  it('understands Portuguese and German words', () => {
    expect(p('Dentista sexta às 9:30 para Ana', { lang: 'pt' })).toMatchObject({ title: 'Dentista', date: '2026-12-11', start: '09:30', personId: 'ana' });
    expect(p('Zahnarzt morgen 15 Uhr', { lang: 'de' })).toMatchObject({ title: 'Zahnarzt', date: '2026-12-11', start: '15:00' });
    expect(p('Do it now').title).toBe('Do it now');
  });

  it('returns an empty title for empty input', () => {
    expect(p('').title).toBe('');
  });
});

describe('leave by and drivers', () => {
  const ev = { start: new Date('2026-12-10T17:30:00Z'), location: 'Astro pitch, Golspie', allDay: false };

  it('validates config and names the bad place', () => {
    expect(normaliseLeaveBy(15)).toEqual({ default: 15, places: [] });
    expect(() => normaliseLeaveBy({ places: { Pool: 'light.x' } })).toThrow(/"Pool"/);
    expect(() => normaliseLeaveBy({ default: -1 })).toThrow(/default/);
    expect(normaliseLeaveBy(null)).toBeNull();
  });

  it('matches places, reads sensors and falls back to the default', () => {
    const cfg = normaliseLeaveBy({ default: 10, places: { 'astro pitch': 20, pool: 'sensor.waze_pool' } });
    const hass = { states: { 'sensor.waze_pool': { state: '17.6' } } };
    expect(travelMinutes(ev, cfg, hass)).toBe(20);
    expect(travelMinutes({ ...ev, location: 'Leisure Pool' }, cfg, hass)).toBe(18);
    expect(travelMinutes({ ...ev, location: 'Leisure Pool' }, cfg, { states: {} })).toBe(10);
    expect(travelMinutes({ ...ev, location: 'Shop' }, cfg, hass)).toBe(10);
    expect(travelMinutes({ ...ev, location: '' }, cfg, hass)).toBeNull();
    expect(travelMinutes({ ...ev, allDay: true }, cfg, hass)).toBeNull();
    expect(leaveTime(ev, 20).toISOString()).toBe('2026-12-10T17:10:00.000Z');
  });

  it('reads, sets and clears the driver line', () => {
    expect(driverOf('Bring boots\nDriver: John')).toBe('John');
    expect(driverOf('Fahrer: Ana')).toBe('Ana');
    expect(withDriver('Bring boots\nDriver: John', 'Ana')).toBe('Bring boots\nDriver: Ana');
    expect(withDriver('', 'Ana')).toBe('Driver: Ana');
    expect(withoutDriver('Bring boots\nDriver: John')).toBe('Bring boots');
  });
});

describe('editing events', () => {
  const hass = { states: { 'calendar.home': { attributes: { supported_features: 7 } }, 'calendar.tm': { attributes: { supported_features: 0 } } } };
  const timed = normaliseEvent({ uid: 'u1', summary: 'Dentist', start: { dateTime: '2026-12-11T09:30:00+00:00' }, end: { dateTime: '2026-12-11T10:30:00+00:00' }, location: 'Inverness' }, 'ana', TZ, 'calendar.home');
  const series = normaliseEvent({ uid: 'u2', recurrence_id: '20261211', summary: 'Swim', start: { date: '2026-12-11' }, end: { date: '2026-12-12' } }, 'ana', TZ, 'calendar.home');

  it('keeps uid and recurrence id', () => {
    expect(timed.uid).toBe('u1');
    expect(series.recurrenceId).toBe('20261211');
  });

  it('only offers what the calendar supports', () => {
    expect(canUpdate(hass, timed)).toBe(true);
    expect(canDelete(hass, timed)).toBe(true);
    expect(canUpdate(hass, { ...timed, calendar: 'calendar.tm' })).toBe(false);
    expect(canUpdate(hass, { ...timed, uid: null })).toBe(false);
  });

  it('turns an event into form fields in local time', () => {
    const summer = normaliseEvent({ uid: 'u3', summary: 'BBQ', start: { dateTime: '2026-07-01T23:30:00+00:00' }, end: { dateTime: '2026-07-02T00:30:00+00:00' } }, 'ana', TZ, 'calendar.home');
    expect(fieldsFrom(summer, TZ)).toMatchObject({ date: '2026-07-02', start: '00:30', end: '01:30', allDay: false });
    expect(fieldsFrom(series, TZ)).toMatchObject({ date: '2026-12-11', allDay: true });
  });

  it('builds update and delete messages, one occurrence of a series', () => {
    expect(updateMessage(timed, { title: 'Dentist', date: '2026-12-12', start: '09:30', end: '10:30', location: 'Inverness', description: '' })).toEqual({
      type: 'calendar/event/update', entity_id: 'calendar.home', uid: 'u1',
      event: { summary: 'Dentist', dtstart: '2026-12-12T09:30:00', dtend: '2026-12-12T10:30:00', description: '', location: 'Inverness' },
    });
    expect(updateMessage(series, { title: 'Swim', date: '2026-12-13', allDay: true })).toMatchObject({ recurrence_id: '20261211', event: { dtstart: '2026-12-13', dtend: '2026-12-14' } });
    expect(updateMessage(timed, { title: 'Late', date: '2026-12-12', start: '23:30', end: '00:30' }).event.dtend).toBe('2026-12-13T00:30:00');
    expect(deleteMessage(series)).toEqual({ type: 'calendar/event/delete', entity_id: 'calendar.home', uid: 'u2', recurrence_id: '20261211' });
  });

  it('reports a failed update instead of throwing', async () => {
    const res = await updateEvent({ callWS: vi.fn().mockRejectedValue(new Error('nope')) }, timed, { title: 'x', date: '2026-12-12', allDay: true });
    expect(res).toEqual({ ok: false, error: 'nope' });
  });
});
