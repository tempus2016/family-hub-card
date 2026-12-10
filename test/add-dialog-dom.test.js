// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import '../src/add/add-dialog.js';

const hass = {
  config: { time_zone: 'Europe/London' },
  user: { is_admin: false },
  states: {
    'todo.ana': { state: '1', attributes: { supported_features: 15, friendly_name: 'Ana' } },
    'calendar.ana': { state: 'off', attributes: { supported_features: 1, friendly_name: 'Ana cal' } },
  },
};
const config = { people: [{ id: 'ana', name: 'Ana', todo: 'todo.ana', calendars: ['calendar.ana'] }], taskmateChores: null };

async function open(lang) {
  const el = document.createElement('family-hub-add-dialog');
  Object.assign(el, { hass, config, lang, date: new Date('2026-08-10T10:00:00Z') });
  document.body.appendChild(el);
  el.show();
  await el.updateComplete;
  return el;
}

describe('add dialog language', () => {
  it('offers the picker in English by default', async () => {
    const el = await open(undefined);
    expect(el.shadowRoot.textContent).toContain('To-do task');
    expect(el.shadowRoot.textContent).toContain('Cancel');
  });

  it('offers the picker in Portuguese when asked', async () => {
    const el = await open('pt');
    expect(el.shadowRoot.textContent).toContain('Cancelar');
    expect(el.shadowRoot.textContent).toContain('Evento');
  });
});

describe('add dialog: quick line and editing', () => {
  const calls = [];
  const live = {
    ...hass,
    states: { ...hass.states, 'calendar.home': { state: 'off', attributes: { supported_features: 7, friendly_name: 'Home' } } },
    callService: async (d, s, data) => { calls.push([d, s, data]); },
    callWS: async (msg) => { calls.push(['ws', msg.type, msg]); },
  };
  const cfg = { people: [{ id: 'ana', name: 'Ana', color: '#b36ad6', calendars: ['calendar.ana'] }, { id: 'ben', name: 'Ben', calendars: ['calendar.home'] }] };

  async function mountDialog() {
    calls.length = 0;
    const el = document.createElement('family-hub-add-dialog');
    Object.assign(el, { hass: live, config: cfg, lang: 'en' });
    document.body.appendChild(el);
    return el;
  }

  it('adds an event from one typed line to the named person\'s calendar', async () => {
    const el = await mountDialog();
    el.show();
    await el.updateComplete;
    const input = el.shadowRoot.querySelector('.ql');
    input.value = 'Swim tomorrow 4pm for Ben at Leisure centre';
    input.dispatchEvent(new Event('input'));
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('.preview').textContent).toContain('Leisure centre');
    expect(el.shadowRoot.querySelector('.preview .who').textContent).toBe('Ben');
    el.shadowRoot.querySelector('.btn.go').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls[0][0]).toBe('calendar');
    expect(calls[0][2]).toMatchObject({ entity_id: 'calendar.home', summary: 'Swim', location: 'Leisure centre' });
    expect(calls[0][2].start_date_time).toMatch(/T16:00:00$/);
    expect(el.open).toBe(false);
  });

  const event = {
    id: 'x', uid: 'u1', recurrenceId: null, calendar: 'calendar.home', summary: 'Match', allDay: false,
    start: new Date('2026-12-12T10:00:00Z'), end: new Date('2026-12-12T11:00:00Z'), location: 'Pitch', description: 'Boots\nDriver: Ana',
  };

  it('edits an event, keeping the driver in the description', async () => {
    const el = await mountDialog();
    el.edit(event);
    await el.updateComplete;
    expect(el.shadowRoot.textContent).toContain('Edit event');
    const selects = el.shadowRoot.querySelectorAll('select');
    const driver = selects[selects.length - 1];
    driver.value = 'Ben';
    driver.dispatchEvent(new Event('change'));
    el.shadowRoot.querySelector('.btn.go').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls[0][1]).toBe('calendar/event/update');
    expect(calls[0][2].event).toMatchObject({ summary: 'Match', dtstart: '2026-12-12T10:00:00', description: 'Boots\nDriver: Ben', location: 'Pitch' });
  });

  it('asks before deleting', async () => {
    const el = await mountDialog();
    el.edit(event, 'delete');
    await el.updateComplete;
    expect(el.shadowRoot.textContent).toContain('Delete this event?');
    el.shadowRoot.querySelector('.btn.go').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls[0][2]).toEqual({ type: 'calendar/event/delete', entity_id: 'calendar.home', uid: 'u1' });
  });
});
