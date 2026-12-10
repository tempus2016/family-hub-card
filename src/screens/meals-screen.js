import { LitElement, html, css, nothing } from 'lit';
import { shared } from '../styles/theme.js';
import { mealWeek, mealName, ingredients } from '../data/meals.js';
import { localIso } from '../data/forecast.js';
import { formatDate } from '../format.js';
import { t } from '../i18n.js';

const SLOT_ICONS = { breakfast: 'mdi:coffee-outline', lunch: 'mdi:food-apple-outline', dinner: 'mdi:silverware-fork-knife' };

/**
 * The week's meals by slot. Tap an empty slot to plan it (typed, or one tap
 * on a favourite); tap a meal to remove it or send its ingredients to the
 * shopping list. Everything is events on the meals calendar.
 */
export class FamilyHubMealsScreen extends LitElement {
  static properties = {
    meals: { attribute: false },
    days: { attribute: false },
    now: { attribute: false },
    tz: { attribute: false },
    lang: { attribute: false },
    locale: { attribute: false },
    slots: { attribute: false },
    favourites: { attribute: false },
    canAdd: { attribute: false },
    canRemove: { attribute: false },
    shopping: { attribute: false },
    _open: { state: true },
    _text: { state: true },
  };

  static styles = [
    shared,
    css`
      .top { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
      .top h2 { font-family: var(--fh-serif); font-weight: 400; font-size: 24px; margin: 0; flex: 1; }
      .btn { border: none; font: inherit; font-size: 14px; font-weight: 600; background: var(--fh-surface); color: var(--fh-text); border-radius: var(--fh-round, 999px); padding: 8px 16px; cursor: pointer; min-height: 40px; display: inline-flex; align-items: center; gap: 6px; }
      .btn ha-icon { --mdc-icon-size: 18px; }
      .btn.go { background: var(--fh-fab); color: #fff; }
      .btn.del { color: var(--fh-today); }
      .grid { display: grid; gap: 8px; }
      .row { display: grid; grid-template-columns: 92px repeat(var(--n), minmax(0, 1fr)); gap: 8px; align-items: stretch; }
      .dl { display: flex; flex-direction: column; justify-content: center; font-family: var(--fh-serif); font-size: 19px; line-height: 1.1; }
      .dl small { font-family: var(--fh-sans); font-size: 12px; color: var(--fh-text-2); }
      .row.today .dl { color: var(--fh-today); }
      .heads { font-size: 12px; font-weight: 600; color: var(--fh-text-2); text-transform: uppercase; letter-spacing: .06em; }
      .heads span { display: flex; align-items: center; gap: 6px; }
      .heads ha-icon { --mdc-icon-size: 16px; }
      .slot { border: none; font: inherit; text-align: left; background: var(--fh-surface); color: var(--fh-text); border-radius: var(--fh-radius-s); padding: 12px 14px; min-height: 52px; cursor: pointer; outline: var(--fh-edge, none); outline-offset: -1px; display: flex; flex-direction: column; justify-content: center; gap: 2px; }
      .slot.full { background: color-mix(in srgb, #f28c3a 18%, var(--fh-page)); }
      .slot .nm { font-weight: 600; font-size: 15px; }
      .slot.empty { background: none; border: 1.5px dashed var(--fh-line); color: var(--fh-text-3); font-size: 14px; }
      .slot.sel { outline: 2px solid var(--fh-fab); }
      .row.narrow { grid-template-columns: 1fr; }
      .panel { margin-top: 14px; background: var(--fh-surface); border-radius: var(--fh-radius); padding: 14px 16px; display: grid; gap: 10px; }
      .panel .ttl { font-weight: 600; }
      .panel input { min-height: 44px; border-radius: 10px; border: 1px solid var(--fh-line); background: var(--fh-page); color: var(--fh-text); font: inherit; font-size: 16px; padding: 0 12px; }
      .favs { display: flex; flex-wrap: wrap; gap: 8px; }
      .favs .lab { width: 100%; font-size: 12px; font-weight: 600; color: var(--fh-text-2); text-transform: uppercase; letter-spacing: .06em; }
      .fav { border: none; font: inherit; font-size: 14px; background: var(--fh-page); color: var(--fh-text); border-radius: var(--fh-round, 999px); padding: 8px 14px; cursor: pointer; min-height: 40px; }
      .acts { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
      .ing { font-size: 13px; color: var(--fh-text-2); }
      @media (max-width: 640px) { .row { grid-template-columns: 64px repeat(var(--n), minmax(0, 1fr)); } .heads { font-size: 10px; letter-spacing: 0; } .heads ha-icon { display: none; } }
    `,
  ];

  constructor() {
    super();
    this.lang = 'en';
    this.slots = ['breakfast', 'lunch', 'dinner'];
    this.favourites = [];
    this._open = null;
    this._text = '';
  }

