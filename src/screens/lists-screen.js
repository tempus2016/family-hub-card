import { LitElement, html, css, nothing } from 'lit';
import { shared, personStyle } from '../styles/theme.js';
import {
  TODO, supportsTodo, sortItems, parseDoneBy, doneByDescription, staleJobs,
  parseNote, noteDescription, visibleNotes,
} from '../data/lists.js';
import { localIso } from '../data/forecast.js';
import { isSameLocalDay } from '../data/time.js';
import { formatTime, formatDate } from '../format.js';
import { t } from '../i18n.js';
import { parseVote, castVote, newVote } from '../data/vote.js';

/**
 * Notes board, family jobs and shared lists, one tab each. Items are read
 * with `todo/item/list` and read again whenever a list's entity changes, so
 * an item added from a phone shows up here within a second or two.
 */
export class FamilyHubListsScreen extends LitElement {
  static properties = {
    hass: { attribute: false },
    lists: { attribute: false },
    notes: { attribute: false },
    jobs: { attribute: false },
    vote: { attribute: false },
    guard: { attribute: false },
    people: { attribute: false },
    now: { attribute: false },
    tz: { attribute: false },
    lang: { attribute: false },
    locale: { attribute: false },
    scheme: { attribute: false },
    _tab: { state: true },
    _items: { state: true },
    _who: { state: true },
    _text: { state: true },
    _noteWho: { state: true },
    _noteToday: { state: true },
    _voter: { state: true },
    _draft: { state: true },
    _picked: { state: true },
  };

