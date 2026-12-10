import { css } from 'lit';
import { FONT_FACES } from './fonts.js';

/**
 * The Skylight-style look: a serif for names, dates and section titles, a
 * rounded sans for everything else, and pastel tints derived from one fixed
 * accent colour per person so people keep their identity in both schemes.
 *
 * Tints are blended here in JS rather than with CSS color-mix, so the result
 * is the same on every browser the tablet might run and is unit-testable.
 */

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function rgb(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** `pct` percent of `colour` over `base`; non-hex colours pass through. */
export function tint(colour, pct, base) {
  if (!HEX.test(colour || '') || !HEX.test(base || '')) return colour;
  const a = rgb(colour);
  const b = rgb(base);
  const p = pct / 100;
  const out = a.map((v, i) => Math.round(v * p + b[i] * (1 - p)));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const LIGHT = {
  base: 'light',
  page: '#ffffff', rail: '#e9eef3', railOn: '#ffffff', surface: '#f6f8fa', line: '#e6e9ee',
  text: '#1f2428', text2: '#5f6775', text3: '#9aa3b0', pill: '#ffffff',
  shadow: '0 1px 2px rgba(20,30,40,.08), 0 4px 14px rgba(20,30,40,.08)',
  fab: '#2d6cdf', today: '#e5533d', star: '#f3b53d', now: '#e5533d', ok: '#2f9e6b',
  mix: 26, mixStrong: 48, mixSoft: 11, edge: 'none',
};
const DARK = {
  base: 'dark',
  page: '#14171c', rail: '#1b2027', railOn: '#272d36', surface: '#1b1f26', line: '#262c35',
  text: '#eceef3', text2: '#a6adbb', text3: '#6f7886', pill: '#232933',
  shadow: '0 1px 2px rgba(0,0,0,.4), 0 4px 14px rgba(0,0,0,.35)',
  fab: '#4a8bff', today: '#ff6b55', star: '#f3b53d', now: '#ff6b55', ok: '#4cc38a',
  mix: 30, mixStrong: 55, mixSoft: 11, edge: 'none',
};

/**
 * Built-in themes. Each is a full set of the tokens above, so a theme only
 * ever changes colour, shadow and tile edges, never layout. `light` and
 * `dark` keep their old names (they are the original Skylight look) so
 * existing dashboards keep working.
 */
export const THEMES = {
  light: LIGHT,
  dark: DARK,
  paper: {
    base: 'light',
    page: '#fbf6ec', rail: '#efe5d3', railOn: '#fffaf1', surface: '#f4ecdc', line: '#e6dac4',
    text: '#3a2e23', text2: '#75655a', text3: '#a8998a', pill: '#fffaf1',
    shadow: '0 1px 2px rgba(80,55,20,.10), 0 4px 14px rgba(80,55,20,.08)',
    fab: '#b5532f', today: '#b5532f', star: '#d69a2d', now: '#b5532f', ok: '#5d8a4e',
    mix: 24, mixStrong: 46, mixSoft: 10, edge: 'none',
  },
  fjord: {
    base: 'light',
    page: '#f1f5f8', rail: '#dde7ee', railOn: '#ffffff', surface: '#e7eef3', line: '#d3dee6',
    text: '#18303e', text2: '#4d6878', text3: '#8ba0ad', pill: '#ffffff',
    shadow: '0 1px 2px rgba(20,50,70,.08), 0 4px 14px rgba(20,50,70,.08)',
    fab: '#2a6f8f', today: '#d2553f', star: '#e0a93a', now: '#d2553f', ok: '#2f8f7a',
    mix: 22, mixStrong: 44, mixSoft: 10, edge: 'none',
  },
  forest: {
    base: 'light',
    page: '#f4f7f0', rail: '#e0e9d8', railOn: '#ffffff', surface: '#eaf0e3', line: '#d5dfca',
    text: '#1e2b1f', text2: '#55665a', text3: '#93a394', pill: '#ffffff',
    shadow: '0 1px 2px rgba(30,60,30,.08), 0 4px 14px rgba(30,60,30,.08)',
    fab: '#3d7a4f', today: '#c9573a', star: '#d9a531', now: '#c9573a', ok: '#3d7a4f',
    mix: 24, mixStrong: 46, mixSoft: 10, edge: 'none',
  },
  candy: {
    base: 'light',
    page: '#fff8fc', rail: '#ffe2f0', railOn: '#ffffff', surface: '#fff0f7', line: '#ffd3e7',
    text: '#3b1f3a', text2: '#7a5578', text3: '#b796b4', pill: '#ffffff',
    shadow: '0 2px 0 rgba(160,40,110,.10), 0 6px 16px rgba(160,40,110,.10)',
    fab: '#ff4f9a', today: '#ff4f9a', star: '#ffb400', now: '#ff4f9a', ok: '#1fb87a',
    mix: 34, mixStrong: 60, mixSoft: 16, edge: 'none',
  },
  chalkboard: {
    base: 'dark',
    page: '#22302b', rail: '#1a2521', railOn: '#2f413a', surface: '#2a3a34', line: '#3b4d46',
    text: '#f3f0e4', text2: '#bcc7bd', text3: '#84948a', pill: '#2f413a',
    shadow: '0 1px 2px rgba(0,0,0,.35), 0 4px 14px rgba(0,0,0,.25)',
    fab: '#c9a93f', today: '#ff9a7a', star: '#f2d16b', now: '#ff9a7a', ok: '#9ad8a0',
    mix: 24, mixStrong: 46, mixSoft: 10, edge: '1.5px dashed var(--pc, #84948a)',
  },
  sunset: {
    base: 'dark',
    page: '#1e1614', rail: '#281d1a', railOn: '#3a2b26', surface: '#2a1f1c', line: '#3a2b26',
    text: '#f6e9df', text2: '#c2a999', text3: '#8a7468', pill: '#33251f',
    shadow: '0 1px 2px rgba(0,0,0,.4), 0 4px 14px rgba(0,0,0,.35)',
    fab: '#e0703f', today: '#ff8a5c', star: '#ffc44d', now: '#ff8a5c', ok: '#8fcf8a',
    mix: 28, mixStrong: 52, mixSoft: 11, edge: 'none',
  },
  midnight: {
    base: 'dark',
    page: '#000000', rail: '#08090a', railOn: '#16181c', surface: '#0d0e10', line: '#1c1e22',
    text: '#d9dce2', text2: '#8e95a3', text3: '#5b6270', pill: '#121418',
    shadow: 'none',
    fab: '#3d7dff', today: '#ff5a45', star: '#e0a52e', now: '#ff5a45', ok: '#3fb07c',
    mix: 20, mixStrong: 42, mixSoft: 8, edge: 'none',
  },
  high_contrast: {
    base: 'light',
    page: '#ffffff', rail: '#000000', railOn: '#ffffff', surface: '#ffffff', line: '#000000',
    text: '#000000', text2: '#1a1a1a', text3: '#444444', pill: '#ffffff',
    shadow: '0 0 0 2px #000000',
    fab: '#0033cc', today: '#c40000', star: '#8a5a00', now: '#c40000', ok: '#006b3c',
    mix: 14, mixStrong: 40, mixSoft: 6, edge: '2px solid var(--pc, #000000)', railText: '#ffffff',
  },
};

export const THEME_IDS = Object.keys(THEMES);

// `theme: ha` borrows the dashboard's own Home Assistant theme. Its colours
// are only known in the browser, so the card reads them off the page and
// stores them here; until then it falls back to Skylight light or dark.
let haTokens = null;

/** Parses #rgb, #rrggbb and rgb()/rgba() into #rrggbb, else null. */
export function toHex(value) {
  const v = String(value || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${v.slice(1).split('').map((c) => c + c).join('')}`.toLowerCase();
  const m = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (!m) return null;
  return `#${m.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Builds the `ha` theme from Home Assistant's CSS variables. `read(name)`
 * returns a variable's computed value. Anything unreadable keeps the
 * Skylight value for the matching light or dark base.
 */
export function haTheme(read, dark) {
  const fallback = dark ? DARK : LIGHT;
  const pick = (name, key) => toHex(read(name)) || fallback[key];
  const page = pick('--card-background-color', 'page');
  return {
    ...fallback,
    page,
    rail: pick('--primary-background-color', 'rail'),
    railOn: page,
    surface: pick('--secondary-background-color', 'surface'),
    line: pick('--divider-color', 'line'),
    text: pick('--primary-text-color', 'text'),
    text2: pick('--secondary-text-color', 'text2'),
    text3: pick('--disabled-text-color', 'text3'),
    pill: page,
    fab: pick('--primary-color', 'fab'),
    today: pick('--error-color', 'today'),
    now: pick('--error-color', 'now'),
    star: pick('--warning-color', 'star'),
    ok: pick('--success-color', 'ok'),
  };
}

export function setHaTheme(tokens) { haTokens = tokens; }

// How strongly a person's colour shows through their tiles: a multiplier on
// the theme's own mix percentages.
export const TINT_SCALE = { soft: 0.6, normal: 1, bold: 1.45 };

/**
 * The key screens pass around as `scheme`: a theme id, optionally followed by
 * `:soft` or `:bold`. One string keeps every existing `personStyle(colour,
 * scheme)` call site working without threading a second argument through.
 */
export function themeKey(id, tintStrength) {
  return tintStrength && tintStrength !== 'normal' ? `${id}:${tintStrength}` : id;
}

export function palette(scheme) {
  const [id, strength] = String(scheme || 'light').split(':');
  const base = id === 'ha' ? (haTokens || LIGHT) : (THEMES[id] || LIGHT);
  const k = TINT_SCALE[strength];
  if (!k) return base;
  return {
    ...base,
    mix: Math.min(90, Math.round(base.mix * k)),
    mixStrong: Math.min(95, Math.round(base.mixStrong * k)),
    mixSoft: Math.min(60, Math.round(base.mixSoft * k)),
  };
}

/** The inline style that gives one element a person's colour and tints. */
export function personStyle(colour, scheme) {
  const p = palette(scheme);
  return [
    `--pc:${colour}`,
    `--tint:${tint(colour, p.mix, p.page)}`,
    `--tint-strong:${tint(colour, p.mixStrong, p.page)}`,
    `--tint-soft:${tint(colour, p.mixSoft, p.page)}`,
  ].join(';');
}

export const FONTS = {
  classic: { serif: "'Lora', Georgia, 'Times New Roman', serif", sans: "'Outfit', 'Segoe UI', system-ui, -apple-system, sans-serif" },
  friendly: { serif: "'Outfit', 'Segoe UI', system-ui, -apple-system, sans-serif", sans: "'Outfit', 'Segoe UI', system-ui, -apple-system, sans-serif" },
  bookish: { serif: "'Lora', Georgia, 'Times New Roman', serif", sans: "'Lora', Georgia, 'Times New Roman', serif" },
  system: { serif: "system-ui, -apple-system, 'Segoe UI', sans-serif", sans: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
};
export const CORNERS = {
  square: { radius: '6px', small: '4px', round: '6px' },
  soft: { radius: '12px', small: '8px', round: '10px' },
  round: { radius: '18px', small: '12px', round: '999px' },
  bubbly: { radius: '28px', small: '20px', round: '999px' },
};
export const TEXT_SIZES = { small: 0.9, normal: 1, large: 1.15, huge: 1.3 };

/**
 * Every custom property the card host needs for one theme and appearance.
 * Set as inline properties on the host, so they beat the stylesheet defaults
 * and a user's own card-mod or theme variables can still override them.
 */
export function hostVars(scheme, { font = 'classic', corners = 'round', textSize = 'normal' } = {}) {
  const p = palette(scheme);
  const f = FONTS[font] || FONTS.classic;
  const c = CORNERS[corners] || CORNERS.round;
  return {
    '--fh-page': p.page, '--fh-rail': p.rail, '--fh-rail-on': p.railOn, '--fh-surface': p.surface,
    '--fh-line': p.line, '--fh-text': p.text, '--fh-text-2': p.text2, '--fh-text-3': p.text3,
    '--fh-pill': p.pill, '--fh-shadow': p.shadow, '--fh-fab': p.fab, '--fh-today': p.today,
    '--fh-star': p.star, '--fh-now': p.now, '--fh-ok': p.ok, '--fh-edge': p.edge,
    '--fh-rail-text': p.railText || p.text2,
    '--fh-serif': f.serif, '--fh-sans': f.sans,
    '--fh-radius': c.radius, '--fh-radius-s': c.small, '--fh-round': c.round,
    '--fh-zoom': String(TEXT_SIZES[textSize] || 1),
  };
}

/** Minutes since local midnight for an `HH:MM` string, else null. */
function clockMinutes(value) {
  const m = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Whether the night theme applies. With `start`/`end` as `HH:MM` it is a
 * window on the local clock (it may wrap past midnight). Otherwise it follows
 * `sun.sun`, which is what the default, means: from sunset to sunrise.
 * `nowMinutes` is minutes since local midnight in HA's timezone.
 */
export function isNight({ start, end, sunState, nowMinutes }) {
  const s = clockMinutes(start);
  const e = clockMinutes(end);
  if (s != null && e != null) {
    if (s === e) return false;
    return s < e ? nowMinutes >= s && nowMinutes < e : nowMinutes >= s || nowMinutes < e;
  }
  return sunState === 'below_horizon';
}

/**
 * Which theme to paint. `auto` follows Home Assistant's dark-mode flag (the
 * OS preference before hass arrives); `ha` borrows the dashboard theme; any
 * other id pins that theme. A night theme, when set, wins at night.
 */
export function resolveTheme({ theme = 'auto', darkMode, prefersLight, night = false, nightTheme } = {}) {
  if (night && nightTheme && (nightTheme === 'auto' || nightTheme === 'ha' || THEMES[nightTheme])) {
    return resolveTheme({ theme: nightTheme, darkMode, prefersLight });
  }
  if (theme === 'ha') return 'ha';
  if (THEMES[theme]) return theme;
  if (typeof darkMode === 'boolean') return darkMode ? 'dark' : 'light';
  if (typeof prefersLight === 'boolean') return prefersLight ? 'light' : 'dark';
  return 'dark';
}

/**
 * Fonts must be declared on the document, not inside a shadow root, or the
 * browser never loads them. Injected once per page however many cards exist.
 */
export function ensureFonts() {
  if (typeof document === 'undefined') return;
  if (document.head.querySelector('style[data-family-hub-fonts]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-family-hub-fonts', '');
  style.textContent = FONT_FACES;
  document.head.appendChild(style);
}

/** Scheme tokens on the card host; children inherit them through the shadow boundary. */
export const tokens = css`
  :host {
    --fh-serif: 'Lora', Georgia, 'Times New Roman', serif;
    --fh-sans: 'Outfit', 'Segoe UI', system-ui, -apple-system, sans-serif;
    --fh-page: #ffffff; --fh-rail: #e9eef3; --fh-rail-on: #ffffff; --fh-surface: #f6f8fa; --fh-line: #e6e9ee;
    --fh-text: #1f2428; --fh-text-2: #5f6775; --fh-text-3: #9aa3b0; --fh-pill: #ffffff;
    --fh-shadow: 0 1px 2px rgba(20,30,40,.08), 0 4px 14px rgba(20,30,40,.08);
    --fh-fab: #2d6cdf; --fh-today: #e5533d; --fh-star: #f3b53d; --fh-now: #e5533d;
    --fh-radius: 18px; --fh-radius-s: 12px; --fh-round: 999px; --fh-touch: 44px; --fh-edge: none; --fh-ok: #2f9e6b;
  }
  :host([data-scheme='dark']) {
    --fh-page: #14171c; --fh-rail: #1b2027; --fh-rail-on: #272d36; --fh-surface: #1b1f26; --fh-line: #262c35;
    --fh-text: #eceef3; --fh-text-2: #a6adbb; --fh-text-3: #6f7886; --fh-pill: #232933;
    --fh-shadow: 0 1px 2px rgba(0,0,0,.4), 0 4px 14px rgba(0,0,0,.35);
    --fh-fab: #4a8bff; --fh-today: #ff6b55; --fh-now: #ff6b55;
  }
`;

/** Pieces every screen uses: pills, avatars, ticks, section titles. */
export const shared = css`
  :host { display: block; font-family: var(--fh-sans); color: var(--fh-text); font-size: 15px; line-height: 1.3; }
  * { box-sizing: border-box; }
  button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 0; }
  button:focus-visible { outline: 2px solid var(--fh-text); outline-offset: 2px; border-radius: 10px; }
  .serif { font-family: var(--fh-serif); }
  .pill { background: var(--fh-pill); box-shadow: var(--fh-shadow); border-radius: var(--fh-round, 999px); min-height: 40px; padding: 0 16px; display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; white-space: nowrap; }
  .pill.icon { width: 40px; padding: 0; justify-content: center; font-size: 18px; }
  .av { width: 38px; height: 38px; border-radius: 50%; background: var(--pc); color: #fff; display: grid; place-items: center; font-weight: 600; font-size: 15px; flex-shrink: 0; overflow: hidden; }
  .av img { width: 100%; height: 100%; object-fit: cover; }
  .av ha-icon { --mdc-icon-size: 22px; }
  .av.sm { width: 24px; height: 24px; font-size: 11px; }
  .av.sm ha-icon { --mdc-icon-size: 15px; }
  .av.lg { width: 48px; height: 48px; font-size: 19px; }
  .av.lg ha-icon { --mdc-icon-size: 28px; }
  .av.off { opacity: .35; }
  .tick { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--tint-strong); background: var(--fh-page); display: inline-grid; place-items: center; flex-shrink: 0; }
  .tick.on { background: var(--pc); border-color: var(--pc); }
  .tick svg { width: 14px; height: 14px; stroke: #fff; fill: none; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; opacity: 0; }
  .tick.on svg { opacity: 1; }
  .tick.ring { animation: fh-ring var(--fh-window, 3s) linear forwards; }
  @keyframes fh-ring { from { opacity: 1; } to { opacity: .45; } }
  .tap { min-width: var(--fh-touch); min-height: var(--fh-touch); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .sec { font-family: var(--fh-serif); font-size: 19px; margin: 12px 0 8px; }
  .muted { color: var(--fh-text-2); }
  .faint { color: var(--fh-text-3); }
  .notice { font-size: 13px; color: var(--error-color, #d64545); padding: 6px 0 2px; }
  .badge { font-size: 10.5px; text-transform: uppercase; letter-spacing: 1px; font-weight: 600; flex-shrink: 0; }
  .badge.waiting { color: var(--fh-star); }
  .badge.overdue { color: var(--error-color, #d64545); }
  .badge.needs { color: var(--pc, var(--fh-text-2)); }
  .empty { padding: 40px 12px; text-align: center; color: var(--fh-text-2); }
  .empty h2 { font-family: var(--fh-serif); font-weight: 500; margin: 8px 0 6px; color: var(--fh-text); }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
`;
