// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { normaliseLists, normaliseNotes, normaliseJobs, sortItems, doneByDescription, parseDoneBy, staleJobs, noteDescription, parseNote, visibleNotes } from '../src/data/lists.js';
import { normaliseConfig } from '../src/data/config.js';
import '../src/screens/lists-screen.js';

const TZ = 'Europe/London';
const NOW = new Date('2026-12-10T10:00:00Z');

describe('lists data', () => {
  it('normalises config and names bad entries', () => {
    expect(normaliseLists(['todo.shopping', { entity: 'todo.packing', name: 'Packing', icon: 'mdi:bag-suitcase' }])).toEqual([
      { entity: 'todo.shopping', name: null, icon: 'mdi:format-list-checks' },
      { entity: 'todo.packing', name: 'Packing', icon: 'mdi:bag-suitcase' },
    ]);
    expect(() => normaliseLists(['calendar.x'])).toThrow(/lists item 1/);
    expect(normaliseNotes('todo.notes')).toEqual({ entity: 'todo.notes', name: null });
    expect(normaliseJobs({ entity: 'todo.jobs', reset_daily: true }).resetDaily).toBe(true);
    expect(() => normaliseJobs('jobs')).toThrow(/family_jobs/);
  });

  it('sinks done items to the bottom', () => {
    const items = [{ uid: 'a', status: 'completed' }, { uid: 'b', status: 'needs_action' }, { uid: 'c', status: 'needs_action' }];
    expect(sortItems(items).map((i) => i.uid)).toEqual(['b', 'c', 'a']);
  });

  it('records who did a job and finds jobs to reopen', () => {
    const d = doneByDescription('Ben', new Date('2026-12-10T07:20:00Z'));
    expect(parseDoneBy(d)).toEqual({ name: 'Ben', at: new Date('2026-12-10T07:20:00Z') });
    expect(parseDoneBy('whatever')).toBeNull();
    const items = [
      { uid: 'old', status: 'completed', description: doneByDescription('Ana', new Date('2026-12-09T20:00:00Z')) },
      { uid: 'new', status: 'completed', description: d },
      { uid: 'open', status: 'needs_action', description: '' },
      { uid: 'nobody', status: 'completed', description: '' },
    ];
    expect(staleJobs(items, NOW, TZ).map((i) => i.uid)).toEqual(['old']);
  });

  it('reads note authors and hides expired notes', () => {
    expect(parseNote(noteDescription('Cal', new Date('2026-12-10T07:10:00Z')))).toEqual({ author: 'Cal', at: new Date('2026-12-10T07:10:00Z') });
    expect(parseNote('from a phone')).toEqual({ author: null, at: null });
    const notes = [
      { uid: 'a', status: 'needs_action', due: '2026-12-09' },
      { uid: 'b', status: 'needs_action', due: '2026-12-10' },
      { uid: 'c', status: 'needs_action' },
      { uid: 'd', status: 'completed' },
    ];
    expect(visibleNotes(notes, NOW, TZ).map((n) => n.uid)).toEqual(['b', 'c']);
  });

  it('adds the Lists screen only when something is configured', () => {
    const base = { people: [{ name: 'Ana', todo: 'todo.ana' }] };
    expect(normaliseConfig(base).screens).not.toContain('lists');
    expect(normaliseConfig({ ...base, notes: 'todo.notes' }).screens).toContain('lists');
  });
});

