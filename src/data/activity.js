/**
 * TaskMate's activity sensor carries `completion_heatmap`: per child, one
 * count of completions for each of the last weeks' days, oldest first, the
 * last entry being `end` (an ISO date in HA's timezone).
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Adds `days` to an ISO date, in UTC so no timezone or DST can shift it. */
export function addDaysIso(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * The last `n` days of completions for every child, ending on `todayIso`.
 * Days the heatmap does not cover (a sensor that has not refreshed since
 * midnight) count as zero, so a stale sensor never shows yesterday as today.
 * Returns `{ days: [iso…], byChild: { id: [count…] } }`, or null without data.
 */
export function recentDays(heatmap, todayIso, n = 7) {
  if (!heatmap || !ISO.test(String(heatmap.end || '')) || !ISO.test(String(todayIso || ''))) return null;
  const children = heatmap.children && typeof heatmap.children === 'object' ? heatmap.children : {};
  const days = [];
  for (let i = n - 1; i >= 0; i -= 1) days.push(addDaysIso(todayIso, -i));
  const byChild = {};
  for (const [id, counts] of Object.entries(children)) {
    if (!Array.isArray(counts)) continue;
    byChild[id] = days.map((iso) => {
      const [ey, em, ed] = heatmap.end.split('-').map(Number);
      const [y, m, d] = iso.split('-').map(Number);
      const back = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(y, m - 1, d)) / 86400000);
      const idx = counts.length - 1 - back;
      return idx >= 0 && idx < counts.length ? Number(counts[idx]) || 0 : 0;
    });
  }
  return { days, byChild };
}
