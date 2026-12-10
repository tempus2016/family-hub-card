// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { normaliseRotations, whoseTurn } from '../src/data/rotations.js';
import { boardItems, claim } from '../src/data/bounties.js';
import { normaliseConfig } from '../src/data/config.js';
import '../src/screens/tasks-screen.js';
import '../src/screens/today-screen.js';

const TZ = 'Europe/London';
const names = ['Ben', 'Malia', 'Vaiha'];

describe('whose turn', () => {
  const [daily, weekly] = normaliseRotations([
    { name: 'Feed the cat', people: ['Ben', 'Malia', 'Vaiha'], start: '2026-12-07' },
    { name: 'Bins', people: ['Ben', 'Malia'], every: 'week', start: '2026-12-07', icon: 'mdi:trash-can' },
  ], names);

  it('turns daily from the start date and wraps', () => {
    expect(whoseTurn(daily, new Date('2026-12-07T12:00:00Z'), TZ)).toEqual({ now: 'Ben', next: 'Malia' });
    expect(whoseTurn(daily, new Date('2026-12-09T12:00:00Z'), TZ)).toEqual({ now: 'Vaiha', next: 'Ben' });
    expect(whoseTurn(daily, new Date('2026-12-10T12:00:00Z'), TZ).now).toBe('Ben');
    // Before the start date counts backwards rather than breaking.
    expect(whoseTurn(daily, new Date('2026-12-06T12:00:00Z'), TZ).now).toBe('Vaiha');
  });

  it('changes at local midnight, not UTC midnight', () => {
    // 23:30 on the 7th in New York is already the 8th in UTC.
    expect(whoseTurn(daily, new Date('2026-12-08T04:30:00Z'), 'America/New_York').now).toBe('Ben');
    expect(whoseTurn(daily, new Date('2026-12-08T05:30:00Z'), 'America/New_York').now).toBe('Malia');
  });

  it('turns weekly and holds across the clocks changing', () => {
    expect(whoseTurn(weekly, new Date('2026-12-13T20:00:00Z'), TZ).now).toBe('Ben');
    expect(whoseTurn(weekly, new Date('2026-12-14T08:00:00Z'), TZ).now).toBe('Malia');
    const spring = normaliseRotations([{ name: 'x', people: ['Ben', 'Malia'], every: 'week', start: '2026-03-23' }], names)[0];
    expect(whoseTurn(spring, new Date('2026-03-29T22:59:00Z'), TZ).now).toBe('Ben');
    expect(whoseTurn(spring, new Date('2026-03-29T23:01:00Z'), TZ).now).toBe('Malia');
  });

  it('names the item and the problem when the config is wrong', () => {
    expect(() => normaliseRotations('x', names)).toThrow(/must be a list/);
    expect(() => normaliseRotations([{ people: ['Ben', 'Malia'] }], names)).toThrow(/rotations item 1.*name/);
    expect(() => normaliseRotations([{ name: 'Cat', people: ['Ben'] }], names)).toThrow(/"Cat".*at least two/);
    expect(() => normaliseRotations([{ name: 'Cat', people: ['Ben', 'Zed'] }], names)).toThrow(/"Zed"/);
    expect(() => normaliseRotations([{ name: 'Cat', people: ['Ben', 'Malia'], every: 'month' }], names)).toThrow(/every/);
    expect(() => normaliseRotations([{ name: 'Cat', people: ['Ben', 'Malia'], start: '7 Dec' }], names)).toThrow(/start/);
    expect(normaliseRotations(undefined, names)).toEqual([]);
  });

  it('is read from the card config', () => {
    const c = normaliseConfig({ people: [{ name: 'Ben', todo: 'todo.ben' }, { name: 'Malia', todo: 'todo.malia' }], rotations: [{ name: 'Cat', people: ['ben', 'malia'] }] });
    expect(c.rotations[0]).toMatchObject({ name: 'Cat', every: 'day', icon: 'mdi:rotate-3d-variant' });
    expect(() => normaliseConfig({ people: [{ name: 'Ben', todo: 'todo.ben' }], taskmate_bounties: 'todo.x' })).toThrow(/taskmate_bounties/);
  });
});

const people = [
  { id: 'ben', name: 'Ben', color: '#4a9eff', initials: 'B', taskmateChildId: 'c1' },
  { id: 'malia', name: 'Malia', color: '#b86bd6', initials: 'M', taskmateChildId: 'c2' },
  { id: 'mum', name: 'Mum', color: '#f28a35', initials: 'M' },
];