  static styles = [
    shared,
    css`
      .tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
      .tab { border: none; font: inherit; font-size: 15px; font-weight: 600; background: var(--fh-surface); color: var(--fh-text-2); border-radius: var(--fh-round, 999px); padding: 9px 16px; cursor: pointer; min-height: 44px; display: inline-flex; align-items: center; gap: 8px; }
      .tab ha-icon { --mdc-icon-size: 18px; }
      .tab.on { background: var(--fh-text); color: var(--fh-page); }
      .tab .n { font-weight: 400; opacity: .75; }
      .items { max-width: 760px; display: grid; gap: 6px; }
      .it { display: flex; align-items: center; gap: 14px; background: var(--fh-surface); border-radius: var(--fh-radius-s); padding: 6px 14px 6px 6px; min-height: 56px; outline: var(--fh-edge, none); outline-offset: -1px; }
      .it .tk { width: 44px; height: 44px; border-radius: 50%; border: 2px solid var(--fh-line); background: var(--fh-page); display: grid; place-items: center; cursor: pointer; flex-shrink: 0; color: #fff; padding: 0; }
      .it .tk ha-icon { --mdc-icon-size: 22px; }
      .it.done .tk { background: var(--fh-ok); border-color: var(--fh-ok); }
      .it .tx { flex: 1; min-width: 0; font-size: 17px; }
      .it.done .tx { color: var(--fh-text-3); text-decoration: line-through; }
      .it .by { font-size: 13px; color: var(--fh-text-2); white-space: nowrap; }
      .it.done .by { text-decoration: none; }
      .who { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 4px 0 8px 62px; font-size: 14px; color: var(--fh-text-2); }
      .who button { border: none; font: inherit; font-size: 14px; font-weight: 600; border-radius: var(--fh-round, 999px); padding: 8px 14px; min-height: 44px; cursor: pointer; background: var(--tint, var(--fh-surface)); color: var(--fh-text); }
      .add { display: flex; gap: 8px; margin-top: 10px; max-width: 760px; }
      .add input, textarea { flex: 1; min-height: 48px; border-radius: 12px; border: 1.5px dashed var(--fh-line); background: none; color: var(--fh-text); font: inherit; font-size: 16px; padding: 0 14px; box-sizing: border-box; }
      textarea { width: 100%; padding: 12px 14px; min-height: 84px; resize: vertical; border-style: solid; background: var(--fh-surface); }
      .btn { border: none; font: inherit; font-size: 14px; font-weight: 600; background: var(--fh-surface); color: var(--fh-text); border-radius: var(--fh-round, 999px); padding: 8px 16px; cursor: pointer; min-height: 44px; }
      .btn.go { background: var(--fh-fab); color: #fff; }
      .btn.del { color: var(--fh-today); }
      .btn[disabled] { opacity: .5; cursor: default; }
      .foot { display: flex; gap: 8px; margin-top: 10px; max-width: 760px; justify-content: flex-end; }
      .board { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; margin-bottom: 18px; }
      .note { background: var(--tint, #fff3b0); color: var(--fh-text); border-radius: var(--fh-radius-s); padding: 16px 16px 12px; min-height: 120px; display: flex; flex-direction: column; gap: 10px; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.08); border: none; font: inherit; text-align: left; outline: var(--fh-edge, none); outline-offset: -1px; }
      .note:nth-child(3n+1) { transform: rotate(-.6deg); }
      .note:nth-child(3n+2) { transform: rotate(.5deg); }
      .note .body { font-family: var(--fh-serif); font-size: 20px; line-height: 1.3; flex: 1; white-space: pre-line; overflow-wrap: anywhere; }
      .note .meta { font-size: 12.5px; color: var(--fh-text-2); display: flex; align-items: center; gap: 6px; }
      .note .meta .av { width: 22px; height: 22px; font-size: 11px; }
      .note .rm { align-self: flex-end; }
      .compose { max-width: 760px; display: grid; gap: 10px; }
      .compose .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .chip { border: none; font: inherit; font-size: 14px; border-radius: var(--fh-round, 999px); padding: 8px 14px; min-height: 40px; cursor: pointer; background: var(--fh-surface); color: var(--fh-text); }
      .chip.on { background: var(--pc, var(--fh-text)); color: #fff; }
      .empty { color: var(--fh-text-2); padding: 18px 0; }
      .vote { max-width: 760px; display: grid; gap: 10px; }
      .vq { font-family: var(--fh-serif); font-weight: 400; font-size: 28px; margin: 4px 0 0; }
      .vwho { padding: 0 0 4px; }
      .vwho button.on { outline: 3px solid var(--pc); outline-offset: 1px; }
      .opt { position: relative; overflow: hidden; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 16px; border-radius: var(--fh-radius-s); background: var(--fh-surface); outline: var(--fh-edge, none); outline-offset: -1px; text-align: left; font: inherit; color: var(--fh-text); cursor: pointer; border: none; }
      .opt[disabled] { cursor: default; }
      .opt .bar { position: absolute; left: 0; top: 0; bottom: 0; background: var(--fh-line); opacity: .6; transition: width .4s; }
      .opt.lead .bar { background: var(--fh-ok); opacity: .22; }
      .opt .ot { position: relative; flex: 1; font-size: 19px; font-weight: 600; }
      .opt .vs { position: relative; display: flex; gap: 4px; }
      .opt .av { width: 34px; height: 34px; font-size: 14px; }
      .form input { min-height: 52px; border-radius: 12px; border: 1.5px dashed var(--fh-line); background: none; color: var(--fh-text); font: inherit; font-size: 17px; padding: 0 14px; box-sizing: border-box; width: 100%; }
      .form .vqi { font-size: 20px; border-style: solid; }
    `,
  ];

  constructor() {
    super();
    this.lang = 'en';
    this.lists = [];
    this.people = [];
    this._items = {};
    this._tab = null;
    this._who = null;
    this._text = '';
    this._noteWho = '';
    this._noteToday = false;
    this._picked = null;
    this._seen = {};
    this._reset = new Set();
  }

