/**
 * Icons for common events, matched on whole words in the summary, so a child
 * who cannot read yet can still follow their day. Several languages share one
 * table; the first match wins. `extra` (from `event_icons:` in YAML) is
 * checked first, so a family can add or override words.
 */
const TABLE = [
  [['birthday', 'bday', 'aniversário', 'geburtstag'], 'mdi:cake-variant'],
  [['football', 'soccer', 'futebol', 'fußball', 'fussball'], 'mdi:soccer'],
  [['rugby'], 'mdi:rugby'],
  [['basketball'], 'mdi:basketball'],
  [['tennis', 'ténis'], 'mdi:tennis'],
  [['swim', 'swimming', 'natação', 'schwimmen'], 'mdi:swim'],
  [['dance', 'ballet', 'dança', 'tanzen'], 'mdi:human-female-dance'],
  [['gym', 'gymnastics', 'ginástica', 'turnen'], 'mdi:gymnastics'],
  [['piano', 'guitar', 'violin', 'music', 'música', 'musik', 'klavier'], 'mdi:music'],
  [['school', 'escola', 'schule'], 'mdi:school'],
  [['library', 'biblioteca', 'bücherei', 'bibliothek'], 'mdi:book-open-variant'],
  [['dentist', 'dentista', 'zahnarzt'], 'mdi:tooth'],
  [['doctor', 'gp', 'médico', 'arzt', 'hospital'], 'mdi:stethoscope'],
  [['vet'], 'mdi:paw'],
  [['haircut', 'hairdresser', 'cabeleireiro', 'friseur'], 'mdi:content-cut'],
  [['party', 'festa', 'party'], 'mdi:party-popper'],
  [['holiday', 'holidays', 'vacation', 'férias', 'urlaub', 'ferien'], 'mdi:beach'],
  [['flight', 'airport', 'voo', 'flug'], 'mdi:airplane'],
  [['shift', 'work', 'trabalho', 'arbeit', 'schicht'], 'mdi:briefcase'],
  [['bins', 'bin', 'recycling', 'lixo', 'müll'], 'mdi:delete'],
  [['shopping', 'compras', 'einkaufen'], 'mdi:cart'],
  [['church', 'mass', 'igreja', 'kirche'], 'mdi:church'],
  [['cinema', 'film', 'movie', 'kino'], 'mdi:movie-open'],
  [['scouts', 'cubs', 'brownies', 'guides'], 'mdi:campfire'],
];

const WORDS = /[\p{L}\p{N}]+/gu;

export function iconFor(summary, extra = null) {
  const words = new Set(String(summary || '').toLowerCase().match(WORDS) || []);
  if (!words.size) return null;
  if (extra && typeof extra === 'object') {
    for (const [word, icon] of Object.entries(extra)) {
      if (words.has(String(word).toLowerCase())) return icon;
    }
  }
  for (const [keys, icon] of TABLE) {
    if (keys.some((k) => words.has(k))) return icon;
  }
  return null;
}

export function isBirthday(summary) {
  return /\b(birthday|bday)\b|\banivers[aá]rio\b|\bgeburtstag\b/i.test(String(summary || ''));
}
