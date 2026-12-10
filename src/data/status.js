/**
 * `header.chips` and `header.banner`: small facts that show only while they
 * are true (the washing is done, the back door is unlocked) and one banner
 * for the thing nobody may miss.
 */

const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;
// States that mean "nothing to say" when a chip has no condition of its own.
const QUIET = new Set(['off', 'unavailable', 'unknown', '', '0', 'false', 'closed', 'locked', 'not_home', 'idle', 'standby', 'none', 'docked', 'disarmed']);

function normaliseOne(raw, where) {
  const item = typeof raw === 'string' ? { entity: raw } : raw || {};
  if (!ENTITY_RE.test(String(item.entity || ''))) {
    throw new Error(`family-hub-card: ${where} needs a valid \`entity\` (got "${item.entity}")`);
  }
  const list = (v) => (v == null ? null : (Array.isArray(v) ? v : [v]).map(String));
  for (const k of ['above', 'below']) {
    if (item[k] != null && !Number.isFinite(Number(item[k]))) {
      throw new Error(`family-hub-card: ${where} \`${k}\` must be a number (got "${item[k]}")`);
    }
  }
  return {
    entity: item.entity,
    state: list(item.state),
    notState: list(item.not_state),
    above: item.above == null ? null : Number(item.above),
    below: item.below == null ? null : Number(item.below),
    label: item.label != null ? String(item.label) : null,
    icon: item.icon ? String(item.icon) : null,
    color: item.color ? String(item.color) : null,
  };
}

export function normaliseChips(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('family-hub-card: `header.chips` must be a list');
  return raw.map((c, i) => normaliseOne(c, `header.chips item ${i + 1}`));
}

export function normaliseBanner(raw) {
  return raw == null ? null : normaliseOne(raw, '`header.banner`');
}

/** Whether a chip's condition holds right now. */
export function chipActive(chip, hass) {
  const st = hass?.states?.[chip.entity];
  if (!st || st.state === 'unavailable' || st.state === 'unknown') return false;
  const s = String(st.state);
  if (chip.state && !chip.state.includes(s)) return false;
  if (chip.notState && chip.notState.includes(s)) return false;
  const n = Number(s);
  if (chip.above != null && !(n > chip.above)) return false;
  if (chip.below != null && !(n < chip.below)) return false;
  if (!chip.state && !chip.notState && chip.above == null && chip.below == null) return !QUIET.has(s.toLowerCase());
  return true;
}

/** The chip's text: its label with `{state}` and `{name}` filled, else the entity's name. */
export function chipLabel(chip, hass) {
  const st = hass?.states?.[chip.entity];
  const name = st?.attributes?.friendly_name || chip.entity;
  const unit = st?.attributes?.unit_of_measurement || '';
  if (chip.label == null) return name;
  return chip.label.replaceAll('{state}', `${st?.state ?? ''}`).replaceAll('{unit}', unit).replaceAll('{name}', name);
}

/** The banner's text: its label, else the entity's state when it reads as a sentence. */
export function bannerText(banner, hass) {
  const st = hass?.states?.[banner.entity];
  if (banner.label != null) return chipLabel(banner, hass);
  const domain = banner.entity.split('.')[0];
  return ['input_text', 'sensor', 'text'].includes(domain) ? String(st?.state ?? '') : (st?.attributes?.friendly_name || banner.entity);
}

/** Identifies one showing of the banner, so dismissing it lasts until it changes. */
export function bannerKey(banner, hass) {
  const st = hass?.states?.[banner.entity];
  return `${banner.entity}|${st?.state}|${st?.last_changed || ''}`;
}
