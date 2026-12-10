/**
 * Chores waiting for a parent, from TaskMate's pending approvals sensor.
 * Approving and rejecting are parent-only on TaskMate's side: the signed-in
 * Home Assistant user must be an admin or listed as a TaskMate parent.
 */

export function pendingCompletions(hass, entityId) {
  const list = hass?.states?.[entityId]?.attributes?.chore_completions;
  if (!Array.isArray(list)) return [];
  return list.filter((c) => c?.completion_id).map((c) => ({
    id: c.completion_id,
    childId: c.child_id,
    childName: c.child_name || '',
    chore: c.chore_name || '',
    points: Number(c.points) || 0,
    at: c.completed_at ? new Date(c.completed_at) : null,
    photo: c.photo_url || null,
    note: c.note || '',
  })).sort((a, b) => (a.at && b.at ? a.at - b.at : 0));
}

export async function decide(hass, id, approve) {
  try {
    await hass.callService('taskmate', approve ? 'approve_chore' : 'reject_chore', { completion_id: id });
    return { ok: true };
  } catch (err) {
    const unauthorised = /unauthori[sz]ed/i.test(err?.message || '') || err?.code === 'unauthorized';
    return { ok: false, unauthorised, error: err?.message || String(err) };
  }
}
