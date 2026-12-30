/** Pure helpers for the year calendar (12 month rows × 31 day columns). Day keys are "YYYY-MM-DD" in local time. */
import { dayKey, parseDayKey, addDays, daysBetween } from './dates.js';

export type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type Quarter = 1 | 2 | 3 | 4;
export type AdventureSlot = 0 | 1 | 2 | 3 | 4 | 5;
export const ADVENTURE_SLOTS = 6;

export const MONTHS: readonly Month[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const QUARTERS: readonly Quarter[] = [1, 2, 3, 4];
export const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;
export const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
/** index = JS getDay() (0 = Sunday) */
export const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export function daysInMonth(year: number, month: Month): number {
  return new Date(year, month, 0).getDate();
}

export function makeDayKey(year: number, month: Month, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function splitDayKey(key: string): { year: number; month: Month; day: number } {
  const [y, m, d] = key.split('-').map(Number);
  return { year: y ?? 0, month: ((m ?? 1) as Month), day: d ?? 1 };
}

export function isValidDayKey(key: unknown): key is string {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const { year, month, day } = splitDayKey(key);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(key: string): number {
  return parseDayKey(key).getDay();
}

export function isWeekend(key: string): boolean {
  const w = weekdayOf(key);
  return w === 0 || w === 6;
}

export function quarterOf(month: Month): Quarter {
  return Math.ceil(month / 3) as Quarter;
}

export function monthsOfQuarter(q: Quarter): [Month, Month, Month] {
  const first = ((q - 1) * 3 + 1) as Month;
  return [first, (first + 1) as Month, (first + 2) as Month];
}

export function quarterLabel(q: Quarter): string {
  const [a, , c] = monthsOfQuarter(q);
  return `${MONTH_SHORT[a - 1]}–${MONTH_SHORT[c - 1]}`;
}

export function monthRange(year: number, month: Month): { start: string; end: string } {
  return { start: makeDayKey(year, month, 1), end: makeDayKey(year, month, daysInMonth(year, month)) };
}

export function quarterRange(year: number, q: Quarter): { start: string; end: string } {
  const [a, , c] = monthsOfQuarter(q);
  return { start: monthRange(year, a).start, end: monthRange(year, c).end };
}

export function yearRange(year: number): { start: string; end: string } {
  return { start: makeDayKey(year, 1, 1), end: makeDayKey(year, 12, 31) };
}

export function daysInYear(year: number): number {
  return daysBetween(yearRange(year).start, yearRange(year).end) + 1;
}

/** Days from `today` (exclusive) to Dec 31 of `year` (inclusive). Negative when the year is over. */
export function daysLeftInYear(year: number, today: string): number {
  return daysBetween(today, yearRange(year).end);
}

/** Monday → Sunday day keys of the week that contains `key`. */
export function weekOf(key: string): string[] {
  const w = weekdayOf(key);
  const monday = addDays(key, w === 0 ? -6 : 1 - w);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export interface AdventureSlotRange {
  index: AdventureSlot;
  /** 1-based first month of the slot */
  fromMonth: Month;
  toMonth: Month;
  start: string;
  end: string;
  /** "JAN–FEB" */
  label: string;
}

/** Six two-month slots: one mini adventure roughly every eight weeks. */
export function adventureSlots(year: number): AdventureSlotRange[] {
  return Array.from({ length: ADVENTURE_SLOTS }, (_, i) => {
    const fromMonth = (i * 2 + 1) as Month;
    const toMonth = (fromMonth + 1) as Month;
    return {
      index: i as AdventureSlot,
      fromMonth,
      toMonth,
      start: monthRange(year, fromMonth).start,
      end: monthRange(year, toMonth).end,
      label: `${MONTH_SHORT[fromMonth - 1]}–${MONTH_SHORT[toMonth - 1]}`,
    };
  });
}

export function slotForMonth(month: Month): AdventureSlot {
  return Math.floor((month - 1) / 2) as AdventureSlot;
}

export function slotForDay(key: string): AdventureSlot {
  return slotForMonth(splitDayKey(key).month);
}

/** Clips a range to the calendar year. Swaps reversed bounds. Null when fully outside. */
export function clipToYear(start: string, end: string, year: number): { start: string; end: string } | null {
  let a = start;
  let b = end;
  if (daysBetween(a, b) < 0) [a, b] = [b, a];
  const yr = yearRange(year);
  if (daysBetween(a, yr.end) < 0 || daysBetween(yr.start, b) < 0) return null;
  return { start: daysBetween(yr.start, a) < 0 ? yr.start : a, end: daysBetween(b, yr.end) < 0 ? yr.end : b };
}

export interface CalendarSegment {
  id: string;
  month: Month;
  /** 1-based inclusive day columns */
  fromDay: number;
  toDay: number;
  /** first / last piece of the sticky (a multi-month strip renders one piece per month row) */
  isStart: boolean;
  isEnd: boolean;
  /** vertical lane inside the month row, assigned by layoutMonthLanes */
  lane: number;
}

/** A range crossing month boundaries becomes one segment per month row. */
export function segmentsForRange(id: string, start: string, end: string, year: number): CalendarSegment[] {
  const clipped = clipToYear(start, end, year);
  if (!clipped) return [];
  const s = splitDayKey(clipped.start);
  const e = splitDayKey(clipped.end);
  const out: CalendarSegment[] = [];
  for (let m = s.month; m <= e.month; m++) {
    const month = m as Month;
    out.push({
      id,
      month,
      fromDay: month === s.month ? s.day : 1,
      toDay: month === e.month ? e.day : daysInMonth(year, month),
      isStart: month === s.month,
      isEnd: month === e.month,
      lane: 0,
    });
  }
  return out;
}

/**
 * Greedy interval colouring for the segments of ONE month row: overlapping segments get increasing lanes,
 * a later non-overlapping one reuses the lowest free lane. Returns a new sorted array and the lane count.
 */
export function layoutMonthLanes(segments: CalendarSegment[]): { segments: CalendarSegment[]; lanes: number } {
  const sorted = [...segments].sort((a, b) => a.fromDay - b.fromDay || b.toDay - b.fromDay - (a.toDay - a.fromDay) || a.id.localeCompare(b.id));
  const laneEnd: number[] = [];
  const out = sorted.map((seg) => {
    let lane = laneEnd.findIndex((end) => end < seg.fromDay);
    if (lane === -1) {
      lane = laneEnd.length;
      laneEnd.push(0);
    }
    laneEnd[lane] = seg.toDay;
    return { ...seg, lane };
  });
  return { segments: out, lanes: laneEnd.length };
}

/** Today's key, or Jan 1 of the plan year when today is outside it (Napoleon waits at the start line). */
export function anchorDay(year: number, now: Date): string {
  const today = dayKey(now);
  if (splitDayKey(today).year === year) return today;
  return now.getFullYear() < year ? yearRange(year).start : yearRange(year).end;
}
