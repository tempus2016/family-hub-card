import { LitElement, html, css, nothing } from 'lit';
import {
  tokens, shared, personStyle, ensureFonts, resolveTheme, palette, themeKey, hostVars, haTheme, setHaTheme, isNight,
} from './styles/theme.js';
import { normaliseConfig, CALENDAR_VIEWS } from './data/config.js';
import { HubData } from './data/hub-data.js';
import { msUntilNextMinute, localParts } from './data/time.js';
import { weekStartOffset, monthStartOffset, monthGrid, buildDays } from './data/calendar-grid.js';
import { effectiveSettings, saveSettings } from './data/settings.js';
import { t, pickLanguage } from './i18n.js';
import { recentDays } from './data/activity.js';
import { playTick, playDone } from './data/sound.js';
import { formatTime, formatDate } from './format.js';
import { subscribeForecast, forecastByDay } from './data/forecast.js';
import { countdownItems } from './data/countdowns.js';
import './screens/today-screen.js';
import './screens/meals-screen.js';
import './screens/lists-screen.js';
import './screens/house-screen.js';
import './screens/kitchen-timers.js';
import './screens/pin-pad.js';
import './screens/approvals-sheet.js';
import { loadPinHash, savePinHash, hashPin, checkPin } from './data/pin.js';
import { pendingCompletions } from './data/approvals.js';
import { boardItems, claim } from './data/bounties.js';
import { whoseTurn } from './data/rotations.js';
import { todayDigest } from './data/today.js';
import { progressOf } from './data/tasks.js';
import './screens/ambient-screen.js';
import { ambientDigest, isDimmed, sourceKind } from './data/ambient.js';
import { listPhotos, photoUrl } from './data/photos.js';
import { chipActive, chipLabel, bannerText, bannerKey } from './data/status.js';
import { whereIs } from './data/presence.js';
import { goalProgress, pace, money, weekReview, reviewTime } from './data/review.js';
import { rewardsFor } from './data/rewards-source.js';
import { favourites, mealFields } from './data/meals.js';
import { canDelete, deleteEvent } from './add/event-edit.js';
import { createEvent } from './add/add-controller.js';

import './screens/calendar-screen.js';
import './screens/tasks-screen.js';
import './screens/rewards-screen.js';
import './screens/settings-screen.js';
import './screens/submit-sheet.js';
import './screens/timer-sheet.js';
import { uploadPhoto, shrinkImage, friendlyError } from './data/taskmate-submit.js';
import './add/add-dialog.js';
import { availableTypes } from './add/add-controller.js';
// Registers <family-hub-card-editor>, which getConfigElement() instantiates by
// tag name — without this import the visual editor renders as an unknown element.
import './editor/family-hub-card-editor.js';

const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;
const DAY_MS = 24 * 3600 * 1000;
const PIN_UNLOCK_MS = 2 * 60 * 1000;
const ACTIVITY = ['pointerdown', 'keydown', 'wheel'];
const DATA_SCREENS = ['today', 'calendar', 'tasks'];

/** Home Assistant weather conditions → Material Design icons. */
export const WEATHER_ICONS = {
  'clear-night': 'mdi:weather-night', cloudy: 'mdi:weather-cloudy', exceptional: 'mdi:alert-circle-outline',
  fog: 'mdi:weather-fog', hail: 'mdi:weather-hail', lightning: 'mdi:weather-lightning',
  'lightning-rainy': 'mdi:weather-lightning-rainy', partlycloudy: 'mdi:weather-partly-cloudy',
  pouring: 'mdi:weather-pouring', rainy: 'mdi:weather-rainy', snowy: 'mdi:weather-snowy',
  'snowy-rainy': 'mdi:weather-snowy-rainy', sunny: 'mdi:weather-sunny', windy: 'mdi:weather-windy',
  'windy-variant': 'mdi:weather-windy-variant',
};

const RAIL_ICONS = {
  today: 'mdi:home-outline',
  calendar: 'mdi:calendar-blank-outline',
  tasks: 'mdi:check',
  meals: 'mdi:silverware-fork-knife',
  lists: 'mdi:format-list-checks',
  house: 'mdi:home-lightning-bolt-outline',
  rewards: 'mdi:star-outline',
  settings: 'mdi:cog-outline',
};

function prefersLight() {
  if (typeof window === 'undefined' || !window.matchMedia) return undefined;
  return window.matchMedia('(prefers-color-scheme: light)').matches;
}

/**
 * Light or dark: the base brightness of the theme that would be painted.
 * Kept for callers that only care which way round the page is.
 */
export function resolveScheme(hass, configTheme) {
  const id = resolveTheme({ theme: configTheme, darkMode: hass?.themes?.darkMode, prefersLight: prefersLight() });
  if (id === 'ha') return hass?.themes?.darkMode ? 'dark' : 'light';
  return palette(id).base;
}

export function resolveSubtitle(hass, subtitle) {
  if (!subtitle) return '';
  if (ENTITY_RE.test(subtitle) && hass?.states?.[subtitle]) return hass.states[subtitle].state;
  // A typo'd entity id renders as visible text rather than blanking silently.
  return subtitle;
}

class FamilyHubCard extends LitElement {
  static properties = {
    _tick: { state: true },
    _screen: { state: true },
    _calView: { state: true },
    _offset: { state: true },
    _monthShift: { state: true },
    _hidden: { state: true },
    _settings: { state: true },
  };