  _tabs() {
    const out = [];
    if (this.notes) out.push({ key: 'notes', entity: this.notes.entity, name: this.notes.name || t(this.lang, 'notes_board'), icon: 'mdi:note-text-outline' });
    if (this.vote) out.push({ key: 'vote', entity: this.vote.entity, name: this.vote.name || t(this.lang, 'family_vote'), icon: 'mdi:vote-outline' });
    if (this.jobs) out.push({ key: 'jobs', entity: this.jobs.entity, name: this.jobs.name || t(this.lang, 'family_jobs'), icon: 'mdi:account-check-outline' });
    for (const l of this.lists || []) {
      out.push({ key: l.entity, entity: l.entity, name: l.name || this.hass?.states?.[l.entity]?.attributes?.friendly_name || l.entity, icon: l.icon });
    }
    return out;
  }

  willUpdate(changed) {
    if (!changed.has('hass') || !this.hass) return;
    // Read a list again whenever its entity changes (its state is the open
    // count, and last_updated moves on every edit).
    for (const tab of this._tabs()) {
      const st = this.hass.states[tab.entity];
      const stamp = st ? `${st.state}|${st.last_updated}` : 'missing';
      if (this._seen[tab.entity] === stamp) continue;
      this._seen[tab.entity] = stamp;
      this._load(tab.entity);
    }
  }

  async _load(entity) {
    // A read that began before a local edit would put the old list back.
    const edits = this._edits?.[entity] || 0;
    try {
      const res = await this.hass.callWS({ type: 'todo/item/list', entity_id: entity });
      if ((this._edits?.[entity] || 0) !== edits) return;
      this._items = { ...this._items, [entity]: res?.items || [] };
      if (this.jobs?.resetDaily && entity === this.jobs.entity) this._reopenStale(res?.items || []);
    } catch (err) {
      console.warn(`family-hub-card: could not read ${entity}`, err);
    }
  }

  /** `reset_daily`: jobs done on an earlier day open again, once each. */
  _reopenStale(items) {
    for (const item of staleJobs(items, this.now || new Date(), this.tz || 'UTC')) {
      const key = `${item.uid}|${localIso(this.now || new Date(), this.tz || 'UTC')}`;
      if (this._reset.has(key)) continue;
      this._reset.add(key);
      this._call('update_item', this.jobs.entity, { item: item.uid, status: 'needs_action' });
    }
  }

  async _call(service, entity, data) {
    try {
      await this.hass.callService('todo', service, { entity_id: entity, ...data });
    } catch (err) {
      console.warn(`family-hub-card: todo.${service} on ${entity} failed`, err);
    }
    this.dispatchEvent(new CustomEvent('interaction', { bubbles: true, composed: true }));
  }

  _person(name) {
    return (this.people || []).find((p) => p.name.toLowerCase() === String(name || '').toLowerCase()) || null;
  }

  render() {
    const tabs = this._tabs();
    if (!tabs.length) return nothing;
    const cur = tabs.find((x) => x.key === this._tab) || tabs[0];
    return html`
      <div class="tabs">
        ${tabs.map((x) => {
          const n = Number(this.hass?.states?.[x.entity]?.state);
          return html`<button class="tab ${x === cur ? 'on' : ''}" @click=${() => { this._tab = x.key; this._who = null; this._picked = null; this._text = ''; }}>
            <ha-icon icon=${x.icon}></ha-icon>${x.name}${x.key !== 'vote' && Number.isFinite(n) && n ? html`<span class="n">· ${n}</span>` : nothing}</button>`;
        })}
      </div>
      ${cur.key === 'vote' ? this._vote(cur.entity) : cur.key === 'notes' ? this._notes(cur.entity) : cur.key === 'jobs' ? this._list(cur.entity, true) : this._list(cur.entity, false)}
    `;
  }

  // ── lists and jobs ──────────────────────────────────────────────────────

