import { LitElement, html, css, nothing } from 'lit';
import { shared, personStyle } from '../styles/theme.js';
import { rewardsFor, claimReward } from '../data/rewards-source.js';
import { logFailure } from '../data/log.js';
import { t } from '../i18n.js';
import { weekReview, pace, goalProgress, money } from '../data/review.js';

/**
 * TaskMate's reward catalogue for one child at a time. Redeem asks for a
 * second tap within four seconds, then files a claim for a parent to approve.
 */
export class FamilyHubRewardsScreen extends LitElement {
  static properties = {
    hass: { attribute: false },
    model: { attribute: false },
    rewardsEntity: { attribute: false },
    lang: { attribute: false },
    scheme: { attribute: false },
    activity: { attribute: false },
    goals: { attribute: false },
    starValue: { attribute: false },
    currency: { attribute: false },
    locale: { attribute: false },
    now: { attribute: false },
    tz: { attribute: false },
    weekStart: { attribute: false },
    showReview: { attribute: false },
    _child: { state: true },
    _armed: { state: true },
    _error: { state: true },
  };

  static styles = [
    shared,
    css`
      .toolbar { display: flex; align-items: center; gap: 12px; padding: 2px 0 14px; flex-wrap: wrap; }
      .toolbar .avs { display: flex; gap: 6px; }
      .toolbar .av { cursor: pointer; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
      .rw { background: var(--fh-surface); outline: var(--fh-edge, none); outline-offset: -1px; border-radius: var(--fh-radius); padding: 20px 18px 16px; text-align: center; }
      .rw.off { opacity: .5; }
      .rw .hero { color: var(--pc); }
      .rw .hero ha-icon { --mdc-icon-size: 56px; }
      .rw .t { font-family: var(--fh-serif); font-size: 21px; margin: 8px 0 12px; }
      .rw .bar { height: 32px; border-radius: var(--fh-round, 999px); background: var(--tint-soft); position: relative; overflow: hidden; display: grid; place-items: center; font-weight: 600; font-size: 14px; }
      .rw .bar i { position: absolute; inset: 0 auto 0 0; width: var(--pct); background: var(--tint); }
      .rw .bar span { position: relative; display: inline-flex; gap: 6px; align-items: center; }
      .rw .bar ha-icon { --mdc-icon-size: 16px; color: var(--fh-star); }
      .rw .go { margin-top: 10px; background: var(--pc); color: #fff; border-radius: var(--fh-round, 999px); min-height: var(--fh-touch); padding: 0 18px; font-weight: 600; font-size: 13.5px; }
      .rw .go.armed { background: var(--fh-today); }
      .rw .req { margin-top: 12px; font-size: 13px; color: var(--fh-text-2); font-weight: 500; }
      .rw .pin { margin-top: 8px; border: none; background: none; font: inherit; font-size: 12.5px; color: var(--fh-text-2); cursor: pointer; min-height: 36px; display: inline-flex; align-items: center; gap: 4px; }
      .rw .pin ha-icon { --mdc-icon-size: 16px; }
      .rw.goal { box-shadow: inset 0 0 0 2px var(--pc); }
      .rw.goal .pin { color: var(--pc); font-weight: 600; }
      .goalcard { display: flex; align-items: center; gap: 20px; background: var(--tint-soft); border-radius: var(--fh-radius); padding: 16px 20px; margin-bottom: 18px; outline: var(--fh-edge, none); outline-offset: -1px; }
      .ring { --size: 84px; width: var(--size); height: var(--size); border-radius: 50%; background: conic-gradient(var(--pc) var(--pct), var(--tint) 0); display: grid; place-items: center; flex-shrink: 0; }
      .ring span { width: calc(var(--size) - 18px); height: calc(var(--size) - 18px); border-radius: 50%; background: var(--fh-page); display: grid; place-items: center; font-weight: 700; font-size: 18px; }
      .goalcard .lab { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--pc); }
      .goalcard .gn { font-family: var(--fh-serif); font-size: 24px; margin: 2px 0 4px; }
      .goalcard .gs { font-size: 14px; color: var(--fh-text-2); }
      .review { margin-top: 22px; background: var(--fh-surface); border-radius: var(--fh-radius); padding: 16px 20px; max-width: 760px; outline: var(--fh-edge, none); outline-offset: -1px; }
      .review h3 { font-family: var(--fh-serif); font-weight: 400; font-size: 22px; margin: 0 0 10px; }
      .review .r { display: grid; grid-template-columns: 36px 1fr auto auto; gap: 12px; align-items: center; padding: 6px 0; }
      .review .r .av { width: 32px; height: 32px; font-size: 13px; }
      .review .r .n { font-weight: 600; }
      .review .r .v { font-size: 14px; color: var(--fh-text-2); white-space: nowrap; }
      .review .r .v b { color: var(--fh-text); }
      .review .line { margin-top: 10px; font-size: 14.5px; color: var(--fh-text-2); }
      .err { color: var(--error-color, #d64545); font-size: 13px; margin-top: 10px; }
    `,
  ];

