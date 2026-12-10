import { LitElement, html, css } from 'lit';
import { CALENDAR_VIEWS } from '../data/config.js';
import { shared, THEME_IDS, palette, tint } from '../styles/theme.js';
import { OVERRIDABLE } from '../data/settings.js';
import { t } from '../i18n.js';

/**
 * Per-device settings. Each change is announced as `settings-change` with a
 * `{ key, value }` detail; the card stores it and re-renders. `null` clears
 * an override so the dashboard YAML applies again.
 */
export class FamilyHubSettingsScreen extends LitElement {
  static properties = {
    settings: { attribute: false },
    config: { attribute: false },
    lang: { attribute: false },
    hasPin: { attribute: false },
  };

  static styles = [
    shared,
    css`
      .wrap { max-width: 560px; display: grid; gap: 16px; }
      .set { background: var(--fh-surface); border-radius: var(--fh-radius); padding: 16px 18px; }
      .set h3 { font-family: var(--fh-serif); font-weight: 500; margin: 0 0 10px; font-size: 19px; }
      .seg { display: inline-flex; background: var(--fh-line); border-radius: var(--fh-round, 999px); padding: 3px; flex-wrap: wrap; }
      .seg button { min-height: 40px; padding: 0 16px; border-radius: var(--fh-round, 999px); font-weight: 500; font-size: 14px; color: var(--fh-text-2); }
      .seg button.on { background: var(--fh-pill); color: var(--fh-text); box-shadow: var(--fh-shadow); }
      .hint { font-size: 13px; color: var(--fh-text-2); margin-top: 8px; }
      .themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; }
      .tp { border-radius: var(--fh-radius-s); padding: 8px 9px; text-align: left; border: 1px solid var(--fh-line); min-height: 76px; display: flex; flex-direction: column; gap: 5px; }
      .tp.on { outline: 3px solid var(--fh-fab); outline-offset: 1px; }
      .tp b { font-family: var(--fh-serif); font-weight: 500; font-size: 14px; }
      .tp .mini { display: flex; gap: 3px; width: 100%; }
      .tp .mini i { flex: 1; height: 18px; border-radius: 5px; }
      .tp.plain { justify-content: center; align-items: flex-start; background: var(--fh-pill); }
      .tp small { font-size: 11px; color: var(--fh-text-2); }
      .sub { margin: 14px 0 6px; font-size: 13px; font-weight: 600; color: var(--fh-text-2); }
      .reset { margin-top: 4px; color: var(--fh-text-2); text-decoration: underline; font-size: 13px; min-height: var(--fh-touch); }
    `,
  ];

  constructor() {
    super();
    this.lang = 'en';
    this.settings = {};
    this.config = {};
  }

  _set(key, value) {
    this.dispatchEvent(new CustomEvent('settings-change', { detail: { key, value }, bubbles: true, composed: true }));
  }

  _pin(action) {
    this.dispatchEvent(new CustomEvent('pin-action', { detail: { action }, bubbles: true, composed: true }));
  }

  _seg(key, options, current) {
    return html`<div class="seg">
      ${options.map(([value, label]) => html`<button class=${current === value ? 'on' : ''} data-key=${key} data-value=${String(value)}
          @click=${() => this._set(key, value)}>${label}</button>`)}
    </div>`;
  }

  /** A tile that shows the theme in its own colours, whatever is painted now. */
  _themeTile(id, current, lang, key = 'theme') {
    const p = palette(id);
    const people = ['#b86bd6', '#35b8bd', '#f28a35', '#4a9eff'];
    return html`<button class="tp ${current === id ? 'on' : ''}" data-key=${key} data-value=${id}
        style="background:${p.page};color:${p.text};border-color:${p.line}" @click=${() => this._set(key, id)}>
      <b>${t(lang, `theme_${id}`)}</b>
      <span class="mini">${people.map((c) => html`<i style="background:${tint(c, p.mix, p.page)};border-top:3px solid ${c}"></i>`)}</span>
    </button>`;
  }

  _plainTile(id, current, lang, key, label, hint) {
    return html`<button class="tp plain ${current === id ? 'on' : ''}" data-key=${key} data-value=${id} @click=${() => this._set(key, id)}>
      <b>${label}</b><small>${hint}</small>
    </button>`;
  }

