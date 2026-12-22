import { describe, it, expect } from 'vitest';
import { isBlockedAt, acceptScheduleChange, resolveSchedule, isTighterOrEqual, minutesUntilChange, DEFAULT_SCHEDULE, type Schedule } from '../src/schedule.js';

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

describe('minutesUntilChange', () => {
  it('cuenta hasta el fin del bloqueo', () => {
    expect(minutesUntilChange(DEFAULT_SCHEDULE, at(19, 30))).toBe(30);
    expect(minutesUntilChange(DEFAULT_SCHEDULE, at(7, 0))).toBe(60);
  });
});