  static styles = [
    tokens,
    shared,
    css`
      ha-card { background: var(--fh-page); color: var(--fh-text); border: none; border-radius: var(--fh-radius); overflow: hidden; font-family: var(--fh-sans); }
      .app { display: grid; grid-template-columns: 68px 1fr; min-height: 480px; zoom: var(--fh-zoom, 1); }
      .app[data-narrow='true'] { grid-template-columns: 1fr; grid-template-rows: 1fr auto; }

      /* rail */
      /* Sticky so Settings stays reachable while a long screen scrolls. */
      .rail { background: var(--fh-rail); display: flex; flex-direction: column; padding: 10px 6px; gap: 4px; position: sticky; top: 0; align-self: start; max-height: 100vh; min-height: 100%; }
      .rail .logo { height: 48px; display: grid; place-items: center; font-family: var(--fh-serif); font-size: 24px; color: var(--fh-rail-text, var(--fh-text-2)); margin-bottom: 8px; }
      .rail .spacer { flex: 1; }
      .rail button { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 2px 8px; border-radius: var(--fh-radius-s); color: var(--fh-rail-text, var(--fh-text-2)); font-size: 10.5px; min-height: 56px; }
      .rail button ha-icon { --mdc-icon-size: 22px; }
      .rail button.on { background: var(--fh-rail-on); color: var(--fh-text); box-shadow: var(--fh-shadow); }
      .app[data-narrow='true'] .rail { order: 2; flex-direction: row; padding: 6px 8px; justify-content: space-around; position: sticky; top: auto; bottom: 0; min-height: 0; align-self: stretch; }
      .app[data-narrow='true'] .rail .logo, .app[data-narrow='true'] .rail .spacer { display: none; }
      .app[data-narrow='true'] .rail button { min-height: 48px; padding: 6px 2px 4px; flex: 1; }

      /* main */
      .main { display: flex; flex-direction: column; min-width: 0; }
      .head { display: flex; align-items: center; gap: 14px; padding: 18px 24px 10px; flex-wrap: wrap; }
      .title { font-family: var(--fh-serif); font-size: 28px; letter-spacing: -.2px; display: flex; align-items: baseline; gap: 14px; min-width: 0; flex-wrap: wrap; }
      .title .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .title .time { font-weight: 400; }
      .title .wx { font-family: var(--fh-sans); font-size: 18px; color: var(--fh-text-2); display: inline-flex; align-items: center; gap: 6px; }
      .title .wx ha-icon { --mdc-icon-size: 20px; }
      .sub { width: 100%; font-size: 14px; color: var(--fh-text-2); margin-top: -4px; }
      .tools { margin-left: auto; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
      .app[data-narrow='true'] .head { padding: 14px 16px 6px; }
      .app[data-narrow='true'] .title { font-size: 22px; gap: 10px; }
      .app[data-narrow='true'] .tools { width: 100%; justify-content: flex-start; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; padding-bottom: 4px; }
      .pill select { font: inherit; border: 0; background: transparent; color: inherit; font-weight: 500; outline: none; -webkit-appearance: none; appearance: none; padding-right: 14px; }
      .pill.sel { position: relative; }
      .pill.sel::after { content: '⌄'; position: absolute; right: 14px; top: 8px; pointer-events: none; }
      .filters { display: flex; gap: 6px; }
      .filters .av { position: relative; }
      .filters .av .pd { position: absolute; right: -2px; bottom: -2px; width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--fh-page); background: var(--fh-text-3); }
      .filters .av .pd.home { background: var(--fh-ok); }
      .chips { width: 100%; display: flex; flex-wrap: wrap; gap: 8px; }
      .chips .chip { display: inline-flex; align-items: center; gap: 6px; background: color-mix(in srgb, var(--cc, var(--fh-text-2)) 16%, var(--fh-page)); color: var(--fh-text); border-radius: var(--fh-round, 999px); padding: 5px 12px; font-size: 13.5px; font-weight: 500; }
      .chips .chip ha-icon { --mdc-icon-size: 16px; color: var(--cc, var(--fh-text-2)); }
      .banner { display: flex; align-items: center; gap: 12px; margin: 0 24px 6px; padding: 12px 16px; border-radius: var(--fh-radius-s); background: color-mix(in srgb, var(--bc, var(--fh-today)) 16%, var(--fh-page)); border-left: 4px solid var(--bc, var(--fh-today)); font-size: 16px; font-weight: 600; }
      .banner ha-icon { color: var(--bc, var(--fh-today)); }
      .banner span { flex: 1; }
      .banner button { border: none; font: inherit; font-size: 14px; font-weight: 600; background: none; color: var(--fh-text-2); cursor: pointer; min-height: 40px; padding: 0 10px; }
      .filters .av { cursor: pointer; box-shadow: 0 0 0 2px var(--fh-page); }

      ha-card.wall { background: var(--fh-page); background: var(--fh-wall) center / cover no-repeat, var(--fh-page); }
      ha-card.wall .app { background: color-mix(in srgb, var(--fh-page) 58%, transparent); }
      ha-card.wall .rail { background: color-mix(in srgb, var(--fh-rail) 72%, transparent); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
      ha-card.strip { padding: 10px 12px; display: grid; gap: 6px; }
      .strip .sh { display: flex; align-items: baseline; gap: 10px; padding: 2px 4px 4px; }
      .strip .sh .name { font-family: var(--fh-serif); font-size: 20px; }
      .strip .sh .time { color: var(--fh-text-2); font-size: 15px; }
      .strip .row { display: grid; grid-template-columns: auto auto 1fr auto; align-items: center; gap: 10px; background: var(--tint); border-radius: var(--fh-radius-s); padding: 6px 10px 6px 6px; min-height: 48px; }
      .strip .row.me { outline: 2px solid var(--pc); outline-offset: -2px; }
      .strip .av { position: relative; overflow: visible; }
      .strip .av img { border-radius: 50%; }
      .strip .nm { font-weight: 600; font-size: 15px; }
      .strip .ev { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
      .strip .ev small { color: var(--fh-text-2); margin-left: 4px; }
      .strip .ev b { color: var(--pc); font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
      .strip .ch { font-size: 13px; font-weight: 600; background: var(--fh-page); border-radius: var(--fh-round, 999px); padding: 4px 10px; }
      .strip .ch.all { background: var(--fh-ok); color: #fff; }
      .screen { flex: 1; min-height: 0; padding: 6px 24px 90px; position: relative; }
      .app[data-narrow='true'] .screen { padding: 4px 16px 90px; }
      .stale { font-size: 13px; color: var(--fh-text-2); padding: 0 0 8px; display: flex; align-items: center; gap: 6px; }
      .stale ha-icon { --mdc-icon-size: 16px; color: var(--fh-star); }
      .stale.down ha-icon { color: var(--fh-today); }
      .skel { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 14px; }
      .skel .sc { display: grid; gap: 10px; }
      .skel i { display: block; height: 64px; border-radius: var(--fh-radius-s); background: var(--fh-surface); animation: fh-pulse 1.4s ease-in-out infinite; }
      .skel i.h { height: 34px; width: 60%; }
      .skel i.s { height: 40px; width: 80%; }
      @keyframes fh-pulse { 50% { opacity: .45; } }
      @media (prefers-reduced-motion: reduce) { .skel i { animation: none; } }
      .fab { position: absolute; right: 22px; bottom: 22px; width: 56px; height: 56px; border-radius: 50%; background: var(--fh-fab); color: #fff; font-size: 30px; display: grid; place-items: center; box-shadow: 0 8px 24px rgba(45,108,223,.35); }
      .app[data-narrow='true'] .fab { bottom: 86px; }
      .loading { padding: 24px 26px; color: var(--fh-text-2); font-size: 16px; }
    `,
  ];

