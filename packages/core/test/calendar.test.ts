import { describe, it, expect } from 'vitest';
import { daysInMonth, quarterOf, quarterRange, adventureSlots, slotForDay, segmentsForRange, layoutMonthLanes, clipToYear, weekOf, daysLeftInYear, anchorDay, isValidDayKey } from '../src/calendar.js';
import { addDays } from '../src/dates.js';

describe('calendar basics', () => {
  it('days in month', () => {
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2027, 12)).toBe(31);
  });
  it('quarters', () => {
    expect(quarterOf(1)).toBe(1);
    expect(quarterOf(3)).toBe(1);
    expect(quarterOf(4)).toBe(2);
    expect(quarterOf(12)).toBe(4);
    expect(quarterRange(2027, 2)).toEqual({ start: '2027-04-01', end: '2027-06-30' });
  });
  it('validates day keys', () => {
    expect(isValidDayKey('2027-02-28')).toBe(true);
    expect(isValidDayKey('2027-02-29')).toBe(false);
    expect(isValidDayKey('2027-13-01')).toBe(false);
    expect(isValidDayKey('nope')).toBe(false);
  });
  it('week of a day runs Monday to Sunday', () => {
    // 2027-03-14 is a Sunday
    const w = weekOf('2027-03-14');
    expect(w[0]).toBe('2027-03-08');
    expect(w[6]).toBe('2027-03-14');
    expect(weekOf('2027-03-10')[0]).toBe('2027-03-08');
  });
  it('days left and anchor day', () => {
    expect(daysLeftInYear(2027, '2027-12-30')).toBe(1);
    expect(daysLeftInYear(2027, '2027-01-01')).toBe(364);
    expect(anchorDay(2027, new Date(2026, 11, 28, 12))).toBe('2027-01-01');
    expect(anchorDay(2027, new Date(2027, 5, 15, 12))).toBe('2027-06-15');
    expect(anchorDay(2027, new Date(2028, 0, 2, 12))).toBe('2027-12-31');
  });
});

describe('adventure slots', () => {
  it('six contiguous two-month slots covering the year', () => {
    const slots = adventureSlots(2027);
    expect(slots).toHaveLength(6);
    expect(slots[0]!.start).toBe('2027-01-01');
    expect(slots[5]!.end).toBe('2027-12-31');
    for (let i = 1; i < slots.length; i++) expect(addDays(slots[i - 1]!.end, 1)).toBe(slots[i]!.start);
    expect(slots[0]!.label).toBe('JAN–FEB');
    expect(slotForDay('2027-09-01')).toBe(4);
    expect(slotForDay('2027-02-28')).toBe(0);
  });
});

describe('segments and lanes', () => {
  it('clips to the year', () => {
    expect(clipToYear('2026-12-20', '2027-01-05', 2027)).toEqual({ start: '2027-01-01', end: '2027-01-05' });
    expect(clipToYear('2027-03-05', '2027-03-01', 2027)).toEqual({ start: '2027-03-01', end: '2027-03-05' });
    expect(clipToYear('2026-01-01', '2026-02-01', 2027)).toBeNull();
  });
  it('splits a range crossing a month boundary', () => {
    const segs = segmentsForRange('x', '2027-02-26', '2027-03-03', 2027);
    expect(segs).toHaveLength(2);
    expect(segs[0]).toMatchObject({ month: 2, fromDay: 26, toDay: 28, isStart: true, isEnd: false });
    expect(segs[1]).toMatchObject({ month: 3, fromDay: 1, toDay: 3, isStart: false, isEnd: true });
  });
  it('same-month range is one segment with both flags', () => {
    const segs = segmentsForRange('x', '2027-05-10', '2027-05-12', 2027);
    expect(segs).toHaveLength(1);
    expect(segs[0]).toMatchObject({ fromDay: 10, toDay: 12, isStart: true, isEnd: true });
  });
  it('outside the year yields nothing; crossing years is clipped', () => {
    expect(segmentsForRange('x', '2026-05-01', '2026-05-02', 2027)).toEqual([]);
    const segs = segmentsForRange('x', '2026-12-30', '2027-01-02', 2027);
    expect(segs).toHaveLength(1);
    expect(segs[0]).toMatchObject({ month: 1, fromDay: 1, toDay: 2 });
  });
  it('assigns lanes greedily and reuses free lanes', () => {
    const base = { month: 3 as const, isStart: true, isEnd: true, lane: 0 };
    const { segments, lanes } = layoutMonthLanes([
      { id: 'a', fromDay: 1, toDay: 5, ...base },
      { id: 'b', fromDay: 3, toDay: 8, ...base },
      { id: 'c', fromDay: 10, toDay: 12, ...base },
    ]);
    expect(lanes).toBe(2);
    const lane = (id: string) => segments.find((s) => s.id === id)!.lane;
    expect(lane('a')).toBe(0);
    expect(lane('b')).toBe(1);
    expect(lane('c')).toBe(0);
  });
});
