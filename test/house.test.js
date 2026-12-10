// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { normaliseChips, normaliseBanner, chipActive, chipLabel, bannerText, bannerKey } from '../src/data/status.js';
import { normaliseButtons, buttonAction, buttonOn } from '../src/data/buttons.js';
import { normaliseTimers, secondsLeft, clock, duration, freeTimer, runningTimers } from '../src/data/kitchen-timers.js';
import { whereIs } from '../src/data/presence.js';
import { normaliseConfig } from '../src/data/config.js';
import '../src/screens/house-screen.js';
import '../src/screens/kitchen-timers.js';

const st = (state, attributes = {}, extra = {}) => ({ state, attributes, last_changed: '2026-12-10T08:00:00Z', ...extra });

describe('status chips and banner', () => {
  const hass = { states: {
    'binary_sensor.washer': st('on', { friendly_name: 'Washing finished' }),
    'lock.back': st('unlocked', { friendly_name: 'Back door' }),
    'sensor.car': st('64', { friendly_name: 'Car', unit_of_measurement: '%' }),
    'input_text.notice': st('School closed tomorrow: snow'),
    'binary_sensor.off': st('off'),
  } };

  it('validates and names bad items', () => {
    expect(() => normaliseChips(['nope'])).toThrow(/chips item 1/);
    expect(() => normaliseChips([{ entity: 'sensor.car', above: 'lots' }])).toThrow(/above/);
    expect(() => normaliseChips('sensor.car')).toThrow(/must be a list/);
    expect(normaliseBanner(null)).toBeNull();
  });

  it('shows a chip only while its condition holds', () => {
    const [washer, lock, car, carLow, off] = normaliseChips([
      'binary_sensor.washer',
      { entity: 'lock.back', state: 'unlocked' },
      { entity: 'sensor.car', above: 20, label: 'Car charging {state}{unit}' },
      { entity: 'sensor.car', below: 20 },
      'binary_sensor.off',
    ]);
    expect([washer, lock, car, carLow, off].map((c) => chipActive(c, hass))).toEqual([true, true, true, false, false]);
    expect(chipLabel(car, hass)).toBe('Car charging 64%');
    expect(chipLabel(washer, hass)).toBe('Washing finished');
    expect(chipActive({ ...washer, entity: 'sensor.missing' }, hass)).toBe(false);
  });

  it('reads the banner text and keys a dismissal to the state', () => {
    const b = normaliseBanner('input_text.notice');
    expect(bannerText(b, hass)).toBe('School closed tomorrow: snow');
    expect(bannerKey(b, hass)).toBe('input_text.notice|School closed tomorrow: snow|2026-12-10T08:00:00Z');
  });
});

describe('buttons', () => {
  it('normalises and picks the right service', () => {
    expect(() => normaliseButtons(['x'])).toThrow(/buttons item 1/);
    expect(buttonAction('scene.leaving')).toEqual(['scene', 'turn_on', { entity_id: 'scene.leaving' }]);
    expect(buttonAction('script.bedtime')).toEqual(['script', 'turn_on', { entity_id: 'script.bedtime' }]);
    expect(buttonAction('input_button.dinner')[1]).toBe('press');
    expect(buttonAction('lock.back', 'locked')[1]).toBe('unlock');
    expect(buttonAction('light.kitchen', 'on')).toEqual(['homeassistant', 'toggle', { entity_id: 'light.kitchen' }]);
    expect(buttonOn('light.kitchen', 'on')).toBe(true);
    expect(buttonOn('scene.leaving', 'on')).toBe(false);
    expect(buttonOn('cover.garage', 'open')).toBe(true);
  });
});

