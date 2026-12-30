/**
 * View model for the DESERTER! page: everything the blocked page needs to draw the year poster
 * and remind you why you are supposed to be focused. Pure: computed by the watcher, inlined as JSON.
 */
import { dayKey, daysBetween } from './dates.js';
import { MONTHS, MONTH_SHORT, QUARTERS, daysInMonth, weekdayOf, makeDayKey, splitDayKey, anchorDay, daysLeftInYear, quarterLabel, quarterOf, layoutMonthLanes, segmentsForRange, type Month, type Quarter } from './calendar.js';
import { planStickies, goalsInQuarter, goalColor, milestonesOf, habitsInQuarter, habitStreak, daysClean, categoriesSorted, type PlanState, type PostItColor } from './plan.js';
import type { GameState } from './events.js';

export interface BlockedMonth {
  m: Month;
  label: string;
  days: number;
  /** weekday (0 = Sunday) of day 1 */
  firstWeekday: number;
  lanes: number;
}
export interface BlockedSegment {
  month: Month;
  fromDay: number;
  toDay: number;
  lane: number;
  isStart: boolean;
  isEnd: boolean;
  title: string;
  color: PostItColor;
  kind: 'adventure' | 'milestone' | 'note' | 'goal';
  done: boolean;
}
export interface BlockedGoal {
  title: string;
  category: string;
  color: PostItColor;
  done: boolean;
  battlesDone: number;
  battlesTotal: number;
  /** next open battle for this goal, if any */
  nextBattle: string | null;
  /** target dayKey, if set */
  day: string | null;
}
export interface BlockedQuarter {
  q: Quarter;
  label: string;
  current: boolean;
  goals: BlockedGoal[];
}
export interface BlockedHabit {
  title: string;
  color: PostItColor;
  checkedToday: boolean;
  streak: number;
}
export interface BlockedView {
  generatedAt: string;
  year: number;
  quote: string;
  today: string;
  /** today, or Jan 1 / Dec 31 of the plan year when outside it: where Napoleon stands */
  anchor: string;
  /** days left in the plan year; negative = days until it starts; null = year over */
  daysLeft: number | null;
  months: BlockedMonth[];
  segments: BlockedSegment[];
  quarters: BlockedQuarter[];
  /** the reminder: open goals of the current quarter (falls back to the whole year when the quarter is clear) */
  focus: BlockedGoal[];
  habits: BlockedHabit[];
  antiHabits: { text: string; daysClean: number }[];
  /** focus streak: consecutive qualifying days with ≤2 attempts */
  streak: number;
  /** day of the plan year (1-based, 0 before it starts) and its length */
  yearDay: number;
  yearDays: number;
  goalsDone: number;
  goalsTotal: number;
  battlesDone: number;
  battlesTotal: number;
}

export function buildBlockedView(plan: PlanState, game: GameState | null, now: Date = new Date()): BlockedView {
  const year = plan.year;
  const today = dayKey(now);
  const anchor = anchorDay(year, now);
  const todayYear = splitDayKey(today).year;
  const { month: anchorMonth } = splitDayKey(anchor);
  const curQ = quarterOf(anchorMonth);
  const catName = new Map(plan.categories.map((c) => [c.id, c.name]));

  // calendar
  const byMonth = new Map<Month, { seg: ReturnType<typeof segmentsForRange>[number]; title: string; color: PostItColor; kind: BlockedSegment['kind']; done: boolean }[]>();
  for (const st of planStickies(plan)) {
    for (const seg of segmentsForRange(st.id, st.start, st.end, year)) {
      const list = byMonth.get(seg.month) ?? [];
      list.push({ seg, title: st.title, color: st.color, kind: st.kind, done: st.done });
      byMonth.set(seg.month, list);
    }
  }
  const months: BlockedMonth[] = [];
  const segments: BlockedSegment[] = [];
  for (const m of MONTHS) {
    const list = byMonth.get(m) ?? [];
    const laid = layoutMonthLanes(list.map((x) => x.seg));
    months.push({ m, label: MONTH_SHORT[m - 1]!, days: daysInMonth(year, m), firstWeekday: weekdayOf(makeDayKey(year, m, 1)), lanes: laid.lanes });
    for (const s of laid.segments) {
      const src = list.find((x) => x.seg.id === s.id)!;
      segments.push({ month: m, fromDay: s.fromDay, toDay: s.toDay, lane: s.lane, isStart: s.isStart, isEnd: s.isEnd, title: src.title, color: src.color, kind: src.kind, done: src.done });
    }
  }

  // goals
  const toGoal = (g: PlanState['goals'][number]): BlockedGoal => {
    const ms = milestonesOf(plan, g.id);
    return {
      title: g.title,
      category: catName.get(g.categoryId) ?? '',
      color: goalColor(plan, g),
      done: g.done,
      battlesDone: ms.filter((x) => x.done).length,
      battlesTotal: ms.length,
      nextBattle: ms.find((x) => !x.done)?.title ?? null,
      day: g.day,
    };
  };
  const quarters: BlockedQuarter[] = QUARTERS.map((q) => ({ q, label: quarterLabel(q), current: q === curQ, goals: goalsInQuarter(plan, q).map(toGoal) }));
  const openInQuarter = goalsInQuarter(plan, curQ).filter((g) => !g.done);
  const catOrder = new Map(categoriesSorted(plan).map((c, i) => [c.id, i]));
  const openAll = plan.goals.filter((g) => !g.done).sort((a, b) => a.quarter - b.quarter || (catOrder.get(a.categoryId) ?? 0) - (catOrder.get(b.categoryId) ?? 0) || a.order - b.order);
  const focus = (openInQuarter.length > 0 ? openInQuarter : openAll).slice(0, 6).map(toGoal);

  const habits: BlockedHabit[] = habitsInQuarter(plan, curQ).map((h) => ({ title: h.title, color: h.color, checkedToday: !!h.checks[today], streak: habitStreak(h, today) }));
  const antiHabits = [...plan.antiHabits].sort((a, b) => a.order - b.order).map((n) => ({ text: n.text, daysClean: daysClean(n, today) }));

  let daysLeft: number | null;
  if (todayYear < year) daysLeft = -daysBetween(today, `${year}-01-01`);
  else if (todayYear > year) daysLeft = null;
  else daysLeft = daysLeftInYear(year, today);
  const yearDays = daysBetween(`${year}-01-01`, `${year}-12-31`) + 1;
  const yearDay = todayYear < year ? 0 : todayYear > year ? yearDays : yearDays - daysLeftInYear(year, today);

  return {
    generatedAt: now.toISOString(),
    year,
    quote: plan.quote,
    today,
    anchor,
    daysLeft,
    months,
    segments,
    quarters,
    focus,
    habits,
    antiHabits,
    streak: game?.streak ?? 0,
    yearDay,
    yearDays,
    goalsDone: plan.goals.filter((g) => g.done).length,
    goalsTotal: plan.goals.length,
    battlesDone: plan.milestones.filter((m) => m.done).length,
    battlesTotal: plan.milestones.length,
  };
}
