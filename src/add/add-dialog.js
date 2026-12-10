import { LitElement, html, css, nothing } from 'lit';
import { sharedStyles } from '../styles/shared.js';
import { t } from '../i18n.js';
import {
  availableTypes,
  todoListOptions,
  creatableCalendars,
  supportsDueDate,
  createTodo,
  createEvent,
  TASKMATE_PANEL,
} from './add-controller.js';
import { parseLine } from './quick-parse.js';
import { canUpdate, canDelete, fieldsFrom, updateEvent, deleteEvent } from './event-edit.js';
import { driverOf, withDriver, withoutDriver } from '../data/leave-by.js';

const LABEL_KEYS = { todo: 'todo_task', calendar: 'calendar_event', chore: 'taskmate_chore' };

/**
 * The add flow: a type picker, then one form per type.
 *
 * All three live in one element because they share the dialog chrome, the busy
 * and error states and the submit path; splitting them would duplicate that
 * three times to save a hundred lines of template.
 */
export class FamilyHubAddDialog extends LitElement {
  static properties = {
    hass: { attribute: false },
    config: { attribute: false },
    date: { attribute: false },
    lang: { attribute: false },
    open: { type: Boolean },
    _type: { state: true },
    _busy: { state: true },
    _error: { state: true },
    _fields: { state: true },
    _quick: { state: true },
    _editing: { state: true },
    _confirmDelete: { state: true },
  };

  static styles = [
    // Deliberately no `tokens` import: custom properties inherit from the card
    // host through the shadow boundary, so the dialog follows whatever palette
    // the card resolved. Defining them here pinned it to dark forever.
    sharedStyles,
    css`
      .sheet { font-family: var(--fh-sans); background: var(--fh-page); color: var(--fh-text); border-radius: var(--fh-radius); padding: 20px 22px; min-width: 320px; max-width: 460px; max-height: calc(100vh - 40px); overflow-y: auto; box-sizing: border-box; box-shadow: var(--fh-shadow, 0 12px 40px rgba(0,0,0,.3)); }
      h2 { font-family: var(--fh-serif); font-size: 24px; font-weight: 400; margin: 0 0 14px; }
      .types { display: flex; flex-direction: column; gap: 8px; }
      .type { display: flex; align-items: center; min-height: var(--fh-touch); padding: 0 14px; border-radius: var(--fh-radius-s); background: var(--fh-surface); border: none; color: var(--fh-text); font: inherit; font-size: 16px; cursor: pointer; text-align: left; }
      .type:hover { background: var(--fh-pill); }
      .type .hint { margin-left: auto; font-size: 12px; color: var(--fh-text-2); }
      label { display: block; font-size: 13px; color: var(--fh-text-2); margin: 12px 0 4px; }
      input, select { width: 100%; box-sizing: border-box; min-height: var(--fh-touch); padding: 0 12px; border-radius: 10px; border: 1px solid var(--fh-line); background: var(--fh-surface); color: var(--fh-text); font: inherit; font-size: 16px; }
      .row { display: flex; gap: 10px; }
      .row > * { flex: 1; }
      .check { display: flex; align-items: center; gap: 10px; min-height: var(--fh-touch); font-size: 15px; }
      .check input { width: 20px; min-height: 20px; flex: none; }
      .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
      .btn { min-height: var(--fh-touch); padding: 0 18px; border-radius: 10px; border: none; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
      .btn.cancel { background: none; color: var(--fh-text-2); }
      .btn.go { background: var(--fh-fab); color: #fff; }
      .btn[disabled] { opacity: 0.5; cursor: default; }
      .err { color: var(--error-color, #d64545); font-size: 14px; margin-top: 12px; }
      .hintline { font-size: 12px; color: var(--fh-text-2); margin-top: 6px; line-height: 1.4; }
      .quick { margin-bottom: 4px; }
      .preview { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      .preview span { background: var(--fh-surface); border-radius: var(--fh-round, 999px); padding: 4px 10px; font-size: 13px; }
      .preview span.who { background: var(--pc, var(--fh-pill)); color: #fff; }
      textarea { width: 100%; box-sizing: border-box; min-height: 64px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--fh-line); background: var(--fh-surface); color: var(--fh-text); font: inherit; font-size: 15px; resize: vertical; }
      .btn.del { background: none; color: var(--error-color, #d64545); margin-right: auto; }
      .or { font-size: 12px; color: var(--fh-text-2); margin: 14px 0 8px; }
      .scrim { position: fixed; inset: 0; background: rgba(0,0,0,0.55); display: grid; place-items: center; z-index: 9; }
    `,
  ];

