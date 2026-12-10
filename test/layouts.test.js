// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { normaliseConfig } from '../src/data/config.js';
import '../src/family-hub-card.js';

const TZ = 'Europe/London';
const base = { people: [{ name: 'Ana', todo: 'todo.ana', user: 'ana' }, { name: 'Ben', todo: 'todo.ben' }] };

describe('screens: choose and order the rail', () => {
  it('keeps the given order and puts Settings last', () => {
    const c = normaliseConfig({ ...base, meals_calendar: 'calendar.meals', screens: ['tasks', 'Meals', 'calendar'] });
    expect(c.screens).toEqual(['tasks', 'meals', 'calendar', 'settings']);
    expect(c.home).toBe('calendar');
    expect(normaliseConfig({ ...base, screens: ['tasks', 'settings'] }).screens).toEqual(['tasks', 'settings']);
    expect(normaliseConfig({ ...base, screens: ['tasks'] }).home).toBe('tasks');
    expect(normaliseConfig({ ...base, screens: ['tasks', 'today'], home: 'today' }).home).toBe('today');
  });

  it('names the screen and what it needs', () => {
    expect(() => normaliseConfig({ ...base, screens: ['tasks', 'meals'] })).toThrow(/"meals", which needs `meals_calendar`/);
    expect(() => normaliseConfig({ ...base, screens: ['tasks', 'chores'] })).toThrow(/unknown screen "chores"/);
    expect(() => normaliseConfig({ ...base, screens: ['tasks', 'tasks'] })).toThrow(/twice/);
    expect(() => normaliseConfig({ ...base, screens: ['settings'] })).toThrow(/at least one/);
    expect(() => normaliseConfig({ ...base, screens: 'tasks' })).toThrow(/must be a list/);
    expect(() => normaliseConfig({ ...base, layout: 'tiny' })).toThrow(/`layout` "tiny"/);
  });

  it('reads my_view and each person\'s user', () => {
    const c = normaliseConfig(base);
    expect([c.myView, c.layout, c.people[0].user, c.people[1].user]).toEqual([true, 'full', 'ana', null]);
    expect(normaliseConfig({ ...base, my_view: false }).myView).toBe(false);
  });
});

function hassFor(user) {
  return {
    config: { time_zone: TZ }, themes: { darkMode: false }, locale: { language: 'en', time_format: '24' }, language: 'en',
    user, states: {},
    callApi: async () => [], callWS: async () => ({ items: [{ uid: '1', summary: 'Feed cat', status: 'needs_action' }] }), callService: async () => {},
  };
}

async function mount(config, user) {
  const el = document.createElement('family-hub-card');
  el.setConfig(config);
  document.body.appendChild(el);
  el.hass = hassFor(user);
  await el.updateComplete;
  await new Promise((r) => setTimeout(r, 10));
  await el.updateComplete;
  return el;
}

describe('my view', () => {
  it('puts the signed-in person first and greets them on Today', async () => {
    const el = await mount({ ...base, people: [base.people[1], base.people[0]], home: 'today' }, { id: 'u1', name: 'Ana' });
    const today = el.shadowRoot.querySelector('family-hub-today-screen');
    await today.updateComplete;
    const cols = [...today.shadowRoot.querySelectorAll('.pcol')];
    expect(cols[0].dataset.person).toBe('ana');
    expect(cols[0].classList.contains('me')).toBe(true);
    expect(cols[0].textContent).toContain('Hi Ana');
    el.remove();
  });

  it('leaves the family view for a login that is nobody on the card', async () => {
    const el = await mount({ ...base, people: [base.people[1], base.people[0]], home: 'today' }, { id: 'k', name: 'Kitchen tablet' });
    const today = el.shadowRoot.querySelector('family-hub-today-screen');
    await today.updateComplete;
    expect(today.shadowRoot.querySelector('.pcol').dataset.person).toBe('ben');
    expect(today.shadowRoot.querySelector('.me')).toBeNull();
    el.remove();
  });

  it('can be turned off', async () => {
    const el = await mount({ ...base, my_view: false, home: 'today' }, { id: 'u1', name: 'ana' });
    expect(el._me()).toBeNull();
    el.remove();
  });
});

describe('strip layout', () => {
  it('renders one row per person and no rail', async () => {
    const el = await mount({ ...base, layout: 'strip', family_name: 'Smiths' }, { id: 'u1', name: 'ana' });
    const card = el.shadowRoot.querySelector('ha-card.strip');
    expect(card).not.toBeNull();
    expect(el.shadowRoot.querySelector('.rail')).toBeNull();
    const rows = [...card.querySelectorAll('.row')];
    expect(rows.map((r) => r.dataset.person)).toEqual(['ana', 'ben']);
    expect(rows[0].classList.contains('me')).toBe(true);
    expect(card.querySelector('.sh .name').textContent).toBe('Smiths');
    el.remove();
  });
});