describe('lists screen', () => {
  function fakeHass(items) {
    const calls = [];
    const hass = {
      states: {
        'todo.notes': { state: '1', last_updated: 'x', attributes: { supported_features: 127 } },
        'todo.jobs': { state: '1', last_updated: 'x', attributes: { supported_features: 127 } },
        'todo.shop': { state: '2', last_updated: 'x', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
      },
      callWS: async (m) => ({ items: items[m.entity_id] || [] }),
      callService: async (d, s, data) => { calls.push([s, data]); },
    };
    return { hass, calls };
  }
  const people = [{ id: 'ana', name: 'Ana', color: '#b36ad6', initials: 'A' }, { id: 'ben', name: 'Ben', color: '#3b82f6', initials: 'B' }];

  async function mount(items, props = {}) {
    const { hass, calls } = fakeHass(items);
    const el = document.createElement('family-hub-lists-screen');
    Object.assign(el, { hass, people, now: NOW, tz: TZ, lang: 'en', locale: { language: 'en', time_format: '24' }, scheme: 'light', ...props });
    document.body.appendChild(el);
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    await el.updateComplete;
    return { el, calls };
  }
  const $ = (el, s) => el.shadowRoot.querySelector(s);
  const $$ = (el, s) => [...el.shadowRoot.querySelectorAll(s)];

  it('shows notes in the writer colour and leaves a just-today note', async () => {
    const { el, calls } = await mount({ 'todo.notes': [{ uid: 'n1', summary: 'Back at 6', status: 'needs_action', description: noteDescription('Ana', new Date('2026-12-10T07:10:00Z')) }] },
      { notes: { entity: 'todo.notes' } });
    const note = $(el, '.note');
    expect(note.textContent).toContain('Back at 6');
    expect(note.textContent).toContain('Ana · 07:10');
    expect(note.getAttribute('style')).toMatch(/--tint/);
    const ta = $(el, 'textarea');
    ta.value = 'Fajita stuff is in the fridge';
    ta.dispatchEvent(new Event('input'));
    await el.updateComplete;
    $$(el, '.chip').find((c) => c.textContent === 'Ben').click();
    $$(el, '.chip').find((c) => c.textContent === 'Just today').click();
    await el.updateComplete;
    $(el, '.compose .btn.go').click();
    expect(calls[0]).toEqual(['add_item', { entity_id: 'todo.notes', item: 'Fajita stuff is in the fridge', description: 'Ben · 2026-12-10T10:00:00.000Z', due_date: '2026-12-10' }]);
  });

  it('asks who did a family job and records it', async () => {
    const { el, calls } = await mount({ 'todo.jobs': [{ uid: 'j1', summary: 'Dog fed', status: 'needs_action' }, { uid: 'j2', summary: 'Bins out', status: 'completed', description: doneByDescription('Ana', new Date('2026-12-10T06:50:00Z')) }] },
      { jobs: { entity: 'todo.jobs', resetDaily: false } });
    expect($$(el, '.it')[1].textContent).toContain('Ana · 06:50');
    $(el, '.it .tk').click();
    await el.updateComplete;
    expect($(el, '.who').textContent).toContain('Who did it?');
    $$(el, '.who button').find((b) => b.textContent === 'Ben').click();
    expect(calls[0]).toEqual(['update_item', { entity_id: 'todo.jobs', item: 'j1', status: 'completed', description: 'Done by Ben · 2026-12-10T10:00:00.000Z' }]);
  });

  it('reopens jobs from an earlier day with reset_daily', async () => {
    const { calls } = await mount({ 'todo.jobs': [{ uid: 'j1', summary: 'Dog fed', status: 'completed', description: doneByDescription('Ana', new Date('2026-12-09T08:00:00Z')) }] },
      { jobs: { entity: 'todo.jobs', resetDaily: true } });
    expect(calls).toEqual([['update_item', { entity_id: 'todo.jobs', item: 'j1', status: 'needs_action' }]]);
  });

  it('ticks, adds and clears a plain list', async () => {
    const { el, calls } = await mount({ 'todo.shop': [{ uid: 's2', summary: 'Milk', status: 'completed' }, { uid: 's1', summary: 'Bananas', status: 'needs_action' }] },
      { lists: [{ entity: 'todo.shop', name: null, icon: 'mdi:cart' }] });
    expect($(el, '.tab').textContent).toContain('Shopping');
    expect($$(el, '.it .tx').map((x) => x.textContent)).toEqual(['Bananas', 'Milk']);
    $(el, '.it .tk').click();
    const input = $(el, '.add input');
    input.value = 'Eggs';
    input.dispatchEvent(new Event('input'));
    await el.updateComplete;
    $(el, '.add .btn.go').click();
    $(el, '.foot .btn').click();
    expect(calls).toEqual([
      ['update_item', { entity_id: 'todo.shop', item: 's1', status: 'completed' }],
      ['add_item', { entity_id: 'todo.shop', item: 'Eggs' }],
      ['remove_completed_items', { entity_id: 'todo.shop' }],
    ]);
  });
});
