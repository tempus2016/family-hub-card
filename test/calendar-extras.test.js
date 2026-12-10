import { describe, it, expect } from 'vitest';
import { forecastByDay, localIso } from '../src/data/forecast.js';
import { findClashes } from '../src/data/clashes.js';
import { iconFor, isBirthday } from '../src/data/event-icons.js';
import { normaliseBadges, stateDate, badgesOn } from '../src/data/badges.js';
import { normaliseCountdowns, daysBetween, countdownItems } from '../src/data/countdowns.js';
import { normaliseConfig } from '../src/data/config.js';

const TZ = 'Europe/London';
const ana = { id: 'ana', name: 'Ana' };
const ben = { id: 'ben', name: 'Ben' };
const family = { id: 'family', name: 'Family', shared: true };
const ev = (id, s, e, extra = {}) => ({ id, summary: id, start: new Date(s), end: new Date(e), ...extra });
const row = (event, person, people) => ({ event, person, people: people || [person] });

describe('forecastByDay', () => {
  it('keys by local date and keeps the first entry per day', () => {
    const m = forecastByDay([
      { datetime: '2026-12-10T23:30:00Z', condition: 'rainy', temperature: 7.6, templow: 2.2 },
      { datetime: '2026-12-10T23:45:00Z', condition: 'sunny', temperature: 9 },
      { datetime: 'nonsense' },
    ], TZ);
    expect(m.get('2026-12-10')).toEqual({ condition: 'rainy', high: 8, low: 2 });
    expect(m.size).toBe(1);
  });

  it('uses the HA timezone across midnight', () => {
    expect(localIso(new Date('2026-07-01T23:30:00Z'), TZ)).toBe('2026-07-02');
    expect(localIso(new Date('2026-07-01T23:30:00Z'), 'UTC')).toBe('2026-07-01');
  });
});

describe('findClashes', () => {
  it('flags overlapping events for the same person', () => {
    const a = ev('a', '2026-12-10T17:00:00Z', '2026-12-10T18:00:00Z');
    const b = ev('b', '2026-12-10T17:30:00Z', '2026-12-10T19:00:00Z');
    const r = findClashes([row(a, ana), row(b, ana)]);
    expect(r.pairs).toHaveLength(1);
    expect([...r.ids]).toEqual(['a', 'b']);
  });

  it('ignores back-to-back events, all-day events, chores and the shared person', () => {
    const a = ev('a', '2026-12-10T17:00:00Z', '2026-12-10T18:00:00Z');
    const b = ev('b', '2026-12-10T18:00:00Z', '2026-12-10T19:00:00Z');
    const c = ev('c', '2026-12-10T17:00:00Z', '2026-12-10T18:00:00Z', { allDay: true });
    const d = ev('d', '2026-12-10T17:00:00Z', '2026-12-10T18:00:00Z');
    const f1 = ev('f1', '2026-12-10T17:00:00Z', '2026-12-10T18:00:00Z');
    const f2 = ev('f2', '2026-12-10T17:10:00Z', '2026-12-10T18:00:00Z');
    expect(findClashes([row(a, ana), row(b, ana), row(c, ana), { ...row(d, ana), chore: {} }]).pairs).toHaveLength(0);
    expect(findClashes([row(f1, family), row(f2, family)]).pairs).toHaveLength(0);
  });

  it('flags two people needed in two places at once', () => {
    const a = ev('a', '2026-12-10T17:00:00Z', '2026-12-10T18:00:00Z', { location: 'Pool' });
    const b = ev('b', '2026-12-10T17:30:00Z', '2026-12-10T18:30:00Z', { location: 'School' });
    const c = ev('c', '2026-12-10T17:30:00Z', '2026-12-10T18:30:00Z', { location: 'pool ' });
    expect(findClashes([row(a, ana), row(b, ben)]).pairs).toHaveLength(1);
    expect(findClashes([row(a, ana), row(c, ben)]).pairs).toHaveLength(0);
  });
});

describe('event icons', () => {
  it('matches whole words in several languages', () => {
    expect(iconFor('Football training')).toBe('mdi:soccer');
    expect(iconFor('Zahnarzt 9 Uhr')).toBe('mdi:tooth');
    expect(iconFor('Footballer')).toBeNull();
    expect(iconFor('')).toBeNull();
  });

  it('lets the config add words, checked first', () => {
    expect(iconFor('Brass band', { band: 'mdi:trumpet' })).toBe('mdi:trumpet');
    expect(iconFor('Football', { football: 'mdi:whistle' })).toBe('mdi:whistle');
  });

  it('spots birthdays', () => {
    expect(isBirthday("Ben's birthday")).toBe(true);
    expect(isBirthday('Aniversário da Ana')).toBe(true);
    expect(isBirthday('Birthdays list')).toBe(false);
  });
});

