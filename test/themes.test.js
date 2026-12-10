import { describe, it, expect } from 'vitest';
import {
  THEMES, THEME_IDS, palette, personStyle, themeKey, hostVars, resolveTheme, isNight, toHex, haTheme, setHaTheme,
} from '../src/styles/theme.js';
import { normaliseConfig, PALETTES } from '../src/data/config.js';
import { effectiveSettings, saveSettings } from '../src/data/settings.js';

const TOKEN_KEYS = Object.keys(THEMES.light);

describe('THEMES', () => {
  it('gives every theme the full token set and a light or dark base', () => {
    for (const id of THEME_IDS) {
      for (const k of TOKEN_KEYS) {
        if (k === 'railText') continue;
        expect(THEMES[id][k], `${id}.${k}`).toBeDefined();
      }
      expect(['light', 'dark']).toContain(THEMES[id].base);
    }
  });

  it('keeps light and dark as the original Skylight colours', () => {
    expect(palette('light').page).toBe('#ffffff');
    expect(palette('dark').page).toBe('#14171c');
  });

  it('uses hex page colours, so person tints can be blended', () => {
    for (const id of THEME_IDS) expect(THEMES[id].page).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('palette and tint strength', () => {
  it('falls back to light for an unknown id', () => {
    expect(palette('nope')).toBe(THEMES.light);
  });

  it('scales the mixes for soft and bold, leaving normal untouched', () => {
    expect(themeKey('paper', 'normal')).toBe('paper');
    expect(themeKey('paper', 'bold')).toBe('paper:bold');
    expect(palette('paper:bold').mix).toBeGreaterThan(THEMES.paper.mix);
    expect(palette('paper:soft').mix).toBeLessThan(THEMES.paper.mix);
    expect(palette('paper:soft').page).toBe(THEMES.paper.page);
  });

  it('tints a person against the theme page', () => {
    expect(personStyle('#ff0000', 'midnight')).not.toBe(personStyle('#ff0000', 'paper'));
  });
});

describe('hostVars', () => {
  it('maps appearance choices onto custom properties', () => {
    const v = hostVars('candy', { font: 'system', corners: 'square', textSize: 'large' });
    expect(v['--fh-page']).toBe(THEMES.candy.page);
    expect(v['--fh-sans']).toMatch(/system-ui/);
    expect(v['--fh-round']).toBe('6px');
    expect(v['--fh-zoom']).toBe('1.15');
  });

  it('ignores unknown appearance values', () => {
    const v = hostVars('light', { font: 'comic', corners: 'x', textSize: 'y' });
    expect(v['--fh-radius']).toBe('18px');
    expect(v['--fh-zoom']).toBe('1');
  });
});

describe('resolveTheme', () => {
  it('follows Home Assistant on auto', () => {
    expect(resolveTheme({ theme: 'auto', darkMode: true })).toBe('dark');
    expect(resolveTheme({ theme: 'auto', darkMode: false })).toBe('light');
    expect(resolveTheme({ theme: 'auto', prefersLight: true })).toBe('light');
  });

  it('pins a named theme', () => {
    expect(resolveTheme({ theme: 'forest', darkMode: true })).toBe('forest');
    expect(resolveTheme({ theme: 'ha' })).toBe('ha');
  });

  it('switches to the night theme only at night', () => {
    expect(resolveTheme({ theme: 'paper', night: true, nightTheme: 'midnight' })).toBe('midnight');
    expect(resolveTheme({ theme: 'paper', night: false, nightTheme: 'midnight' })).toBe('paper');
    expect(resolveTheme({ theme: 'paper', night: true, nightTheme: 'off' })).toBe('paper');
  });
});

describe('isNight', () => {
  it('follows sun.sun without times', () => {
    expect(isNight({ sunState: 'below_horizon', nowMinutes: 600 })).toBe(true);
    expect(isNight({ sunState: 'above_horizon', nowMinutes: 1400 })).toBe(false);
    expect(isNight({ nowMinutes: 0 })).toBe(false);
  });

  it('uses a clock window that wraps midnight', () => {
    const w = { start: '21:00', end: '06:30' };
    expect(isNight({ ...w, nowMinutes: 21 * 60 })).toBe(true);
    expect(isNight({ ...w, nowMinutes: 0 })).toBe(true);
    expect(isNight({ ...w, nowMinutes: 6 * 60 + 29 })).toBe(true);
    expect(isNight({ ...w, nowMinutes: 6 * 60 + 30 })).toBe(false);
    expect(isNight({ ...w, nowMinutes: 12 * 60 })).toBe(false);
  });

  it('uses a window that does not wrap', () => {
    expect(isNight({ start: '01:00', end: '05:00', nowMinutes: 120 })).toBe(true);
    expect(isNight({ start: '01:00', end: '05:00', nowMinutes: 300 })).toBe(false);
  });
});

describe('ha theme', () => {
  it('reads HA variables in hex or rgb, keeping fallbacks for the rest', () => {
    const vars = { '--card-background-color': 'rgb(16, 32, 48)', '--primary-color': '#03a9f4', '--primary-text-color': '#fff' };
    const p = haTheme((n) => vars[n] || '', true);
    expect(p.page).toBe('#102030');
    expect(p.fab).toBe('#03a9f4');
    expect(p.text).toBe('#ffffff');
    expect(p.line).toBe(THEMES.dark.line);
    setHaTheme(p);
    expect(palette('ha').page).toBe('#102030');
    setHaTheme(null);
    expect(palette('ha')).toBe(THEMES.light);
  });

  it('rejects unparseable colours', () => {
    expect(toHex('var(--x)')).toBeNull();
    expect(toHex('#abc')).toBe('#aabbcc');
  });
});

describe('config', () => {
  const base = { people: [{ name: 'Ana', todo: 'todo.a' }, { name: 'Ben', todo: 'todo.b' }] };

  it('accepts every theme and the appearance keys', () => {
    for (const theme of ['auto', 'ha', ...THEME_IDS]) expect(normaliseConfig({ ...base, theme }).theme).toBe(theme);
    const c = normaliseConfig({ ...base, font: 'friendly', corners: 'bubbly', text_size: 'huge', tint: 'bold', night_theme: 'midnight' });
    expect(c).toMatchObject({ font: 'friendly', corners: 'bubbly', textSize: 'huge', tint: 'bold', nightTheme: 'midnight' });
  });

  it('names the bad key', () => {
    expect(() => normaliseConfig({ ...base, theme: 'neon' })).toThrow(/`theme` "neon"/);
    expect(() => normaliseConfig({ ...base, corners: 'pointy' })).toThrow(/`corners` "pointy"/);
    expect(() => normaliseConfig({ ...base, night_theme: 'dusk' })).toThrow(/`night_theme`/);
    expect(() => normaliseConfig({ ...base, night_start: '25:00', night_end: '06:00' })).toThrow(/`night_start`/);
    expect(() => normaliseConfig({ ...base, night_start: '21:00' })).toThrow(/both/);
  });

  it('colours people from the chosen palette, keeping explicit colours', () => {
    const c = normaliseConfig({ ...base, palette: 'colourblind', people: [{ name: 'Ana', todo: 'todo.a' }, { name: 'Ben', todo: 'todo.b', color: '#123456' }] });
    expect(c.people[0].color).toBe(PALETTES.colourblind[0]);
    expect(c.people[1].color).toBe('#123456');
    expect(normaliseConfig({ ...base, palette: 'colorblind' }).palette).toBe('colourblind');
  });
});

describe('per-device appearance', () => {
  it('stores and clears appearance overrides', () => {
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const cfg = normaliseConfig({ people: [{ name: 'Ana', todo: 'todo.a' }], theme: 'paper' });
    saveSettings(storage, cfg, { theme: 'chalkboard', font: 'system', tint: 'bold', nightTheme: 'midnight' });
    expect(effectiveSettings(storage, cfg)).toMatchObject({ theme: 'chalkboard', font: 'system', tint: 'bold', nightTheme: 'midnight' });
    saveSettings(storage, cfg, { theme: null });
    expect(effectiveSettings(storage, cfg).theme).toBe('paper');
  });
});