  constructor() {
    super();
    this._offset = 0;
    this._monthShift = 0;
    this._hidden = new Set();
    this._settings = {};
    this._narrow = false;
  }

  // ── lifecycle ───────────────────────────────────────────────────────────

  setConfig(config) {
    this._config = normaliseConfig(config);
    ensureFonts();
    this._loadSettings();
    this._screen = this._settings.home;
    this._calView = this._settings.calendarView;
    this._applyScheme();
    this._hub?.stop();
    this._hub = null;
    this._stopForecast();
  }

  /** Daily forecast for the calendar's day headings, from the header's weather entity. */
  _startForecast() {
    const id = this._config?.header?.weather;
    if (this._forecastUnsub || !id || !this._hass?.connection || !this.isConnected) return;
    this._forecastUnsub = subscribeForecast(this._hass, id, (list) => {
      this._forecast = forecastByDay(list, this._tz);
      this.requestUpdate();
    });
  }

  _stopForecast() {
    this._forecastUnsub?.();
    this._forecastUnsub = null;
  }

  set hass(hass) {
    const prev = this._hass;
    this._hass = hass;
    this._applyScheme();
    this._startForecast();
    if (this._hub) this._hub.hassChanged(prev);
    if (!this._hub && this._config) {
      this._hub = new HubData({
        config: this._config,
        getHass: () => this._hass,
        getNow: () => new Date(),
        onChange: () => this.requestUpdate(),
        schedule: (fn, ms) => { const id = setInterval(fn, ms); return () => clearInterval(id); },
      });
      this._syncWindow();
      this._hub.start();
      this._hub.refresh();
    }
    this.requestUpdate();
  }

  get hass() { return this._hass; }
  get _tz() { return this._hass?.config?.time_zone || 'UTC'; }
  get _storage() { try { return window.localStorage; } catch { return null; } }

  _loadSettings() {
    this._settings = effectiveSettings(this._storage, this._config);
  }

  /**
   * Paints the theme: which one applies now (night theme included), its
   * colour tokens and the appearance settings, as inline custom properties
   * on the host. `data-scheme` stays `light` or `dark` for anything keyed on
   * brightness alone; `data-theme` names the theme.
   */
  _applyScheme() {
    const s = this._settings || {};
    const c = this._config || {};
    const darkMode = this._hass?.themes?.darkMode;
    const tz = this._hass?.config?.time_zone || 'UTC';
    const nightTheme = s.nightTheme ?? c.nightTheme;
    let night = false;
    if (nightTheme && nightTheme !== 'off') {
      const { hour, minute } = localParts(new Date(), tz);
      night = isNight({
        start: c.nightStart, end: c.nightEnd,
        sunState: this._hass?.states?.['sun.sun']?.state, nowMinutes: hour * 60 + minute,
      });
    }
    const id = resolveTheme({ theme: s.theme || c.theme, darkMode, prefersLight: prefersLight(), night, nightTheme });
    if (id === 'ha' && typeof getComputedStyle === 'function') {
      const style = getComputedStyle(this);
      setHaTheme(haTheme((name) => style.getPropertyValue(name), Boolean(darkMode)));
    }
    const key = themeKey(id, s.tint || c.tint);
    // `variables` from the card config win over the theme, on every theme.
    const vars = { ...hostVars(key, { font: s.font || c.font, corners: s.corners || c.corners, textSize: s.textSize || c.textSize }), ...(c.variables || {}) };
    const sig = JSON.stringify([key, vars]);
    if (sig === this._themeSig) return;
    this._themeSig = sig;
    this._themeKey = key;
    for (const [name, value] of Object.entries(vars)) this.style.setProperty(name, value);
    this.dataset.scheme = palette(key).base;
    this.dataset.theme = id;
    this.requestUpdate();
  }

  connectedCallback() {
    super.connectedCallback();
    this._applyScheme();
    this._ro = new ResizeObserver(([entry]) => {
      const narrow = entry.contentRect.width < 760;
      if (narrow !== this._narrow) { this._narrow = narrow; this.requestUpdate(); }
    });
    this._ro.observe(this);
    this._scheduleTick();
    this._onOnline = () => this._hub?.refresh();
    window.addEventListener('online', this._onOnline);
    // disconnectedCallback stops the hub's timers. A card inside a conditional
    // card, a popup or a dragged section is re-attached without setConfig, so
    // the timers have to come back here.
    if (this._hub) { this._hub.start(); this._hub.refresh(); }
    this._startForecast();
    for (const type of ACTIVITY) this.addEventListener(type, this._onActivity, { passive: true });
    this._armAmbient();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._ro?.disconnect();
    clearTimeout(this._tickTimer);
    clearTimeout(this._returnTimer);
    clearTimeout(this._ambientTimer);
    for (const type of ACTIVITY) this.removeEventListener(type, this._onActivity);
    window.removeEventListener('online', this._onOnline);
    this._hub?.stop();
    this._stopForecast();
  }

  // One timer aligned to the minute boundary, not a one-second interval — this
  // card runs for weeks on a wall tablet.
  _scheduleTick() {
    this._tickTimer = setTimeout(() => {
      this._tick = Date.now();
      // The week's start moves at midnight; the setters are no-ops otherwise.
      this._syncWindow();
      // A night theme switches on the minute, not only when hass next changes.
      this._applyScheme();
      this._scheduleTick();
    }, msUntilNextMinute(new Date()));
  }

  getCardSize() { return 12; }
  getGridOptions() { return { columns: 'full', rows: 'auto', min_columns: 6, min_rows: 4 }; }
  getLayoutOptions() { return { grid_columns: 'full', grid_rows: 'auto', grid_min_columns: 6 }; }
  static getConfigElement() { return document.createElement('family-hub-card-editor'); }
  static getStubConfig() { return { people: [{ name: 'Ana', todo: 'todo.ana' }] }; }

  // ── window and paging ───────────────────────────────────────────────────

  /** Days from today to the first day the hub should fetch, for the current view. */
  get _startOffset() {
    const now = new Date();
    // Today looks at today and the week ahead, whatever the calendar's view.
    if (this._screen === 'today') return 0;
    if (this._screen === 'meals') return this._offset + weekStartOffset(now, this._tz, this._config.weekStart);
    switch (this._calView) {
      case 'day':
      case 'three':
      case 'agenda': return this._offset;
      case 'month': return monthStartOffset(now, this._tz, this._config.weekStart, this._monthShift);
      default: return this._offset + weekStartOffset(now, this._tz, this._config.weekStart);
    }
  }

