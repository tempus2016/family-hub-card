import { cardKey } from './settings.js';
import { sha256Hex } from './sha256.js';

/**
 * A parent PIN, per device. It deters a curious child; it is not security:
 * anyone with the dashboard can edit the card or clear the browser's storage.
 * Only a salted SHA-256 of the PIN is stored, in its own localStorage key so
 * "Use dashboard defaults" never clears it.
 */

const keyFor = (config) => `family-hub-pin:${cardKey(config)}`;

export const validPin = (pin) => /^\d{4,8}$/.test(String(pin || ''));

export async function hashPin(pin, config) {
  return sha256Hex(`${cardKey(config)}:${pin}`);
}

export function loadPinHash(storage, config) {
  try { return storage?.getItem(keyFor(config)) || null; } catch { return null; }
}

export function savePinHash(storage, config, hash) {
  try {
    if (hash) storage?.setItem(keyFor(config), hash);
    else storage?.removeItem(keyFor(config));
  } catch {
    // Private mode: the PIN simply does not persist.
  }
}

export async function checkPin(pin, hash, config) {
  return Boolean(hash) && (await hashPin(pin, config)) === hash;
}
