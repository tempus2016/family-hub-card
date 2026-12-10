// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { normaliseVote, parseVote, castVote, newVote, parseVoters, votersDescription } from '../src/data/vote.js';
import { normaliseConfig } from '../src/data/config.js';
import '../src/screens/lists-screen.js';

const items = [
  { uid: 'q', summary: 'Q: Friday night dinner?', status: 'needs_action' },
  { uid: 'a', summary: 'Pizza', status: 'needs_action', description: 'Votes: Ana, Ben' },
  { uid: 'b', summary: 'Curry', status: 'needs_action', description: 'Votes: Cal' },
  { uid: 'c', summary: 'Fish and chips', status: 'needs_action' },
  { uid: 'd', summary: 'Old', status: 'completed' },
];

describe('vote data', () => {
  it('reads the question, options and who voted', () => {
    const v = parseVote(items);
    expect(v.question).toBe('Friday night dinner?');
    expect(v.options.map((o) => [o.text, o.voters, o.leading])).toEqual([
      ['Pizza', ['Ana', 'Ben'], true], ['Curry', ['Cal'], false], ['Fish and chips', [], false],
    ]);
    expect(v.total).toBe(3);
    expect(parseVote([])).toBeNull();
    expect(parseVote([{ uid: 'x', summary: '? Film', status: 'needs_action' }]).question).toBe('Film');
  });

  it('moves, adds and takes back a vote, one per person', () => {
    const v = parseVote(items);
    expect(castVote(v, 'b', 'ana')).toEqual([{ uid: 'a', description: 'Votes: Ben' }, { uid: 'b', description: 'Votes: Cal, ana' }]);
    expect(castVote(v, 'c', 'Dee')).toEqual([{ uid: 'c', description: 'Votes: Dee' }]);
    expect(castVote(v, 'b', 'Cal')).toEqual([{ uid: 'b', description: '' }]);
  });

  it('round-trips voters and checks a new vote', () => {
    expect(parseVoters(votersDescription(['Ana', 'Ben']))).toEqual(['Ana', 'Ben']);
    expect(parseVoters('something else')).toEqual([]);
    expect(newVote('Film?', ['Up', '', ' Cars '])).toEqual({ question: 'Q: Film?', options: ['Up', 'Cars'] });
    expect(newVote('Film?', ['Up'])).toBeNull();
    expect(newVote('', ['a', 'b'])).toBeNull();
  });

  it('validates the config and adds the Lists screen', () => {
    expect(() => normaliseVote('sensor.x')).toThrow(/`vote`/);
    const c = normaliseConfig({ people: [{ name: 'Ana', todo: 'todo.ana' }], vote: 'todo.vote' });
    expect(c.vote).toEqual({ entity: 'todo.vote', name: null });
    expect(c.screens).toContain('lists');
  });
});