  get _windowDays() {
    if (this._screen === 'today' || this._screen === 'meals') return 7;
    return { day: 1, three: 3, agenda: 14, month: 42 }[this._calView] || 7;
  }

  _syncWindow() {
    if (!this._hub || !this._config) return;
    this._hub.windowDays = this._windowDays;
    this._hub.startOffset = this._startOffset;
  }

  get _isToday() { return this._calView === 'month' ? !this._monthShift : !this._offset; }

  _page(direction) {
    if (this._screen === 'meals') this._offset += direction * 7;
    else if (this._calView === 'month') this._monthShift += direction;
    else this._offset += direction * ({ day: 1, three: 3, agenda: 14 }[this._calView] || 7);
    this._afterInteraction();
  }

  _goHome() {
    this._offset = 0;
    this._monthShift = 0;
    this._screen = this._settings.home;
    this._calView = this._settings.calendarView;
    this._hidden = new Set();
    this._syncWindow();
    clearTimeout(this._returnTimer);
    this.requestUpdate();
  }

  _today() {
    this._offset = 0;
    this._monthShift = 0;
    this._afterInteraction();
  }

  _afterInteraction() {
    this._syncWindow();
    this._armReturn();
    this.requestUpdate();
  }

  /**
   * Without this the wall tablet stays parked on whatever someone last looked
   * at — a display confidently showing the wrong thing to everyone who walks
   * past, which is worse than showing nothing.
   */
  _armReturn() {
    clearTimeout(this._returnTimer);
    const secs = this._config?.returnToToday;
    const away = this._offset || this._monthShift || this._screen !== this._settings.home
      || this._calView !== this._settings.calendarView || this._hidden.size;
    if (!secs || !away) return;
    this._returnTimer = setTimeout(() => this._goHome(), secs * 1000);
  }

  /**
   * Resolves true when no parent PIN is set on this device, when it was
   * entered in the last two minutes, or once the right PIN goes in.
   */
  _requirePin() {
    const hash = loadPinHash(this._storage, this._config);
    if (!hash || Date.now() < (this._unlockedUntil || 0)) return Promise.resolve(true);
    this._pinResolve?.(false);
    return new Promise((resolve) => {
      this._pinResolve = resolve;
      this.renderRoot.querySelector('family-hub-pin-pad')?.show('check');
    });
  }

  async _onPinEntered(e) {
    const pad = e.target;
    if (pad.mode === 'set') {
      savePinHash(this._storage, this._config, await hashPin(e.detail.pin, this._config));
      this._unlockedUntil = Date.now() + PIN_UNLOCK_MS;
      pad.close();
      this.requestUpdate();
      return;
    }
    if (!(await checkPin(e.detail.pin, loadPinHash(this._storage, this._config), this._config))) {
      pad.wrong();
      return;
    }
    this._unlockedUntil = Date.now() + PIN_UNLOCK_MS;
    pad.close();
    const resolve = this._pinResolve;
    this._pinResolve = null;
    resolve?.(true);
  }

  _onPinCancel() {
    const resolve = this._pinResolve;
    this._pinResolve = null;
    resolve?.(false);
  }

  async _onPinAction(action) {
    if (!(await this._requirePin())) return;
    if (action === 'remove') {
      savePinHash(this._storage, this._config, null);
      this.requestUpdate();
      return;
    }
    this.renderRoot.querySelector('family-hub-pin-pad')?.show('set');
  }

  /** Runs `fn` once a parent has unlocked the device (or straight away with no PIN). */
  async _guarded(fn) {
    if (await this._requirePin()) fn();
  }

  _bountiesEntity() {
    return this._config.taskmateBounties
      || (this._config.taskmateChores && this._hass.states['sensor.taskmate_bounties'] ? 'sensor.taskmate_bounties' : null);
  }

  async _onBountyClaim({ bountyId, childId }) {
    this._bountyError = '';
    const res = await claim(this._hass, bountyId, childId);
    if (!res.ok) this._bountyError = res.error;
    this._afterInteraction();
  }

  /** Each rotation with the people whose turn it is now and next. */
  _turns(people, now) {
    const find = (name) => people.find((p) => p.name.toLowerCase() === name.toLowerCase()) || null;
    return this._config.rotations.map((r) => {
      const w = whoseTurn(r, now, this._tz);
      return { name: r.name, icon: r.icon, now: find(w.now), next: find(w.next), nowName: w.now, nextName: w.next };
    });
  }

  _approvalsEntity() {
    return this._config.taskmateApprovals
      || (this._config.taskmateChores && this._hass.states['sensor.taskmate_pending_approvals'] ? 'sensor.taskmate_pending_approvals' : null);
  }

  async _openApprovals() {
    if (!(await this._requirePin())) return;
    const sheet = this.renderRoot.querySelector('family-hub-approvals-sheet');
    if (sheet) sheet.open = true;
    this._afterInteraction();
  }

  /** Any touch, key or scroll restarts the quiet-spell countdown. */
  _onActivity = () => {
    if (this._ambientOn) return;
    this._armAmbient();
  };

  _armAmbient() {
    clearTimeout(this._ambientTimer);
    const a = this._config?.ambient;
    if (!a || !this.isConnected) return;
    this._ambientTimer = setTimeout(() => this._startAmbient(), a.after * 1000);
  }

  async _startAmbient() {
    if (this._ambientOn) return;
    // A sheet or the PIN pad left open means someone is mid-task.
    const busy = this.renderRoot?.querySelector('family-hub-pin-pad')?.open
      || this.renderRoot?.querySelector('family-hub-approvals-sheet')?.open;
    if (busy) { this._armAmbient(); return; }
    this._goHome();
    this._ambientOn = true;
    this.requestUpdate();
    // The folder is listed once and kept for half an hour.
    if (!this._photos || Date.now() - this._photosAt > 30 * 60 * 1000) {
      this._photos = await listPhotos(this._hass, this._config.ambient.photos);
      this._photosAt = Date.now();
      this.requestUpdate();
    }
  }

  _wake() {
    this._ambientOn = false;
    this.requestUpdate();
    this._armAmbient();
  }