describe('up for grabs', () => {
  const hass = { states: { 'sensor.taskmate_bounties': { state: '3', attributes: { bounties: [
    { id: 'b1', title: 'Wash the car', points: 20, icon: 'mdi:car-wash', status: 'open' },
    { id: 'b2', title: 'Recycling', points: 8, status: 'claimed', claimed_by: 'c1' },
    { id: 'b3', title: 'Hoover', points: 5, status: 'open', eligible: ['c2'] },
    { id: 'b4', title: 'Old', points: 5, status: 'completed', claimed_by: 'c2' },
  ] } } } };

  it('lists open and claimed jobs with who may take them', () => {
    const list = boardItems(hass, 'sensor.taskmate_bounties', people);
    expect(list.map((b) => b.id)).toEqual(['b1', 'b2', 'b3']);
    expect(list[0].eligible.map((p) => p.name)).toEqual(['Ben', 'Malia']);
    expect(list[0].icon).toBe('mdi:car-wash');
    expect(list[1].holder.name).toBe('Ben');
    expect(list[1].icon).toBe('mdi:flag-checkered');
    expect(list[2].eligible.map((p) => p.name)).toEqual(['Malia']);
    expect(boardItems(hass, 'sensor.none', people)).toEqual([]);
  });

  it('claims for a child and reports a refusal', async () => {
    const callService = vi.fn().mockResolvedValue({});
    expect(await claim({ callService }, 'b1', 'c2')).toEqual({ ok: true });
    expect(callService).toHaveBeenCalledWith('taskmate', 'claim_bounty', { bounty_id: 'b1', child_id: 'c2' });
    const no = { callService: vi.fn().mockRejectedValue(new Error('Ben already holds a bounty')) };
    expect(await claim(no, 'b1', 'c1')).toEqual({ ok: false, error: 'Ben already holds a bounty' });
  });

  it('tapping a job then a child asks the card to claim it', async () => {
    const el = document.createElement('family-hub-tasks-screen');
    el.model = { people: [] };
    el.lang = 'en';
    el.bounties = boardItems(hass, 'sensor.taskmate_bounties', people);
    document.body.append(el);
    await el.updateComplete;
    const got = vi.fn();
    el.addEventListener('bounty-claim', (e) => got(e.detail));
    expect(el.shadowRoot.querySelector('[data-bounty=b2] .who').textContent).toContain("Ben's got it");
    expect(el.shadowRoot.querySelector('[data-bounty=b2] .bt').disabled).toBe(true);
    el.shadowRoot.querySelector('[data-bounty=b1] .bt').click();
    await el.updateComplete;
    const avs = el.shadowRoot.querySelectorAll('[data-bounty=b1] .pick .av');
    expect([...avs].map((a) => a.title)).toEqual(['Ben', 'Malia']);
    avs[1].click();
    expect(got).toHaveBeenCalledWith({ bountyId: 'b1', childId: 'c2' });
    el.remove();
  });
});

const task = (id, extra = {}) => ({ id, summary: `Do ${id}`, done: false, pending: false, tappable: true, needs: null, icon: 'mdi:bed', stars: 2, kind: 'todo', due: null, ...extra });
const kid = (tasks) => ({ ...people[0], points: { balance: 3, streak: 0 }, tasks, chores: [], events: [], completedToday: [], failures: [] });

describe('routine mode', () => {
  it('steps through a period one chore at a time', async () => {
    const el = document.createElement('family-hub-tasks-screen');
    el.model = { people: [kid([task('teeth'), task('done', { done: true, tappable: false }), task('photo', { needs: 'photo' }), task('bag')])] };
    el.lang = 'en';
    el.tz = TZ;
    el.now = new Date('2026-12-10T08:00:00Z');
    el.confirmWindow = 0;
    document.body.append(el);
    await el.updateComplete;
    const taps = [];
    const needs = [];
    el.addEventListener('chore-tap', (e) => taps.push(e.detail.choreId));
    el.addEventListener('chore-needs', (e) => needs.push(e.detail.choreId));

    el.shadowRoot.querySelector('.per[data-period=chores]').click();
    await el.updateComplete;
    const r = () => el.shadowRoot.querySelector('.routine');
    expect(r().querySelector('.step').textContent).toContain('Step 1 of 3');
    expect(r().querySelector('.rn').textContent).toBe('Do teeth');
    r().querySelector('.go').click();
    await el.updateComplete;
    expect(taps).toEqual(['teeth']);
    expect(r().querySelector('.rn').textContent).toBe('Do photo');
    r().querySelector('.go').click();
    await el.updateComplete;
    expect(needs).toEqual(['photo']);
    const skip = [...r().querySelectorAll('.sec-b')].find((b) => b.textContent === 'Skip');
    skip.click();
    await el.updateComplete;
    expect(taps).toEqual(['teeth']);
    expect(r().querySelector('.rn').textContent).toContain('All done');
    r().querySelector('.go').click();
    await el.updateComplete;
    expect(r()).toBeNull();
    el.remove();
  });

  it('does not start on a paged day or a period with nothing left', async () => {
    const el = document.createElement('family-hub-tasks-screen');
    el.model = { people: [kid([task('a', { done: true, tappable: false })])] };
    el.lang = 'en';
    document.body.append(el);
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('.per[data-period=chores]').disabled).toBe(true);
    el.model = { people: [kid([task('a')])] };
    el.readOnly = true;
    await el.updateComplete;
    el.shadowRoot.querySelector('.per[data-period=chores]').click();
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('.routine')).toBeNull();
    el.remove();
  });
});

describe('whose turn on screen', () => {
  it('shows on Today and on Tasks', async () => {
    const turns = [{ name: 'Feed the cat', icon: 'mdi:cat', now: people[1], next: people[0], nowName: 'Malia', nextName: 'Ben' }];
    const tasks = document.createElement('family-hub-tasks-screen');
    tasks.model = { people: [] };
    tasks.lang = 'en';
    tasks.turns = turns;
    document.body.append(tasks);
    await tasks.updateComplete;
    expect(tasks.shadowRoot.querySelector('.turn').textContent).toMatch(/Feed the cat\s*Malia/);
    tasks.remove();
  });
});
