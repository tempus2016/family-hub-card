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
    bounties: { attribute: false },
    bountyError: { attribute: false },
    turns: { attribute: false },
    _routine: { state: true },
    _picking: { state: true },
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
      .turn { display: inline-flex; align-items: center; gap: 7px; min-height: var(--fh-touch, 44px); padding: 0 14px; border-radius: var(--fh-round, 999px); background: var(--tint, var(--fh-surface)); font-size: 14px; color: var(--fh-text-2); }
      .turn ha-icon { --mdc-icon-size: 18px; color: var(--pc, var(--fh-text-2)); }
      .turn b { color: var(--fh-text); }
      .grabs { background: var(--fh-surface); border-radius: var(--fh-radius); padding: 12px 14px; margin: 0 0 14px; outline: var(--fh-edge, none); outline-offset: -1px; }
      .gl { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; color: var(--fh-text-3); margin-bottom: 8px; }
      .gl ha-icon { --mdc-icon-size: 16px; }
      .gr { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-start; }
      .bounty { display: grid; gap: 6px; background: var(--tint, var(--fh-page)); border-radius: var(--fh-radius-s); padding: 8px; min-width: 170px; }
      .bt { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; min-height: var(--fh-touch, 44px); text-align: left; font-weight: 600; font-size: 15px; color: var(--fh-text); }
      .bt ha-icon { --mdc-icon-size: 24px; color: var(--pc, var(--fh-fab)); }
      .bp { display: inline-flex; align-items: center; gap: 2px; font-size: 13px; }
      .bp ha-icon { --mdc-icon-size: 14px; color: var(--fh-star); }
      .bounty.taken .bt { opacity: .75; }
      .who { font-size: 13px; color: var(--fh-text-2); padding-left: 32px; }
      .pick { display: flex; gap: 6px; padding-left: 32px; }
      .pick .av { width: 44px; height: 44px; cursor: pointer; }
      .per { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
      .per[disabled] { cursor: default; }
      .routine { position: fixed; inset: 0; z-index: 8; background: var(--tint-soft, var(--fh-page)); color: var(--fh-text); display: grid; grid-template-rows: auto 1fr; font-family: var(--fh-sans); }
      .rh { display: flex; align-items: center; gap: 12px; padding: 16px 20px; }
      .rh .av { width: 48px; height: 48px; font-size: 20px; }
      .rt { font-family: var(--fh-serif); font-size: 26px; flex: 1; }
      .x { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; background: var(--fh-surface); }
      .rb { display: grid; justify-items: center; align-content: center; gap: 14px; padding: 20px; text-align: center; }
      .step { font-size: 15px; font-weight: 600; color: var(--fh-text-2); }
      .dots { display: flex; gap: 8px; }
      .dots i { width: 12px; height: 12px; border-radius: 50%; background: var(--fh-line); }
      .dots i.on { background: var(--pc); transform: scale(1.3); }
      .dots i.done { background: var(--pc); opacity: .5; }
      .big-ic { width: 168px; height: 168px; border-radius: 50%; display: grid; place-items: center; background: var(--tint-strong, var(--fh-surface)); }
      .big-ic ha-icon { --mdc-icon-size: 96px; color: var(--pc); }
      .rn { font-family: var(--fh-serif); font-size: 40px; line-height: 1.15; max-width: 16ch; }
      .rb .stars { display: inline-flex; gap: 4px; align-items: center; font-weight: 600; font-size: 18px; }
      .rb .stars ha-icon { color: var(--fh-star); }
      .acts { display: flex; gap: 12px; margin-top: 10px; flex-wrap: wrap; justify-content: center; }
      .go, .sec-b { min-height: 64px; min-width: 120px; padding: 0 28px; border-radius: var(--fh-round, 999px); font-size: 20px; font-weight: 700; }
      .go { background: var(--pc); color: #fff; min-width: 200px; }
      .sec-b { background: var(--fh-surface); color: var(--fh-text); }
      @media (max-width: 600px) { .rn { font-size: 30px; } .big-ic { width: 128px; height: 128px; } .big-ic ha-icon { --mdc-icon-size: 72px; } }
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
    return html`${this._bar()}${this._grabs()}
      <div class="cols" style="--cols:${Math.min(this._cols, people.length || 1)}" data-cols=${this._cols}>
      ${people.map((p) => this._column(p, nowPart))}
    </div>${this._routineView()}`;
  }

  /** The waiting pile button and whose turn it is, above the columns. */
  _bar() {
    const turns = this.turns || [];
    if (!this.waiting && !turns.length) return nothing;
    return html`<div class="bar">
      ${this.waiting ? html`<button class="wait" @click=${() => this.dispatchEvent(new CustomEvent('open-approvals'))}>
        <ha-icon icon="mdi:account-clock"></ha-icon>${t(this.lang, 'waiting_n', { n: this.waiting })}</button>` : nothing}
      ${turns.map((r) => html`<span class="turn" style=${r.now?.color ? personStyle(r.now.color, this.scheme) : ''}>
        <ha-icon icon=${r.icon}></ha-icon>${r.name}<b>${r.now?.name || r.nowName}</b></span>`)}
    </div>`;
  }

  /** TaskMate's bounty board: tap a job, then the child who wants it. */
  _grabs() {
    const list = this.bounties || [];
    if (!list.length) return nothing;
    return html`<div class="grabs">
      <div class="gl"><ha-icon icon="mdi:hand-coin"></ha-icon>${t(this.lang, 'up_for_grabs')}</div>
      <div class="gr">
        ${list.map((b) => {
          const open = b.status === 'open';
          const picking = this._picking === b.id;
          return html`<div class="bounty ${open ? '' : 'taken'}" data-bounty=${b.id} style=${b.holder ? personStyle(b.holder.color, this.scheme) : ''}>
            <button class="bt" ?disabled=${!open || !b.eligible.length} @click=${() => { this._picking = picking ? null : b.id; }}>
              <ha-icon icon=${b.icon}></ha-icon>
              <span class="bn">${b.title}</span>
              <span class="bp"><ha-icon icon="mdi:star"></ha-icon>${b.points}</span>
            </button>
            ${b.holder ? html`<span class="who">${t(this.lang, b.status === 'pending' ? 'bounty_done' : 'bounty_got', { name: b.holder.name })}</span>` : nothing}
            ${picking ? html`<div class="pick">${b.eligible.map((p) => html`<button class="av" title=${p.name} style=${personStyle(p.color, this.scheme)}
                @click=${() => { this._picking = null; this.dispatchEvent(new CustomEvent('bounty-claim', { detail: { bountyId: b.id, childId: p.taskmateChildId } })); }}>
                ${p.picture ? html`<img src=${p.picture} alt="" />` : p.initials}</button>`)}</div>` : nothing}
          </div>`;
        })}
      </div>
      ${this.bountyError ? html`<div class="notice">${this.bountyError}</div>` : nothing}
    </div>`;
  }

  /** Start a routine: the open chores in one period, one at a time. */
  _startRoutine(p, period) {
    if (this.readOnly || this.isToday === false) return;
    const ids = groupTasks(p, this.tz || 'UTC')[period].filter((x) => !x.done && x.tappable !== false && !this.ticks.isPending(p.id, x.id)).map((x) => x.id);
    if (!ids.length) return;
    this._routine = { personId: p.id, period, ids, i: 0 };
  }

  _routineView() {
    const r = this._routine;
    if (!r) return nothing;
    const p = this.model?.people?.find((x) => x.id === r.personId);
    if (!p) return nothing;
    const close = () => { this._routine = null; };
    const finished = r.i >= r.ids.length;
    const task = finished ? null : (p.tasks || []).find((x) => x.id === r.ids[r.i]);
    const go = (i) => { this._routine = { ...r, i }; };
    return html`<div class="routine" role="dialog" aria-modal="true" style=${personStyle(p.color, this.scheme)}>
      <div class="rh">
        <span class="av">${p.picture ? html`<img src=${p.picture} alt="" />` : p.initials}</span>
        <span class="rt">${t(this.lang, 'routine_of', { name: p.name, period: t(this.lang, r.period) })}</span>
        <button class="x" aria-label=${t(this.lang, 'close')} @click=${close}><ha-icon icon="mdi:close"></ha-icon></button>
      </div>
      ${finished ? html`<div class="rb">
          <span class="big-ic"><ha-icon icon="mdi:trophy"></ha-icon></span>
          <div class="rn">${t(this.lang, 'all_done_name', { name: p.name })}</div>
          <div class="acts"><button class="go" @click=${close}>${t(this.lang, 'close')}</button></div>
        </div>`
        : html`<div class="rb">
          <div class="step">${t(this.lang, 'step_of', { n: r.i + 1, m: r.ids.length })}</div>
          <div class="dots">${r.ids.map((_, k) => html`<i class=${k < r.i ? 'done' : k === r.i ? 'on' : ''}></i>`)}</div>
          <span class="big-ic"><ha-icon icon=${task?.icon || 'mdi:checkbox-blank-circle-outline'}></ha-icon></span>
          <div class="rn">${task?.summary || ''}</div>
          ${task?.stars ? html`<div class="stars"><ha-icon icon="mdi:star"></ha-icon>${task.stars}</div>` : nothing}
          <div class="acts">
            ${r.i > 0 ? html`<button class="sec-b" @click=${() => go(r.i - 1)}>${t(this.lang, 'back')}</button>` : nothing}
            <button class="sec-b" @click=${() => go(r.i + 1)}>${t(this.lang, 'skip')}</button>
            <button class="go" ?disabled=${!task} @click=${() => {
              if (task && !task.done && !this.ticks.isPending(p.id, task.id)) this.ticks.tap(p.id, task.id, task.needs);
              go(r.i + 1);
            }}>${t(this.lang, 'done')}</button>
          </div>
        </div>`}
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
    return html`<div part="column" class="pcol" style=${personStyle(p.color, this.scheme)}>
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
        ${PERIODS.map(([k, icon]) => html`<button class="per ${k === nowPart ? 'now' : ''} ${groups[k].length ? '' : 'faded'}" data-period=${k}
            title=${t(this.lang, 'start_routine')} ?disabled=${!groups[k].some((x) => !x.done)} @click=${() => this._startRoutine(p, k)}>
          <span class="c" style="--pct:${perPct(k)}%"><ha-icon icon=${icon}></ha-icon></span>${t(this.lang, k)}
        </button>`)}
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
    return html`<div part="tile" class="tile ${done ? 'done' : ''} ${compact ? 'compact' : ''}">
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
