/**
 * `buttons:` — large buttons for scenes, scripts and switches. Only an entity
 * list: name, icon and action come from the entity unless overridden.
 */

const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;
const TOGGLES = new Set(['light', 'switch', 'fan', 'input_boolean', 'cover', 'lock', 'media_player', 'climate', 'humidifier', 'siren', 'automation', 'valve']);

export function normaliseButtons(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('family-hub-card: `buttons` must be a list of entities');
  return raw.map((b, i) => {
    const item = typeof b === 'string' ? { entity: b } : b || {};
    if (!ENTITY_RE.test(String(item.entity || ''))) {
      throw new Error(`family-hub-card: buttons item ${i + 1} needs a valid \`entity\` (got "${item.entity}")`);
    }
    return {
      entity: item.entity,
      name: item.name ? String(item.name) : null,
      icon: item.icon ? String(item.icon) : null,
      color: item.color ? String(item.color) : null,
    };
  });
}

/** `[domain, service, data]` for a tap. */
export function buttonAction(entity, state) {
  const domain = entity.split('.')[0];
  switch (domain) {
    case 'scene': return ['scene', 'turn_on', { entity_id: entity }];
    case 'script': return ['script', 'turn_on', { entity_id: entity }];
    case 'button': return ['button', 'press', { entity_id: entity }];
    case 'input_button': return ['input_button', 'press', { entity_id: entity }];
    case 'lock': return ['lock', state === 'locked' ? 'unlock' : 'lock', { entity_id: entity }];
    case 'cover': return ['cover', 'toggle', { entity_id: entity }];
    default: return ['homeassistant', 'toggle', { entity_id: entity }];
  }
}

/** Whether to draw the button lit: toggles that are on (or open, or unlocked). */
export function buttonOn(entity, state) {
  const domain = entity.split('.')[0];
  if (!TOGGLES.has(domain)) return false;
  if (domain === 'lock') return state === 'unlocked';
  if (domain === 'cover' || domain === 'valve') return state === 'open';
  return !['off', 'unavailable', 'unknown', 'idle', 'standby', 'closed'].includes(state);
}