describe('kitchen timers', () => {
  const now = new Date('2026-12-10T17:00:00Z');
  it('validates config and fills default presets', () => {
    expect(normaliseTimers('timer.kitchen').presets.map((p) => p.minutes)).toEqual([5, 10, 15, 30]);
    expect(normaliseTimers({ entities: ['timer.a'], presets: [{ name: 'Pasta', minutes: 10 }, 45] }).presets).toEqual([{ name: 'Pasta', minutes: 10 }, { name: null, minutes: 45 }]);
    expect(() => normaliseTimers(['light.x'])).toThrow(/timer\.\* helper/);
    expect(() => normaliseTimers({ entities: 'timer.a', presets: [0] })).toThrow(/preset 1/);
  });

  it('counts down active timers and reads paused ones', () => {
    expect(secondsLeft(st('active', { finishes_at: '2026-12-10T17:06:30+00:00' }), now)).toBe(390);
    expect(secondsLeft(st('paused', { remaining: '0:04:05' }), now)).toBe(245);
    expect(secondsLeft(st('idle'), now)).toBeNull();
    expect(clock(390)).toBe('6:30');
    expect(clock(3725)).toBe('1:02:05');
    expect(duration(90)).toBe('01:30:00');
  });

  it('starts on the first idle timer', () => {
    const hass = { states: { 'timer.a': st('active'), 'timer.b': st('idle'), 'timer.c': st('paused') } };
    expect(freeTimer(['timer.a', 'timer.b'], hass)).toBe('timer.b');
    expect(freeTimer(['timer.a'], hass)).toBeNull();
    expect(runningTimers(['timer.a', 'timer.b', 'timer.c'], hass)).toEqual(['timer.a', 'timer.c']);
  });

  it('starts a named timer from a preset and cancels a running one', async () => {
    const calls = [];
    const hass = {
      states: { 'timer.a': st('active', { finishes_at: new Date(Date.now() + 300000).toISOString(), friendly_name: 'Kitchen' }), 'timer.b': st('idle') },
      callService: async (d, s, data) => { calls.push([s, data]); },
    };
    const el = document.createElement('family-hub-kitchen-timers');
    Object.assign(el, { hass, timers: normaliseTimers({ entities: ['timer.a', 'timer.b'], presets: [{ name: 'Pasta', minutes: 10 }] }), lang: 'en' });
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('.chip').textContent).toMatch(/[45]:\d\d\s+Kitchen/);
    el.shadowRoot.querySelector('.btn').click();
    await el.updateComplete;
    el.shadowRoot.querySelector('.preset').click();
    el.shadowRoot.querySelector('.chip .x').click();
    expect(calls).toEqual([['start', { entity_id: 'timer.b', duration: '00:10:00' }], ['cancel', { entity_id: 'timer.a' }]]);
    el.remove();
  });
});

describe('who is home', () => {
  const hass = { states: {
    'person.ana': st('home'), 'person.ben': st('school'), 'person.cal': st('not_home'), 'person.dee': st('unknown'),
    'zone.school': st('0', { friendly_name: 'School' }),
  } };
  it('reads home, zones and away', () => {
    expect(whereIs(hass, 'person.ana')).toEqual({ home: true, zone: null, known: true });
    expect(whereIs(hass, 'person.ben')).toEqual({ home: false, zone: 'School', known: true });
    expect(whereIs(hass, 'person.cal')).toEqual({ home: false, zone: null, known: true });
    expect(whereIs(hass, 'person.dee').known).toBe(false);
  });

  it('draws the house screen and presses a scene', async () => {
    const calls = [];
    const el = document.createElement('family-hub-house-screen');
    Object.assign(el, {
      hass: { ...hass, states: { ...hass.states, 'scene.leaving': st('2026-12-10', { friendly_name: 'Leaving' }), 'light.kitchen': st('on', { friendly_name: 'Kitchen lights' }) }, callService: async (...a) => { calls.push(a); } },
      buttons: normaliseButtons(['scene.leaving', { entity: 'light.kitchen', icon: 'mdi:lightbulb' }]),
      people: [{ id: 'ana', name: 'Ana', color: '#b36ad6', initials: 'A', person: 'person.ana' }, { id: 'ben', name: 'Ben', color: '#3b82f6', initials: 'B', person: 'person.ben' }],
      lang: 'en', scheme: 'light',
    });
    document.body.appendChild(el);
    await el.updateComplete;
    const ps = [...el.shadowRoot.querySelectorAll('.p')];
    expect(ps[0].classList.contains('home')).toBe(true);
    expect(ps[1].textContent).toContain('School');
    const bs = [...el.shadowRoot.querySelectorAll('.b')];
    expect(bs[1].classList.contains('on')).toBe(true);
    bs[0].click();
    expect(calls[0]).toEqual(['scene', 'turn_on', { entity_id: 'scene.leaving' }]);
  });

  it('adds the house screen only with buttons', () => {
    const base = { people: [{ name: 'Ana', todo: 'todo.ana' }] };
    expect(normaliseConfig(base).screens).not.toContain('house');
    expect(normaliseConfig({ ...base, buttons: ['scene.x'] }).screens).toContain('house');
  });
});