describe('day badges', () => {
  it('normalises strings and objects and names bad entries', () => {
    expect(normaliseBadges(['sensor.bins'])[0]).toMatchObject({ id: 'badge-0', entity: 'sensor.bins', calendar: false });
    expect(normaliseBadges([{ entity: 'calendar.school', icon: 'mdi:school' }])[0].calendar).toBe(true);
    expect(() => normaliseBadges([{ entity: 'nope' }])).toThrow(/day_badges item 1/);
    expect(() => normaliseBadges('sensor.bins')).toThrow(/must be a list/);
  });

  it('reads dates and timestamps in the HA timezone', () => {
    expect(stateDate('2026-12-11', TZ)).toBe('2026-12-11');
    expect(stateDate('2026-07-01T23:30:00+00:00', TZ)).toBe('2026-07-02');
    expect(stateDate('unknown', TZ)).toBeNull();
  });

  it('shows an entity badge on its date and calendar events on the days they cover', () => {
    const day = { date: new Date('2026-12-11T12:00:00Z'), start: new Date('2026-12-11T00:00:00Z'), end: new Date('2026-12-12T00:00:00Z') };
    const badges = normaliseBadges([{ entity: 'sensor.bins', name: 'Bins', icon: 'mdi:delete' }, 'calendar.school']);
    const hass = { states: { 'sensor.bins': { state: '2026-12-11', attributes: {} } } };
    const badgeEvents = [
      { ...ev('Inset day', '2026-12-11T00:00:00Z', '2026-12-12T00:00:00Z', { allDay: true }), badge: 'badge-1' },
      { ...ev('Later', '2026-12-14T00:00:00Z', '2026-12-15T00:00:00Z', { allDay: true }), badge: 'badge-1' },
    ];
    expect(badgesOn(day, { badges, badgeEvents, hass, tz: TZ }).map((b) => b.label)).toEqual(['Bins', 'Inset day']);
  });

  it('keeps badge calendars out of the people list', () => {
    const cfg = normaliseConfig({ people: [{ name: 'Ana', todo: 'todo.ana' }], day_badges: ['calendar.school'] });
    expect(cfg.people.find((p) => p.badge)).toMatchObject({ hidden: true, calendars: ['calendar.school'] });
    expect(cfg.dayBadges).toHaveLength(1);
  });
});

describe('countdowns', () => {
  const now = new Date('2026-12-10T10:00:00Z');

  it('validates items and names the bad one', () => {
    expect(() => normaliseCountdowns([{ date: '2026-12-25' }])).toThrow(/item 1 needs a `name`/);
    expect(() => normaliseCountdowns([{ name: 'Xmas', date: '25/12' }])).toThrow(/Xmas/);
    expect(() => normaliseCountdowns([{ entity: 'bad' }])).toThrow(/invalid `entity`/);
  });

  it('counts whole days, rolls yearly dates on, drops the past and sorts', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    const items = normaliseCountdowns([
      { name: 'Holiday', date: '2027-02-14' },
      { name: 'Xmas', date: '12-25' },
      { name: 'Bonfire', date: '11-05' },
      { name: 'Gone', date: '2026-01-01' },
      { name: 'Today', date: '2026-12-10' },
    ]);
    const out = countdownItems(items, { now, tz: TZ });
    expect(out.map((c) => [c.name, c.days])).toEqual([['Today', 0], ['Xmas', 15], ['Holiday', 66], ['Bonfire', 330]]);
  });

  it('reads entity dates and the next events of a calendar', () => {
    const items = normaliseCountdowns([{ entity: 'input_datetime.trip' }, { entity: 'calendar.birthdays' }]);
    const hass = { states: { 'input_datetime.trip': { state: '2026-12-20', attributes: { friendly_name: 'Trip' } } } };
    const events = [
      { ...ev("Ben's birthday", '2026-12-16T00:00:00Z', '2026-12-17T00:00:00Z'), calendar: 'calendar.birthdays' },
      { ...ev('Old', '2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'), calendar: 'calendar.birthdays' },
    ];
    const out = countdownItems(items, { hass, events, now, tz: TZ });
    expect(out).toEqual([
      { name: "Ben's birthday", days: 6, icon: 'mdi:cake-variant', color: null },
      { name: 'Trip', days: 10, icon: null, color: null },
    ]);
  });
});

describe('config', () => {
  const base = { people: [{ name: 'Ana', todo: 'todo.ana' }] };
  it('accepts the new calendar views', () => {
    expect(normaliseConfig({ ...base, calendar_view: 'three' }).calendarView).toBe('three');
    expect(normaliseConfig({ ...base, calendar_view: 'agenda' }).calendarView).toBe('agenda');
  });
  it('validates event_icons', () => {
    expect(normaliseConfig(base).eventIcons).toBe(true);
    expect(normaliseConfig({ ...base, event_icons: false }).eventIcons).toBe(false);
    expect(normaliseConfig({ ...base, event_icons: { band: 'mdi:trumpet' } }).eventIcons).toEqual({ band: 'mdi:trumpet' });
    expect(() => normaliseConfig({ ...base, event_icons: ['x'] })).toThrow(/event_icons/);
  });
});