  _list(entity, jobs) {
    const items = sortItems(this._items[entity] || []);
    const canAdd = supportsTodo(this.hass, entity, TODO.CREATE);
    const canClear = supportsTodo(this.hass, entity, TODO.DELETE) && items.some((i) => i.status === 'completed');
    return html`
      <div class="items">
        ${items.length ? items.map((i) => this._item(entity, i, jobs)) : html`<div class="empty">${t(this.lang, 'list_empty')}</div>`}
      </div>
      ${canAdd ? html`<div class="add">
        <input type="text" placeholder=${t(this.lang, 'add_item')} .value=${this._text}
          @input=${(e) => { this._text = e.target.value; }}
          @keydown=${(e) => { if (e.key === 'Enter') this._addItem(entity); }} />
        <button class="btn go" ?disabled=${!this._text.trim()} @click=${() => this._addItem(entity)}>${t(this.lang, 'add')}</button>
      </div>` : nothing}
      ${canClear && !jobs ? html`<div class="foot"><button class="btn" @click=${() => this._call('remove_completed_items', entity, {})}>${t(this.lang, 'clear_done')}</button></div>` : nothing}
    `;
  }

  _addItem(entity) {
    const text = this._text.trim();
    if (!text) return;
    this._text = '';
    this._call('add_item', entity, { item: text });
  }

  _item(entity, item, jobs) {
    const done = item.status === 'completed';
    const by = jobs ? parseDoneBy(item.description) : null;
    const asking = jobs && this._who === item.uid;
    return html`<div class="it ${done ? 'done' : ''}" data-uid=${item.uid}>
        <button class="tk" aria-label=${item.summary} ?disabled=${!supportsTodo(this.hass, entity, TODO.UPDATE)}
          @click=${() => this._tick(entity, item, jobs)}>${done ? html`<ha-icon icon="mdi:check"></ha-icon>` : nothing}</button>
        <span class="tx">${item.summary}</span>
        ${by && done ? html`<span class="by">${by.name} · ${this._when(by.at)}</span>` : nothing}
      </div>
      ${asking ? html`<div class="who">${t(this.lang, 'who_did_it')}
        ${(this.people || []).map((p) => html`<button style=${personStyle(p.color, this.scheme)} @click=${() => this._done(entity, item, p.name)}>${p.name}</button>`)}
        <button @click=${() => this._done(entity, item, null)}>${t(this.lang, 'skip')}</button>
      </div>` : nothing}`;
  }

  _when(at) {
    const now = this.now || new Date();
    const tz = this.tz || 'UTC';
    if (isSameLocalDay(at, now, tz)) return formatTime(at, this.locale, tz);
    if (isSameLocalDay(at, new Date(now.getTime() - 86400000), tz)) return t(this.lang, 'yesterday');
    return formatDate(at, this.locale, tz, { weekday: 'short', day: 'numeric' });
  }

  _tick(entity, item, jobs) {
    if (item.status === 'completed') {
      const data = { item: item.uid, status: 'needs_action' };
      if (jobs && parseDoneBy(item.description) && supportsTodo(this.hass, entity, TODO.DESCRIPTION)) data.description = '';
      this._call('update_item', entity, data);
      return;
    }
    if (jobs && (this.people || []).length) { this._who = item.uid; return; }
    this._call('update_item', entity, { item: item.uid, status: 'completed' });
  }

  _done(entity, item, name) {
    this._who = null;
    const data = { item: item.uid, status: 'completed' };
    if (name && supportsTodo(this.hass, entity, TODO.DESCRIPTION)) data.description = doneByDescription(name, this.now || new Date());
    this._call('update_item', entity, data);
  }

  // ── vote ────────────────────────────────────────────────────────────────

