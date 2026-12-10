// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import '../src/screens/tasks-screen.js';
import { recentDays, addDaysIso } from '../src/data/activity.js';

describe('recentDays', () => {
  const heatmap = { end: '2026-12-10', children: { k1: [0, 0, 0, 1, 0, 2, 0, 3, 1], k2: [5] } };

  it('returns the last seven days ending today, oldest first', () => {
    const r = recentDays(heatmap, '2026-12-10');
    expect(r.days).toEqual(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
    expect(r.byChild.k1).toEqual([0, 1, 0, 2, 0, 3, 1]);
    expect(r.byChild.k2).toEqual([0, 0, 0, 0, 0, 0, 5]);
  });

  it('shifts a heatmap that has not refreshed since midnight, so yesterday is not shown as today', () => {
    const r = recentDays(heatmap, '2026-12-11');
    expect(r.byChild.k1.at(-1)).toBe(0);
    expect(r.byChild.k1.at(-2)).toBe(1);
  });

  it('rejects missing or malformed data', () => {
    expect(recentDays(null, '2026-12-10')).toBeNull();
    expect(recentDays({ end: 'soon', children: {} }, '2026-12-10')).toBeNull();
  });

  it('adds days across month ends and DST without drift', () => {
    expect(addDaysIso('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDaysIso('2026-01-01', -1)).toBe('2025-12-31');
  });
});

const task = (id, done, stars = 2) => ({ id, summary: id, done, pending: false, tappable: !done, needs: null, icon: 'mdi:bed', stars, kind: 'todo', due: null });
const person = (tasks, extra = {}) => ({
  id: 'ana', name: 'Ana', color: '#b36ad6', initials: 'A', taskmateChildId: 'k1',
  points: { balance: 10, streak: 4 }, tasks, chores: [], events: [], completedToday: [], failures: [],
  progress: { done: tasks.filter((x) => x.done).length, total: tasks.length, pct: 0 }, ...extra,
});

async function mount(model, props = {}) {
  const el = document.createElement('family-hub-tasks-screen');
  Object.assign(el, { tz: 'Europe/London', lang: 'en', now: new Date('2026-12-10T10:00:00Z'), scheme: 'light', isToday: true, confirmWindow: 0, model, ...props });
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

describe('tasks: streak and week', () => {
  it('shows the streak and seven week dots from the heatmap', async () => {
    const week = recentDays({ end: '2026-12-10', children: { k1: [1, 0, 1, 1, 0, 0, 2] } }, '2026-12-10');
    const el = await mount({ people: [person([task('a', false)])] }, { week });
    expect(el.shadowRoot.querySelector('.streak').textContent).toContain('4');
    const dots = [...el.shadowRoot.querySelectorAll('.week .d')];
    expect(dots).toHaveLength(7);
    expect(dots.filter((d) => d.classList.contains('on'))).toHaveLength(4);
    expect(dots[6].classList.contains('today')).toBe(true);
  });

  it('shows no dots without activity data', async () => {
    const el = await mount({ people: [person([task('a', false)])] });
    expect(el.shadowRoot.querySelector('.week')).toBeNull();
  });
});

describe('tasks: all done', () => {
  it('shows the calm finished card, without confetti, when the column opens already done', async () => {
    const events = [];
    const el = await mount({ people: [person([task('a', true), task('b', true, 3)])] });
    el.addEventListener('all-done', () => events.push(1));
    const card = el.shadowRoot.querySelector('.alldone');
    expect(card.textContent).toContain('All done, Ana!');
    expect(card.textContent).toContain('5 stars earned');
    expect(card.querySelector('.confetti')).toBeNull();
    expect(events).toHaveLength(0);
  });

  it('celebrates once when the last chore is done', async () => {
    const el = await mount({ people: [person([task('a', true), task('b', false)])] });
    const events = [];
    el.addEventListener('all-done', () => events.push(1));
    expect(el.shadowRoot.querySelector('.alldone')).toBeNull();
    el.model = { people: [person([task('a', true), task('b', true)])] };
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('.alldone .confetti')).not.toBeNull();
    expect(events).toHaveLength(1);
    el.model = { people: [person([task('a', true), task('b', true)])] };
    await el.updateComplete;
    expect(events).toHaveLength(1);
  });

  it('does not celebrate a person with no chores', async () => {
    const el = await mount({ people: [person([])] });
    expect(el.shadowRoot.querySelector('.alldone')).toBeNull();
  });
});
