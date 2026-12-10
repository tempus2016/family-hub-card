// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { validPin, hashPin, loadPinHash, savePinHash, checkPin } from '../src/data/pin.js';
import { pendingCompletions, decide } from '../src/data/approvals.js';
import { normaliseConfig } from '../src/data/config.js';
import '../src/screens/pin-pad.js';
import '../src/screens/approvals-sheet.js';
import '../src/screens/tasks-screen.js';

const config = { people: [{ name: 'Ben', todo: 'todo.ben' }, { name: 'Malia', todo: 'todo.malia' }] };
const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};

import { sha256Hex } from '../src/data/sha256.js';
import { createHash } from 'node:crypto';

describe('parent PIN', () => {
  it('hashes like the standard SHA-256', () => {
    for (const text of ['', 'abc', 'family-hub:2580', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(200), 'Mãe · Kräftig']) {
      expect(sha256Hex(text)).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
    }
  });

  it('accepts 4 to 8 digits only', () => {
    expect(['1234', '12345678'].map(validPin)).toEqual([true, true]);
    expect(['123', '123456789', '12a4', '', null].map(validPin)).toEqual([false, false, false, false, false]);
  });

  it('stores a salted hash, never the PIN', async () => {
    const s = memory();
    const h = await hashPin('2580', config);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashPin('2580', { people: [{ name: 'Other' }] })).not.toBe(h);
    savePinHash(s, config, h);
    expect([...s.m.values()].join()).not.toContain('2580');
    expect(loadPinHash(s, config)).toBe(h);
    expect(await checkPin('2580', h, config)).toBe(true);
    expect(await checkPin('0000', h, config)).toBe(false);
    expect(await checkPin('2580', null, config)).toBe(false);
    savePinHash(s, config, null);
    expect(loadPinHash(s, config)).toBeNull();
  });

  it('survives storage that throws', () => {
    const bad = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(loadPinHash(bad, config)).toBeNull();
    expect(() => savePinHash(bad, config, 'x')).not.toThrow();
  });

  it('pad checks itself at four digits and asks twice when setting', async () => {
    const pad = document.createElement('family-hub-pin-pad');
    document.body.append(pad);
    const got = [];
    pad.addEventListener('pin-entered', (e) => got.push(e.detail.pin));
    pad.show('check');
    for (const k of '1234') pad._press(k);
    expect(got).toEqual(['1234']);
    pad.show('set');
    for (const k of '5678') pad._press(k);
    pad._press('ok');
    for (const k of '5679') pad._press(k);
    pad._press('ok');
    expect(pad._mismatch).toBe(true);
    expect(got).toEqual(['1234']);
    for (const k of '5678') pad._press(k);
    pad._press('ok');
    for (const k of '5678') pad._press(k);
    pad._press('ok');
    expect(got).toEqual(['1234', '5678']);
    pad.remove();
  });
});

describe('approvals', () => {
  const hass = { states: { 'sensor.taskmate_pending_approvals': { state: '2', attributes: { chore_completions: [
    { completion_id: 'b', child_id: 'c2', child_name: 'Malia', chore_name: 'Make bed', points: 5, completed_at: '2026-12-10T09:00:00Z', photo_url: '/api/taskmate/photo/b' },
    { completion_id: 'a', child_id: 'c1', child_name: 'Ben', chore_name: 'Feed cat', points: 3, completed_at: '2026-12-10T07:30:00Z', note: 'Gave him extra' },
    { child_name: 'broken' },
  ] } } } };

  it('lists waiting chores oldest first and skips broken rows', () => {
    const list = pendingCompletions(hass, 'sensor.taskmate_pending_approvals');
    expect(list.map((c) => c.id)).toEqual(['a', 'b']);
    expect(list[0]).toMatchObject({ childName: 'Ben', chore: 'Feed cat', points: 3, note: 'Gave him extra', photo: null });
    expect(list[1].photo).toBe('/api/taskmate/photo/b');
    expect(pendingCompletions(hass, 'sensor.missing')).toEqual([]);
  });

  it('approves, rejects and explains a refusal', async () => {
    const callService = vi.fn().mockResolvedValue({});
    expect(await decide({ callService }, 'a', true)).toEqual({ ok: true });
    expect(await decide({ callService }, 'b', false)).toEqual({ ok: true });
    expect(callService.mock.calls).toEqual([
      ['taskmate', 'approve_chore', { completion_id: 'a' }],
      ['taskmate', 'reject_chore', { completion_id: 'b' }],
    ]);
    const refuse = { callService: vi.fn().mockRejectedValue({ code: 'unauthorized', message: 'Unauthorized' }) };
    expect(await decide(refuse, 'a', true)).toMatchObject({ ok: false, unauthorised: true });
  });

  it('validates taskmate_approvals', () => {
    expect(() => normaliseConfig({ ...config, taskmate_approvals: 'todo.x' })).toThrow(/taskmate_approvals/);
    expect(normaliseConfig({ ...config, taskmate_approvals: 'sensor.pending' }).taskmateApprovals).toBe('sensor.pending');
  });

  it('sheet shows a refusal and the tasks screen shows the waiting count', async () => {
    const sheet = document.createElement('family-hub-approvals-sheet');
    sheet.hass = { ...hass, callService: vi.fn().mockRejectedValue(new Error('Unauthorized')) };
    sheet.entity = 'sensor.taskmate_pending_approvals';
    sheet.people = [{ name: 'Ben', initials: 'B', color: '#4a9eff', taskmateChildId: 'c1' }];
    sheet.lang = 'en';
    sheet.open = true;
    document.body.append(sheet);
    await sheet.updateComplete;
    const rows = sheet.shadowRoot.querySelectorAll('.it');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Gave him extra');
    rows[0].querySelector('.btn.ok').click();
    await new Promise((r) => setTimeout(r, 0));
    await sheet.updateComplete;
    expect(sheet.shadowRoot.querySelector('.err').textContent).toMatch(/TaskMate parent/);
    sheet.remove();

    const tasks = document.createElement('family-hub-tasks-screen');
    tasks.model = { people: [] };
    tasks.lang = 'en';
    tasks.waiting = 2;
    document.body.append(tasks);
    await tasks.updateComplete;
    const opened = vi.fn();
    tasks.addEventListener('open-approvals', opened);
    const btn = tasks.shadowRoot.querySelector('.wait');
    expect(btn.textContent).toContain('Waiting for a parent · 2');
    btn.click();
    expect(opened).toHaveBeenCalled();
    tasks.remove();
  });
});