  _emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  _pick(day, slot, meal = null) {
    const key = `${localIso(day.date, this.tz)}|${slot}`;
    this._open = this._open?.key === key ? null : { key, date: localIso(day.date, this.tz), slot, meal };
    this._text = '';
  }

  _add(title) {
    const name = String(title || '').trim();
    if (!name || !this._open) return;
    this._emit('meal-add', { date: this._open.date, slot: this._open.slot, title: name });
    this._open = null;
    this._text = '';
  }

  render() {
    const tz = this.tz || 'UTC';
    const week = mealWeek(this.meals || [], this.days || [], tz, this.slots);
    const all = week.flatMap((w) => Object.values(w.slots).flat());
    const shop = this.shopping && all.some((m) => ingredients(m).length);
    return html`
      <div class="top">
        <h2>${t(this.lang, 'meals')}</h2>
        ${shop ? html`<button class="btn" @click=${() => this._emit('meal-shop', { items: all.flatMap(ingredients) })}>
          <ha-icon icon="mdi:cart-plus"></ha-icon>${t(this.lang, 'add_ingredients')}</button>` : nothing}
      </div>
      <div class="grid" style=${`--n:${this.slots.length}`}>
        ${this.slots.length > 1 ? html`<div class="row heads"><span></span>${this.slots.map((s) => html`<span><ha-icon icon=${SLOT_ICONS[s]}></ha-icon>${t(this.lang, s)}</span>`)}</div>` : nothing}
        ${week.map(({ day, slots }) => html`<div class="row ${day.isToday ? 'today' : ''}">
          <div class="dl">${formatDate(day.date, this.locale, tz, { weekday: 'short' })}<small>${formatDate(day.date, this.locale, tz, { day: 'numeric', month: 'short' })}</small></div>
          ${this.slots.map((s) => this._slot(day, s, slots[s]))}
        </div>`)}
      </div>
      ${this._panel()}
    `;
  }

  _slot(day, slot, meals) {
    const sel = this._open?.key === `${localIso(day.date, this.tz)}|${slot}`;
    if (!meals.length) {
      return html`<button class="slot empty ${sel ? 'sel' : ''}" ?disabled=${!this.canAdd} @click=${() => this._pick(day, slot)}>
        ${this.canAdd ? `+ ${t(this.lang, 'plan_meal')}` : ''}</button>`;
    }
    return html`<button class="slot full ${sel ? 'sel' : ''}" @click=${() => this._pick(day, slot, meals[0])}>
      ${meals.map((m) => html`<span class="nm">${mealName(m.summary)}</span>`)}
    </button>`;
  }

  _panel() {
    const o = this._open;
    if (!o) return nothing;
    if (o.meal) {
      const ing = ingredients(o.meal);
      return html`<div class="panel">
        <div class="ttl">${mealName(o.meal.summary)}</div>
        ${ing.length ? html`<div class="ing">${ing.join(' · ')}</div>` : nothing}
        <div class="acts">
          ${this.shopping && ing.length ? html`<button class="btn" @click=${() => { this._emit('meal-shop', { items: ing }); this._open = null; }}><ha-icon icon="mdi:cart-plus"></ha-icon>${t(this.lang, 'add_ingredients')}</button>` : nothing}
          ${this.canRemove?.(o.meal) ? html`<button class="btn del" @click=${() => { this._emit('meal-remove', { event: o.meal }); this._open = null; }}>${t(this.lang, 'delete')}</button>` : nothing}
          <button class="btn" @click=${() => { this._open = null; }}>${t(this.lang, 'cancel')}</button>
        </div>
      </div>`;
    }
    return html`<div class="panel">
      <div class="ttl">${t(this.lang, o.slot)} · ${formatDate(new Date(`${o.date}T12:00:00Z`), this.locale, 'UTC', { weekday: 'long', day: 'numeric', month: 'short' })}</div>
      <input type="text" placeholder=${t(this.lang, 'meal_hint')} .value=${this._text}
        @input=${(e) => { this._text = e.target.value; }}
        @keydown=${(e) => { if (e.key === 'Enter') this._add(this._text); }} />
      ${this.favourites?.length ? html`<div class="favs"><span class="lab">${t(this.lang, 'favourites')}</span>
        ${this.favourites.map((f) => html`<button class="fav" @click=${() => this._add(f)}>${f}</button>`)}</div>` : nothing}
      <div class="acts">
        <button class="btn" @click=${() => { this._open = null; }}>${t(this.lang, 'cancel')}</button>
        <button class="btn go" ?disabled=${!this._text.trim()} @click=${() => this._add(this._text)}>${t(this.lang, 'add')}</button>
      </div>
    </div>`;
  }
}

customElements.define('family-hub-meals-screen', FamilyHubMealsScreen);