  constructor() {
    super();
    this.open = false;
    this.lang = 'en';
    this._reset();
  }

  _t(key, vars) {
    return t(this.lang || 'en', key, vars);
  }

  _reset() {
    this._type = null;
    this._busy = false;
    this._error = '';
    this._fields = {};
    this._quick = '';
    this._editing = null;
    this._confirmDelete = false;
  }

  /** Opens the event form filled from an existing event, to change or delete it. */
  edit(event, action = 'edit') {
    this._reset();
    const tz = this.hass?.config?.time_zone || 'UTC';
    const f = fieldsFrom(event, tz);
    this._editing = event;
    this._type = 'calendar';
    this._fields = { ...f, description: withoutDriver(f.description), driver: driverOf(f.description) || '' };
    this._confirmDelete = action === 'delete';
    this.open = true;
  }

  _people() {
    return (this.config?.people || []).filter((p) => !p.hidden && !p.shared);
  }

  /** The calendar a quick line lands in: the named person's, else the first that takes events. */
  _calendarFor(personId) {
    const creatable = creatableCalendars(this.hass, this.config);
    const person = (this.config?.people || []).find((p) => p.id === personId);
    return (person?.calendars || []).find((c) => creatable.includes(c)) || creatable[0] || '';
  }

  _parsed() {
    const tz = this.hass?.config?.time_zone || 'UTC';
    return parseLine(this._quick, { now: new Date(), tz, people: this._people(), lang: this.lang });
  }

  _quickFields() {
    const q = this._parsed();
    return {
      entityId: this._calendarFor(q.personId), title: q.title, date: q.date, allDay: q.allDay,
      start: q.start || '', end: q.end || '', location: q.location, personId: q.personId,
    };
  }

  /** Opens the flow, skipping the picker when only one type qualifies. */
  show() {
    this._reset();
    const types = availableTypes(this.hass, this.config);
    if (types.length === 1) {
      if (types[0] === 'chore') return this._openTaskMate();
      this._type = types[0];
    }
    this.open = true;
  }

  /**
   * TaskMate owns chore creation. Its panel handles recurrence, points,
   * assignment modes and approval — a modal here would be a poor subset of an
   * editor that already exists, and add_chore is admin-only anyway.
   */
  _openTaskMate() {
    this._close();
    window.history.pushState(null, '', TASKMATE_PANEL);
    window.dispatchEvent(new CustomEvent('location-changed', { bubbles: true, composed: true }));
  }

  _close() {
    this.open = false;
    this._reset();
    this.dispatchEvent(new CustomEvent('closed', { bubbles: true, composed: true }));
  }

  /**
   * Scrim taps only dismiss an untouched form — a stray sleeve on a wall tablet
   * should not discard a half-typed event.
   */
  _scrimTap(e) {
    if (e.target !== e.currentTarget) return;
    if (Object.keys(this._fields).length || this._quick) return;
    this._close();
  }

  _set(key, value) {
    this._fields = { ...this._fields, [key]: value };
  }

  _isoDate() {
    const d = this.date || new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: this.hass?.config?.time_zone || 'UTC',
      year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(d);
  }

  async _submit(fields = this._fields) {
    this._busy = true;
    this._error = '';
    const f = fields;
    let res;
    const description = withDriver(f.description, f.driver);

    if (this._confirmDelete) {
      res = await deleteEvent(this.hass, this._editing);
    } else if (this._editing) {
      res = await updateEvent(this.hass, this._editing, {
        ...f, date: f.date || this._isoDate(), allDay: Boolean(f.allDay), description,
      });
    } else if (this._type === 'todo') {
      res = await createTodo(this.hass, { entityId: f.entityId, title: f.title, due: f.due });
    } else {
      res = await createEvent(this.hass, {
        entityId: f.entityId, title: f.title, date: f.date || this._isoDate(),
        allDay: Boolean(f.allDay), start: f.start, end: f.end,
        location: f.location, description,
      });
    }

    this._busy = false;
    if (res.ok) {
      this.dispatchEvent(new CustomEvent('created', { bubbles: true, composed: true }));
      this._close();
    } else {
      // Stay open so nothing typed is lost.
      this._error = res.error;
    }
  }

