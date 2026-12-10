// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import '../src/screens/today-screen.js';
import { todayDigest, minutesUntil } from '../src/data/today.js';

const TZ = 'Europe/London';
const NOW = new Date('2026-12-10T07:42:00Z');
const ev = (summary, s, e, extra = {}) => ({ summary, start: new Date(s), end: new Date(e), allDay: false, ...extra });
const ana = {
  id: 'ana', name: 'Ana', color: '#b86bd6', initials: 'A',
  events: [
    ev('School', '2026-12-10T08:30:00Z', '2026-12-10T15:00:00Z', { location: 'Primary' }),
    ev('Swimming', '2026-12-10T16:00:00Z', '2026-12-10T17:00:00Z'),
    ev('Make bed', '2026-12-10T07:00:00Z', '2026-12-10T07:30:00Z', { isChore: true }),
    ev('Dentist', '2026-12-12T09:30:00Z', '2026-12-12T10:30:00Z'),
  ],
  tasks: [{ id: 'a', done: false }, { id: 'b', done: true }, { id: 'c', done: false }],
};
const cal = {
  id: 'cal', name: 'Cal', color: '#f28a35', initials: 'C',
  events: [ev('Early shift', '2026-12-10T06:00:00Z', '2026-12-10T14:00:00Z'), ev('Holiday', '2026-12-10T00:00:00Z', '2026-12-11T00:00:00Z', { allDay: true })],
  tasks: [],
};
const fam = { id: 'family', name: 'Family', color: '#999999', initials: 'F', shared: true, events: [ev('Ben birthday', '2026-12-16T00:00:00Z', '2026-12-17T00:00:00Z', { allDay: true }), ev('Dentist', '2026-12-12T09:30:00Z', '2026-12-12T10:30:00Z')], tasks: [] };
const model = { people: [ana, cal, fam], meals: [ev('Chicken fajitas', '2026-12-10T18:00:00Z', '2026-12-10T19:00:00Z'), ev('Roast', '2026-12-13T18:00:00Z', '2026-12-13T19:00:00Z')] };

describe('todayDigest', () => {
  const d = todayDigest(model, NOW, TZ);

  it('finds what is next for each person, skipping chore events', () => {
    const a = d.people.find((r) => r.person.id === 'ana');
    expect(a.current).toBeNull();
    expect(a.next.map((e) => e.summary)).toEqual(['School', 'Swimming']);
    expect(a.left).toBe(2);
  });

  it('finds what is happening now, and lists all-day events separately', () => {
    const c = d.people.find((r) => r.person.id === 'cal');
    expect(c.current.summary).toBe('Early shift');
    expect(c.allDay.map((e) => e.summary)).toEqual(['Holiday']);
  });

  it('leaves the shared row out of people but keeps its events for coming up, once each', () => {
    expect(d.people.map((r) => r.person.id)).toEqual(['ana', 'cal']);
    expect(d.upcoming.map((e) => e.summary)).toEqual(['Dentist', 'Ben birthday']);
  });

  it('keeps only today\'s meals', () => {
    expect(d.meals.map((m) => m.summary)).toEqual(['Chicken fajitas']);
  });

  it('counts minutes and never goes negative', () => {
    expect(minutesUntil(new Date('2026-12-10T08:30:00Z'), NOW)).toBe(48);
    expect(minutesUntil(new Date('2026-12-10T07:00:00Z'), NOW)).toBe(0);
  });
});

describe('today screen', () => {
  it('renders each person with their next event and opens Tasks on tap', async () => {
    const el = document.createElement('family-hub-today-screen');
    Object.assign(el, { model, now: NOW, tz: TZ, lang: 'en', locale: { language: 'en', time_format: '24' }, scheme: 'light' });
    document.body.appendChild(el);
    await el.updateComplete;
    const ana = el.shadowRoot.querySelector('.pcol[data-person="ana"]');
    expect(ana.textContent).toContain('In 48 min');
    expect(ana.textContent).toContain('School');
    expect(ana.textContent).toContain('2 left');
    expect(ana.textContent).toContain('Then: Swimming at 16:00');
    expect(el.shadowRoot.querySelector('.pcol[data-person="cal"]').textContent).toContain('Now');
    expect(el.shadowRoot.textContent).toContain('Chicken fajitas');
    const opened = [];
    el.addEventListener('open-screen', (e) => opened.push(e.detail.screen));
    ana.click();
    expect(opened).toEqual(['tasks']);
  });
});
