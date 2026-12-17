import { isNight } from '../styles/theme.js';
import { localParts } from './time.js';
import { todayDigest } from './today.js';

/**
 * Ambient mode: after a quiet spell the board becomes a photo frame with the
 * clock, the next event, dinner and what is left to do. A dim window keeps a
 * hallway tablet from lighting the house all night.
 */

const CLOCK = /^([01]?\d|2[0-3]):[0-5]\d$/;
const FITS = ['cover', 'contain', 'filled'];

export function normaliseAmbient(value) {
  if (value == null || value === false) return null;
  const v = value === true ? {} : value;
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error('family-hub-card: `ambient` must be true or a mapping (after, photos, interval, dim_start, dim_end, dim, shuffle, fit)');
  const after = Number(v.after ?? 300);
  if (!Number.isFinite(after) || after < 30) throw new Error('family-hub-card: `ambient.after` must be a number of seconds, 30 or more');
  const interval = Number(v.interval ?? 30);
  if (!Number.isFinite(interval) || interval < 5) throw new Error('family-hub-card: `ambient.interval` must be a number of seconds, 5 or more');
  for (const k of ['dim_start', 'dim_end']) {
    if (v[k] != null && !CLOCK.test(String(v[k]))) throw new Error(`family-hub-card: \`ambient.${k}\` must be a time like 22:00`);
  }
  if ((v.dim_start == null) !== (v.dim_end == null)) throw new Error('family-hub-card: `ambient` needs both `dim_start` and `dim_end`, or neither');
  const dim = Number(v.dim ?? 0.25);
  if (!Number.isFinite(dim) || dim < 0 || dim > 1) throw new Error('family-hub-card: `ambient.dim` must be a brightness from 0 to 1');
  const shuffle = v.shuffle ?? false;
  if (typeof shuffle !== 'boolean') throw new Error('family-hub-card: `ambient.shuffle` must be true or false');
  const fit = v.fit ?? 'cover';
  if (!FITS.includes(fit)) throw new Error(`family-hub-card: \`ambient.fit\` must be one of ${FITS.join(', ')}`);
  const photos = v.photos == null ? [] : Array.isArray(v.photos) ? v.photos.map(String) : [String(v.photos)];
  return { after, interval, photos, dimStart: v.dim_start ?? null, dimEnd: v.dim_end ?? null, dim, shuffle, fit };
}

/** A shuffled copy (Fisher-Yates); the input is left alone. */
export function shuffled(items, random = Math.random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** `wallpaper`: a picture URL, a CSS gradient, an image or camera entity, or a media-source item. */
export function normaliseWallpaper(value) {
  if (value == null || value === false || value === '') return null;
  if (typeof value !== 'string') throw new Error('family-hub-card: `wallpaper` must be a picture URL, a gradient, an image.*/camera.* entity or a media-source:// item');
  return value.trim();
}

export function sourceKind(source) {
  if (/gradient\(/.test(source)) return 'gradient';
  if (/^(image|camera)\.[a-z0-9_]+$/.test(source)) return 'entity';
  if (source.startsWith('media-source://')) return 'media';
  return 'url';
}

export function isDimmed(ambient, now, tz) {
  if (!ambient?.dimStart) return false;
  const { hour, minute } = localParts(now, tz);
  return isNight({ start: ambient.dimStart, end: ambient.dimEnd, nowMinutes: hour * 60 + minute });
}

/** What the photo frame shows besides the photo. */
export function ambientDigest(model, now, tz) {
  const d = todayDigest(model, now, tz, { horizonDays: 2, upcomingMax: 1 });
  const today = d.people.flatMap((r) => r.next.map((e) => ({ ...e, person: r.person })));
  today.sort((a, b) => a.start - b.start);
  const next = today[0] || d.upcoming[0] || null;
  const now_ = d.people.find((r) => r.current);
  return {
    current: now_ ? { ...now_.current, person: now_.person } : null,
    next,
    meals: d.meals,
    left: d.people.filter((r) => r.total > 0).map((r) => ({ person: r.person, left: r.left })),
  };
}
