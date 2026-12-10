/**
 * TaskMate's bounty board: one-off jobs any eligible child can claim for a
 * fixed number of points. Read from the public bounties sensor; claiming
 * goes through `taskmate.claim_bounty`, which TaskMate allows for a child
 * not linked to their own Home Assistant account (the kiosk rule).
 */

export function boardItems(hass, entityId, people = []) {
  const list = hass?.states?.[entityId]?.attributes?.bounties;
  if (!Array.isArray(list)) return [];
  const byChild = new Map(people.filter((p) => p.taskmateChildId).map((p) => [p.taskmateChildId, p]));
  return list
    .filter((b) => b?.id && (b.status === 'open' || b.status === 'claimed' || b.status === 'pending'))
    .map((b) => ({
      id: b.id,
      title: b.title || '',
      points: Number(b.points) || 0,
      icon: b.icon || 'mdi:flag-checkered',
      status: b.status,
      holder: b.claimed_by ? byChild.get(b.claimed_by) || null : null,
      // No list means every child may claim it.
      eligible: [...byChild.values()].filter((p) => !Array.isArray(b.eligible) || b.eligible.includes(p.taskmateChildId)),
    }));
}

export async function claim(hass, bountyId, childId) {
  try {
    await hass.callService('taskmate', 'claim_bounty', { bounty_id: bountyId, child_id: childId });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}