  /** The wallpaper as a CSS background value, or null while it loads. */
  _wallpaper() {
    const src = this._config.wallpaper;
    if (!src) return null;
    const kind = sourceKind(src);
    if (kind === 'gradient') return src;
    if (kind === 'url') return `url("${src.replace(/"/g, '%22')}")`;
    if (kind === 'entity') {
      const pic = this._hass.states[src]?.attributes?.entity_picture;
      return pic ? `url("${pic}")` : null;
    }
    // Media-source links are signed for an hour; fetch a fresh one well before.
    if (!this._wallUrl || Date.now() - this._wallAt > 30 * 60 * 1000) {
      this._wallAt = Date.now();
      photoUrl(this._hass, { media: src }).then((u) => { if (u) { this._wallUrl = u; this.requestUpdate(); } });
    }
    return this._wallUrl ? `url("${this._wallUrl}")` : null;
  }

  _setScreen(screen) {
    // Synchronous unless a PIN has to go in first.
    if (screen === 'settings' && this._screen !== 'settings' && loadPinHash(this._storage, this._config)
      && Date.now() >= (this._unlockedUntil || 0)) {
      this._requirePin().then((ok) => { if (ok) this._setScreen(screen); });
      return;
    }
    // Meals pages by week from this week, whatever the calendar was showing.
    if (screen === 'meals' || this._screen === 'meals') this._offset = 0;
    this._screen = screen;
    this._afterInteraction();
  }

  _setCalView(view) {
    this._calView = view;
    this._offset = 0;
    this._monthShift = 0;
    this._afterInteraction();
  }

  _openDay(offset) {
    this._calView = 'day';
    this._offset = offset;
    this._monthShift = 0;
    this._afterInteraction();
  }

