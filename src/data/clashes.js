/**
 * Clashes on one day: two timed events that overlap and need the same
 * person, or need two people in two different places at once. Chore events
 * and all-day events never clash. Returns the clashing pairs and the set of
 * event ids involved.
 */
export function findClashes(rows) {
  const timed = (rows || []).filter((r) => r.event && !r.kind && !r.allDay && !r.event.allDay && !r.chore && r.event.end > r.event.start);
  const pairs = [];
  const ids = new Set();
  for (let i = 0; i < timed.length; i += 1) {
    for (let j = i + 1; j < timed.length; j += 1) {
      const a = timed[i];
      const b = timed[j];
      if (!(a.event.start < b.event.end && b.event.start < a.event.end)) continue;
      const peopleA = new Set((a.people || [a.person]).map((p) => p.id));
      const shared = (b.people || [b.person]).some((p) => peopleA.has(p.id) && !p.shared);
      const la = String(a.event.location || '').trim().toLowerCase();
      const lb = String(b.event.location || '').trim().toLowerCase();
      const apart = la && lb && la !== lb;
      if (!shared && !apart) continue;
      pairs.push([a.event, b.event]);
      ids.add(a.event.id);
      ids.add(b.event.id);
    }
  }
  return { pairs, ids };
}
