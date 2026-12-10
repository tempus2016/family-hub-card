import { localIso } from './forecast.js';
import { addDaysIso } from './activity.js';

/**
 * Week in review, savings goals and pocket money, all from what TaskMate
 * already publishes on its activity and points sensors.
 */

const dayIndex = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/** ISO days of the current week up to today, from the configured first day. */
export function weekDays(now, tz, weekStart = 'monday') {
  const today = localIso(now, tz);
  if (weekStart === 'today') return Array.from({ length: 7 }, (_, i) => addDaysIso(today, i - 6));
  const first = weekStart === 'sunday' ? 0 : 1;
  const back = (dayIndex(today) - first + 7) % 7;
  return Array.from({ length: back + 1 }, (_, i) => addDaysIso(today, i - back));
}

function completionsIn(activity, childId, days, tz) {
  const set = new Set(days);
  return (activity?.recent_completions || []).filter((c) => c.child_id === childId && c.completed_at
    && set.has(localIso(new Date(c.completed_at), tz)));
}

/** Completions per day for a child from the heatmap (whole history TaskMate keeps). */
function heatCount(activity, childId, days) {
  const heat = activity?.completion_heatmap;
  const counts = heat?.children?.[childId];
  if (!Array.isArray(counts) || !heat.end) return null;
  let total = 0;
  for (const iso of days) {
    const [ey, em, ed] = heat.end.split('-').map(Number);
    const [y, m, d] = iso.split('-').map(Number);
    const back = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(y, m - 1, d)) / 86400000);
    const idx = counts.length - 1 - back;
    if (idx >= 0 && idx < counts.length) total += Number(counts[idx]) || 0;
  }
  return total;
}

/**
 * One row per child for this week: chores done, stars earned (approved
 * completions only), current streak.
 */
export function weekReview(people, activity, now, tz, weekStart) {
  const days = weekDays(now, tz, weekStart);
  return (people || []).filter((p) => p.taskmateChildId && !p.shared).map((p) => {
    const list = completionsIn(activity, p.taskmateChildId, days, tz);
    const heat = heatCount(activity, p.taskmateChildId, days);
    return {
      person: p,
      done: heat ?? list.length,
      stars: list.filter((c) => c.approved !== false).reduce((s, c) => s + (Number(c.points) || 0), 0),
      streak: Number(p.points?.streak) || 0,
    };
  });
}

/** Stars a child earned per day over the last seven days. */
export function pace(activity, childId, now, tz) {
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(localIso(now, tz), i - 6));
  const stars = completionsIn(activity, childId, days, tz).filter((c) => c.approved !== false)
    .reduce((s, c) => s + (Number(c.points) || 0), 0);
  return stars / 7;
}

/** How far a balance is from a goal, and roughly how many days at `perDay`. */
export function goalProgress(cost, balance, perDay) {
  const toGo = Math.max(0, cost - balance);
  return {
    pct: cost ? Math.min(100, Math.round((balance / cost) * 100)) : 100,
    toGo,
    days: toGo === 0 ? 0 : perDay > 0 ? Math.ceil(toGo / perDay) : null,
  };
}

/** Stars as money, or null when no rate is set. */
export function money(stars, starValue, currency, locale) {
  if (!starValue || !Number.isFinite(Number(stars))) return null;
  try {
    return new Intl.NumberFormat(locale || 'en', { style: 'currency', currency: currency || 'GBP' }).format(Number(stars) * starValue);
  } catch {
    return (Number(stars) * starValue).toFixed(2);
  }
}

/** Whether the review should be offered on the Today screen: Sunday from 17:00. */
export function reviewTime(now, tz, hour) {
  const iso = localIso(now, tz);
  return dayIndex(iso) === 0 && hour >= 17;
}