  _vote(entity) {
    const vote = parseVote(this._items[entity] || []);
    if (this._draft || !vote) return this._voteForm(entity, vote);
    const people = this.people || [];
    return html`
      <div class="vote">
        <h3 class="vq">${vote.question || t(this.lang, 'family_vote')}</h3>
        <div class="who vwho">${t(this.lang, 'who_is_voting')}
          ${people.map((p) => html`<button class=${this._voter === p.name ? 'on' : ''} data-voter=${p.name} style=${personStyle(p.color, this.scheme)}
            @click=${() => { this._voter = this._voter === p.name ? null : p.name; }}>${p.name}</button>`)}
        </div>
        ${vote.options.map((o) => html`<button class="opt ${o.leading ? 'lead' : ''}" data-uid=${o.uid} ?disabled=${!this._voter}
            @click=${() => this._cast(entity, vote, o.uid)}>
          <span class="bar" style="width:${vote.total ? Math.round((o.voters.length / vote.total) * 100) : 0}%"></span>
          <span class="ot">${o.text}</span>
          <span class="vs">${o.voters.map((name) => {
            const p = this._person(name);
            return html`<span class="av" title=${name} style=${p ? personStyle(p.color, this.scheme) : '--pc:var(--fh-text-2)'}>${p?.picture ? html`<img src=${p.picture} alt="" />` : (p?.initials || name[0])}</span>`;
          })}</span>
        </button>`)}
        <div class="foot">
          <button class="btn" @click=${() => this._guarded(() => { this._draft = { q: '', opts: ['', '', ''] }; })}>${t(this.lang, 'new_vote')}</button>
          ${supportsTodo(this.hass, entity, TODO.DELETE) ? html`<button class="btn del" @click=${() => this._guarded(() => this._endVote(entity))}>${t(this.lang, 'end_vote')}</button>` : nothing}
        </div>
      </div>`;
  }

  async _guarded(fn) {
    if (!this.guard || (await this.guard())) fn();
  }

  async _cast(entity, vote, uid) {
    if (!this._voter) return;
    const updates = castVote(vote, uid, this._voter);
    // The next person steps up to vote.
    this._voter = null;
    // Show it now and count the next vote from it: a description-only edit
    // leaves the entity's state alone, so nothing else would re-read the list.
    const byUid = new Map(updates.map((u) => [u.uid, u.description]));
    this._edits = { ...this._edits, [entity]: (this._edits?.[entity] || 0) + 1 };
    const mine = this._edits[entity];
    this._items = { ...this._items, [entity]: (this._items[entity] || []).map((i) => (byUid.has(i.uid) ? { ...i, description: byUid.get(i.uid) } : i)) };
    // Writes go out one at a time in the order people voted, so a slow
    // earlier write can never land after a later one.
    this._writes = (this._writes || Promise.resolve()).then(async () => {
      for (const u of updates) await this._call('update_item', entity, { item: u.uid, description: u.description });
    });
    await this._writes;
    // Only the last vote in a quick run re-reads, once its writes are in.
    if (this._edits[entity] === mine) {
      this._edits = { ...this._edits, [entity]: mine + 1 };
      await this._load(entity);
    }
  }

  async _endVote(entity) {
    const uids = (this._items[entity] || []).map((i) => i.uid);
    if (uids.length) await this._call('remove_item', entity, { item: uids });
    this._items = { ...this._items, [entity]: [] };
  }

  _voteForm(entity, vote) {
    const d = this._draft || { q: '', opts: ['', '', ''] };
    const canCreate = supportsTodo(this.hass, entity, TODO.CREATE);
    const set = (patch) => { this._draft = { ...d, ...patch }; };
    const ready = newVote(d.q, d.opts);
    if (!canCreate) return html`<div class="empty">${t(this.lang, 'no_vote')}</div>`;
    return html`<div class="vote form">
      ${!this._draft ? html`<div class="empty">${t(this.lang, 'no_vote')}</div>` : nothing}
      <input type="text" class="vqi" placeholder=${t(this.lang, 'vote_question')} .value=${d.q} @input=${(e) => set({ q: e.target.value })} />
      ${d.opts.map((o, i) => html`<input type="text" class="voi" placeholder=${t(this.lang, 'vote_option', { n: i + 1 })} .value=${o}
          @input=${(e) => { const opts = [...d.opts]; opts[i] = e.target.value; if (i === opts.length - 1 && opts.length < 6 && e.target.value) opts.push(''); set({ opts }); }} />`)}
      <div class="foot">
        ${this._draft && vote ? html`<button class="btn" @click=${() => { this._draft = null; }}>${t(this.lang, 'cancel')}</button>` : nothing}
        <button class="btn go" ?disabled=${!ready} @click=${() => this._guarded(() => this._startVote(entity, ready))}>${t(this.lang, 'start_vote')}</button>
      </div>
    </div>`;
  }

