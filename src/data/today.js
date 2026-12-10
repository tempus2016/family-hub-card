import { localDayWindow } from './time.js';
import { overlapsDay } from './calendar-grid.js';

/**
 * What the Today screen shows: for each person, what they are doing now and
 * what comes next today, and how many chores are left; plus today's meals
 * and the next few things on the horizon. Pure, so it is tested without a
 * DOM; `now` and `tz` come from the card.
 */
export function todayDigest(model, now, tz, { horizonDays = 7, upcomingMax = 3 } = {}) {
  const { start: dayStart, end: dayEnd } = localDayWindow(now, tz, 1, 0);
  const { end: horizonEnd } = localDayWindow(now, tz, horizonDays, 0);
  const people = [];
  const upcoming = [];
  const seen = new Set();

  for (const p of model?.people || []) {
    if (p.hidden) continue;
    const events = (p.events || []).filter((e) => !e.isChore);
    const today = events
      .filter((e) => overlapsDay(e, dayStart, dayEnd) && !e.allDay)
      .sort((a, b) => a.start - b.start);
    const current = today.find((e) => e.start <= now && (e.end || e.start) > now) || null;
    const next = today.filter((e) => e.start > now).slice(0, 2);
    const allDay = events.filter((e) => e.allDay && overlapsDay(e, dayStart, dayEnd));
    if (!p.shared) {
      const tasks = p.tasks || [];
      people.push({
        person: p,
        current,
        next,
        allDay,
        left: tasks.filter((x) => !x.done).length,
        total: tasks.length,
      });
    }
    for (const e of events) {
      if (e.start < dayEnd || e.start >= horizonEnd) continue;
      // One shared calendar listed under several people is still one event.
      const key = `${e.summary}|${e.start.getTime()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      upcoming.push({ ...e, person: p });
    }
  }

  upcoming.sort((a, b) => a.start - b.start);
  const meals = (model?.meals || []).filter((m) => overlapsDay(m, dayStart, dayEnd));
  return { people, meals, upcoming: upcoming.slice(0, upcomingMax) };
}

/** Whole minutes from `now` until `date`, never negative. */
export function minutesUntil(date, now) {
  return Math.max(0, Math.round((date - now) / 60000));
}
