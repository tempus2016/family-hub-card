import { LitElement, html, css, nothing } from 'lit';
import { shared, personStyle } from '../styles/theme.js';
import { todayDigest, minutesUntil } from '../data/today.js';
import { formatTime, formatDate } from '../format.js';
import { t } from '../i18n.js';
import { travelMinutes, leaveTime, driverOf } from '../data/leave-by.js';
import { whereIs } from '../data/presence.js';

/**
 * A glance before leaving the house: per person, what is happening now and
 * next and how many chores are left; then today's meals and what is coming
 * up this week. Built only from data the card already loads.
 */
export class FamilyHubTodayScreen extends LitElement {
  static properties = {
    model: { attribute: false },
    now: { attribute: false },
    tz: { attribute: false },
    lang: { attribute: false },
    locale: { attribute: false },
    scheme: { attribute: false },
    countdowns: { attribute: false },
    review: { attribute: false },
    turns: { attribute: false },
    me: { attribute: false },
    leaveBy: { attribute: false },
    hass: { attribute: false },
  };

  static styles = [
    shared,
    css`
      .wrap { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; align-items: start; }
      .pcol { background: var(--tint-soft); border-radius: var(--fh-radius); padding: 14px; display: grid; gap: 10px; cursor: pointer; text-align: left; width: 100%; }
      .who { display: flex; align-items: center; gap: 10px; }
      .who .nm { font-family: var(--fh-serif); font-size: 21px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .zone { font-family: var(--fh-sans); font-size: 12.5px; color: var(--fh-text-2); white-space: nowrap; }
      .left { background: var(--tint); border-radius: var(--fh-round, 999px); padding: 3px 10px; font-size: 12.5px; font-weight: 600; white-space: nowrap; }
      .left.done { background: var(--pc); color: #fff; }
      .ev { background: var(--tint); border-radius: var(--fh-radius-s); padding: 10px 12px; outline: var(--fh-edge, none); outline-offset: -1px; }
      .ev .when { font-size: 11px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; color: var(--pc); }
      .ev .what { font-weight: 600; font-size: 16px; margin-top: 2px; }
      .ev .where { font-size: 13px; color: var(--fh-text-2); margin-top: 2px; }
      .then { font-size: 13.5px; color: var(--fh-text-2); }
      .free { font-size: 14px; color: var(--fh-text-2); padding: 6px 0; }
      .allday { display: flex; flex-wrap: wrap; gap: 6px; }
      .allday span { background: var(--tint); border-radius: var(--fh-round, 999px); padding: 3px 10px; font-size: 12.5px; }
      .side { display: grid; gap: 10px; }
      .pcol.me { outline: 3px solid var(--pc); outline-offset: -3px; }
      .box { background: var(--fh-surface); border-radius: var(--fh-radius-s); padding: 12px 14px; outline: var(--fh-edge, none); outline-offset: -1px; }
      .box .lab { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; color: var(--fh-text-3); }
      .box .lab ha-icon { --mdc-icon-size: 16px; }
      .box .it { font-weight: 600; font-size: 15px; margin-top: 4px; display: flex; gap: 8px; align-items: baseline; }
      .box .it small { font-weight: 400; color: var(--fh-text-2); font-size: 12.5px; }
      .box .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--pc); flex-shrink: 0; align-self: center; }
    `,
  ];

  constructor() {
    super();
    this.lang = 'en';
    this.scheme = 'light';
  }

  _when(e, now) {
    if (e.start <= now) return t(this.lang, 'now');
    const mins = minutesUntil(e.start, now);
    if (mins < 60) return t(this.lang, 'in_minutes', { n: mins });
    if (mins < 180) return t(this.lang, 'in_hours', { h: Math.floor(mins / 60), m: mins % 60 });
    return formatTime(e.start, this.locale, this.tz);
  }

  _where(p) {
    if (!p.person) return nothing;
    const w = whereIs(this.hass, p.person);
    if (!w.known) return nothing;
    return html`<span class="zone">${w.home ? t(this.lang, 'at_home') : w.zone || t(this.lang, 'away')}</span>`;
  }

  _leave(e, now) {
    const mins = travelMinutes(e, this.leaveBy, this.hass);
    if (mins == null || e.start <= now) return nothing;
    const driver = driverOf(e.description);
    return html` · <b>${t(this.lang, 'leave_by', { time: formatTime(leaveTime(e, mins), this.locale, this.tz) })}</b>${driver ? html` · ${driver}` : nothing}`;
  }

  _open(personId) {
    this.dispatchEvent(new CustomEvent('open-screen', { detail: { screen: 'tasks', personId }, bubbles: true, composed: true }));
  }