  async _startVote(entity, ready) {
    if (!ready) return;
    this._draft = null;
    await this._endVote(entity);
    for (const item of [ready.question, ...ready.options]) await this._call('add_item', entity, { item });
    await this._load(entity);
  }

  // ── notes ───────────────────────────────────────────────────────────────

  _notes(entity) {
    const tz = this.tz || 'UTC';
    const notes = visibleNotes(this._items[entity] || [], this.now || new Date(), tz);
    const canAdd = supportsTodo(this.hass, entity, TODO.CREATE);
    const canRemove = supportsTodo(this.hass, entity, TODO.DELETE);
    return html`
      <div class="board">
        ${notes.length ? notes.map((n) => this._note(entity, n, canRemove)) : html`<div class="empty">${t(this.lang, 'no_notes')}</div>`}
      </div>
      ${canAdd ? this._compose(entity) : nothing}
    `;
  }

  _note(entity, note, canRemove) {
    const { author, at } = parseNote(note.description);
    const p = this._person(author);
    const style = p ? personStyle(p.color, this.scheme) : '';
    return html`<button class="note" style=${style} @click=${() => { this._picked = this._picked === note.uid ? null : note.uid; }}>
      <span class="body">${note.summary}</span>
      ${author ? html`<span class="meta">${p ? html`<span class="av">${p.initials}</span>` : nothing}${author}${at ? html` · ${this._when(at)}` : nothing}</span>` : nothing}
      ${canRemove && this._picked === note.uid ? html`<span class="btn del rm" @click=${(e) => { e.stopPropagation(); this._picked = null; this._call('remove_item', entity, { item: note.uid }); }}>${t(this.lang, 'delete')}</span>` : nothing}
    </button>`;
  }

  _compose(entity) {
    const dueOk = supportsTodo(this.hass, entity, TODO.DUE_DATE);
    const descOk = supportsTodo(this.hass, entity, TODO.DESCRIPTION);
    return html`<div class="compose">
      <textarea placeholder=${t(this.lang, 'leave_note')} .value=${this._text} @input=${(e) => { this._text = e.target.value; }}></textarea>
      <div class="row">
        ${descOk ? (this.people || []).map((p) => html`<button class="chip ${this._noteWho === p.name ? 'on' : ''}" style=${`--pc:${p.color}`}
          @click=${() => { this._noteWho = this._noteWho === p.name ? '' : p.name; }}>${p.name}</button>`) : nothing}
        ${dueOk ? html`<button class="chip ${this._noteToday ? 'on' : ''}" @click=${() => { this._noteToday = !this._noteToday; }}>${t(this.lang, 'just_today')}</button>` : nothing}
        <span style="flex:1"></span>
        <button class="btn go" ?disabled=${!this._text.trim()} @click=${() => this._addNote(entity, descOk, dueOk)}>${t(this.lang, 'add')}</button>
      </div>
    </div>`;
  }

  _addNote(entity, descOk, dueOk) {
    const text = this._text.trim();
    if (!text) return;
    const now = this.now || new Date();
    const data = { item: text };
    if (descOk && this._noteWho) data.description = noteDescription(this._noteWho, now);
    if (dueOk && this._noteToday) data.due_date = localIso(now, this.tz || 'UTC');
    this._text = '';
    this._noteToday = false;
    this._call('add_item', entity, data);
  }
}

customElements.define('family-hub-lists-screen', FamilyHubListsScreen);