describe('vote tab', () => {
  const people = [{ id: 'ana', name: 'Ana', color: '#b36ad6', initials: 'A' }, { id: 'ben', name: 'Ben', color: '#3b82f6', initials: 'B' }];
  async function mount(list, extra = {}) {
    const calls = [];
    const hass = {
      states: { 'todo.vote': { state: '3', last_updated: 'x', attributes: { supported_features: 127 } } },
      callWS: async () => ({ items: list }),
      callService: async (d, s, data) => { calls.push([s, data]); },
    };
    const el = document.createElement('family-hub-lists-screen');
    Object.assign(el, { hass, people, vote: { entity: 'todo.vote' }, lang: 'en', scheme: 'light', now: new Date(), tz: 'UTC', ...extra });
    document.body.appendChild(el);
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    await el.updateComplete;
    return { el, calls };
  }
  const flush = async (el) => { await new Promise((r) => setTimeout(r, 0)); await el.updateComplete; };

  it('picks a voter, then their choice, and moves their vote', async () => {
    const { el, calls } = await mount(items);
    const $ = (s) => el.shadowRoot.querySelector(s);
    expect($('.vq').textContent).toBe('Friday night dinner?');
    expect($('.opt[data-uid=a]').classList.contains('lead')).toBe(true);
    expect($('.opt[data-uid=b]').disabled).toBe(true);
    $('[data-voter=Ana]').click();
    await el.updateComplete;
    $('.opt[data-uid=b]').click();
    await flush(el);
    expect(calls).toEqual([
      ['update_item', { entity_id: 'todo.vote', item: 'a', description: 'Votes: Ben' }],
      ['update_item', { entity_id: 'todo.vote', item: 'b', description: 'Votes: Cal, Ana' }],
    ]);
    expect(el._voter).toBeNull();
  });

  it('counts quick votes in a row from each other, not from a stale list', async () => {
    let list = items.map((i) => ({ ...i }));
    const hass = {
      states: { 'todo.vote': { state: '3', last_updated: 'x', attributes: { supported_features: 127 } } },
      // Slow, like a real round trip.
      callWS: async () => { await new Promise((r) => setTimeout(r, 5)); return { items: list.map((i) => ({ ...i })) }; },
      callService: async (d, s, data) => {
        await new Promise((r) => setTimeout(r, 3));
        list = list.map((i) => (i.uid === data.item ? { ...i, description: data.description } : i));
      },
    };
    const el = document.createElement('family-hub-lists-screen');
    Object.assign(el, { hass, people: [...people, { id: 'cal', name: 'Cal', color: '#f28a35', initials: 'C' }], vote: { entity: 'todo.vote' }, lang: 'en', scheme: 'light', now: new Date(), tz: 'UTC' });
    document.body.appendChild(el);
    await new Promise((r) => setTimeout(r, 20));
    await el.updateComplete;
    const vote = async (who, uid) => {
      el.shadowRoot.querySelector(`[data-voter=${who}]`).click();
      await el.updateComplete;
      el.shadowRoot.querySelector(`.opt[data-uid=${uid}]`).click();
      await el.updateComplete;
    };
    await vote('Ana', 'c');
    await vote('Ben', 'c');
    await vote('Cal', 'b');
    await vote('Cal', 'c');
    await new Promise((r) => setTimeout(r, 120));
    const parsed = parseVote(list);
    expect(parsed.options.map((o) => [o.text, o.voters])).toEqual([['Pizza', []], ['Curry', []], ['Fish and chips', ['Ana', 'Ben', 'Cal']]]);
  });

  it('starts a new vote behind the guard, replacing the old one', async () => {
    const guard = vi.fn().mockResolvedValue(true);
    const { el, calls } = await mount(items, { guard });
    const $ = (s) => el.shadowRoot.querySelector(s);
    [...el.shadowRoot.querySelectorAll('.foot .btn')].find((b) => b.textContent === 'New vote').click();
    await flush(el);
    expect(guard).toHaveBeenCalled();
    const type = (input, v) => { input.value = v; input.dispatchEvent(new Event('input')); };
    type($('.vqi'), 'Weekend film?');
    await el.updateComplete;
    type(el.shadowRoot.querySelectorAll('.voi')[0], 'Up');
    await el.updateComplete;
    type(el.shadowRoot.querySelectorAll('.voi')[1], 'Cars');
    await el.updateComplete;
    $('.foot .btn.go').click();
    await flush(el);
    await flush(el);
    expect(calls).toEqual([
      ['remove_item', { entity_id: 'todo.vote', item: ['q', 'a', 'b', 'c', 'd'] }],
      ['add_item', { entity_id: 'todo.vote', item: 'Q: Weekend film?' }],
      ['add_item', { entity_id: 'todo.vote', item: 'Up' }],
      ['add_item', { entity_id: 'todo.vote', item: 'Cars' }],
    ]);
  });

  it('does nothing when the PIN is refused', async () => {
    const { el, calls } = await mount(items, { guard: async () => false });
    [...el.shadowRoot.querySelectorAll('.foot .btn')].find((b) => b.textContent === 'End vote').click();
    await flush(el);
    expect(calls).toEqual([]);
  });

  it('offers the form when no vote is on', async () => {
    const { el } = await mount([]);
    expect(el.shadowRoot.querySelector('.vqi')).not.toBeNull();
    expect(el.shadowRoot.querySelector('.foot .btn.go').disabled).toBe(true);
  });
});
