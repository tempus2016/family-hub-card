import { describe, it, expect } from 'vitest';
import { t, pickLanguage } from '../src/i18n.js';

describe('t', () => {
  it('returns English by default', () => {
    expect(t('en', 'all_done')).toBe('All done');
  });

  it('returns the Portuguese string when the language is pt', () => {
    expect(t('pt', 'all_done')).toBe('Tudo feito');
  });

  it('returns the German string when the language is de', () => {
    expect(t('de', 'all_done')).toBe('Alles erledigt');
    expect(t('de', 'done_of', { done: 2, total: 5 })).toBe('2/5 erledigt');
  });

  it('falls back to English for a language it has no strings for', () => {
    expect(t('xx', 'all_done')).toBe('All done');
  });

  it('falls back to English for a key a language is missing', () => {
    expect(t('pt', '__only_in_en__')).toBe(t('en', '__only_in_en__'));
  });

  it('returns the key itself when nobody has it, so a gap is visible', () => {
    expect(t('en', 'no_such_key')).toBe('no_such_key');
  });

  it('substitutes placeholders', () => {
    expect(t('en', 'next', { chore: 'Make bed' })).toBe('Next: Make bed');
  });
});

describe('pickLanguage', () => {
  it('reads the language off hass, dropping any region', () => {
    expect(pickLanguage({ language: 'pt-BR' })).toBe('pt');
    expect(pickLanguage({ locale: { language: 'en-GB' } })).toBe('en');
    expect(pickLanguage({ language: 'de-AT' })).toBe('de');
  });

  it('defaults to English without hass', () => {
    expect(pickLanguage(undefined)).toBe('en');
  });
});

describe('every language', () => {
  it('has every English key with the same placeholders, and nothing extra', async () => {
    const { STRINGS } = await import('../src/i18n.js');
    const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    const en = STRINGS.en;
    expect(Object.keys(STRINGS).sort()).toEqual(['de', 'en', 'es', 'fr', 'it', 'nl', 'pt']);
    for (const [lang, table] of Object.entries(STRINGS)) {
      const missing = Object.keys(en).filter((k) => !(k in table));
      const extra = Object.keys(table).filter((k) => !(k in en));
      const wrong = Object.keys(en).filter((k) => k in table && ph(table[k]) !== ph(en[k]));
      expect({ lang, missing, extra, wrong }).toEqual({ lang, missing: [], extra: [], wrong: [] });
    }
  });

  it('picks the new languages from hass', () => {
    expect(['fr-FR', 'es', 'nl-BE', 'it-IT'].map((l) => pickLanguage({ language: l }))).toEqual(['fr', 'es', 'nl', 'it']);
    expect(t('fr', 'all_done')).toBe('Tout est fait');
  });
});
