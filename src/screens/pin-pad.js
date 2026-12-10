import { LitElement, html, css, nothing } from 'lit';
import { shared } from '../styles/theme.js';
import { t } from '../i18n.js';

/**
 * A number pad for the parent PIN. `mode` is `check` (one entry) or `set`
 * (entry, then the same again). Fires `pin-entered` with the digits, or
 * `pin-cancel`. The card checks the hash and calls `wrong()` on a miss.
 */
export class FamilyHubPinPad extends LitElement {
  static properties = {
    open: { type: Boolean },
    mode: { attribute: false },
    lang: { attribute: false },
    _digits: { state: true },
    _first: { state: true },
    _shake: { state: true },
    _mismatch: { state: true },
  };

  static styles = [
    shared,
    css`
      .scrim { position: fixed; inset: 0; background: rgba(0,0,0,.55); display: grid; place-items: center; z-index: 10; }
      .sheet { background: var(--fh-page); color: var(--fh-text); border-radius: var(--fh-radius); padding: 22px; width: 300px; display: grid; gap: 16px; justify-items: center; font-family: var(--fh-sans); }
      h2 { font-family: var(--fh-serif); font-weight: 400; font-size: 22px; margin: 0; text-align: center; }
      .hint { font-size: 13px; color: var(--fh-text-2); min-height: 18px; text-align: center; }
      .hint.bad { color: var(--fh-today); }
      .dots { display: flex; gap: 12px; height: 18px; }
      .dots i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--fh-text-2); }
      .dots i.on { background: var(--fh-text); border-color: var(--fh-text); }
      .dots.shake { animation: shake .35s; }
      @keyframes shake { 25% { transform: translateX(-8px); } 75% { transform: translateX(8px); } }
      @media (prefers-reduced-motion: reduce) { .dots.shake { animation: none; } }
      .keys { display: grid; grid-template-columns: repeat(3, 72px); gap: 12px; }
      .keys button { height: 64px; border-radius: 50%; border: none; background: var(--fh-surface); color: var(--fh-text); font: inherit; font-size: 24px; font-weight: 600; cursor: pointer; }
      .keys button.txt { font-size: 14px; background: none; }
      .keys button:active { background: var(--fh-pill); }
    `,
  ];

  constructor() {
    super();
    this.open = false;
    this.mode = 'check';
    this._reset();
  }

  _reset() {
    this._digits = '';
    this._first = null;
    this._shake = false;
    this._mismatch = false;
  }

  show(mode = 'check') {
    this.mode = mode;
    this._reset();
    this.open = true;
  }

  close() {
    this.open = false;
    this._reset();
  }

  /** The card found the PIN wrong. */
  wrong() {
    this._digits = '';
    this._shake = true;
    setTimeout(() => { this._shake = false; }, 400);
  }

  _press(k) {
    if (k === 'del') { this._digits = this._digits.slice(0, -1); return; }
    if (k === 'ok') { this._submit(); return; }
    if (this._digits.length >= 8) return;
    this._digits += k;
    this._mismatch = false;
    // A four-digit PIN checks itself; longer ones need OK.
    if (this.mode === 'check' && this._digits.length === 4) this._submit();
  }

  _submit() {
    const d = this._digits;
    if (d.length < 4) return;
    if (this.mode === 'set') {
      if (this._first == null) { this._first = d; this._digits = ''; return; }
      if (this._first !== d) { this._first = null; this._mismatch = true; this.wrong(); return; }
    }
    this.dispatchEvent(new CustomEvent('pin-entered', { detail: { pin: d } }));
  }

  render() {
    if (!this.open) return nothing;
    const title = this.mode === 'set' ? (this._first == null ? t(this.lang, 'pin_new') : t(this.lang, 'pin_again')) : t(this.lang, 'parents_only');
    const n = Math.max(4, this._digits.length);
    return html`<div class="scrim" @click=${(e) => { if (e.target === e.currentTarget) this._cancel(); }}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label=${title}>
        <h2>${title}</h2>
        <div class="dots ${this._shake ? 'shake' : ''}">${Array.from({ length: n }, (_, i) => html`<i class=${i < this._digits.length ? 'on' : ''}></i>`)}</div>
        <div class="hint ${this._mismatch ? 'bad' : ''}">${this._mismatch ? t(this.lang, 'pin_mismatch') : this.mode === 'set' ? t(this.lang, 'pin_hint') : ''}</div>
        <div class="keys">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => html`<button @click=${() => this._press(k)}>${k}</button>`)}
          <button class="txt" @click=${() => this._cancel()}>${t(this.lang, 'cancel')}</button>
          <button @click=${() => this._press('0')}>0</button>
          ${this.mode === 'set' || this._digits.length > 4
            ? html`<button class="txt" @click=${() => this._press('ok')}>OK</button>`
            : html`<button class="txt" aria-label="Delete" @click=${() => this._press('del')}><ha-icon icon="mdi:backspace-outline"></ha-icon></button>`}
        </div>
      </div>
    </div>`;
  }

  _cancel() {
    this.close();
    this.dispatchEvent(new CustomEvent('pin-cancel'));
  }
}

customElements.define('family-hub-pin-pad', FamilyHubPinPad);
