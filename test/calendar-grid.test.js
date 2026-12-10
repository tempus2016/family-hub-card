import { describe, it, expect } from 'vitest';
import { hourRange, lanes, monthGrid, monthStartOffset, eventsOn, overlapsDay, startDaySegment, buildDays } from '../src/data/calendar-grid.js';

const TZ = 'Europe/London';
const ev = (s, e, id = s) => ({ id, start: new Date(s), end: new Date(e), allDay: false });

describe('hourRange', () => {
  it('spans 7 to 21 with no events', () => {
    expect(hourRange([], TZ)).toEqual({ from: 7, to: 21 });
  });

  it('widens to cover early and late events, rounded to whole hours', () => {
    const r = hourRange([ev('2026-10-18T05:30:00+01:00', '2026-10-18T06:00:00+01:00'), ev('2026-10-18T21:15:00+01:00', '2026-10-18T22:40:00+01:00')], TZ);
    expect(r).toEqual({ from: 5, to: 23 });
  });

  it('ignores all-day events', () => {
    expect(hourRange([{ allDay: true, start: new Date('2026-10-17T23:00:00Z'), end: new Date('2026-10-18T23:00:00Z') }], TZ)).toEqual({ from: 7, to: 21 });
  });
});

describe('lanes', () => {
  it('puts non-overlapping events in one lane', () => {
    const out = lanes([ev('2026-10-18T09:00Z', '2026-10-18T10:00Z'), ev('2026-10-18T10:00Z', '2026-10-18T11:00Z')]);
    expect(out.map((x) => [x.lane, x.lanes])).toEqual([[0, 1], [0, 1]]);
  });

  it('splits overlapping events into side-by-side lanes', () => {
    const out = lanes([ev('2026-10-18T09:00Z', '2026-10-18T11:00Z', 'a'), ev('2026-10-18T10:00Z', '2026-10-18T12:00Z', 'b'), ev('2026-10-18T13:00Z', '2026-10-18T14:00Z', 'c')]);
    const by = Object.fromEntries(out.map((x) => [x.event.id, [x.lane, x.lanes]]));
    expect(by.a).toEqual([0, 2]);
    expect(by.b).toEqual([1, 2]);
    expect(by.c).toEqual([0, 1]);
  });
});

describe('monthGrid', () => {
  it('builds six Monday-first weeks around October 2026 with today marked', () => {
    const now = new Date('2026-10-18T10:00:00Z');
    const g = monthGrid(now, TZ, 'monday', 0);
    expect(g.cells).toHaveLength(42);
    expect(g.cells[0].dayNum).toBe(28);
    expect(g.cells[0].inMonth).toBe(false);
    expect(g.cells[3].dayNum).toBe(1);
    expect(g.cells.find((c) => c.isToday).dayNum).toBe(18);
    expect(g.label).toMatch(/October/);
  });

  it('shifts whole months', () => {
    const g = monthGrid(new Date('2026-10-18T10:00:00Z'), TZ, 'monday', 1);
    expect(g.label).toMatch(/November/);
    expect(g.cells.some((c) => c.isToday)).toBe(false);
  });

  it('starts on Sunday when asked', () => {
    const g = monthGrid(new Date('2026-10-18T10:00:00Z'), TZ, 'sunday', 0);
    expect(g.cells[0].dayNum).toBe(27);
  });
});

describe('monthStartOffset', () => {
  it('is the day offset from today to the first grid cell', () => {
    // 18 Oct 2026 is a Sunday; grid starts Mon 28 Sep = 20 days back.
    expect(monthStartOffset(new Date('2026-10-18T10:00:00Z'), TZ, 'monday', 0)).toBe(-20);
  });
});

describe('eventsOn', () => {
  it('files events under the cell for their local day', () => {
    const g = monthGrid(new Date('2026-10-18T10:00:00Z'), TZ, 'monday', 0);
    const map = eventsOn([ev('2026-10-18T13:00Z', '2026-10-18T14:00Z', 'zoo'), ev('2026-10-01T08:00Z', '2026-10-01T09:00Z', 'first')], g, TZ);
    expect(map.get(g.cells.find((c) => c.isToday).key).map((e) => e.id)).toEqual(['zoo']);
    expect(map.get(g.cells[3].key).map((e) => e.id)).toEqual(['first']);
  });
});

// All-day events arrive as local midnights with an exclusive end.
const allDay = (s, e, id = s) => ({ id, start: new Date(s), end: new Date(e), allDay: true });
// Mon 19 Oct 2026 .. Tue 27 Oct 2026; the clocks go back on Sun 25.
const WEEK = buildDays(new Date('2026-10-18T10:00:00Z'), TZ, 9, 1);
const on = (e) => WEEK.filter((d) => overlapsDay(e, d.start, d.end)).map((d) => d.dayNum);