  constructor() {
    super();
    this.lang = 'en';
    this.scheme = 'light';
    this._child = null;
    this._armed = null;
    this._error = '';
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._armTimer);
  }

  _children() {
    return (this.model?.people || []).filter((p) => p.taskmateChildId && !p.shared);
  }

  _selected() {
    const kids = this._children();
    return kids.find((p) => p.id === this._child) || kids[0] || null;
  }

  async _redeem(reward, person) {
    if (this._armed !== reward.id) {
      this._armed = reward.id;
      clearTimeout(this._armTimer);
      this._armTimer = setTimeout(() => { this._armed = null; }, 4000);
      return;
    }
    clearTimeout(this._armTimer);
    this._armed = null;
    this._error = '';
    try {
      await claimReward(this.hass, reward.id, person.taskmateChildId);
    } catch (err) {
      logFailure(`reward:${reward.id}`, `could not claim ${reward.name}`, err);
      this._error = err?.message || String(err);
    }
  }

  render() {
    const kids = this._children();
    const person = this._selected();
    if (!person) return html`<div class="empty"><h2>${t(this.lang, 'rewards')}</h2>${t(this.lang, 'no_rewards')}</div>`;
    const rewards = rewardsFor(this.hass, this.rewardsEntity, person);
    return html`
      <div class="toolbar">
        <div class="avs">
          ${kids.map((p) => html`<button class="av ${p.id === person.id ? '' : 'off'}" style=${personStyle(p.color, this.scheme)} title=${p.name}
              @click=${() => { this._child = p.id; this._armed = null; }}>${p.picture ? html`<img src=${p.picture} alt="" />` : p.initials}</button>`)}
        </div>
        <span class="muted">${person.name} · ⭐ ${t(this.lang, 'balance', { n: person.points?.balance ?? 0 })}${this._money(person.points?.balance)}</span>
      </div>
      ${this._goal(rewards, person)}
      ${rewards.length ? html`<div class="grid">${rewards.map((r) => this._card(r, person))}</div>`
        : html`<div class="empty">${t(this.lang, 'no_rewards')}</div>`}
      ${this._error ? html`<div class="err">${this._error}</div>` : nothing}
      ${this.showReview ? this._review(kids) : nothing}
    `;
  }

  _money(stars) {
    const m = money(stars, this.starValue, this.currency || this.hass?.config?.currency, this.locale?.language);
    return m ? ` · ${m}` : '';
  }

  _goalId(person) {
    return this.goals?.[person.taskmateChildId] || null;
  }

  _setGoal(person, rewardId) {
    this.dispatchEvent(new CustomEvent('set-goal', { detail: { childId: person.taskmateChildId, rewardId }, bubbles: true, composed: true }));
  }

  _goal(rewards, person) {
    const r = rewards.find((x) => x.id === this._goalId(person));
    if (!r) return nothing;
    const g = goalProgress(r.cost, r.balance, pace(this.activity, person.taskmateChildId, this.now || new Date(), this.tz || 'UTC'));
    return html`<div class="goalcard" style=${personStyle(person.color, this.scheme)}>
      <div class="ring" style="--pct:${g.pct}%"><span>${g.pct}%</span></div>
      <div>
        <div class="lab">${t(this.lang, 'goal_of', { name: person.name })}</div>
        <div class="gn">${r.name}</div>
        <div class="gs">${t(this.lang, 'goal_stars', { have: Math.min(r.balance, r.cost), cost: r.cost })}${g.toGo ? ` · ${t(this.lang, 'to_go', { n: g.toGo })}` : ''}</div>
        <div class="gs">${g.toGo === 0 ? t(this.lang, 'goal_reached') : g.days == null ? '' : g.days === 1 ? t(this.lang, 'about_one_day') : t(this.lang, 'about_days', { n: g.days })}</div>
      </div>
    </div>`;
  }

  _review(kids) {
    const rows = weekReview(kids, this.activity, this.now || new Date(), this.tz || 'UTC', this.weekStart);
    if (!rows.length) return nothing;
    const best = rows.reduce((a, b) => (b.streak > (a?.streak || 0) ? b : a), null);
    return html`<div class="review">
      <h3>${t(this.lang, 'this_week')}</h3>
      ${rows.map((r) => html`<div class="r" style=${personStyle(r.person.color, this.scheme)}>
        <span class="av">${r.person.picture ? html`<img src=${r.person.picture} alt="" />` : r.person.initials}</span>
        <span class="n">${r.person.name}</span>
        <span class="v"><b>${r.done}</b> ${t(this.lang, 'review_done')}</span>
        <span class="v">${r.stars ? html`⭐ <b>${r.stars}</b>` : t(this.lang, 'no_stars')}</span>
      </div>`)}
      ${best && best.streak > 1 ? html`<div class="line">${t(this.lang, 'review_streak', { name: best.person.name, n: best.streak })}</div>` : nothing}
    </div>`;
  }

  _card(r, person) {
    const canRedeem = r.affordable && r.available && !r.pending;
    const armed = this._armed === r.id;
    const goal = this._goalId(person) === r.id;
    return html`<div class="rw ${r.available ? '' : 'off'} ${goal ? 'goal' : ''}" style=${personStyle(person.color, this.scheme)}>
      <div class="hero"><ha-icon icon=${r.icon}></ha-icon></div>
      <div class="t">${r.name}</div>
      <div class="bar" style="--pct:${r.pct}%"><i></i><span><ha-icon icon="mdi:star"></ha-icon>${Math.min(r.balance, r.cost)}/${r.cost}</span></div>
      ${r.pending ? html`<div class="req">${t(this.lang, 'requested')}</div>` : nothing}
      ${canRedeem ? html`<button class="go ${armed ? 'armed' : ''}" @click=${() => this._redeem(r, person)}>${armed ? t(this.lang, 'tap_again') : t(this.lang, 'redeem')}</button>` : nothing}
      <div><button class="pin" @click=${() => this._setGoal(person, goal ? null : r.id)}>
        <ha-icon icon=${goal ? 'mdi:flag' : 'mdi:flag-outline'}></ha-icon>${goal ? t(this.lang, 'my_goal') : t(this.lang, 'make_goal')}</button></div>
    </div>`;
  }
}

customElements.define('family-hub-rewards-screen', FamilyHubRewardsScreen);
