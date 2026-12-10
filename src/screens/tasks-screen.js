import { LitElement, html, css, nothing } from 'lit';
import { shared, personStyle } from '../styles/theme.js';
import { groupTasks, dayPart } from '../data/day-parts.js';
import { progressOf } from '../data/tasks.js';
import { TickController, renderTick, renderBadge } from '../views/tick-controller.js';
import { t } from '../i18n.js';

const PERIODS = [
  ['morning', 'mdi:weather-sunset-up'],
  ['afternoon', 'mdi:white-balance-sunny'],
  ['evening', 'mdi:weather-night'],
  ['chores', 'mdi:broom'],
];

/**
 * Skylight's task board: one tinted column per person, four period rings,
 * then hero tiles the child taps. People with no points (adults, usually)
 * get the denser one-line tiles Skylight uses on its smaller screens.
 */
export class FamilyHubTasksScreen extends LitElement {
  static properties = {
    model: { attribute: false },
    now: { attribute: false },
    tz: { attribute: false },
    lang: { attribute: false },
    scheme: { attribute: false },
    isToday: { attribute: false },
    hideCompleted: { attribute: false },
    confirmWindow: { attribute: false },
    readOnly: { attribute: false },
    waiting: { attribute: false },
    week: { attribute: false },
    goals: { attribute: false },
    money: { attribute: false },
  };

  static styles = [
    shared,
    css`
      .bar { display: flex; gap: 8px; flex-wrap: wrap; margin: 0 0 12px; }
      .wait { display: inline-flex; align-items: center; gap: 8px; min-height: var(--fh-touch, 44px); padding: 0 16px; border-radius: var(--fh-round, 999px); background: var(--fh-surface); color: var(--fh-text); font-weight: 600; font-size: 14px; outline: var(--fh-edge, none); }
      .wait ha-icon { --mdc-icon-size: 20px; color: var(--fh-star); }
      .cols { display: grid; grid-template-columns: repeat(var(--cols, 4), minmax(0, 1fr)); gap: 14px; align-items: start; }
      .pcol { background: var(--tint-soft); border-radius: var(--fh-radius); padding: 16px 14px 14px; }
      .ph { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; align-items: center; }
      .ph .nm { font-family: var(--fh-serif); font-size: 24px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ph .pills { grid-column: 2; display: flex; gap: 8px; flex-wrap: wrap; }
      .mini { background: var(--tint); border-radius: var(--fh-round, 999px); padding: 4px 10px; font-size: 12.5px; font-weight: 500; display: inline-flex; gap: 6px; align-items: center; }
      .ring { width: 12px; height: 12px; border-radius: 50%; background: conic-gradient(var(--pc) var(--pct), var(--tint-strong) 0); }
      .periods { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 14px 0 6px; }
      .per { display: flex; flex-direction: column; align-items: center; gap: 5px; font-size: 11px; color: var(--fh-text-2); }
      .per .c { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; background: var(--fh-page); box-shadow: inset 0 0 0 2px var(--tint-strong); position: relative; color: var(--pc); }
      .per .c ha-icon { --mdc-icon-size: 22px; }
      .per .c::before { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(var(--pc) var(--pct, 0%), transparent 0); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px)); mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px)); }
      .per.faded { opacity: .45; }
      .per.now { color: var(--fh-text); font-weight: 600; }
      .tile { background: var(--tint); outline: var(--fh-edge, none); outline-offset: -1px; border-radius: var(--fh-radius-s); padding: 12px 12px 10px; margin-bottom: 8px; display: grid; grid-template-columns: 1fr auto; align-items: end; gap: 6px; }
      .tile .hero { grid-column: 1 / -1; text-align: center; padding: 4px 0 6px; color: var(--pc); }
      .tile .hero ha-icon { --mdc-icon-size: 44px; }
      .tile .n { font-weight: 600; font-size: 15px; }
      .tile .stars { background: var(--fh-page); border-radius: var(--fh-round, 999px); padding: 2px 8px; font-size: 12px; display: inline-flex; gap: 4px; align-items: center; margin-top: 4px; width: max-content; }
      .tile .stars ha-icon { --mdc-icon-size: 14px; color: var(--fh-star); }
      .tile.done { background: var(--tint-strong); }
      .tile.done .n { text-decoration: line-through; opacity: .75; }
      .tile .tap { margin: -8px -8px -8px 0; }
      .tile.compact { grid-template-columns: auto 1fr auto; align-items: center; padding: 10px 12px; }
      .tile.compact .hero { grid-column: auto; padding: 0; }
      .tile.compact .hero ha-icon { --mdc-icon-size: 26px; }
      .tile .badge { grid-column: 1 / -1; }
      .toolbar { display: flex; align-items: center; gap: 12px; padding: 2px 0 14px; }
      .cols[data-cols='1'] .pcol { margin-bottom: 4px; }
      .goal { grid-column: 2; display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--fh-text-2); margin-top: 2px; min-width: 0; }
      .goal ha-icon { --mdc-icon-size: 14px; color: var(--pc); flex-shrink: 0; }
      .goal .gn { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 40%; }
      .goal .gb { flex: 1; height: 6px; border-radius: 3px; background: var(--tint); overflow: hidden; min-width: 30px; }
      .goal .gb i { display: block; height: 100%; background: var(--pc); }
      .goal .gt { white-space: nowrap; font-weight: 600; color: var(--fh-text); }
      .streak ha-icon { --mdc-icon-size: 14px; color: var(--fh-today); }
      .week { grid-column: 2; display: flex; gap: 5px; margin-top: 4px; align-items: center; }
      .week .d { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 9.5px; color: var(--fh-text-3); }
      .week .d i { width: 13px; height: 13px; border-radius: 50%; background: var(--tint); display: block; }
      .week .d.on i { background: var(--pc); }
      .week .d.today i { box-shadow: 0 0 0 2px var(--fh-page), 0 0 0 3.5px var(--pc); }
      .alldone { position: relative; overflow: hidden; text-align: center; background: var(--tint); border-radius: var(--fh-radius-s); padding: 18px 12px 16px; margin: 10px 0 12px; display: grid; justify-items: center; gap: 6px; }
      .alldone .big { font-family: var(--fh-serif); font-size: 24px; line-height: 1.15; }
      .alldone .stats { font-size: 13.5px; color: var(--fh-text-2); }
      .alldone .medal { width: 52px; height: 52px; border-radius: 50%; background: var(--pc); color: #fff; display: grid; place-items: center; }
      .alldone .medal ha-icon { --mdc-icon-size: 30px; }
      .confetti i { position: absolute; top: -12px; width: 8px; height: 14px; border-radius: 2px; opacity: 0; animation: fh-fall 2.6s ease-in forwards; }
      @keyframes fh-fall { 0% { opacity: 1; transform: translateY(0) rotate(0); } 100% { opacity: 0; transform: translateY(190px) rotate(540deg); } }
      .alldone.pop .medal { animation: fh-pop .6s cubic-bezier(.3,1.6,.5,1) both; }
      @keyframes fh-pop { from { transform: scale(.3); } to { transform: scale(1); } }
    `,
  ];