  render() {
    const s = this.settings || {};
    const lang = this.lang;
    const screens = (this.config.screens || []).filter((x) => x !== 'settings').map((x) => [x, t(lang, x)]);
    return html`<div class="wrap">
      <div class="set">
        <h3>${t(lang, 'theme')}</h3>
        <div class="themes">
          ${this._plainTile('auto', s.theme || 'auto', lang, 'theme', t(lang, 'auto'), t(lang, 'theme_auto_hint'))}
          ${this._plainTile('ha', s.theme, lang, 'theme', t(lang, 'theme_ha'), t(lang, 'theme_ha_hint'))}
          ${THEME_IDS.map((id) => this._themeTile(id, s.theme || 'auto', lang))}
        </div>
        <div class="sub">${t(lang, 'night_theme')}</div>
        <div class="themes">
          ${this._plainTile('off', s.nightTheme || 'off', lang, 'nightTheme', t(lang, 'off'), t(lang, 'night_off_hint'))}
          ${THEME_IDS.filter((id) => palette(id).base === 'dark').map((id) => this._themeTile(id, s.nightTheme || 'off', lang, 'nightTheme'))}
        </div>
        <div class="hint">${this.config.nightStart ? t(lang, 'night_hint_times', { start: this.config.nightStart, end: this.config.nightEnd }) : t(lang, 'night_hint_sun')}</div>
      </div>
      <div class="set">
        <h3>${t(lang, 'appearance')}</h3>
        <div class="sub">${t(lang, 'font')}</div>
        ${this._seg('font', ['classic', 'friendly', 'bookish', 'system'].map((v) => [v, t(lang, `font_${v}`)]), s.font || 'classic')}
        <div class="sub">${t(lang, 'corners')}</div>
        ${this._seg('corners', ['square', 'soft', 'round', 'bubbly'].map((v) => [v, t(lang, `corners_${v}`)]), s.corners || 'round')}
        <div class="sub">${t(lang, 'text_size')}</div>
        ${this._seg('textSize', ['small', 'normal', 'large', 'huge'].map((v) => [v, t(lang, `size_${v}`)]), s.textSize || 'normal')}
        <div class="sub">${t(lang, 'tint_strength')}</div>
        ${this._seg('tint', ['soft', 'normal', 'bold'].map((v) => [v, t(lang, `tint_${v}`)]), s.tint || 'normal')}
      </div>
      <div class="set">
        <h3>${t(lang, 'home_screen')}</h3>
        ${this._seg('home', screens, s.home)}
      </div>
      <div class="set">
        <h3>${t(lang, 'calendar_view')}</h3>
        ${this._seg('calendarView', CALENDAR_VIEWS.map((v) => [v, t(lang, v)]), s.calendarView)}
      </div>
      <div class="set">
        <h3>${t(lang, 'hide_completed')}</h3>
        ${this._seg('hideCompleted', [[false, t(lang, 'show')], [true, t(lang, 'hide')]], Boolean(s.hideCompleted))}
        <div class="sub">${t(lang, 'sound')}</div>
        ${this._seg('sound', [[false, t(lang, 'off')], [true, t(lang, 'on')]], Boolean(s.sound))}
        <div class="hint">${t(lang, 'device_note')}</div>
        <button class="reset" @click=${() => { for (const k of OVERRIDABLE) this._set(k, null); }}>${t(lang, 'reset_defaults')}</button>
      </div>
      <div class="set">
        <h3>${t(lang, 'parent_pin')}</h3>
        <div class="seg">
          <button class="on" data-pin="set" @click=${() => this._pin('set')}>${this.hasPin ? t(lang, 'pin_change') : t(lang, 'pin_set')}</button>
          ${this.hasPin ? html`<button data-pin="remove" @click=${() => this._pin('remove')}>${t(lang, 'pin_remove')}</button>` : ''}
        </div>
        <div class="hint">${t(lang, 'pin_explain')}</div>
      </div>
    </div>`;
  }
}

customElements.define('family-hub-settings-screen', FamilyHubSettingsScreen);
