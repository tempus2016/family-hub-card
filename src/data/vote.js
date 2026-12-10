/**
 * A family vote kept in an ordinary to-do list, so it survives a reload,
 * shows on every tablet and can be started from a phone too. The question is
 * the item that starts with "Q:" (or "?"); every other open item is an
 * option, and who picked it rides in the item's description as
 * "Votes: Ana, Ben". One vote per person.
 */

const Q_RE = /^\s*(?:Q:|\?)\s*/i;
const VOTES_RE = /^Votes:\s*(.*)$/m;

export function normaliseVote(raw) {
  if (raw == null) return null;
  const item = typeof raw === 'string' ? { entity: raw } : raw || {};
  if (!/^todo\.[a-z0-9_]+$/.test(String(item.entity || ''))) {
    throw new Error(`family-hub-card: \`vote\` needs a todo.* entity (got "${item.entity}")`);
  }
  return { entity: item.entity, name: item.name ? String(item.name) : null };
}

export function parseVoters(description) {
  const m = VOTES_RE.exec(description || '');
  return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : [];
}

export const votersDescription = (names) => (names.length ? `Votes: ${names.join(', ')}` : '');

export function parseVote(items) {
  const open = (items || []).filter((i) => i.status !== 'completed');
  const q = open.find((i) => Q_RE.test(i.summary || ''));
  const options = open.filter((i) => i !== q).map((i) => ({ uid: i.uid, text: i.summary, voters: parseVoters(i.description) }));
  if (!q && !options.length) return null;
  const top = Math.max(0, ...options.map((o) => o.voters.length));
  return {
    question: q ? q.summary.replace(Q_RE, '') : '',
    questionUid: q?.uid || null,
    options: options.map((o) => ({ ...o, leading: top > 0 && o.voters.length === top })),
    total: options.reduce((n, o) => n + o.voters.length, 0),
  };
}

/**
 * The description changes for `name` tapping `uid`: a second tap on the same
 * option takes the vote back, a tap elsewhere moves it.
 */
export function castVote(vote, uid, name) {
  const lower = name.toLowerCase();
  const out = [];
  for (const o of vote.options) {
    const has = o.voters.some((v) => v.toLowerCase() === lower);
    let next = o.voters;
    if (o.uid === uid) next = has ? o.voters.filter((v) => v.toLowerCase() !== lower) : [...o.voters, name];
    else if (has) next = o.voters.filter((v) => v.toLowerCase() !== lower);
    if (next !== o.voters) out.push({ uid: o.uid, description: votersDescription(next) });
  }
  return out;
}

/** A new question and its options, trimmed; null if it is not a usable vote. */
export function newVote(question, options) {
  const q = String(question || '').trim();
  const opts = (options || []).map((o) => String(o || '').trim()).filter(Boolean);
  if (!q || opts.length < 2) return null;
  return { question: `Q: ${q.replace(Q_RE, '')}`, options: opts.slice(0, 6) };
}