  constructor() {
    super();
    this.lang = 'en';
    this.scheme = 'light';
    this.isToday = true;
    this.hideCompleted = false;
    this._cols = 4;
    this.ticks = new TickController(this);
    // Who was all-done at the last model, so finishing is celebrated once,
    // when it happens, and not every time the card is opened afterwards.
    this._wasDone = new Map();
    this._party = new Set();
  }

  willUpdate(changed) {
    if (!changed.has('model') || !this.model) return;
    for (const p of this.model.people) {
      if (p.shared || p.hidden) continue;
      const { done, total } = progressOf(p);
      const all = this.isToday !== false && total > 0 && done === total;
      const was = this._wasDone.get(p.id);
      if (all && was === false) {
        this._party.add(p.id);
        this.dispatchEvent(new CustomEvent('all-done', { detail: { personId: p.id }, bubbles: true, composed: true }));
        setTimeout(() => { this._party.delete(p.id); this.requestUpdate(); }, 3200);
      }
      this._wasDone.set(p.id, all);
    }
  }

  connectedCallback() {
    super.connectedCallback();
    this._ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      const cols = w < 520 ? 1 : w < 760 ? 2 : w < 1040 ? 3 : 4;
      if (cols !== this._cols) { this._cols = cols; this.requestUpdate(); }
    });
    this._ro.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._ro?.disconnect();
  }

  render() {
    if (!this.model) return nothing;
    const people = this.model.people.filter((p) => !p.shared && !p.hidden);
    const nowPart = this.isToday ? dayPart(this.now || new Date(), this.tz || 'UTC') : null;
    return html`${this.waiting ? html`<div class="bar"><button class="wait" @click=${() => this.dispatchEvent(new CustomEvent('open-approvals'))}>
        <ha-icon icon="mdi:account-clock"></ha-icon>${t(this.lang, 'waiting_n', { n: this.waiting })}</button></div>` : nothing}
      <div class="cols" style="--cols:${Math.min(this._cols, people.length || 1)}" data-cols=${this._cols}>
      ${people.map((p) => this._column(p, nowPart))}
    </div>`;
  }

  _avatar(p) {
    if (p.picture) return html`<span class="av lg"><img src=${p.picture} alt="" /></span>`;
    if (p.icon) return html`<span class="av lg"><ha-icon icon=${p.icon}></ha-icon></span>`;
    return html`<span class="av lg">${p.initials}</span>`;
  }

  /** The pinned savings goal under the name: a thin bar and stars to go. */
  _goal(p) {
    const g = this.goals?.[p.id];
    if (!g) return nothing;
    return html`<div class="goal" title=${g.name}>
      <ha-icon icon="mdi:flag"></ha-icon><span class="gn">${g.name}</span>
      <span class="gb"><i style="width:${g.pct}%"></i></span>
      <span class="gt">${g.toGo ? t(this.lang, 'to_go', { n: g.toGo }) : t(this.lang, 'goal_reached')}</span>
    </div>`;
  }

  _column(p, nowPart) {
    const { done, total, pct } = progressOf(p);
    const groups = groupTasks(p, this.tz || 'UTC');
    const compact = !p.points;
    const perPct = (k) => { const l = groups[k]; return l.length ? Math.round((l.filter((x) => x.done).length / l.length) * 100) : 0; };
    return html`<div class="pcol" style=${personStyle(p.color, this.scheme)}>
      <div class="ph">
        ${this._avatar(p)}
        <span class="nm">${p.name}</span>
        <div class="pills">
          <span class="mini"><span class="ring" style="--pct:${pct}%"></span>✓ ${done}/${total}</span>
          ${p.points?.balance != null ? html`<span class="mini"><ha-icon icon="mdi:star" style="--mdc-icon-size:14px;color:var(--fh-star)"></ha-icon>${p.points.balance}${this.money?.(p.points.balance) ? html` · ${this.money(p.points.balance)}` : nothing}</span>` : nothing}
          ${p.points?.streak > 0 ? html`<span class="mini streak" title=${t(this.lang, 'streak_days', { n: p.points.streak })}><ha-icon icon="mdi:fire"></ha-icon>${p.points.streak}</span>` : nothing}
        </div>
        ${this._week(p)}
        ${this._goal(p)}
      </div>
      ${total > 0 && done === total && this.isToday !== false ? this._allDone(p, done) : nothing}
      <div class="periods">
        ${PERIODS.map(([k, icon]) => html`<div class="per ${k === nowPart ? 'now' : ''} ${groups[k].length ? '' : 'faded'}">
          <span class="c" style="--pct:${perPct(k)}%"><ha-icon icon=${icon}></ha-icon></span>${t(this.lang, k)}
        </div>`)}
      </div>
      ${(p.failures || []).length ? html`<div class="notice">${t(this.lang, 'cant_read', { entities: p.failures.join(', ') })}</div>` : nothing}
      ${PERIODS.filter(([k]) => groups[k].some((x) => !(this.hideCompleted && x.done))).map(([k]) => html`
        <div class="sec">${t(this.lang, k)}</div>
        ${groups[k].filter((x) => !(this.hideCompleted && x.done)).map((task) => this._tile(p, task, compact))}
      `)}
      ${total === 0 ? html`<div class="empty">${t(this.lang, 'no_tasks')}</div>` : nothing}
    </div>`;
  }

  /** Seven dots: the days this week this person completed anything. */
  _week(p) {
    const counts = this.week?.byChild?.[p.taskmateChildId];
    if (!counts) return nothing;
    const letter = (iso) => new Intl.DateTimeFormat(this.lang, { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    const last = this.week.days.length - 1;
    return html`<div class="week" aria-label=${t(this.lang, 'week_dots')}>
      ${this.week.days.map((iso, i) => html`<span class="d ${counts[i] > 0 ? 'on' : ''} ${i === last ? 'today' : ''}" title=${iso}><i></i>${letter(iso)}</span>`)}
    </div>`;
  }

  _allDone(p, done) {
    const party = this._party.has(p.id);
    const stars = (p.tasks || []).filter((x) => x.done).reduce((n, x) => n + (Number(x.stars) || 0), 0);
    const colours = ['var(--pc)', 'var(--fh-star)', 'var(--fh-fab)', 'var(--fh-today)'];
    return html`<div class="alldone ${party ? 'pop' : ''}" data-alldone=${p.id}>
      ${party ? html`<span class="confetti">${Array.from({ length: 14 }, (_, i) => html`<i style="left:${(i * 37) % 96}%;background:${colours[i % 4]};animation-delay:${(i % 5) * 0.12}s"></i>`)}</span>` : nothing}
      <span class="medal"><ha-icon icon="mdi:trophy"></ha-icon></span>
      <span class="big">${t(this.lang, 'all_done_name', { name: p.name })}</span>
      <span class="stats">${t(this.lang, 'all_done_count', { n: done })}${stars ? html` · ${t(this.lang, 'stars_today', { n: stars })}` : nothing}</span>
    </div>`;
  }

  _tile(p, task, compact) {
    const pending = this.ticks.isPending(p.id, task.id);
    const done = task.done || pending;
    return html`<div class="tile ${done ? 'done' : ''} ${compact ? 'compact' : ''}">
      <div class="hero"><ha-icon icon=${task.icon}></ha-icon></div>
      <div>
        <div class="n">${task.summary}</div>
        ${task.stars ? html`<div class="stars"><ha-icon icon="mdi:star"></ha-icon>${task.stars}</div>` : nothing}
      </div>
      ${renderTick(this.ticks, p, task)}
      ${renderBadge(this.lang, task)}
    </div>`;
  }
}

customElements.define('family-hub-tasks-screen', FamilyHubTasksScreen);
