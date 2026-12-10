// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { normaliseConfig } from '../src/data/config.js';
import { HubData } from '../src/data/hub-data.js';
import '../src/family-hub-card.js';

const TZ = 'Europe/London';
const base = { people: [{ name: 'Ana', todo: 'todo.ana' }, { name: 'Ben', todo: 'todo.ben' }] };

function hass(extra = {}) {
  return {
    config: { time_zone: TZ }, themes: { darkMode: false }, locale: { language: 'en', time_format: '24' }, language: 'en', states: {},
    callApi: async () => [], callWS: async () => ({ items: [] }), callService: async () => {}, ...extra,
  };
}

describe('styling hooks', () => {
  it('validates variables and style', () => {
    expect(normaliseConfig({ ...base, variables: { fab: '#d33', '--fh-radius': '4px', 'fh-page': 'white' } }).variables)
      .toEqual({ '--fh-fab': '#d33', '--fh-radius': '4px', '--fh-page': 'white' });
    expect(() => normaliseConfig({ ...base, variables: ['x'] })).toThrow(/`variables` must be a mapping/);
    expect(() => normaliseConfig({ ...base, variables: { '--paper-x': '1' } })).toThrow(/"--paper-x"/);
    expect(() => normaliseConfig({ ...base, variables: { fab: { a: 1 } } })).toThrow(/"fab" needs a CSS value/);
    expect(() => normaliseConfig({ ...base, style: 5 })).toThrow(/`style` must be CSS text/);
  });

  it('paints variables over the theme and adds the style sheet with parts to aim at', async () => {
    const el = document.createElement('family-hub-card');
    el.setConfig({ ...base, theme: 'paper', variables: { fab: '#d33' }, style: '.rail { background: hotpink; }' });
    document.body.appendChild(el);
    el.hass = hass();
    await el.updateComplete;
    expect(el.style.getPropertyValue('--fh-fab')).toBe('#d33');
    expect(el.style.getPropertyValue('--fh-page')).not.toBe('');
    expect(el.shadowRoot.querySelector('style[data-fh-user]').textContent).toBe('.rail { background: hotpink; }');
    expect(el.shadowRoot.querySelector('[part=rail]')).not.toBeNull();
    expect(el.shadowRoot.querySelector('[part=header]')).not.toBeNull();
    el.remove();
  });
});

describe('loading and offline', () => {
  it('records when everything last loaded, and keeps it through a failure', async () => {
    let fail = false;
    const h = hass({ callWS: async () => { if (fail) throw new Error('down'); return { items: [] }; } });
    const hub = new HubData({ config: normaliseConfig(base), getHass: () => h, getNow: () => new Date('2026-12-10T07:40:00Z'), onChange: () => {}, schedule: () => () => {} });
    expect(hub.model.loaded).toBe(false);
    await hub.refresh();
    expect(hub.model.loaded).toBe(true);
    expect(hub.model.loadedAt.toISOString()).toBe('2026-12-10T07:40:00.000Z');
    fail = true;
    hub.getNow = () => new Date('2026-12-10T08:10:00Z');
    await hub.refresh();
    expect(hub.model.staleSince).toBeInstanceOf(Date);
    expect(hub.model.loadedAt.toISOString()).toBe('2026-12-10T07:40:00.000Z');
  });

  it('shows a skeleton before the first answer, then the board; and an offline line', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const h = hass({ callWS: async () => { await gate; return { items: [] }; } });
    const el = document.createElement('family-hub-card');
    el.setConfig({ ...base, home: 'tasks' });
    document.body.appendChild(el);
    el.hass = h;
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('.skel')).not.toBeNull();
    expect(el.shadowRoot.querySelector('family-hub-tasks-screen')).toBeNull();
    release();
    await new Promise((r) => setTimeout(r, 10));
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('.skel')).toBeNull();
    expect(el.shadowRoot.querySelector('family-hub-tasks-screen')).not.toBeNull();
    el.hass = { ...h, connected: false };
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('.stale.down').textContent).toMatch(/Offline · showing the board from \d\d:\d\d/);
    el.remove();
  });
});

describe('editor preview', () => {
  it('shows a live card at phone width once asked, and the swatches set the theme', async () => {
    const ed = document.createElement('family-hub-card-editor');
    ed.hass = hass();
    ed.setConfig({ ...base });
    document.body.appendChild(ed);
    await ed.updateComplete;
    expect(ed.shadowRoot.querySelector('.pv-inner')).toBeNull();
    ed.shadowRoot.querySelector('[data-pv="390"]').click();
    await ed.updateComplete;
    await ed.updateComplete;
    const card = ed.shadowRoot.querySelector('.pv-inner family-hub-card');
    expect(card).not.toBeNull();
    expect(ed.shadowRoot.querySelector('.pv-inner').style.width).toBe('390px');
    expect(card._config.people.map((p) => p.name)).toEqual(['Ana', 'Ben']);
    let emitted;
    ed.addEventListener('config-changed', (e) => { emitted = e.detail.config; });
    ed.shadowRoot.querySelector('.sw[title="Forest"]').click();
    expect(emitted.theme).toBe('forest');
    ed.remove();
  });
});
