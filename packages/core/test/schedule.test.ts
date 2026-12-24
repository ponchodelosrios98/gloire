import { describe, it, expect } from 'vitest';
import { isBlockedAt, isOnBreak, minutesLeftInBreak, acceptScheduleChange, resolveSchedule, isTighterOrEqual, minutesUntilChange, validateSchedule, sameSchedule, DEFAULT_SCHEDULE, type Schedule } from '../src/schedule.js';

const parseMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const at = (h: number, m = 0, dow = 1) => {
  // 2026-12-21 es lunes
  const d = new Date(2026, 11, 21 + (dow - 1), h, m, 0, 0);
  return d;
};

describe('isBlockedAt', () => {
  it('bloquea dentro de 08:00–20:00 y libera fuera', () => {
    expect(isBlockedAt(DEFAULT_SCHEDULE, at(8))).toBe(true);
    expect(isBlockedAt(DEFAULT_SCHEDULE, at(19, 59))).toBe(true);
    expect(isBlockedAt(DEFAULT_SCHEDULE, at(20))).toBe(false);
    expect(isBlockedAt(DEFAULT_SCHEDULE, at(7, 59))).toBe(false);
  });
  it('respeta los días', () => {
    const weekdays: Schedule = { start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5] };
    expect(isBlockedAt(weekdays, at(12, 0, 1))).toBe(true);
    expect(isBlockedAt(weekdays, at(12, 0, 6))).toBe(false);
  });
  it('soporta horarios que cruzan medianoche', () => {
    const night: Schedule = { start: '22:00', end: '06:00', days: [1] };
    expect(isBlockedAt(night, at(23, 0, 1))).toBe(true);
    expect(isBlockedAt(night, at(3, 0, 2))).toBe(true);
    expect(isBlockedAt(night, at(7, 0, 2))).toBe(false);
  });
});

describe('acceptScheduleChange', () => {
  const now = at(14);
  it('apretar aplica al instante', () => {
    const r = acceptScheduleChange({ current: DEFAULT_SCHEDULE }, { start: '07:00', end: '21:00', days: [0, 1, 2, 3, 4, 5, 6] }, now);
    expect(r.current.start).toBe('07:00');
    expect(r.pending).toBeUndefined();
  });
  it('aflojar queda pendiente hasta medianoche', () => {
    const r = acceptScheduleChange({ current: DEFAULT_SCHEDULE }, { start: '10:00', end: '18:00', days: [1, 2, 3, 4, 5] }, now);
    expect(r.current).toEqual(DEFAULT_SCHEDULE);
    expect(r.pending?.schedule.start).toBe('10:00');
    const eff = new Date(r.pending!.effectiveFrom);
    expect(eff.getHours()).toBe(0);
    expect(eff.getDate()).toBe(22);
    expect(resolveSchedule(r, at(23, 59)).pending).toBeDefined();
    expect(resolveSchedule(r, new Date(2026, 11, 22, 0, 0, 1)).current.start).toBe('10:00');
  });
  it('quitar un día es aflojar', () => {
    expect(isTighterOrEqual({ ...DEFAULT_SCHEDULE, days: [1, 2, 3, 4, 5] }, DEFAULT_SCHEDULE)).toBe(false);
    expect(isTighterOrEqual(DEFAULT_SCHEDULE, { ...DEFAULT_SCHEDULE, days: [1, 2, 3, 4, 5] })).toBe(true);
  });
  it('rechaza horarios inválidos', () => {
    expect(() => acceptScheduleChange({ current: DEFAULT_SCHEDULE }, { start: '25:00', end: '20:00', days: [1] }, now)).toThrow();
  });
});

describe("Napoleon's furloughs (breaks)", () => {
  const withBreaks: Schedule = { start: '08:00', end: '20:00', days: [0, 1, 2, 3, 4, 5, 6], breaks: ['12:00', '17:00'] };

  it('lifts the block for 15 minutes at each furlough', () => {
    expect(isBlockedAt(withBreaks, at(11, 59))).toBe(true);
    expect(isBlockedAt(withBreaks, at(12, 0))).toBe(false);
    expect(isBlockedAt(withBreaks, at(12, 14))).toBe(false);
    expect(isBlockedAt(withBreaks, at(12, 15))).toBe(true);
    expect(isBlockedAt(withBreaks, at(17, 5))).toBe(false);
    expect(isBlockedAt(withBreaks, at(17, 20))).toBe(true);
  });

  it('gives exactly two 15-minute windows per blocked day', () => {
    let free = 0;
    for (let m = parseMin('08:00'); m < parseMin('20:00'); m++) {
      if (!isBlockedAt(withBreaks, at(Math.floor(m / 60), m % 60))) free++;
    }
    expect(free).toBe(2 * 15);
  });

  it('ships two furloughs by default', () => {
    expect(DEFAULT_SCHEDULE.breaks).toEqual(['12:00', '17:00']);
    expect(isBlockedAt(DEFAULT_SCHEDULE, at(12, 5))).toBe(false);
  });

  it('isOnBreak only fires inside block hours, minutesLeftInBreak counts down', () => {
    expect(isOnBreak(withBreaks, at(12, 0))).toBe(true);
    expect(minutesLeftInBreak(withBreaks, at(12, 0))).toBe(15);
    expect(minutesLeftInBreak(withBreaks, at(12, 10))).toBe(5);
    expect(isOnBreak(withBreaks, at(13, 0))).toBe(false);
    // A furlough time outside block hours is not a break (block is already lifted).
    const night: Schedule = { start: '08:00', end: '20:00', days: [1], breaks: ['22:00'] };
    expect(isOnBreak(night, at(22, 0, 1))).toBe(false);
  });

  it('adding a furlough is a loosening (pending until midnight)', () => {
    const noBreaks: Schedule = { start: '08:00', end: '20:00', days: [0, 1, 2, 3, 4, 5, 6] };
    expect(isTighterOrEqual(withBreaks, noBreaks)).toBe(false); // adds free time → looser
    expect(isTighterOrEqual(noBreaks, withBreaks)).toBe(true); // removing furloughs is stricter
    const r = acceptScheduleChange({ current: noBreaks }, withBreaks, at(14));
    expect(r.pending?.schedule.breaks).toEqual(['12:00', '17:00']);
  });

  it('validates and compares breaks', () => {
    expect(validateSchedule({ ...withBreaks, breaks: ['12:00', '17:00', '19:00'] })).toMatch(/At most/);
    expect(validateSchedule({ ...withBreaks, breaks: ['nope'] })).toMatch(/Invalid break/);
    expect(validateSchedule(withBreaks)).toBeNull();
    expect(sameSchedule(withBreaks, { ...withBreaks, breaks: ['17:00', '12:00'] })).toBe(true);
    expect(sameSchedule(withBreaks, { ...withBreaks, breaks: ['12:00'] })).toBe(false);
  });
});

describe('minutesUntilChange', () => {
  it('cuenta hasta el fin del bloqueo', () => {
    expect(minutesUntilChange(DEFAULT_SCHEDULE, at(19, 30))).toBe(30);
    expect(minutesUntilChange(DEFAULT_SCHEDULE, at(7, 0))).toBe(60);
  });
});
