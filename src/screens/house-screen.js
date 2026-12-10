import { LitElement, html, css, nothing } from 'lit';
import { shared, personStyle } from '../styles/theme.js';
import { buttonAction, buttonOn } from '../data/buttons.js';
import { whereIs } from '../data/presence.js';
import { t } from '../i18n.js';

/**
 * Who is home, and a few large buttons for the scenes and scripts the family
 * uses at the door.
 */
export class FamilyHubHouseScreen extends LitElement {
  static properties = {
    hass: { attribute: false },
    buttons: { attribute: false },
    people: { attribute: false },
    lang: { attribute: false },
    scheme: { attribute: false },
    _busy: { state: true },
  };

  static styles = [
    shared,
    css`
      h3 { font-size: 12px; font-weight: 600; color: var(--fh-text-2); text-transform: uppercase; letter-spacing: .08em; margin: 0 0 10px; }
      .who { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 26px; }
      .p { display: flex; align-items: center; gap: 12px; background: var(--tint-soft); border-radius: var(--fh-radius); padding: 10px 18px 10px 10px; min-width: 180px; outline: var(--fh-edge, none); outline-offset: -1px; }
      .p .av { width: 48px; height: 48px; font-size: 18px; position: relative; }
      .p .av img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
      .p .dot { position: absolute; right: -1px; bottom: -1px; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--fh-page); background: var(--fh-text-3); }
      .p.home .dot { background: var(--fh-ok); }
      .p .nm { font-family: var(--fh-serif); font-size: 20px; line-height: 1.1; }
      .p .st { font-size: 13px; color: var(--fh-text-2); }
      .p.away { opacity: .8; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 14px; }
      .b { border: none; font: inherit; color: var(--fh-text); background: var(--fh-surface); border-radius: var(--fh-radius); min-height: 130px; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; gap: 12px; cursor: pointer; text-align: left; outline: var(--fh-edge, none); outline-offset: -1px; transition: transform .1s; }
      .b:active { transform: scale(.97); }
      .b ha-icon { --mdc-icon-size: 34px; color: var(--bc, var(--fh-text-2)); }
      .b .nm { font-size: 17px; font-weight: 600; }
      .b .st { font-size: 13px; color: var(--fh-text-2); font-weight: 400; display: block; }
      .b.on { background: color-mix(in srgb, var(--bc, var(--fh-fab)) 22%, var(--fh-page)); }
      .b.on ha-icon { color: var(--bc, var(--fh-fab)); }
      .b.busy { opacity: .6; }
    `,
  ];

  constructor() {
    super();
    this.buttons = [];
    this.people = [];
    this._busy = new Set();
  }

  async _tap(b) {
    const st = this.hass?.states?.[b.entity];
    const [domain, service, data] = buttonAction(b.entity, st?.state);
    this._busy = new Set(this._busy).add(b.entity);
    try {
      await this.hass.callService(domain, service, data);
    } catch (err) {
      console.warn(`family-hub-card: ${domain}.${service} on ${b.entity} failed`, err);
    }
    const next = new Set(this._busy);
    next.delete(b.entity);
    this._busy = next;
    this.dispatchEvent(new CustomEvent('interaction', { bubbles: true, composed: true }));
  }

  render() {
    const tracked = (this.people || []).filter((p) => p.person && this.hass?.states?.[p.person]);
    return html`
      ${tracked.length ? html`<h3>${t(this.lang, 'who_is_home')}</h3>
        <div class="who">${tracked.map((p) => {
          const w = whereIs(this.hass, p.person);
          return html`<div class="p ${w.home ? 'home' : 'away'}" style=${personStyle(p.color, this.scheme)}>
            <span class="av">${p.picture ? html`<img src=${p.picture} alt="" />` : p.initials}<span class="dot"></span></span>
            <span><span class="nm">${p.name}</span><br /><span class="st">${w.home ? t(this.lang, 'at_home') : w.zone || t(this.lang, 'away')}</span></span>
          </div>`;
        })}</div>` : nothing}
      ${this.buttons?.length ? html`<div class="grid">${this.buttons.map((b) => this._button(b))}</div>` : nothing}
    `;
  }

  _button(b) {
    const st = this.hass?.states?.[b.entity];
    const on = buttonOn(b.entity, st?.state);
    const icon = b.icon || st?.attributes?.icon || 'mdi:gesture-tap-button';
    const name = b.name || st?.attributes?.friendly_name || b.entity;
    const domain = b.entity.split('.')[0];
    const showState = st && !['scene', 'script', 'button', 'input_button'].includes(domain);
    return html`<button class="b ${on ? 'on' : ''} ${this._busy.has(b.entity) ? 'busy' : ''}" style=${b.color ? `--bc:${b.color}` : ''}
      ?disabled=${!st || st.state === 'unavailable'} @click=${() => this._tap(b)}>
      <ha-icon icon=${icon}></ha-icon>
      <span class="nm">${name}${showState ? html`<span class="st">${this.hass.formatEntityState ? this.hass.formatEntityState(st) : st.state}</span>` : nothing}</span>
    </button>`;
  }
}

customElements.define('family-hub-house-screen', FamilyHubHouseScreen);
