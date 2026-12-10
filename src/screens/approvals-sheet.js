import { LitElement, html, css, nothing } from 'lit';
import { shared, personStyle } from '../styles/theme.js';
import { pendingCompletions, decide } from '../data/approvals.js';
import { formatTime } from '../format.js';
import { t } from '../i18n.js';

/** The waiting pile: each chore with its photo and note, Approve or Redo. */
export class FamilyHubApprovalsSheet extends LitElement {
  static properties = {
    open: { type: Boolean },
    hass: { attribute: false },
    entity: { attribute: false },
    people: { attribute: false },
    lang: { attribute: false },
    locale: { attribute: false },
    tz: { attribute: false },
    scheme: { attribute: false },
    _busy: { state: true },
    _error: { state: true },
  };

  static styles = [
    shared,
    css`
      .scrim { position: fixed; inset: 0; background: rgba(0,0,0,.5); display: grid; place-items: center; z-index: 9; }
      .sheet { background: var(--fh-page); color: var(--fh-text); border-radius: var(--fh-radius); padding: 20px 22px; width: min(620px, calc(100vw - 32px)); max-height: calc(100vh - 40px); overflow-y: auto; box-sizing: border-box; font-family: var(--fh-sans); }
      h2 { font-family: var(--fh-serif); font-weight: 400; font-size: 24px; margin: 0 0 14px; }
      .it { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: center; padding: 12px 0; border-top: 1px solid var(--fh-line); }
      .it:first-of-type { border-top: 0; }
      .it img { width: 72px; height: 72px; object-fit: cover; border-radius: var(--fh-radius-s); }
      .it .av { width: 44px; height: 44px; }
      .it .n { font-weight: 600; font-size: 16px; }
      .it .m { font-size: 13px; color: var(--fh-text-2); }
      .it .note { font-size: 14px; font-style: italic; margin-top: 2px; }
      .acts { display: flex; gap: 8px; }
      .btn { border: none; font: inherit; font-size: 14px; font-weight: 600; border-radius: var(--fh-round, 999px); padding: 0 16px; min-height: 44px; cursor: pointer; background: var(--fh-surface); color: var(--fh-text); }
      .btn.ok { background: var(--fh-ok); color: #fff; }
      .btn[disabled] { opacity: .5; }
      .err { color: var(--fh-today); font-size: 14px; margin-top: 10px; }
      .foot { display: flex; justify-content: flex-end; margin-top: 14px; }
      .empty { color: var(--fh-text-2); padding: 10px 0; }
    `,
  ];

  constructor() {
    super();
    this.open = false;
    this._busy = new Set();
    this._error = '';
  }

  async _decide(item, approve) {
    this._busy = new Set(this._busy).add(item.id);
    this._error = '';
    const res = await decide(this.hass, item.id, approve);
    const next = new Set(this._busy);
    next.delete(item.id);
    this._busy = next;
    if (!res.ok) this._error = res.unauthorised ? t(this.lang, 'not_a_parent') : res.error;
  }

  render() {
    if (!this.open) return nothing;
    const items = pendingCompletions(this.hass, this.entity);
    return html`<div class="scrim" @click=${(e) => { if (e.target === e.currentTarget) this._close(); }}>
      <div class="sheet" role="dialog" aria-modal="true">
        <h2>${t(this.lang, 'waiting_for_parent')}</h2>
        ${items.length ? items.map((i) => this._item(i)) : html`<div class="empty">${t(this.lang, 'nothing_waiting')}</div>`}
        ${this._error ? html`<div class="err">${this._error}</div>` : nothing}
        <div class="foot"><button class="btn" @click=${() => this._close()}>${t(this.lang, 'close')}</button></div>
      </div>
    </div>`;
  }

  _item(i) {
    const name = i.childName.toLowerCase();
    const p = (this.people || []).find((x) => x.taskmateChildId === i.childId)
      || (this.people || []).find((x) => (x.name || '').toLowerCase() === name);
    const busy = this._busy.has(i.id);
    return html`<div class="it" data-id=${i.id}>
      ${i.photo ? html`<img src=${i.photo} alt="" />` : html`<span class="av" style=${p?.color ? personStyle(p.color, this.scheme) : '--pc:var(--fh-text-2)'}>${p?.picture ? html`<img src=${p.picture} alt="" />` : p?.initials || i.childName[0] || '?'}</span>`}
      <div>
        <div class="n">${i.chore}</div>
        <div class="m">${p?.name || i.childName}${i.points ? ` · ⭐ ${i.points}` : ''}${i.at ? ` · ${formatTime(i.at, this.locale, this.tz || 'UTC')}` : ''}</div>
        ${i.note ? html`<div class="note">“${i.note}”</div>` : nothing}
      </div>
      <div class="acts">
        <button class="btn" ?disabled=${busy} @click=${() => this._decide(i, false)}>${t(this.lang, 'redo')}</button>
        <button class="btn ok" ?disabled=${busy} @click=${() => this._decide(i, true)}>${t(this.lang, 'approve')}</button>
      </div>
    </div>`;
  }

  _close() {
    this.open = false;
    this._error = '';
  }
}

customElements.define('family-hub-approvals-sheet', FamilyHubApprovalsSheet);
