import { LitElement, html, css, nothing } from 'lit';
import { shared } from '../styles/theme.js';
import { secondsLeft, clock, duration, freeTimer, runningTimers } from '../data/kitchen-timers.js';
import { t } from '../i18n.js';

/**
 * Header countdowns on timer.* helpers. Running timers show as chips that
 * count down each second (tap to pause or resume, × to cancel); the timer
 * button opens presets.
 */
export class FamilyHubKitchenTimers extends LitElement {
  static properties = {
    hass: { attribute: false },
    timers: { attribute: false },
    lang: { attribute: false },
    _open: { state: true },
    _name: { state: true },
  };

  static styles = [
    shared,
    css`
      :host { display: contents; }
      .chip { display: inline-flex; align-items: center; gap: 6px; border: none; font: inherit; font-size: 14px; font-weight: 600; background: var(--fh-surface); color: var(--fh-text); border-radius: var(--fh-round, 999px); padding: 0 6px 0 12px; min-height: 40px; cursor: pointer; font-variant-numeric: tabular-nums; }
      .chip.paused { opacity: .6; }
      .chip.done { background: var(--fh-today); color: #fff; }
      .chip .x { border: none; background: none; color: inherit; font-size: 18px; cursor: pointer; width: 30px; height: 30px; border-radius: 50%; }
      .chip .nm { font-weight: 400; color: var(--fh-text-2); }
      .chip.done .nm { color: #fff; }
      .btn { border: none; background: var(--fh-surface); color: var(--fh-text); border-radius: var(--fh-round, 999px); min-width: 40px; min-height: 40px; display: grid; place-items: center; cursor: pointer; }
      .btn ha-icon { --mdc-icon-size: 20px; }
      .scrim { position: fixed; inset: 0; background: rgba(0,0,0,.45); display: grid; place-items: center; z-index: 9; }
      .sheet { background: var(--fh-page); color: var(--fh-text); border-radius: var(--fh-radius); padding: 20px 22px; width: min(420px, calc(100vw - 32px)); box-sizing: border-box; display: grid; gap: 14px; font-family: var(--fh-sans); }
      .sheet h2 { font-family: var(--fh-serif); font-weight: 400; font-size: 24px; margin: 0; }
      .sheet input { min-height: 48px; border-radius: 12px; border: 1px solid var(--fh-line); background: var(--fh-surface); color: var(--fh-text); font: inherit; font-size: 16px; padding: 0 14px; }
      .presets { display: grid; grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)); gap: 10px; }
      .preset { border: none; font: inherit; background: var(--fh-surface); color: var(--fh-text); border-radius: var(--fh-radius-s); min-height: 64px; cursor: pointer; font-size: 18px; font-weight: 600; display: grid; place-items: center; line-height: 1.15; }
      .preset small { font-size: 12px; font-weight: 400; color: var(--fh-text-2); display: block; }
      .note { font-size: 13px; color: var(--fh-text-2); }
      .acts { display: flex; justify-content: flex-end; }
      .acts button { border: none; font: inherit; background: none; color: var(--fh-text-2); font-weight: 600; min-height: 44px; padding: 0 14px; cursor: pointer; }
    `,
  ];

  constructor() {
    super();
    this._open = false;
    this._name = '';
    this._names = new Map();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._tick);
  }

  updated() {
    // A second hand only while something is counting.
    clearTimeout(this._tick);
    const live = runningTimers(this.timers?.entities || [], this.hass).some((e) => this.hass.states[e].state === 'active');
    if (live && this.isConnected) this._tick = setTimeout(() => this.requestUpdate(), 1000 - (Date.now() % 1000) + 20);
  }

  _call(service, entity, extra = {}) {
    return this.hass.callService('timer', service, { entity_id: entity, ...extra }).catch((err) => {
      console.warn(`family-hub-card: timer.${service} on ${entity} failed`, err);
    });
  }

  _start(preset) {
    const entity = freeTimer(this.timers.entities, this.hass);
    if (!entity) return;
    const name = this._name.trim() || preset.name || '';
    if (name) this._names.set(entity, name); else this._names.delete(entity);
    this._call('start', entity, { duration: duration(preset.minutes) });
    this._open = false;
    this._name = '';
  }

  render() {
    if (!this.timers || !this.hass) return nothing;
    const now = new Date();
    const running = runningTimers(this.timers.entities, this.hass);
    return html`
      ${running.map((e) => {
        const st = this.hass.states[e];
        const left = secondsLeft(st, now);
        const name = this._names.get(e) || st.attributes?.friendly_name || '';
        const paused = st.state === 'paused';
        return html`<span class="chip ${paused ? 'paused' : ''} ${left === 0 ? 'done' : ''}" role="button" tabindex="0" data-timer=${e}
          @click=${() => this._call(paused ? 'start' : 'pause', e)}>
          ${left == null ? '' : clock(left)} <span class="nm">${name}</span>
          <button class="x" aria-label=${t(this.lang, 'cancel')} @click=${(ev) => { ev.stopPropagation(); this._call('cancel', e); }}>×</button>
        </span>`;
      })}
      <button class="btn" aria-label=${t(this.lang, 'timer')} title=${t(this.lang, 'timer')} @click=${() => { this._open = true; }}><ha-icon icon="mdi:timer-outline"></ha-icon></button>
      ${this._open ? this._sheet() : nothing}
    `;
  }

  _sheet() {
    const free = freeTimer(this.timers.entities, this.hass);
    return html`<div class="scrim" @click=${(e) => { if (e.target === e.currentTarget) this._open = false; }}>
      <div class="sheet" role="dialog" aria-modal="true">
        <h2>${t(this.lang, 'timer')}</h2>
        ${free ? html`
          <input type="text" placeholder=${t(this.lang, 'timer_name')} .value=${this._name} @input=${(e) => { this._name = e.target.value; }} />
          <div class="presets">${this.timers.presets.map((p) => html`<button class="preset" @click=${() => this._start(p)}>
            ${p.minutes % 60 === 0 ? `${p.minutes / 60} h` : `${p.minutes} min`}${p.name ? html`<small>${p.name}</small>` : nothing}</button>`)}</div>`
          : html`<div class="note">${t(this.lang, 'timers_busy')}</div>`}
        <div class="acts"><button @click=${() => { this._open = false; }}>${t(this.lang, 'cancel')}</button></div>
      </div>
    </div>`;
  }
}

customElements.define('family-hub-kitchen-timers', FamilyHubKitchenTimers);