  _toggleFilter(id) {
    const next = new Set(this._hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    this._hidden = next;
    this._afterInteraction();
  }

  _onSettingsChange(e) {
    const { key, value } = e.detail;
    saveSettings(this._storage, this._config, { [key]: value });
    this._loadSettings();
    this._applyScheme();
    if (key === 'calendarView') this._calView = this._settings.calendarView;
    this.requestUpdate();
  }

  /** TaskMate's last seven days per child, for the week dots on Tasks. */
  _activity() {
    const id = this._config.taskmateActivity
      || (this._config.taskmateChores && this._hass.states['sensor.taskmate_activity'] ? 'sensor.taskmate_activity' : null);
    return id ? this._hass.states[id]?.attributes || null : null;
  }

  /** Each child's pinned goal on this device: { personId: { name, pct, toGo } }. */
  _goals(model) {
    const goals = this._settings.goals || {};
    const out = {};
    for (const p of model.people) {
      const id = p.taskmateChildId && goals[p.taskmateChildId];
      const r = id && rewardsFor(this._hass, this._config.taskmateRewards, p).find((x) => x.id === id);
      if (!r) continue;
      out[p.id] = { name: r.name, ...goalProgress(r.cost, r.balance, pace(this._activity(), p.taskmateChildId, new Date(), this._tz)) };
    }
    return out;
  }

  _money(stars) {
    return money(stars, this._config.starValue, this._config.currency || this._hass?.config?.currency, this._hass?.locale?.language);
  }

  _setGoal({ childId, rewardId }) {
    const goals = { ...(this._settings.goals || {}) };
    if (rewardId) goals[childId] = rewardId; else delete goals[childId];
    saveSettings(this._storage, this._config, { goals });
    this._loadSettings();
    this.requestUpdate();
  }

  _week() {
    const heatmap = this._activity()?.completion_heatmap;
    if (!heatmap) return null;
    const { year, month, day } = localParts(new Date(), this._tz);
    const today = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return recentDays(heatmap, today, 7);
  }

  _onChoreTap(e) {
    if (this._settings.sound) playTick();
    const { personId, choreId } = e.detail;
    this._hub?.complete(personId, choreId);
  }

  /** A chore that needs a note, photo or count: open the sheet for it. */
  _onChoreNeeds(e) {
    const { personId, choreId } = e.detail;
    const person = this._hub?.model.people.find((p) => p.id === personId);
    const task = person?.tasks?.find((x) => x.id === choreId);
    if (!task) return;
    if (task.needs === 'timer') {
      this._timerFor = { personId, choreId };
      this.renderRoot.querySelector('family-hub-timer-sheet')?.show({
        personName: person.name,
        personStyle: personStyle(person.color, this._themeKey || 'light'),
        task,
      });
      this._armReturn();
      return;
    }
    this._submitFor = personId;
    const sheet = this.renderRoot.querySelector('family-hub-submit-sheet');
    sheet?.show({
      personName: person.name,
      personStyle: personStyle(person.color, this._themeKey || 'light'),
      task,
      upload: async (blob) => uploadPhoto(this._hass, await shrinkImage(blob)),
    });
    this._armReturn();
  }

  async _onTimerAction(e) {
    const sheet = this.renderRoot.querySelector('family-hub-timer-sheet');
    const { personId, choreId } = this._timerFor || {};
    try {
      await this._hub.timer(personId, choreId, e.detail.action);
      if (e.detail.action === 'finish') sheet?.done();
      else sheet?.settled();
    } catch (err) {
      sheet?.fail(friendlyError(err, pickLanguage(this._hass)));
    }
  }

  /** The timed task as the model has it now, so the sheet follows TaskMate. */
  _timerTask() {
    if (!this._timerFor || !this._hub) return null;
    const person = this._hub.model.people.find((p) => p.id === this._timerFor.personId);
    return person?.tasks?.find((x) => x.id === this._timerFor.choreId) || null;
  }

  async _onSubmitChore(e) {
    const sheet = this.renderRoot.querySelector('family-hub-submit-sheet');
    try {
      await this._hub.submit(this._submitFor, e.detail.choreId, e.detail);
      sheet?.done();
    } catch (err) {
      sheet?.fail(friendlyError(err, pickLanguage(this._hass)));
    }
  }

  // ── render ──────────────────────────────────────────────────────────────

  _title(now) {
    const locale = this._hass.locale;
    if (this._config.familyName) return this._config.familyName;
    if (this._calView === 'month' && this._screen === 'calendar') {
      // In the Home Assistant language, not the browser's.
      const g = monthGrid(now, this._tz, this._config.weekStart, this._monthShift);
      return formatDate(new Date(Date.UTC(g.year, g.month, 1, 12)), locale, 'UTC', { month: 'long', year: 'numeric' });
    }
    const d = new Date(now.getTime() + (this._calView === 'day' ? this._offset : 0) * DAY_MS);
    return formatDate(d, locale, this._tz, this._narrow
      ? { weekday: 'short', day: 'numeric', month: 'short' }
      : { weekday: 'long', day: 'numeric', month: 'long' });
  }

  _weather() {
    const id = this._config.header.weather;
    const st = id ? this._hass.states[id] : null;
    if (!st) return nothing;
    const icon = WEATHER_ICONS[st.state];
    const temp = st.attributes?.temperature;
    return html`<span class="wx">
      ${icon ? html`<ha-icon icon=${icon}></ha-icon>` : nothing}
      ${temp == null || Number.isNaN(Number(temp)) ? nothing : html`<span>${Math.round(temp)}°</span>`}
    </span>`;
  }

  render() {
    if (!this._config) return nothing;
    if (!this._hass || !this._hub) {
      return html`<ha-card><div class="loading">${t(pickLanguage(this._hass), 'loading')}</div></ha-card>`;
    }
    const now = new Date();
    const lang = pickLanguage(this._hass);
    const locale = this._hass.locale;
    const tz = this._tz;
    const scheme = this._themeKey || 'light';
    const subtitle = resolveSubtitle(this._hass, this._config.header.subtitle);
    const me = this._me();
    // My view: the signed-in person's column, card and events come first.
    const full = me ? { ...this._hub.model, people: [...this._hub.model.people].sort((a, b) => (b.id === me) - (a.id === me)) } : this._hub.model;
    if (this._config.layout === 'strip') return this._strip(full, now, lang, locale, tz, scheme, me);
    const visiblePeople = full.people.filter((p) => !this._hidden.has(p.id));
    const model = { ...full, people: visiblePeople };
    const filterable = full.people.filter((p) => !p.shared && !p.hidden);
    const screen = this._config.screens.includes(this._screen) ? this._screen : this._config.home;

    const wall = this._wallpaper();
    return html`
      <ha-card class=${wall ? 'wall' : ''} style=${wall ? `--fh-wall:${wall}` : ''}>
        <div class="app" data-narrow=${String(this._narrow)}>
          <nav class="rail" part="rail">
            <div class="logo">${(this._config.familyName || 'F').trim()[0].toUpperCase()}</div>
            ${this._config.screens.filter((s) => s !== 'settings').map((s) => this._railButton(s, screen, lang))}
            <span class="spacer"></span>
            ${this._railButton('settings', screen, lang)}
          </nav>
          <div class="main">
            <header class="head" part="header">
              <div class="title">
                <span class="name">${this._title(now)}</span>
                ${this._config.header.clock ? html`<span class="time">${formatTime(now, locale, tz)}</span>` : nothing}
                ${this._weather()}
              </div>
              <div class="tools">
                ${screen === 'calendar' || screen === 'tasks' ? html`<div class="filters">
                  ${filterable.map((p) => html`<button class="av ${this._hidden.has(p.id) ? 'off' : ''}" data-person=${p.id} title=${p.name}
                      style=${personStyle(p.color, scheme)} @click=${() => this._toggleFilter(p.id)}>${p.picture ? html`<img src=${p.picture} alt="" />` : p.initials}${this._presenceDot(p)}</button>`)}
                </div>` : nothing}
                ${screen === 'calendar' ? html`<label class="pill sel"><select .value=${this._calView} @change=${(e) => this._setCalView(e.target.value)}>
                  ${CALENDAR_VIEWS.map((v) => html`<option value=${v} ?selected=${v === this._calView}>${t(lang, v)}</option>`)}
                </select></label>` : nothing}
                ${screen === 'calendar' || screen === 'meals' ? html`
                  <button class="pill icon" aria-label=${t(lang, 'previous')} @click=${() => this._page(-1)}>‹</button>
                  <button class="pill" @click=${() => this._today()}>${t(lang, 'today')}</button>
                  <button class="pill icon" aria-label=${t(lang, 'next_page')} @click=${() => this._page(1)}>›</button>` : nothing}
                ${this._config.timers ? html`<family-hub-kitchen-timers .hass=${this._hass} .timers=${this._config.timers} .lang=${lang}></family-hub-kitchen-timers>` : nothing}
              </div>
              ${subtitle ? html`<div class="sub">${subtitle}</div>` : nothing}
              ${this._chips()}
            </header>
            ${this._banner(lang)}
            <div class="screen" part="screen">
              ${this._offline(full, lang, locale, tz)}
              ${full.loaded === false && DATA_SCREENS.includes(screen) ? this._skeleton(screen) : this._renderScreen(screen, model, now, lang, locale, tz, scheme)}
              ${availableTypes(this._hass, this._config).length && screen !== 'settings'
                ? html`<button class="fab" part="fab" aria-label=${t(lang, 'add')} title=${t(lang, 'add')}
                    @click=${() => this._guarded(() => this.renderRoot.querySelector('family-hub-add-dialog')?.show())}>+</button>`
                : nothing}
            </div>
          </div>
        </div>
        <family-hub-timer-sheet .lang=${lang} .task=${this._timerTask()}
          @timer-action=${(e) => this._onTimerAction(e)}></family-hub-timer-sheet>
        <family-hub-submit-sheet .lang=${lang}
          @submit-chore=${(e) => this._onSubmitChore(e)}></family-hub-submit-sheet>
        <family-hub-add-dialog
          .hass=${this._hass} .config=${this._config} .lang=${lang}
          .date=${new Date(now.getTime() + (this._calView === 'day' ? this._offset : 0) * DAY_MS)}
          @created=${() => this._hub?.refresh()}
        ></family-hub-add-dialog>
        ${this._approvalsEntity() ? html`<family-hub-approvals-sheet
          .hass=${this._hass} .entity=${this._approvalsEntity()} .people=${full.people}
          .lang=${lang} .locale=${locale} .tz=${tz} .scheme=${scheme}
        ></family-hub-approvals-sheet>` : nothing}
        ${this._ambientOn ? html`<family-hub-ambient
          .hass=${this._hass} .items=${this._photos || []} .interval=${this._config.ambient.interval}
          .digest=${ambientDigest(full, now, tz)} .now=${now} .tz=${tz} .locale=${locale} .lang=${lang} .scheme=${scheme}
          .weather=${this._weather()} .dimmed=${isDimmed(this._config.ambient, now, tz)} .dim=${this._config.ambient.dim}
          .shuffle=${this._config.ambient.shuffle} .fit=${this._config.ambient.fit}
          @wake=${() => this._wake()}
        ></family-hub-ambient>` : nothing}
        <family-hub-pin-pad .lang=${lang}
          @pin-entered=${(e) => this._onPinEntered(e)} @pin-cancel=${() => this._onPinCancel()}></family-hub-pin-pad>
      </ha-card>
    `;
  }

  /**
   * Home Assistant unreachable, or a calendar failing: say how old the board
   * is rather than leave a stale day looking current.
   */
  _offline(model, lang, locale, tz) {
    const down = this._hass?.connected === false;
    if (!down && !model.staleSince) return nothing;
    const at = model.loadedAt;
    const text = at
      ? t(lang, down ? 'offline_from' : 'showing_from', { time: formatTime(at, locale, tz) })
      : t(lang, 'last_updated', { time: formatTime(model.staleSince || new Date(), locale, tz) });
    return html`<div class="stale ${down ? 'down' : ''}" role="status"><ha-icon icon=${down ? 'mdi:wifi-off' : 'mdi:cloud-alert'}></ha-icon>${text}</div>`;
  }

  /** Grey placeholder tiles in the shape of the screen while the first fetch runs. */
  _skeleton(screen) {
    const cols = screen === 'calendar' ? 3 : Math.max(1, Math.min(4, this._config.people.filter((p) => !p.hidden).length));
    return html`<div class="skel" aria-busy="true" style="--cols:${cols}">
      ${Array.from({ length: cols }, () => html`<div class="sc"><i class="h"></i><i></i><i></i><i class="s"></i></div>`)}
    </div>`;
  }

  /** The person whose Home Assistant login this is, when `user:` says so. */
  _me() {
    const u = this._hass?.user;
    if (!this._config.myView || !u) return null;
    const keys = [u.id, u.name].filter(Boolean).map((x) => String(x).toLowerCase());
    return this._config.people.find((p) => p.user && keys.includes(p.user.toLowerCase()))?.id || null;
  }

  /** `layout: strip`: one compact row per person, for a phone dashboard. */
  _strip(model, now, lang, locale, tz, scheme, me) {
    const d = todayDigest(model, now, tz);
    return html`<ha-card class="strip">
      ${this._config.familyName || this._config.header.clock ? html`<div class="sh">
        ${this._config.familyName ? html`<span class="name">${this._config.familyName}</span>` : nothing}
        ${this._config.header.clock ? html`<span class="time">${formatTime(now, locale, tz)}</span>` : nothing}
        ${this._weather()}
      </div>` : nothing}
      ${d.people.map(({ person: p, current, next }) => {
        const e = current || next[0];
        const { done, total } = progressOf(p);
        return html`<div class="row ${p.id === me ? 'me' : ''}" style=${personStyle(p.color, scheme)} data-person=${p.id}>
          <span class="av">${p.picture ? html`<img src=${p.picture} alt="" />` : p.initials}${this._presenceDot(p)}</span>
          <span class="nm">${p.name}</span>
          <span class="ev">${e ? html`${current ? html`<b>${t(lang, 'now')}</b> ` : nothing}${e.summary} <small>${formatTime(e.start, locale, tz)}</small>` : html`<small>${t(lang, 'free_today')}</small>`}</span>
          ${total ? html`<span class="ch ${done === total ? 'all' : ''}">✓ ${done}/${total}</span>` : nothing}
        </div>`;
      })}
    </ha-card>`;
  }

  /** `style:` from the config, as a stylesheet inside the card. */
  updated(changed) {
    super.updated?.(changed);
    const css = this._config?.style || '';
    let el = this.renderRoot.querySelector('style[data-fh-user]');
    if (!css) { el?.remove(); return; }
    if (!el) {
      el = document.createElement('style');
      el.dataset.fhUser = '';
      this.renderRoot.appendChild(el);
    }
    if (el.textContent !== css) el.textContent = css;
  }

  _countdowns(now) {
    return countdownItems(this._config.countdowns, {
      hass: this._hass, events: this._hub?.model?.countdownEvents || [], now, tz: this._tz,
    });
  }

  async _onMealAdd({ date, slot, title }) {
    const res = await createEvent(this._hass, mealFields(date, slot, title, this._config.mealsCalendar));
    if (res.ok) this._hub?.refresh();
    this._afterInteraction();
  }

  async _onMealRemove(event) {
    const res = await deleteEvent(this._hass, event);
    if (res.ok) this._hub?.refresh();
    this._afterInteraction();
  }

  /** Each ingredient once, in the order the week lists them. */
  async _onMealShop(items) {
    const seen = new Set();
    for (const item of items) {
      const k = item.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      try {
        await this._hass.callService('todo', 'add_item', { entity_id: this._config.shoppingList, item });
      } catch (err) {
        console.warn('family-hub-card: could not add to the shopping list', err);
        break;
      }
    }
    this._afterInteraction();
  }

  _presenceDot(p) {
    if (!p.person) return nothing;
    const w = whereIs(this._hass, p.person);
    return w.known ? html`<span class="pd ${w.home ? 'home' : ''}" title=${w.home ? '' : w.zone || ''}></span>` : nothing;
  }

  _chips() {
    const on = (this._config.header.chips || []).filter((c) => chipActive(c, this._hass));
    if (!on.length) return nothing;
    return html`<div class="chips" part="chips">${on.map((c) => html`<span class="chip" style=${c.color ? `--cc:${c.color}` : ''}>
      ${c.icon || this._hass.states[c.entity]?.attributes?.icon ? html`<ha-icon icon=${c.icon || this._hass.states[c.entity].attributes.icon}></ha-icon>` : nothing}${chipLabel(c, this._hass)}</span>`)}</div>`;
  }

  /** One dismissible banner; dismissing lasts on this device until the entity changes. */
  _banner(lang) {
    const b = this._config.header.banner;
    if (!b || !chipActive(b, this._hass)) return nothing;
    const key = bannerKey(b, this._hass);
    let dismissed = null;
    try { dismissed = window.localStorage.getItem('family-hub-banner'); } catch { /* private mode */ }
    if (dismissed === key) return nothing;
    return html`<div class="banner" part="banner" role="status" style=${b.color ? `--bc:${b.color}` : ''}>
      <ha-icon icon=${b.icon || 'mdi:alert-circle-outline'}></ha-icon><span>${bannerText(b, this._hass)}</span>
      <button @click=${() => { try { window.localStorage.setItem('family-hub-banner', key); } catch { /* private mode */ } this.requestUpdate(); }}>${t(lang, 'dismiss')}</button>
    </div>`;
  }

  _railButton(s, current, lang) {
    return html`<button class=${s === current ? 'on' : ''} data-screen=${s} @click=${() => this._setScreen(s)}>
      <ha-icon icon=${RAIL_ICONS[s]}></ha-icon>${t(lang, s)}
    </button>`;
  }

  _renderScreen(screen, model, now, lang, locale, tz, scheme) {
    switch (screen) {
      case 'today':
        return html`<family-hub-today-screen exportparts="person-card, side-box"
          .model=${model} .now=${now} .tz=${tz} .lang=${lang} .locale=${locale} .scheme=${scheme}
          .countdowns=${this._countdowns(now)} .leaveBy=${this._config.leaveBy} .hass=${this._hass}
          .turns=${this._turns(this._hub.model.people, now)}
          .me=${this._me()}
          .review=${this._config.weekReview && reviewTime(now, tz, localParts(now, tz).hour) ? weekReview(model.people, this._activity(), now, tz, this._config.weekStart) : null}
          @open-screen=${(e) => this._setScreen(e.detail.screen)}
        ></family-hub-today-screen>`;
      case 'tasks':
        return html`<family-hub-tasks-screen exportparts="column, tile"
          .model=${model} .now=${now} .tz=${tz} .lang=${lang} .scheme=${scheme}
          .isToday=${true} .hideCompleted=${Boolean(this._settings.hideCompleted)}
          .confirmWindow=${this._config.confirmWindow} .readOnly=${false} .week=${this._week()}
          .goals=${this._goals(model)} .money=${this._config.starValue ? (n) => this._money(n) : null}
          .waiting=${this._approvalsEntity() ? pendingCompletions(this._hass, this._approvalsEntity()).length : 0}
          @open-approvals=${() => this._openApprovals()}
          .bounties=${this._bountiesEntity() ? boardItems(this._hass, this._bountiesEntity(), this._hub.model.people) : []}
          .bountyError=${this._bountyError || ''} .turns=${this._turns(this._hub.model.people, now)}
          @bounty-claim=${(e) => this._onBountyClaim(e.detail)}
          @chore-tap=${(e) => this._onChoreTap(e)}
          @chore-needs=${(e) => this._onChoreNeeds(e)}
          @all-done=${() => { if (this._settings.sound) playDone(); }}
        ></family-hub-tasks-screen>`;
      case 'meals': {
        const mealsCal = this._config.mealsCalendar;
        const canAdd = Boolean((this._hass.states[mealsCal]?.attributes?.supported_features || 0) & 1);
        return html`<family-hub-meals-screen
          .meals=${model.meals} .days=${buildDays(now, tz, 7, this._startOffset)} .now=${now} .tz=${tz} .lang=${lang} .locale=${locale}
          .slots=${this._config.mealSlots} .favourites=${favourites(this._config.mealFavourites, model.meals)}
          .canAdd=${canAdd} .canRemove=${(ev) => canDelete(this._hass, ev)} .shopping=${Boolean(this._config.shoppingList)}
          @meal-add=${(e) => this._onMealAdd(e.detail)}
          @meal-remove=${(e) => this._onMealRemove(e.detail.event)}
          @meal-shop=${(e) => this._onMealShop(e.detail.items)}
        ></family-hub-meals-screen>`;
      }
      case 'lists':
        return html`<family-hub-lists-screen
          .hass=${this._hass} .lists=${this._config.lists} .notes=${this._config.notes} .jobs=${this._config.familyJobs}
          .vote=${this._config.vote} .guard=${() => this._requirePin()}
          .people=${this._config.people.filter((p) => !p.hidden && !p.shared)}
          .now=${now} .tz=${tz} .lang=${lang} .locale=${locale} .scheme=${scheme}
          @interaction=${() => this._afterInteraction()}
        ></family-hub-lists-screen>`;
      case 'house':
        return html`<family-hub-house-screen
          .hass=${this._hass} .buttons=${this._config.buttons}
          .people=${this._config.people.filter((p) => !p.hidden && !p.shared)} .lang=${lang} .scheme=${scheme}
          @interaction=${() => this._afterInteraction()}
        ></family-hub-house-screen>`;
      case 'rewards':
        return html`<family-hub-rewards-screen
          .hass=${this._hass} .model=${model} .rewardsEntity=${this._config.taskmateRewards}
          .lang=${lang} .scheme=${scheme} .locale=${locale} .now=${now} .tz=${tz}
          .activity=${this._activity()} .goals=${this._settings.goals || {}} .starValue=${this._config.starValue}
          .currency=${this._config.currency} .weekStart=${this._config.weekStart} .showReview=${this._config.weekReview}
          @set-goal=${(e) => this._setGoal(e.detail)}
        ></family-hub-rewards-screen>`;
      case 'settings':
        return html`<family-hub-settings-screen
          .settings=${this._settings} .config=${this._config} .lang=${lang}
          .hasPin=${Boolean(loadPinHash(this._storage, this._config))}
          @pin-action=${(e) => this._onPinAction(e.detail.action)}
          @settings-change=${(e) => this._onSettingsChange(e)}
        ></family-hub-settings-screen>`;
      default:
        return html`<family-hub-calendar-screen exportparts="event, all-day"
          .model=${model} .mode=${this._calView} .now=${now} .locale=${locale} .lang=${lang} .tz=${tz} .scheme=${scheme}
          .startOffset=${this._startOffset} .offsetDays=${this._calView === 'month' ? this._monthShift : this._offset}
          .monthShift=${this._monthShift} .weekStart=${this._config.weekStart}
          .inlineChores=${this._config.inlineChores}
          .forecast=${this._forecast} .hass=${this._hass} .badges=${this._config.dayBadges}
          .eventIcons=${this._config.eventIcons} .countdowns=${this._countdowns(now)} .leaveBy=${this._config.leaveBy}
          @edit-event=${(e) => this._guarded(() => this.renderRoot.querySelector('family-hub-add-dialog')?.edit(e.detail.event, e.detail.action))}
          @page=${(e) => this._page(e.detail.direction)}
          .confirmWindow=${this._config.confirmWindow} .readOnly=${!this._isToday}
          @chore-tap=${(e) => this._onChoreTap(e)}
          @chore-needs=${(e) => this._onChoreNeeds(e)}
          @open-day=${(e) => this._openDay(e.detail.offset)}
          @open-screen=${(e) => this._setScreen(e.detail.screen)}
        ></family-hub-calendar-screen>`;
    }
  }
}

customElements.define('family-hub-card', FamilyHubCard);

// Guarded so the module can be imported outside a browser (unit tests, build
// tooling) without assuming a window global at import time.
if (typeof window !== 'undefined') {
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'family-hub-card',
    name: 'Family Hub Card',
    description: 'A Skylight-style family calendar, chores and rewards board for a wall tablet.',
    preview: true,
    documentationURL: 'https://github.com/tempus2016/family-hub-card',
  });
}
