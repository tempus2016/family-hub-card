import { THEME_IDS, FONTS, CORNERS, TEXT_SIZES, TINT_SCALE } from '../styles/theme.js';
import { normaliseBadges } from './badges.js';
import { normaliseCountdowns } from './countdowns.js';
import { normaliseLeaveBy } from './leave-by.js';
import { normaliseMealSlots, normaliseFavourites } from './meals.js';
import { normaliseLists, normaliseNotes, normaliseJobs } from './lists.js';
import { normaliseVote } from './vote.js';
import { normaliseChips, normaliseBanner } from './status.js';
import { normaliseButtons } from './buttons.js';
import { normaliseTimers } from './kitchen-timers.js';
import { normaliseRotations } from './rotations.js';
import { normaliseAmbient, normaliseWallpaper } from './ambient.js';

export const PALETTE = [
  '#4A9EFF', '#FF4A87', '#FFB84A', '#4ADE80',
  '#A78BFA', '#22D3EE', '#F97316', '#E879F9',
];

/**
 * Colour sets for people without a `color`. `colourblind` is the Okabe-Ito
 * set, which stays distinguishable for the common forms of colour blindness.
 */
export const PALETTES = {
  default: PALETTE,
  earth: ['#a8627a', '#5d8a7d', '#c9803a', '#5c7ea8', '#8a7a4e', '#9a6aa8', '#4f8f6a', '#b5654a'],
  bright: ['#b14bff', '#00c2c7', '#ff8a00', '#2f8dff', '#ff4f9a', '#1fb87a', '#ffb400', '#7a5cff'],
  pastel: ['#c49be0', '#7fcfd2', '#f5b383', '#8cbcf2', '#f09bb4', '#93d6a8', '#f2d27e', '#b4a7f0'],
  colourblind: ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#d55e00', '#56b4e9', '#f0e442', '#000000'],
};

/** Neutral by design: the shared row belongs to nobody in particular. */
export const SHARED_COLOR = '#9AA3B8';
export const SHARED_ID = 'family';

const VIEWS = ['agenda', 'columns', 'week'];
export const CALENDAR_VIEWS = ['schedule', 'three', 'week', 'month', 'day', 'agenda'];
// What the old single `view` meant, now that the calendar has its own picker.
const LEGACY_VIEW = { agenda: 'day', week: 'week', columns: 'schedule' };
const HOMES = ['today', 'calendar', 'tasks', 'meals', 'lists', 'house', 'rewards'];
const LAYOUTS = ['full', 'strip'];
const NEEDS = {
  meals: '`meals_calendar`',
  lists: '`lists`, `notes`, `family_jobs` or `vote`',
  house: '`buttons`',
  rewards: '`taskmate_rewards`',
};

/** `variables:` — theme tokens by name, with or without the leading `--fh-`. */
function normaliseVariables(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('family-hub-card: `variables` must be a mapping such as { fab: "#d33" }');
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const name = k.startsWith('--') ? k : `--fh-${k.replace(/^fh-/, '')}`;
    if (!/^--fh-[a-z0-9-]+$/.test(name)) throw new Error(`family-hub-card: \`variables\` key "${k}" is not a --fh-* name`);
    if (v == null || typeof v === 'object') throw new Error(`family-hub-card: \`variables\` "${k}" needs a CSS value`);
    out[name] = String(v);
  }
  return out;
}

function checkStyle(raw) {
  if (typeof raw !== 'string') throw new Error('family-hub-card: `style` must be CSS text');
  return raw;
}

/** `screens:` picks and orders the rail. Settings always comes last. */
function chooseScreens(raw, available) {
  if (raw == null) return [...available];
  if (!Array.isArray(raw) || !raw.length) throw new Error('family-hub-card: `screens` must be a list such as [tasks, calendar, meals]');
  const out = [];
  for (const item of raw) {
    const s = String(item).toLowerCase();
    if (s === 'settings') continue;
    if (!HOMES.includes(s)) throw new Error(`family-hub-card: unknown screen "${item}" in \`screens\` — expected some of ${HOMES.join(', ')}`);
    if (!available.includes(s)) throw new Error(`family-hub-card: \`screens\` lists "${s}", which needs ${NEEDS[s]}`);
    if (out.includes(s)) throw new Error(`family-hub-card: \`screens\` lists "${s}" twice`);
    out.push(s);
  }
  if (!out.length) throw new Error('family-hub-card: `screens` needs at least one screen besides settings');
  return out;
}
const THEMES = ['auto', 'ha', ...THEME_IDS];
const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;
const WEEK_STARTS = ['monday', 'sunday', 'today'];

