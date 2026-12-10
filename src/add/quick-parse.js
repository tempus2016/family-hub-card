import { localParts } from '../data/time.js';

/**
 * One line of plain text to an event: "Dentist Friday 9:30 for Ana at
 * Inverness". Parsed on the device with a small word table in English,
 * Portuguese and German; nothing leaves the tablet. Anything it does not
 * understand stays in the title, so the worst case is a title with a word
 * too many, never a lost word.
 */

const WEEKDAYS = [
  ['sunday', 'sun', 'domingo', 'dom', 'sonntag', 'so'],
  ['monday', 'mon', 'segunda', 'seg', 'montag', 'mo'],
  ['tuesday', 'tue', 'tues', 'terça', 'terca', 'ter', 'dienstag', 'di'],
  ['wednesday', 'wed', 'quarta', 'qua', 'mittwoch', 'mi'],
  ['thursday', 'thu', 'thur', 'thurs', 'quinta', 'qui', 'donnerstag', 'do'],
  ['friday', 'fri', 'sexta', 'sex', 'freitag', 'fr'],
  ['saturday', 'sat', 'sábado', 'sabado', 'sáb', 'sab', 'samstag', 'sa'],
];
// Two-letter German abbreviations collide with ordinary words ("do", "so",
// "mi"), so they only count when a language says they should.
const SHORT_DE = new Set(['so', 'mo', 'di', 'mi', 'do', 'fr', 'sa']);
const TODAY = ['today', 'tonight', 'hoje', 'heute'];
const TOMORROW = ['tomorrow', 'tmrw', 'amanhã', 'amanha', 'morgen'];
const MONTHS = [
  ['jan', 'january', 'janeiro', 'januar'], ['feb', 'february', 'fev', 'fevereiro', 'februar'],
  ['mar', 'march', 'março', 'marco', 'märz', 'marz'], ['apr', 'april', 'abr', 'abril'],
  ['may', 'mai', 'maio'], ['jun', 'june', 'junho', 'juni'], ['jul', 'july', 'julho', 'juli'],
  ['aug', 'august', 'ago', 'agosto'], ['sep', 'sept', 'september', 'set', 'setembro'],
  ['oct', 'october', 'out', 'outubro', 'okt', 'oktober'], ['nov', 'november', 'novembro'],
  ['dec', 'december', 'dez', 'dezembro', 'dezember'],
];
const FOR = ['for', 'para', 'für', 'fur'];
const AT = ['at', 'em', 'no', 'na', 'in', 'im', 'bei'];
const NEXT = ['next', 'próxima', 'proxima', 'próximo', 'proximo', 'nächsten', 'nachsten', 'nächste', 'naechste'];
const ON = ['on', 'this', 'am'];

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => {
  const dt = new Date(Date.UTC(y, m, d));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
};
const lc = (s) => s.toLowerCase().normalize('NFC');

function weekdayIndex(word, lang) {
  const w = lc(word);
  for (let i = 0; i < 7; i += 1) {
    if (!WEEKDAYS[i].includes(w)) continue;
    if (SHORT_DE.has(w) && lang !== 'de') continue;
    return i;
  }
  return -1;
}

function monthIndex(word) {
  const w = lc(word).replace(/\.$/, '');
  return MONTHS.findIndex((m) => m.includes(w));
}

