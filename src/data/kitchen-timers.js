/**
 * Kitchen timers on `timer.*` helpers, so a countdown keeps going while the
 * tablet sleeps and can trigger automations when it finishes.
 */

const ENTITY_RE = /^timer\.[a-z0-9_]+$/;
const DEFAULT_PRESETS = [5, 10, 15, 30].map((m) => ({ name: null, minutes: m }));

/** `timers:` — a list of timer entities, or `{ entities, presets }`. */
export function normaliseTimers(raw) {
  if (raw == null) return null;
  const cfg = Array.isArray(raw) || typeof raw === 'string' ? { entities: raw } : raw;
  const entities = (Array.isArray(cfg.entities) ? cfg.entities : [cfg.entities]).filter((e) => e != null).map(String);
  if (!entities.length) throw new Error('family-hub-card: `timers` needs at least one timer.* entity');
  for (const e of entities) {
    if (!ENTITY_RE.test(e)) throw new Error(`family-hub-card: \`timers\` entity "${e}" must be a timer.* helper`);
  }
  const presets = cfg.presets == null ? DEFAULT_PRESETS : (Array.isArray(cfg.presets) ? cfg.presets : []).map((p, i) => {
    const minutes = Number(typeof p === 'object' ? p?.minutes : p);
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 1440) {
      throw new Error(`family-hub-card: timers preset ${i + 1} needs \`minutes\` from 1 to 1440`);
    }
    return { name: typeof p === 'object' && p?.name ? String(p.name) : null, minutes };
  });
  return { entities, presets };
}

function hms(text) {
  const parts = String(text || '').split(':').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

/** Whole seconds left on a timer, or null when it is idle. */
export function secondsLeft(st, now) {
  if (!st || st.state === 'idle') return null;
  if (st.state === 'active' && st.attributes?.finishes_at) {
    return Math.max(0, Math.round((new Date(st.attributes.finishes_at).getTime() - now.getTime()) / 1000));
  }
  return hms(st.attributes?.remaining);
}

export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

export function duration(minutes) {
  const total = Math.round(minutes * 60);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

/** The first idle timer, to start the next countdown on. */
export function freeTimer(entities, hass) {
  return entities.find((e) => (hass?.states?.[e]?.state || 'idle') === 'idle') || null;
}

/** Timers that are running or paused. */
export function runningTimers(entities, hass) {
  return entities.filter((e) => ['active', 'paused'].includes(hass?.states?.[e]?.state));
}