// A person's colour is interpolated into a `style="--pc:…"` attribute. That
// attribute is a whole declaration list, so an unchecked value can close the
// custom property and append rules of its own — `red;position:fixed;inset:0`
// covers the dashboard. Accept only the forms a colour can legitimately take:
// hex (what the visual editor's colour input emits), a CSS named colour, an
// rgb()/hsl() function, or a var() reference to a theme variable.
const COLOUR_RE = /^(#[0-9a-f]{3,8}|[a-z]+|(rgba?|hsla?)\([0-9a-z%.,\s/]*\)|var\(\s*--[a-z0-9-]+\s*\))$/i;

// Entity ids reach the REST path in `calendars/<id>`. They are encoded at the
// call site; rejecting the malformed ones here turns a silently empty calendar
// into a message that names the typo.
const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;

function slug(name) {
  return String(name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function checkColour(colour, owner) {
  if (colour != null && !COLOUR_RE.test(String(colour).trim())) {
    throw new Error(`family-hub-card: "${colour}" is not a valid \`color\` for "${owner}"`);
  }
  return colour ? String(colour).trim() : null;
}

function checkCalendars(raw, owner) {
  const calendars = raw == null ? [] : [].concat(raw);
  for (const entity of calendars) {
    if (!ENTITY_RE.test(String(entity))) {
      throw new Error(`family-hub-card: "${entity}" is not a valid entity id for "${owner}"`);
    }
  }
  return calendars;
}

function starValue(v) {
  if (v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`family-hub-card: \`star_value\` must be a positive number such as 0.01 (got "${v}")`);
  return n;
}

function currencyCode(v) {
  const c = String(v).toUpperCase();
  if (!/^[A-Z]{3}$/.test(c)) throw new Error(`family-hub-card: \`currency\` must be a three-letter code such as GBP (got "${v}")`);
  return c;
}

export function normaliseConfig(raw) {
  const cfg = raw || {};

  if (!Array.isArray(cfg.people) || cfg.people.length === 0) {
    throw new Error('family-hub-card: `people` is required and must list at least one person');
  }

  const view = cfg.view || 'agenda';
  if (!VIEWS.includes(view)) {
    throw new Error(`family-hub-card: unknown \`view\` "${view}" — expected one of ${VIEWS.join(', ')}`);
  }

  const theme = cfg.theme || 'auto';
  if (!THEMES.includes(theme)) {
    throw new Error(`family-hub-card: unknown \`theme\` "${theme}" — expected one of ${THEMES.join(', ')}`);
  }

  const nightTheme = cfg.night_theme || null;
  if (nightTheme && !THEMES.includes(nightTheme)) {
    throw new Error(`family-hub-card: unknown \`night_theme\` "${nightTheme}" — expected one of ${THEMES.join(', ')}`);
  }
  for (const key of ['night_start', 'night_end']) {
    if (cfg[key] != null && !TIME_RE.test(String(cfg[key]))) {
      throw new Error(`family-hub-card: \`${key}\` "${cfg[key]}" must be a time like 21:00`);
    }
  }
  if ((cfg.night_start == null) !== (cfg.night_end == null)) {
    throw new Error('family-hub-card: set both `night_start` and `night_end`, or neither to follow sunset and sunrise');
  }
  const pick = (key, allowed, fallback) => {
    const v = cfg[key] ?? fallback;
    if (!allowed.includes(v)) {
      throw new Error(`family-hub-card: unknown \`${key}\` "${v}" — expected one of ${allowed.join(', ')}`);
    }
    return v;
  };
  const font = pick('font', Object.keys(FONTS), 'classic');
  const corners = pick('corners', Object.keys(CORNERS), 'round');
  const textSize = pick('text_size', Object.keys(TEXT_SIZES), 'normal');
  const tintStrength = pick('tint', Object.keys(TINT_SCALE), 'normal');
  const paletteName = cfg.palette === 'colorblind' ? 'colourblind' : pick('palette', Object.keys(PALETTES), 'default');
  const colours = PALETTES[paletteName];

  const calendarView = cfg.calendar_view || (cfg.view ? LEGACY_VIEW[view] : null) || 'schedule';
  if (!CALENDAR_VIEWS.includes(calendarView)) {
    throw new Error(`family-hub-card: unknown \`calendar_view\` "${calendarView}" — expected one of ${CALENDAR_VIEWS.join(', ')}`);
  }

  const home = cfg.home || 'calendar';
  if (!HOMES.includes(home)) {
    throw new Error(`family-hub-card: unknown \`home\` "${home}" — expected one of ${HOMES.join(', ')}`);
  }

  const weekStart = cfg.week_start || 'monday';
  if (!WEEK_STARTS.includes(weekStart)) {
    throw new Error(`family-hub-card: unknown \`week_start\` "${weekStart}" — expected one of ${WEEK_STARTS.join(', ')}`);
  }

  const seen = new Set();
  const people = cfg.people.map((p, i) => {
    if (!p || !p.name) {
      throw new Error('family-hub-card: every person needs a `name`');
    }
    const calendars = checkCalendars(p.calendars, p.name);
    if (calendars.length === 0 && !p.todo) {
      throw new Error(`family-hub-card: "${p.name}" needs \`calendars\` or \`todo\``);
    }
    if (p.person != null && !/^person\.[a-z0-9_]+$/.test(String(p.person))) {
      throw new Error(`family-hub-card: "${p.person}" is not a person entity for "${p.name}"`);
    }
    const id = slug(p.name);
    if (seen.has(id) || id === SHARED_ID) {
      throw new Error(`family-hub-card: duplicate person name "${p.name}"`);
    }
    seen.add(id);
    return {
      id,
      name: p.name,
      color: checkColour(p.color, p.name) || colours[i % colours.length],
      initials: p.initials || String(p.name).trim()[0].toUpperCase(),
      calendars,
      todo: p.todo || null,
      points: p.points || null,
      picture: p.picture || null,
      person: p.person || null,
      // The Home Assistant user (name or id) who is this person, for "my view".
      user: p.user != null ? String(p.user) : null,
      shared: false,
    };
  });

  // Shared calendars — the family one everybody is on — become one extra row
  // rather than a copy under every person. Listing the same calendar under
  // several people still works: the sources fetch it once and the agenda shows
  // the event once, naming everyone.
  const shared = checkCalendars(cfg.shared_calendars, 'shared_calendars');
  if (shared.length) {
    const name = cfg.shared_name || 'Family';
    people.push({
      id: SHARED_ID,
      name,
      color: checkColour(cfg.shared_color, name) || SHARED_COLOR,
      initials: String(name).trim()[0].toUpperCase(),
      calendars: shared,
      todo: null,
      points: null,
      picture: null,
      person: null,
      shared: true,
    });
  }

  if (cfg.meals_calendar) {
    checkCalendars(cfg.meals_calendar, 'meals_calendar');
    people.push({
      id: 'meals', name: 'Meals', color: '#f28c3a', initials: 'M', calendars: [cfg.meals_calendar],
      todo: null, points: null, picture: null, person: null, shared: true, hidden: true,
    });
  }

  // Badge calendars ride along as hidden people, like meals, so they share
  // the fetch, the window and the failure handling.
  const dayBadges = normaliseBadges(cfg.day_badges);
  for (const b of dayBadges.filter((x) => x.calendar)) {
    people.push({
      id: b.id, name: b.name || b.entity, color: b.color || SHARED_COLOR, initials: 'B', calendars: [b.entity],
      todo: null, points: null, picture: null, person: null, shared: true, hidden: true, badge: b.id,
    });
  }
  const countdowns = normaliseCountdowns(cfg.countdowns);
  if (cfg.event_icons != null && typeof cfg.event_icons !== 'boolean' && (typeof cfg.event_icons !== 'object' || Array.isArray(cfg.event_icons))) {
    throw new Error('family-hub-card: `event_icons` must be true, false, or a map of word: icon');
  }

  // Events from these calendars are chores, which live on the Tasks screen;
  // the calendar shows them as one "n chores" pill per person per day rather
  // than a card each. TaskMate's per-child calendars are recognised by name.
  const extraChoreCals = checkCalendars(cfg.chore_calendars, 'chore_calendars');
  const choreCalendars = [...new Set([
    ...people.flatMap((p) => p.calendars).filter((id) => id.startsWith('calendar.taskmate_')),
    ...extraChoreCals,
  ])];

  // The rail only ever shows screens that can work: Rewards needs the sensor.
  const screens = ['today', 'calendar', 'tasks'];
  if (cfg.meals_calendar) screens.push('meals');
  const lists = normaliseLists(cfg.lists);
  const notes = normaliseNotes(cfg.notes);
  const familyJobs = normaliseJobs(cfg.family_jobs);
  const vote = normaliseVote(cfg.vote);
  if (lists.length || notes || familyJobs || vote) screens.push('lists');
  const buttons = normaliseButtons(cfg.buttons);
  if (buttons.length) screens.push('house');
  const mealSlots = normaliseMealSlots(cfg.meal_slots);
  const mealFavourites = normaliseFavourites(cfg.meal_favourites);
  if (cfg.shopping_list != null && !/^todo\.[a-z0-9_]+$/.test(String(cfg.shopping_list))) {
    throw new Error(`family-hub-card: \`shopping_list\` must be a todo.* entity (got "${cfg.shopping_list}")`);
  }
  if (cfg.taskmate_approvals != null && !/^sensor\.[a-z0-9_]+$/.test(String(cfg.taskmate_approvals))) {
    throw new Error(`family-hub-card: \`taskmate_approvals\` must be a sensor.* entity (got "${cfg.taskmate_approvals}")`);
  }
  if (cfg.taskmate_bounties != null && !/^sensor\.[a-z0-9_]+$/.test(String(cfg.taskmate_bounties))) {
    throw new Error(`family-hub-card: \`taskmate_bounties\` must be a sensor.* entity (got "${cfg.taskmate_bounties}")`);
  }
  if (cfg.taskmate_rewards) screens.push('rewards');
  const railScreens = chooseScreens(cfg.screens, screens);
  railScreens.push('settings');
  if (cfg.layout != null && !LAYOUTS.includes(cfg.layout)) {
    throw new Error(`family-hub-card: unknown \`layout\` "${cfg.layout}" — expected one of ${LAYOUTS.join(', ')}`);
  }

  return {
    view,
    calendarView,
    home: railScreens.includes(home) ? home : railScreens.includes('calendar') ? 'calendar' : railScreens[0],
    screens: railScreens,
    layout: cfg.layout || 'full',
    variables: normaliseVariables(cfg.variables),
    style: cfg.style == null ? null : checkStyle(cfg.style),
    myView: cfg.my_view !== false,
    familyName: cfg.family_name ? String(cfg.family_name) : null,
    choreCalendars,
    hideCompleted: Boolean(cfg.hide_completed),
    taskmateRewards: cfg.taskmate_rewards || null,
    // Chores waiting for a parent. With only the chores sensor set the card
    // looks for TaskMate's default entity.
    taskmateApprovals: cfg.taskmate_approvals || null,
    mealsCalendar: cfg.meals_calendar || null,
    mealSlots,
    mealFavourites,
    shoppingList: cfg.shopping_list || null,
    lists,
    notes,
    familyJobs,
    vote,
    buttons,
    timers: normaliseTimers(cfg.timers),
    rotations: normaliseRotations(cfg.rotations, people.map((p) => p.name)),
    taskmateBounties: cfg.taskmate_bounties || null,
    ambient: normaliseAmbient(cfg.ambient),
    wallpaper: normaliseWallpaper(cfg.wallpaper),
    starValue: starValue(cfg.star_value),
    currency: cfg.currency ? currencyCode(cfg.currency) : null,
    weekReview: cfg.week_review !== false,
    theme,
    nightTheme,
    nightStart: cfg.night_start ?? null,
    nightEnd: cfg.night_end ?? null,
    font,
    corners,
    textSize,
    tint: tintStrength,
    palette: paletteName,
    weekStart,
    refreshInterval: Math.max(60, Number(cfg.refresh_interval ?? 300)),
    returnToToday: cfg.return_to_today === 0 ? 0 : Math.max(10, Number(cfg.return_to_today ?? 120)),
    choreFilter: cfg.chore_filter === 'all' ? 'all' : 'today',
    // Chores with a matching calendar event carry their tick on the event.
    // `tabs` from earlier versions is accepted and ignored: Tasks is a screen.
    inlineChores: cfg.inline_chores !== false,
    confirmWindow: cfg.confirm_window === 0 ? 0 : Number(cfg.confirm_window ?? 3),
    // Stock to-do lists keep completed items until cleared; this is how many
    // of them a person's card shows struck through. TaskMate never returns
    // completed items, so it is unaffected.
    maxCompleted: cfg.max_completed === 0 ? 0 : Math.max(0, Number(cfg.max_completed ?? 3)),
    taskmateChores: cfg.taskmate_chores || null,
    dayBadges,
    countdowns,
    countdownCalendars: countdowns.filter((c) => c.calendar).map((c) => c.entity),
    eventIcons: cfg.event_icons === false ? false : (cfg.event_icons && typeof cfg.event_icons === 'object' ? cfg.event_icons : true),
    // TaskMate's activity sensor, for the week dots. When only the chores
    // sensor is set the card looks for TaskMate's default activity entity.
    taskmateActivity: cfg.taskmate_activity || null,
    leaveBy: normaliseLeaveBy(cfg.leave_by),
    sound: cfg.sound === true,
    header: {
      clock: cfg.header?.clock !== false,
      weather: cfg.header?.weather || null,
      subtitle: cfg.header?.subtitle || null,
      chips: normaliseChips(cfg.header?.chips),
      banner: normaliseBanner(cfg.header?.banner),
    },
    people,
  };
}