/** `9`, `9:30`, `9.30`, `9pm`, `21:00`, `9h30` to minutes, else null. */
function parseClock(text, { bare = false } = {}) {
  const m = /^(\d{1,2})(?:[:.h](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|h|uhr)?$/i.exec(text.trim());
  if (!m) return null;
  const hasMin = m[2] != null;
  const suffix = (m[3] || '').toLowerCase().replace(/\./g, '');
  if (!hasMin && !suffix && !bare) return null;
  let h = Number(m[1]);
  const min = hasMin ? Number(m[2]) : 0;
  if (min > 59 || h > 23) return null;
  if (suffix === 'pm' && h < 12) h += 12;
  // Family plans happen in the afternoon: a plain "5" or "5:30" is 17:00 /
  // 17:30. A leading zero ("05:30") or "am" keeps the morning.
  if (!suffix && h >= 1 && h <= 6 && !/^0/.test(m[1])) h += 12;
  if (suffix === 'am' && h === 12) h = 0;
  return h * 60 + min;
}

const hhmm = (mins) => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;

/**
 * Returns `{ title, date, start, end, allDay, personId, location }`. `date`
 * is `YYYY-MM-DD` in HA's timezone, `start` / `end` are `HH:MM` or null.
 */
export function parseLine(text, { now = new Date(), tz = 'UTC', people = [], lang = 'en' } = {}) {
  const raw = String(text || '').trim();
  const { year, month, day } = localParts(now, tz);
  const weekday = new Date(Date.UTC(year, month, day)).getUTCDay();
  const out = { title: '', date: null, start: null, end: null, allDay: true, personId: null, location: '' };
  if (!raw) return out;

  // Location: the last "at <words>" whose words are not a time.
  const atRe = new RegExp(`\\s(?:${AT.join('|')})\\s+([^\\s].*)$`, 'i');
  let rest = raw;
  const atM = atRe.exec(rest);
  if (atM && !/^\d/.test(atM[1]) && weekdayIndex(atM[1].split(/\s+/)[0], lang) < 0) {
    out.location = atM[1].trim();
    rest = rest.slice(0, atM.index);
  }

  let words = rest.split(/\s+/).filter(Boolean);
  const used = new Set();

  // Person: "for Ana", or a person's name as its own word.
  const names = people.filter((p) => p?.name).map((p) => ({ id: p.id, words: lc(p.name).split(/\s+/) }));
  for (let i = 0; i < words.length && !out.personId; i += 1) {
    for (const n of names) {
      const slice = words.slice(i, i + n.words.length).map((w) => lc(w).replace(/[,:;]+$/, '').replace(/['’]s$/, ''));
      if (slice.join(' ') !== n.words.join(' ')) continue;
      out.personId = n.id;
      for (let k = 0; k < n.words.length; k += 1) used.add(i + k);
      if (i > 0 && FOR.includes(lc(words[i - 1]))) used.add(i - 1);
      break;
    }
  }

  // Date words.
  for (let i = 0; i < words.length && !out.date; i += 1) {
    if (used.has(i)) continue;
    const w = lc(words[i]).replace(/[,.]$/, '');
    if (TODAY.includes(w)) { out.date = iso(year, month, day); used.add(i); break; }
    if (TOMORROW.includes(w)) { out.date = iso(year, month, day + 1); used.add(i); break; }
    const wd = weekdayIndex(w, lang);
    if (wd >= 0) {
      let ahead = (wd - weekday + 7) % 7;
      const prev = i > 0 ? lc(words[i - 1]) : '';
      if (NEXT.includes(prev)) { if (ahead === 0) ahead = 7; used.add(i - 1); } else if (ON.includes(prev) && !used.has(i - 1)) used.add(i - 1);
      out.date = iso(year, month, day + ahead);
      used.add(i);
      break;
    }
    // 12/12, 12/12/2026, 12.12.
    const dm = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/.exec(w);
    if (dm) {
      const y = dm[3] ? (dm[3].length === 2 ? 2000 + Number(dm[3]) : Number(dm[3])) : year;
      let d = iso(y, Number(dm[2]) - 1, Number(dm[1]));
      if (!dm[3] && d < iso(year, month, day)) d = iso(y + 1, Number(dm[2]) - 1, Number(dm[1]));
      out.date = d;
      used.add(i);
      break;
    }
    // 12 Dec / Dec 12 / 12th December.
    const num = /^(\d{1,2})(?:st|nd|rd|th|º)?$/.exec(w);
    const mNext = i + 1 < words.length ? monthIndex(words[i + 1]) : -1;
    const mHere = monthIndex(w);
    const numNext = i + 1 < words.length ? /^(\d{1,2})(?:st|nd|rd|th)?,?$/.exec(lc(words[i + 1])) : null;
    let dd = null;
    let mm = -1;
    if (num && mNext >= 0) { dd = Number(num[1]); mm = mNext; used.add(i + 1); }
    else if (mHere >= 0 && numNext) { dd = Number(numNext[1]); mm = mHere; used.add(i + 1); }
    if (dd != null) {
      let d = iso(year, mm, dd);
      if (d < iso(year, month, day)) d = iso(year + 1, mm, dd);
      out.date = d;
      used.add(i);
      break;
    }
  }

  // Time or time range.
  for (let i = 0; i < words.length && out.start == null; i += 1) {
    if (used.has(i)) continue;
    const w = words[i];
    const prevAt = i > 0 && AT.concat(['@', 'às', 'as', 'um']).includes(lc(words[i - 1]));
    const range = /^(.+?)[-–](.+)$/.exec(w);
    if (range) {
      const b = parseClock(range[2], { bare: true });
      const suffix = /(am|pm)$/i.exec(range[2]);
      const a = parseClock(range[1] + (suffix && !/(am|pm)$/i.test(range[1]) ? suffix[1] : ''), { bare: true });
      if (a != null && b != null) {
        out.start = hhmm(a);
        out.end = hhmm(b);
        used.add(i);
        if (prevAt) used.add(i - 1);
        break;
      }
    }
    let joined = w;
    let span = 1;
    if (i + 1 < words.length && /^(am|pm|a\.m\.|p\.m\.|h|uhr)$/i.test(words[i + 1])) { joined = `${w}${words[i + 1]}`; span = 2; }
    const m = parseClock(joined, { bare: prevAt });
    if (m == null) continue;
    out.start = hhmm(m);
    for (let k = 0; k < span; k += 1) used.add(i + k);
    if (prevAt) used.add(i - 1);
    // "9:30 to 11" / "9:30 - 11"
    const j = i + span;
    if (j + 1 < words.length && ['to', '-', '–', 'até', 'bis'].includes(lc(words[j]))) {
      const e = parseClock(words[j + 1], { bare: true });
      if (e != null) { out.end = hhmm(e); used.add(j); used.add(j + 1); }
    }
  }

  if (out.start) out.allDay = false;
  if (out.start && !out.end) {
    const [h, m] = out.start.split(':').map(Number);
    out.end = hhmm(Math.min(h * 60 + m + 60, 23 * 60 + 59));
  }
  if (!out.date) out.date = iso(year, month, day);

  words = words.filter((_, i) => !used.has(i));
  const title = words.join(' ').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '');
  out.title = title ? title[0].toUpperCase() + title.slice(1) : '';
  return out;
}
