// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { normaliseMealSlots, normaliseFavourites, slotOf, mealName, mealWeek, favourites, ingredients, mealFields } from '../src/data/meals.js';
import { buildDays } from '../src/data/calendar-grid.js';
import { normaliseConfig } from '../src/data/config.js';
import '../src/screens/meals-screen.js';

const TZ = 'Europe/London';
const NOW = new Date('2026-12-10T10:00:00Z');
const ev = (summary, s, e, extra = {}) => ({ id: summary + s, summary, start: new Date(s), end: new Date(e), allDay: false, description: '', ...extra });

describe('meal slots', () => {
  it('validates slots and keeps their order', () => {
    expect(normaliseMealSlots()).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(normaliseMealSlots(['dinner', 'lunch'])).toEqual(['lunch', 'dinner']);
    expect(normaliseMealSlots('dinner')).toEqual(['dinner']);
    expect(() => normaliseMealSlots(['brunch'])).toThrow(/brunch/);
    expect(() => normaliseFavourites('Curry')).toThrow(/meal_favourites/);
  });

  it('reads the slot from a prefix, else the local time', () => {
    expect(slotOf(ev('Lunch: soup', '2026-12-10T18:00:00Z', '2026-12-10T19:00:00Z'), TZ)).toBe('lunch');
    expect(slotOf(ev('Porridge', '2026-12-10T08:00:00Z', '2026-12-10T08:30:00Z'), TZ)).toBe('breakfast');
    expect(slotOf(ev('Soup', '2026-12-10T12:30:00Z', '2026-12-10T13:00:00Z'), TZ)).toBe('lunch');
    expect(slotOf(ev('Pizza', '2026-12-10T00:00:00Z', '2026-12-11T00:00:00Z', { allDay: true }), TZ)).toBe('dinner');
    // 10:30 UTC is 11:30 BST: lunch in summer.
    expect(slotOf(ev('Brunch', '2026-07-10T10:30:00Z', '2026-07-10T11:00:00Z'), TZ)).toBe('lunch');
    expect(mealName('Abendessen: Suppe')).toBe('Suppe');
    expect(mealName('Spag bol')).toBe('Spag bol');
  });

  it('lays out a week and folds hidden slots into the nearest shown one', () => {
    const days = buildDays(NOW, TZ, 7, 0);
    const meals = [ev('Porridge', '2026-12-10T08:00:00Z', '2026-12-10T08:30:00Z'), ev('Fajitas', '2026-12-10T18:30:00Z', '2026-12-10T19:30:00Z'), ev('Pizza', '2026-12-12T00:00:00Z', '2026-12-13T00:00:00Z', { allDay: true })];
    const all = mealWeek(meals, days, TZ);
    expect(all[0].slots.breakfast[0].summary).toBe('Porridge');
    expect(all[2].slots.dinner[0].summary).toBe('Pizza');
    const dinnerOnly = mealWeek(meals, days, TZ, ['dinner']);
    expect(dinnerOnly[0].slots.dinner.map((m) => m.summary)).toEqual(['Porridge', 'Fajitas']);
  });

  it('ranks favourites: configured first, then most planned', () => {
    const meals = [ev('Curry', '2026-12-10T18:00:00Z', '2026-12-10T19:00:00Z'), ev('Tacos', '2026-12-11T18:00:00Z', '2026-12-11T19:00:00Z'), ev('Dinner: Tacos', '2026-12-12T18:00:00Z', '2026-12-12T19:00:00Z')];
    expect(favourites(['Soup', 'curry'], meals)).toEqual(['Soup', 'curry', 'Tacos']);
    expect(favourites([], meals, 1)).toEqual(['Tacos']);
  });

  it('reads ingredients and builds a new meal at the slot time', () => {
    expect(ingredients({ description: '- Mince\n* Pasta\n1. Tomatoes\n\nNotes: double it' })).toEqual(['Mince', 'Pasta', 'Tomatoes']);
    expect(mealFields('2026-12-11', 'dinner', 'Curry', 'calendar.meals')).toEqual({ entityId: 'calendar.meals', title: 'Curry', date: '2026-12-11', allDay: false, start: '18:00', end: '19:00' });
  });

  it('adds the meals screen and validates the shopping list', () => {
    const base = { people: [{ name: 'Ana', todo: 'todo.ana' }] };
    expect(normaliseConfig(base).screens).not.toContain('meals');
    const cfg = normaliseConfig({ ...base, meals_calendar: 'calendar.meals', shopping_list: 'todo.shopping', home: 'meals' });
    expect(cfg.screens).toContain('meals');
    expect(cfg.home).toBe('meals');
    expect(cfg.shoppingList).toBe('todo.shopping');
    expect(() => normaliseConfig({ ...base, shopping_list: 'sensor.x' })).toThrow(/shopping_list/);
  });
});

describe('meals screen', () => {
  async function mount(props) {
    const el = document.createElement('family-hub-meals-screen');
    Object.assign(el, { tz: TZ, lang: 'en', locale: { language: 'en', time_format: '24' }, now: NOW, days: buildDays(NOW, TZ, 7, 0), ...props });
    document.body.appendChild(el);
    await el.updateComplete;
    return el;
  }
  const meals = [ev('Fajitas', '2026-12-10T18:30:00Z', '2026-12-10T19:30:00Z', { description: '- Wraps\n- Peppers' })];

  it('plans an empty slot from a favourite in one tap', async () => {
    const el = await mount({ meals, canAdd: true, favourites: ['Curry'] });
    const got = [];
    el.addEventListener('meal-add', (e) => got.push(e.detail));
    const empty = el.shadowRoot.querySelectorAll('.row:not(.heads)')[1].querySelectorAll('.slot')[2];
    empty.click();
    await el.updateComplete;
    el.shadowRoot.querySelector('.fav').click();
    expect(got).toEqual([{ date: '2026-12-11', slot: 'dinner', title: 'Curry' }]);
  });

  it('sends ingredients to shopping and removes a meal', async () => {
    const el = await mount({ meals, canAdd: true, shopping: true, canRemove: () => true });
    const got = [];
    el.addEventListener('meal-shop', (e) => got.push(e.detail.items));
    el.addEventListener('meal-remove', (e) => got.push(e.detail.event.summary));
    el.shadowRoot.querySelector('.top .btn').click();
    el.shadowRoot.querySelector('.slot.full').click();
    await el.updateComplete;
    el.shadowRoot.querySelector('.panel .btn.del').click();
    expect(got).toEqual([['Wraps', 'Peppers'], 'Fajitas']);
  });

  it('offers no planning when the calendar cannot take events', async () => {
    const el = await mount({ meals: [], canAdd: false });
    expect([...el.shadowRoot.querySelectorAll('.slot.empty')].every((b) => b.disabled)).toBe(true);
  });
});
