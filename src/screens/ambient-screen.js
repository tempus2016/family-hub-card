import { LitElement, html, css, nothing } from 'lit';
import { shared, personStyle } from '../styles/theme.js';
import { photoUrl } from '../data/photos.js';
import { formatTime, formatDate } from '../format.js';
import { t } from '../i18n.js';

/**
 * The photo frame. Two image layers cross-fade; the next photo is loaded
 * before it is shown, so a slow picture never flashes in half drawn. A tap
 * anywhere fires `wake` (on click, so the tap cannot land on the board
 * underneath).
 */
export class FamilyHubAmbient extends LitElement {
  static properties = {
    hass: { attribute: false },
    items: { attribute: false },
    interval: { attribute: false },
    digest: { attribute: false },
    now: { attribute: false },
    tz: { attribute: false },
    locale: { attribute: false },
    lang: { attribute: false },
    scheme: { attribute: false },
    weather: { attribute: false },
    dimmed: { attribute: false },
    dim: { attribute: false },
    _layers: { state: true },
    _front: { state: true },
  };

  static styles = [
    shared,
    css`
      :host { position: fixed; inset: 0; z-index: 20; display: block; background: #0c0c0e; color: #fff; font-family: var(--fh-sans); cursor: pointer; }
      .ph { position: absolute; inset: 0; background-size: cover; background-position: center; opacity: 0; transition: opacity 2s ease; }
      .ph.on { opacity: 1; }
      .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 32%, rgba(0,0,0,0) 50%, rgba(0,0,0,.6) 100%); }
      .nophoto { position: absolute; inset: 0; background: radial-gradient(ellipse at 30% 20%, #2b3a55, #0c0c0e 70%); }
      .top { position: absolute; left: 40px; top: 32px; text-shadow: 0 2px 12px rgba(0,0,0,.5); }
      .clock { font-family: var(--fh-serif); font-size: clamp(64px, 11vw, 132px); line-height: 1; font-weight: 400; }
      .date { font-size: clamp(16px, 2vw, 24px); margin-top: 8px; display: flex; gap: 12px; align-items: center; opacity: .92; }
      .date .wx { display: inline-flex; gap: 4px; align-items: center; }
      .cards { position: absolute; left: 40px; right: 40px; bottom: 32px; display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; }
      .c { background: rgba(20,20,24,.5); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border-radius: 16px; padding: 12px 16px; min-width: 150px; max-width: 340px; }
      .c .lab { font-size: 11px; font-weight: 700; letter-spacing: .8px; text-transform: uppercase; opacity: .75; }
      .c .v { font-size: 19px; font-weight: 600; margin-top: 3px; }
      .c .v small { font-weight: 400; opacity: .8; font-size: 15px; }
      .left { display: flex; gap: 10px; margin-top: 6px; }
      .left > span { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
      .left .av { width: 30px; height: 30px; font-size: 13px; }
      .dimmer { position: absolute; inset: 0; background: #000; pointer-events: none; transition: opacity 3s; }
      @media (max-width: 600px) { .top { left: 20px; top: 20px; } .cards { left: 16px; right: 16px; bottom: 16px; } }
      @media (prefers-reduced-motion: reduce) { .ph { transition: none; } }
    `,
  ];

  constructor() {
    super();
    this._layers = [null, null];
    this._front = 0;
    this._i = -1;
  }

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('click', this._wake);
    this._advance();
    this._timer = setInterval(() => this._advance(), (Number(this.interval) || 30) * 1000);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('click', this._wake);
    clearInterval(this._timer);
  }

  _wake = (e) => {
    e.preventDefault();
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('wake', { bubbles: true, composed: true }));
  };

  updated(changed) {
    // The list arrives after the frame opens when it comes from a media folder.
    if (changed.has('items') && this.items?.length && this._i < 0) this._advance();
  }

  async _advance() {
    const items = this.items || [];
    if (!items.length) return;
    this._i = (this._i + 1) % items.length;
    const url = await photoUrl(this.hass, items[this._i]);
    if (!url) return;
    const ok = await new Promise((resolve) => {
      if (typeof Image === 'undefined') { resolve(true); return; }
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
    if (!ok || !this.isConnected) return;
    const back = 1 - this._front;
    const layers = [...this._layers];
    layers[back] = url;
    this._layers = layers;
    // Paint the new layer underneath first, then fade it in.
    await this.updateComplete;
    requestAnimationFrame(() => { this._front = back; });
  }

  render() {
    const now = this.now || new Date();
    const tz = this.tz || 'UTC';
    const d = this.digest || {};
    const any = this._layers.some(Boolean);
    return html`
      ${any ? this._layers.map((u, i) => (u ? html`<div class="ph ${i === this._front ? 'on' : ''}" style="background-image:url('${u.replace(/'/g, '%27')}')"></div>` : nothing)) : html`<div class="nophoto"></div>`}
      <div class="shade"></div>
      <div class="top">
        <div class="clock">${formatTime(now, this.locale, tz)}</div>
        <div class="date">${formatDate(now, this.locale, tz, { weekday: 'long', day: 'numeric', month: 'long' })}${this.weather || nothing}</div>
      </div>
      <div class="cards">
        ${d.current ? html`<div class="c"><div class="lab">${t(this.lang, 'now')}</div><div class="v">${d.current.summary}
          <small>· ${d.current.person.name}</small></div></div>` : nothing}
        ${d.next ? html`<div class="c"><div class="lab">${t(this.lang, 'next')}</div><div class="v">${d.next.summary}
          <small>${d.next.allDay ? '' : formatTime(d.next.start, this.locale, tz)}${d.next.person ? ` · ${d.next.person.name}` : ''}</small></div></div>` : nothing}
        ${d.meals?.length ? html`<div class="c"><div class="lab">${t(this.lang, 'meals_today')}</div><div class="v">${d.meals.map((m) => m.summary).join(', ')}</div></div>` : nothing}
        ${d.left?.length ? html`<div class="c"><div class="lab">${t(this.lang, 'left_to_do')}</div><div class="left">
          ${d.left.map((r) => html`<span style=${personStyle(r.person.color, this.scheme)}><span class="av">${r.person.picture ? html`<img src=${r.person.picture} alt="" />` : r.person.initials}</span>${r.left ? r.left : '✓'}</span>`)}
        </div></div>` : nothing}
      </div>
      <div class="dimmer" style="opacity:${this.dimmed ? 1 - (this.dim ?? 0.25) : 0}"></div>
    `;
  }
}

customElements.define('family-hub-ambient', FamilyHubAmbient);