  render() {
    if (!this.open) return nothing;
    return html`
      <div class="scrim" @click=${(e) => this._scrimTap(e)}>
        <div class="sheet" role="dialog" aria-modal="true">
          ${this._type ? this._form() : this._picker()}
        </div>
      </div>
    `;
  }

  /** One line of text, read as an event as it is typed. */
  _quickLine() {
    if (!creatableCalendars(this.hass, this.config).length) return nothing;
    const q = this._quick ? this._quickFields() : null;
    const who = q?.personId ? this._people().find((p) => p.id === q.personId) : null;
    const when = q ? new Intl.DateTimeFormat(this.hass?.locale?.language || 'en', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
      .format(new Date(`${q.date}T12:00:00Z`)) : '';
    return html`<div class="quick">
      <input type="text" class="ql" placeholder=${this._t('quick_add_hint')} .value=${this._quick}
        @input=${(e) => { this._quick = e.target.value; }}
        @keydown=${(e) => { if (e.key === 'Enter' && q?.title && q.entityId) this._submit(q); }} />
      ${q?.title ? html`<div class="preview">
        ${who ? html`<span class="who" style=${`--pc:${who.color}`}>${who.name}</span>` : nothing}
        <span>${when}</span>
        <span>${q.allDay ? this._t('all_day') : `${q.start} – ${q.end}`}</span>
        ${q.location ? html`<span>${q.location}</span>` : nothing}
        <span><b>${q.title}</b></span>
      </div>
      <div class="actions">
        <button class="btn cancel" @click=${() => { this._type = 'calendar'; this._fields = { ...q }; this._quick = ''; }}>${this._t('edit_details')}</button>
        <button class="btn go" ?disabled=${this._busy || !q.entityId} @click=${() => this._submit(q)}>${this._busy ? this._t('adding') : this._t('add')}</button>
      </div>` : nothing}
    </div>`;
  }

  _picker() {
    const types = availableTypes(this.hass, this.config);
    return html`
      <h2>${this._t('add')}</h2>
      ${this._quickLine()}
      ${this._quick ? nothing : html`${creatableCalendars(this.hass, this.config).length ? html`<div class="or">${this._t('or_choose')}</div>` : nothing}
      <div class="types">
        ${types.map(
          (type) => html`<button class="type"
            @click=${() => (type === 'chore' ? this._openTaskMate() : (this._type = type))}
          >${this._t(LABEL_KEYS[type])}${type === 'chore' ? html`<span class="hint">${this._t('opens_taskmate')}</span>` : nothing}</button>`,
        )}
      </div>`}
      ${this._error ? html`<div class="err">${this._error}</div>` : nothing}
      <div class="actions">
        <button class="btn cancel" @click=${() => this._close()}>${this._t('cancel')}</button>
      </div>
    `;
  }

  _form() {
    const ed = this._editing;
    if (ed && this._confirmDelete) {
      return html`
        <h2>${this._t('delete_confirm')}</h2>
        <p>${ed.summary}</p>
        ${this._error ? html`<div class="err">${this._error}</div>` : nothing}
        <div class="actions">
          <button class="btn cancel" @click=${() => { this._confirmDelete = false; }} ?disabled=${this._busy}>${this._t('cancel')}</button>
          <button class="btn go" style="background:var(--error-color, #d64545)" @click=${() => this._submit()} ?disabled=${this._busy}>${this._t('delete')}</button>
        </div>`;
    }
    const body = this._type === 'todo' ? this._todoForm() : this._eventForm();
    const valid = Boolean(this._fields.title && this._fields.entityId);

    return html`
      <h2>${ed ? this._t('edit_event') : this._t(LABEL_KEYS[this._type])}</h2>
      ${body}
      ${this._error ? html`<div class="err">${this._error}</div>` : nothing}
      <div class="actions">
        ${ed && canDelete(this.hass, ed) ? html`<button class="btn del" @click=${() => { this._confirmDelete = true; }} ?disabled=${this._busy}>${this._t('delete')}</button>` : nothing}
        <button class="btn cancel" @click=${() => this._close()} ?disabled=${this._busy}>${this._t('cancel')}</button>
        <button class="btn go" @click=${() => this._submit()} ?disabled=${this._busy || !valid || (ed && !canUpdate(this.hass, ed))}>
          ${ed ? (this._busy ? this._t('saving') : this._t('save')) : (this._busy ? this._t('adding') : this._t('add'))}
        </button>
      </div>
    `;
  }

  _entitySelect(ids, label) {
    return html`
      <label>${label}</label>
      <select @change=${(e) => this._set('entityId', e.target.value)}>
        <option value="">${this._t('choose')}</option>
        ${ids.map(
          (id) => html`<option value=${id} ?selected=${this._fields.entityId === id}>
            ${this.hass.states[id]?.attributes?.friendly_name || id}
          </option>`,
        )}
      </select>
    `;
  }

  _todoForm() {
    const options = todoListOptions(this.hass, this.config);
    const blocked = options.filter((o) => !o.canCreate);
    const chosen = this._fields.entityId;
    return html`
      <label>${this._t('list')}</label>
      <select @change=${(e) => this._set('entityId', e.target.value)}>
        <option value="">${this._t('choose')}</option>
        ${options.map(
          (o) => html`<option value=${o.id} ?disabled=${!o.canCreate}>
            ${this.hass.states[o.id]?.attributes?.friendly_name || o.id}${o.canCreate ? '' : ` — ${this._t('add_in_taskmate')}`}
          </option>`,
        )}
      </select>
      ${blocked.length
        ? html`<div class="hintline">
            ${blocked.length === 1 ? this._t('list_blocked') : this._t('lists_blocked', { n: blocked.length })}
          </div>`
        : nothing}
      <label>${this._t('task')}</label>
      <input type="text" @input=${(e) => this._set('title', e.target.value)} />
      ${chosen && supportsDueDate(this.hass, chosen)
        ? html`<label>${this._t('due_optional')}</label>
            <input type="date" @input=${(e) => this._set('due', e.target.value)} />`
        : nothing}
    `;
  }

  _eventForm() {
    const f = this._fields;
    const ed = this._editing;
    return html`
      ${ed ? nothing : html`${this._quickLine()}${this._quick ? nothing : this._entitySelect(creatableCalendars(this.hass, this.config), this._t('calendar'))}`}
      ${this._quick ? nothing : html`
      <label>${this._t('event')}</label>
      <input type="text" .value=${f.title || ''} @input=${(e) => this._set('title', e.target.value)} />
      <label>${this._t('date')}</label>
      <input type="date" .value=${f.date ?? this._isoDate()}
        @input=${(e) => this._set('date', e.target.value)} />
      <div class="check">
        <input type="checkbox" id="allday" .checked=${Boolean(f.allDay)} @change=${(e) => this._set('allDay', e.target.checked)} />
        <label for="allday" style="margin:0">${this._t('all_day')}</label>
      </div>
      ${this._fields.allDay
        ? nothing
        : html`<div class="row">
            <div>
              <label>${this._t('start')}</label>
              <input type="time" .value=${f.start || ''} @input=${(e) => this._set('start', e.target.value)} />
            </div>
            <div>
              <label>${this._t('end_optional')}</label>
              <input type="time" .value=${f.end || ''} @input=${(e) => this._set('end', e.target.value)} />
            </div>
          </div>`}
      <label>${this._t('location')}</label>
      <input type="text" .value=${f.location || ''} @input=${(e) => this._set('location', e.target.value)} />
      ${this._people().length ? html`<label>${this._t('driver')}</label>
        <select @change=${(e) => this._set('driver', e.target.value)}>
          <option value="" ?selected=${!f.driver}>${this._t('nobody')}</option>
          ${this._people().map((p) => html`<option value=${p.name} ?selected=${f.driver === p.name}>${p.name}</option>`)}
        </select>` : nothing}
      <label>${this._t('notes')}</label>
      <textarea .value=${f.description || ''} @input=${(e) => this._set('description', e.target.value)}></textarea>`}
    `;
  }

}

customElements.define('family-hub-add-dialog', FamilyHubAddDialog);
