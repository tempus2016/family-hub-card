import { localParts } from './time.js';

/** `YYYY-MM-DD` of a date in HA's timezone. */
export function localIso(date, tz) {
  const { year, month, day } = localParts(date, tz);
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * The daily forecast keyed by local date: `{ condition, high, low }`. The
 * first entry for a day wins, so an hourly list passed by mistake still
 * gives one value per day.
 */
export function forecastByDay(forecast, tz) {
  const out = new Map();
  for (const f of forecast || []) {
    const when = new Date(f?.datetime);
    if (Number.isNaN(when.getTime())) continue;
    const key = localIso(when, tz);
    if (out.has(key)) continue;
    const num = (v) => (v == null || Number.isNaN(Number(v)) ? null : Math.round(Number(v)));
    out.set(key, { condition: f.condition || null, high: num(f.temperature), low: num(f.templow) });
  }
  return out;
}

/**
 * Subscribes to a weather entity's daily forecast the way HA's own weather
 * card does (`weather/subscribe_forecast`). Returns a function that ends the
 * subscription. Weather entities that cannot forecast daily simply never
 * call back.
 */
export function subscribeForecast(hass, entityId, onForecast) {
  const conn = hass?.connection;
  if (!conn?.subscribeMessage || !entityId) return () => {};
  let unsub = null;
  let cancelled = false;
  conn.subscribeMessage((msg) => onForecast(msg?.forecast || []), {
    type: 'weather/subscribe_forecast', forecast_type: 'daily', entity_id: entityId,
  }).then((fn) => { if (cancelled) fn(); else unsub = fn; }).catch(() => {});
  return () => { cancelled = true; if (unsub) unsub(); };
}
