// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { weekDays, weekReview, pace, goalProgress, money, reviewTime } from '../src/data/review.js';
import { normaliseConfig } from '../src/data/config.js';
import { saveSettings, effectiveSettings } from '../src/data/settings.js';
import '../src/screens/rewards-screen.js';

const TZ = 'Europe/London';
const NOW = new Date('2026-12-10T18:00:00Z'); // Thursday
const comp = (child, at, points, approved = true) => ({ child_id: child, completed_at: at, points, approved });

const activity = {
  completion_heatmap: { end: '2026-12-10', children: { k1: [0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 1, 3, 4], k2: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1] } },
  recent_completions: [
    comp('k1', '2026-12-10T08:00:00Z', 10), comp('k1', '2026-12-09T08:00:00Z', 5), comp('k1', '2026-12-08T08:00:00Z', 5, false),
    comp('k1', '2026-12-06T08:00:00Z', 20), comp('k2', '2026-12-10T08:00:00Z', 3),
  ],
};
const ana = { id: 'ana', name: 'Ana', color: '#b36ad6', initials: 'A', taskmateChildId: 'k1', points: { balance: 108, streak: 4 } };
const ben = { id: 'ben', name: 'Ben', color: '#3b82f6', initials: 'B', taskmateChildId: 'k2', points: { balance: 30, streak: 0 } };

describe('week in review', () => {
  it('finds this week from the configured first day', () => {
    expect(weekDays(NOW, TZ, 'monday')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
    expect(weekDays(NOW, TZ, 'sunday')[0]).toBe('2026-12-06');
    expect(weekDays(NOW, TZ, 'today')).toHaveLength(7);
  });

  it('counts chores from the heatmap and stars from approved completions', () => {
    const rows = weekReview([ana, ben, { id: 'mum', name: 'Mum' }], activity, NOW, TZ, 'monday');
    expect(rows.map((r) => [r.person.id, r.done, r.stars, r.streak])).toEqual([['ana', 10, 15, 4], ['ben', 1, 3, 0]]);
  });

  it('offers the review on Sunday evenings only', () => {
    expect(reviewTime(new Date('2026-12-13T18:00:00Z'), TZ, 18)).toBe(true);
    expect(reviewTime(new Date('2026-12-13T12:00:00Z'), TZ, 12)).toBe(false);
    expect(reviewTime(NOW, TZ, 18)).toBe(false);
  });
});

describe('savings goals and pocket money', () => {
  it('works out the pace and days to go', () => {
    expect(pace(activity, 'k1', NOW, TZ)).toBe(5);
    expect(goalProgress(150, 108, 6)).toEqual({ pct: 72, toGo: 42, days: 7 });
    expect(goalProgress(150, 200, 6)).toEqual({ pct: 100, toGo: 0, days: 0 });
    expect(goalProgress(150, 10, 0).days).toBeNull();
  });

  it('turns stars into money only with a rate', () => {
    expect(money(742, 0.01, 'GBP', 'en-GB')).toBe('£7.42');
    expect(money(742, null, 'GBP', 'en-GB')).toBeNull();
    const base = { people: [{ name: 'Ana', todo: 'todo.ana' }] };
    expect(normaliseConfig({ ...base, star_value: 0.01, currency: 'eur' })).toMatchObject({ starValue: 0.01, currency: 'EUR', weekReview: true });
    expect(() => normaliseConfig({ ...base, star_value: -1 })).toThrow(/star_value/);
    expect(() => normaliseConfig({ ...base, currency: 'pounds' })).toThrow(/currency/);
    expect(normaliseConfig({ ...base, week_review: false }).weekReview).toBe(false);
  });

  it('keeps goals per device', () => {
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const cfg = { people: [{ name: 'Ana' }] };
    saveSettings(storage, cfg, { goals: { k1: 'r1' } });
    expect(effectiveSettings(storage, cfg).goals).toEqual({ k1: 'r1' });
  });

  it('shows the goal, money and the week on the Rewards screen', async () => {
    const hass = { config: { currency: 'GBP' }, states: { 'sensor.rw': { state: '1', attributes: { rewards: [{ id: 'r1', name: 'Cinema trip', cost: 150 }, { id: 'r2', name: 'Sweets', cost: 20 }] } } } };
    const el = document.createElement('family-hub-rewards-screen');
    Object.assign(el, {
      hass, model: { people: [ana, ben] }, rewardsEntity: 'sensor.rw', lang: 'en', scheme: 'light', locale: { language: 'en-GB' },
      now: NOW, tz: TZ, activity, goals: { k1: 'r1' }, starValue: 0.01, weekStart: 'monday', showReview: true,
    });
    document.body.appendChild(el);
    await el.updateComplete;
    const root = el.shadowRoot;
    expect(root.querySelector('.toolbar').textContent).toContain('£1.08');
    expect(root.querySelector('.goalcard').textContent).toContain('Cinema trip');
    expect(root.querySelector('.goalcard').textContent).toContain('42 to go');
    expect(root.querySelector('.goalcard').textContent).toContain('About 9 days');
    expect(root.querySelector('.rw.goal')).not.toBeNull();
    expect(root.querySelector('.review').textContent).toContain('Ana is on a 4-day streak.');
    const got = [];
    el.addEventListener('set-goal', (e) => got.push(e.detail));
    [...root.querySelectorAll('.rw')][1].querySelector('.pin').click();
    expect(got).toEqual([{ childId: 'k1', rewardId: 'r2' }]);
  });
});