  render() {
    if (!this.model) return nothing;
    const now = this.now || new Date();
    const tz = this.tz || 'UTC';
    const d = todayDigest(this.model, now, tz);
    return html`<div class="wrap">
      ${d.people.map((row) => this._person(row, now))}
      <div class="side">
        <div class="box" part="side-box">
          <div class="lab"><ha-icon icon="mdi:silverware-fork-knife"></ha-icon>${t(this.lang, 'meals_today')}</div>
          ${d.meals.length ? d.meals.map((m) => html`<div class="it">${m.summary}${m.allDay ? nothing : html`<small>${formatTime(m.start, this.locale, tz)}</small>`}</div>`)
            : html`<div class="it"><small>${t(this.lang, 'nothing_planned')}</small></div>`}
        </div>
        <div class="box">
          <div class="lab"><ha-icon icon="mdi:calendar-arrow-right"></ha-icon>${t(this.lang, 'coming_up')}</div>
          ${d.upcoming.length ? d.upcoming.map((e) => html`<div class="it" style=${personStyle(e.person.color, this.scheme)}>
              <span class="dot"></span>${e.summary}
              <small>${formatDate(e.start, this.locale, tz, { weekday: 'short' })}${e.allDay ? nothing : html` ${formatTime(e.start, this.locale, tz)}`}</small>
            </div>`)
            : html`<div class="it"><small>${t(this.lang, 'nothing_planned')}</small></div>`}
        </div>
        ${this.review?.length ? html`<div class="box">
          <div class="lab"><ha-icon icon="mdi:calendar-check-outline"></ha-icon>${t(this.lang, 'this_week')}</div>
          ${this.review.map((r) => html`<div class="it" style=${personStyle(r.person.color, this.scheme)}><span class="dot"></span>${r.person.name}
            <small>${r.done} ${t(this.lang, 'review_done')}${r.stars ? ` · ⭐ ${r.stars}` : ''}${r.streak > 1 ? ` · ${t(this.lang, 'streak_days', { n: r.streak })}` : ''}</small></div>`)}
        </div>` : nothing}
        ${this.turns?.length ? html`<div class="box">
          <div class="lab"><ha-icon icon="mdi:rotate-3d-variant"></ha-icon>${t(this.lang, 'whose_turn')}</div>
          ${this.turns.map((r) => html`<div class="it" style=${r.now?.color ? personStyle(r.now.color, this.scheme) : ''}>
            <ha-icon icon=${r.icon} style="--mdc-icon-size:18px;color:var(--pc, var(--fh-text-2))"></ha-icon>${r.name}
            <b>${r.now?.name || r.nowName}</b><small>${t(this.lang, 'turn_next', { name: r.next?.name || r.nextName })}</small>
          </div>`)}
        </div>` : nothing}
        ${this.countdowns?.length ? html`<div class="box">
          <div class="lab"><ha-icon icon="mdi:timer-sand"></ha-icon>${t(this.lang, 'countdowns')}</div>
          ${this.countdowns.map((c) => html`<div class="it" style=${c.color ? personStyle(c.color, this.scheme) : ''}>
            ${c.icon ? html`<ha-icon icon=${c.icon}></ha-icon>` : nothing}${c.name}
            <small>${c.days === 0 ? t(this.lang, 'today') : c.days === 1 ? t(this.lang, 'one_day_to_go') : `${c.days} ${t(this.lang, 'days_to_go')}`}</small>
          </div>`)}
        </div>` : nothing}
      </div>
    </div>`;
  }

  _person({ person: p, current, next, allDay, left, total }, now) {
    const first = current || next[0];
    const then = current ? next[0] : next[1];
    return html`<button part="person-card" class="pcol ${p.id === this.me ? 'me' : ''}" style=${personStyle(p.color, this.scheme)} data-person=${p.id} @click=${() => this._open(p.id)}>
      <div class="who">
        <span class="av">${p.picture ? html`<img src=${p.picture} alt="" />` : p.icon ? html`<ha-icon icon=${p.icon}></ha-icon>` : p.initials}</span>
        <span class="nm">${p.id === this.me ? t(this.lang, 'hi_name', { name: p.name }) : p.name}</span>
        ${this._where(p)}
        ${total ? html`<span class="left ${left ? '' : 'done'}">${left ? t(this.lang, 'n_left', { n: left }) : t(this.lang, 'all_done')}</span>` : nothing}
      </div>
      ${allDay.length ? html`<div class="allday">${allDay.map((e) => html`<span>${e.summary}</span>`)}</div>` : nothing}
      ${first ? html`<div class="ev">
          <div class="when">${this._when(first, now)}</div>
          <div class="what">${first.summary}${current && current.end ? html` <span class="faint">· ${t(this.lang, 'until', { time: formatTime(current.end, this.locale, this.tz) })}</span>` : nothing}</div>
          ${first.location ? html`<div class="where">${first.location}${this._leave(first, now)}</div>` : nothing}
        </div>`
        : html`<div class="free">${t(this.lang, 'free_today')}</div>`}
      ${then ? html`<div class="then">${t(this.lang, 'then', { what: then.summary, time: formatTime(then.start, this.locale, this.tz) })}</div>` : nothing}
    </button>`;
  }
}

customElements.define('family-hub-today-screen', FamilyHubTodayScreen);