describe('overlapsDay', () => {
  it('puts a multi-day all-day event on every day it covers, not its exclusive end', () => {
    // Mon 19 to Sat 24 exclusive: Mon..Fri.
    expect(on(allDay('2026-10-18T23:00:00Z', '2026-10-23T23:00:00Z'))).toEqual([19, 20, 21, 22, 23]);
  });

  it('keeps a single-day all-day event on its day', () => {
    expect(on(allDay('2026-10-19T23:00:00Z', '2026-10-20T23:00:00Z'))).toEqual([20]);
  });

  it('puts a timed event across midnight on both days', () => {
    expect(on(ev('2026-10-19T21:00:00Z', '2026-10-20T06:00:00Z'))).toEqual([19, 20]);
  });

  it('keeps an event ending exactly at midnight on its start day', () => {
    expect(on(ev('2026-10-19T19:00:00Z', '2026-10-19T23:00:00Z'))).toEqual([19]);
  });

  it('keeps a zero-length or end-less event on its start day', () => {
    expect(on(ev('2026-10-20T09:00:00Z', '2026-10-20T09:00:00Z'))).toEqual([20]);
    expect(on({ id: 'x', start: new Date('2026-10-20T09:00:00Z'), end: null, allDay: false })).toEqual([20]);
  });

  it('shows an event that started before the range on the days it still covers', () => {
    expect(on(allDay('2026-10-15T23:00:00Z', '2026-10-20T23:00:00Z'))).toEqual([19, 20]);
  });

  it('covers the DST change day and stops at the end date', () => {
    // Fri 23 to Tue 27 exclusive, across the clocks going back on Sun 25.
    expect(on(allDay('2026-10-22T23:00:00Z', '2026-10-27T00:00:00Z'))).toEqual([23, 24, 25, 26]);
  });
});

describe('startDaySegment', () => {
  it('clips an overnight event to the end of its start day', () => {
    const seg = startDaySegment(ev('2026-10-19T21:00:00Z', '2026-10-20T06:00:00Z', 'n'), TZ);
    expect(seg.end.toISOString()).toBe('2026-10-19T23:00:00.000Z');
    expect(seg.id).toBe('n');
  });

  it('leaves a same-day event alone', () => {
    const e = ev('2026-10-19T09:00:00Z', '2026-10-19T10:00:00Z');
    expect(startDaySegment(e, TZ)).toBe(e);
  });

  it('keeps the gutter from 7 for a 22:00-07:00 event, reaching midnight for its start day only', () => {
    expect(hourRange([startDaySegment(ev('2026-10-19T21:00:00Z', '2026-10-20T06:00:00Z'), TZ)], TZ)).toEqual({ from: 7, to: 24 });
  });
});

describe('monthGrid cell windows', () => {
  it('gives every cell a start and end that meet the next cell', () => {
    const g = monthGrid(new Date('2026-10-18T10:00:00Z'), TZ, 'monday', 0);
    for (let i = 0; i < g.cells.length - 1; i += 1) {
      expect(g.cells[i].end.getTime()).toBe(g.cells[i + 1].start.getTime());
    }
    const sun25 = g.cells.find((c) => c.inMonth && c.dayNum === 25);
    expect(sun25.end - sun25.start).toBe(25 * 3600 * 1000);
  });
});

describe('eventsOn multi-day', () => {
  const g = monthGrid(new Date('2026-10-18T10:00:00Z'), TZ, 'monday', 0);
  const cellsWith = (map, id) => g.cells.filter((c) => map.get(c.key).some((e) => e.id === id)).map((c) => c.dayNum);

  it('puts a 5-day all-day event in 5 cells', () => {
    const map = eventsOn([allDay('2026-10-18T23:00:00Z', '2026-10-23T23:00:00Z', 'hol')], g, TZ);
    expect(cellsWith(map, 'hol')).toEqual([19, 20, 21, 22, 23]);
  });

  it('fills only the visible cells when the event starts before the grid', () => {
    // Grid starts Mon 28 Sep; the event runs Thu 24 Sep to Wed 30 Sep exclusive.
    const map = eventsOn([allDay('2026-09-23T23:00:00Z', '2026-09-29T23:00:00Z', 'early')], g, TZ);
    expect(cellsWith(map, 'early')).toEqual([28, 29]);
  });
});

describe('monthGrid speed', () => {
  it('builds a grid six weeks from today quickly, so the month view never stalls a tablet', () => {
    const t0 = performance.now();
    for (let shift = -3; shift <= 3; shift += 1) monthGrid(new Date('2026-10-18T10:00:00Z'), TZ, 'monday', shift);
    // Seven grids; the old per-cell walk took over a second for one.
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it('gives the same cells as walking from today, across the October clock change', () => {
    const now = new Date('2026-10-18T10:00:00Z');
    const g = monthGrid(now, TZ, 'monday', 0);
    for (const c of [g.cells[0], g.cells[20], g.cells[41]]) {
      const w = buildDays(now, TZ, 1, c.offset)[0];
      expect([c.start.getTime(), c.end.getTime()]).toEqual([w.start.getTime(), w.end.getTime()]);
    }
  });
});
