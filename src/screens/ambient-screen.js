import { LitElement, html, css, nothing } from 'lit';
import { shared, personStyle } from '../styles/theme.js';
import { photoUrl } from '../data/photos.js';
import { shuffled } from '../data/ambient.js';
import { formatTime, formatDate } from '../format.js';
import { t } from '../i18n.js';

/**
 * The photo frame. Two image layers cross-fade; the next photo is loaded
 * before it is shown, so a slow picture never flashes in half drawn. A tap
 * anywhere fires `wake` (on click, so the tap cannot land on the board
 * underneath). A horizontal swipe steps to the next or previous photo
 * instead, and photos that will not load are skipped.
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
    shuffle: { attribute: false },
    fit: { attribute: false },
    _layers: { state: true },
    _front: { state: true },
  };

  static styles = [
    shared,
    css`
      :host { position: fixed; inset: 0; z-index: 20; display: block; background: #0c0c0e; color: #fff; font-family: var(--fh-sans); cursor: pointer; touch-action: none; }
      .ph { position: absolute; inset: 0; background-size: cover; background-position: center; opacity: 0; transition: opacity 2s ease; }
      .ph.on { opacity: 1; }
      .ph.fit-contain { background-size: contain; background-repeat: no-repeat; }
      .ph.fit-filled { overflow: hidden; }
      .ph .fill, .ph .whole { position: absolute; inset: 0; background-position: center; }
      .ph .fill { background-size: cover; filter: blur(36px) brightness(.6); transform: scale(1.1); }
      .ph .whole { background-size: contain; background-repeat: no-repeat; }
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
    this._pos = -1;
    this._order = null;
    this._orderFor = null;
    this._seq = 0;
    this._start = null;
    this._swiped = false;
  }

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('click', this._wake);
    this.addEventListener('pointerdown', this._down);
    this.addEventListener('pointerup', this._up);
    this.addEventListener('pointercancel', this._cancel);
    this._advance();
    this._restartTimer();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('click', this._wake);
    this.removeEventListener('pointerdown', this._down);
    this.removeEventListener('pointerup', this._up);
    this.removeEventListener('pointercancel', this._cancel);
    clearInterval(this._timer);
  }

  _restartTimer() {
    clearInterval(this._timer);
    this._timer = setInterval(() => this._advance(), (Number(this.interval) || 30) * 1000);
  }

  _down = (e) => {
    this._start = { x: e.clientX, y: e.clientY };
    this._swiped = false;
  };

  _up = (e) => {
    const start = this._start;
    this._start = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return;
    this._swiped = true;
    this._advance(dx < 0 ? 1 : -1);
    this._restartTimer();
  };

  _cancel = () => { this._start = null; };

  _wake = (e) => {
    if (this._swiped) {
      this._swiped = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('wake', { bubbles: true, composed: true }));
  };

  updated(changed) {
    // The list arrives after the frame opens when it comes from a media folder.
    if (changed.has('items') && this.items?.length && this._pos < 0) this._advance();
  }

  /** Show the next (dir 1) or previous (dir -1) photo that loads; a newer call wins. */
  async _advance(dir = 1) {
    const items = this.items || [];
    if (!items.length) return;
    const seq = ++this._seq;
    let url = null;
    for (let tries = 0; tries < items.length && !url; tries++) {
      const next = await photoUrl(this.hass, items[this._step(items, dir)]);
      if (seq !== this._seq) return;
      if (!next || !(await loads(next))) continue;
      if (seq !== this._seq) return;
      url = next;
    }
    if (!url || !this.isConnected) return;
    const back = 1 - this._front;
    const layers = [...this._layers];
    layers[back] = url;
    this._layers = layers;
    // Paint the new layer underneath first, then fade it in.
    await this.updateComplete;
    requestAnimationFrame(() => { this._front = back; });
  }

  /**
   * The index of the next (dir 1) or previous (dir -1) photo: folder order,
   * or a shuffled round with no repeats. Stepping back walks the current
   * round and wraps to its end.
   */
  _step(items, dir = 1) {
    const n = items.length;
    if (!this.shuffle) {
      this._pos = (this._pos + dir + n) % n;
      return this._pos;
    }
    if (this._orderFor !== items) {
      this._orderFor = items;
      this._order = shuffled([...Array(n).keys()]);
      this._pos = -1;
    }
    if (dir < 0) {
      this._pos = this._pos > 0 ? this._pos - 1 : n - 1;
      return this._order[this._pos];
    }
    this._pos += 1;
    if (this._pos >= n) {
      const last = this._order[n - 1];
      this._order = shuffled([...Array(n).keys()]);
      if (n > 1 && this._order[0] === last) {
        const j = 1 + Math.floor(Math.random() * (n - 1));
        [this._order[0], this._order[j]] = [this._order[j], this._order[0]];
      }
      this._pos = 0;
    }
    return this._order[this._pos];
  }

  _photo(u, on) {
    const bg = `background-image:url('${u.replace(/'/g, '%27')}')`;
    const cls = `ph ${on ? 'on' : ''}`;
    if (this.fit === 'filled') {
      return html`<div class="${cls} fit-filled"><div class="fill" style="${bg}"></div><div class="whole" style="${bg}"></div></div>`;
    }
    if (this.fit === 'contain') return html`<div class="${cls} fit-contain" style="${bg}"></div>`;
    return html`<div class="${cls}" style="${bg}"></div>`;
  }

  render() {
    const now = this.now || new Date();
    const tz = this.tz || 'UTC';
    const d = this.digest || {};
    const any = this._layers.some(Boolean);
    return html`
      ${any ? this._layers.map((u, i) => (u ? this._photo(u, i === this._front) : nothing)) : html`<div class="nophoto"></div>`}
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

/** Whether a picture loads; true where there is no Image (tests without a DOM). */
function loads(url) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') { resolve(true); return; }
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

customElements.define('family-hub-ambient', FamilyHubAmbient);
