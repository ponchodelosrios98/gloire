import { describe, it, expect } from 'vitest';
import { buildBlockedView } from '../src/blockedView.js';
import { seedPlan } from '../src/data/seed2027.js';
import { applyPlanAction } from '../src/plan.js';
import { initialState } from '../src/events.js';

const NOW = new Date(2027, 2, 14, 10, 0, 0); // 2027-03-14

describe('buildBlockedView', () => {
  it('draws twelve months with the dated adventures as segments', () => {
    const v = buildBlockedView(seedPlan(2027, NOW), initialState(), NOW);
    expect(v.year).toBe(2027);
    expect(v.months).toHaveLength(12);
    expect(v.months[1]).toMatchObject({ m: 2, days: 28, firstWeekday: 1 }); // Feb 1 2027 is a Monday
    const titles = v.segments.map((s) => s.title);
    expect(titles).toContain('Carnaval in Brazil');
    expect(v.segments.filter((s) => s.title === 'Burning Man')).toHaveLength(2); // Aug + Sep pieces
    expect(v.segments.find((s) => s.title === 'Burning Man' && s.month === 8)).toMatchObject({ isStart: true, isEnd: false, toDay: 31 });
    // goals sit on their target date (seed: last day of the quarter)
    expect(v.segments.find((s) => s.kind === 'goal' && s.title === 'Hyrox with Nava')).toMatchObject({ month: 3, fromDay: 31, toDay: 31, color: 'green' });
  });

  it('focuses on the open goals of the current quarter and knows today', () => {
    const v = buildBlockedView(seedPlan(2027, NOW), initialState(), NOW);
    expect(v.today).toBe('2027-03-14');
    expect(v.anchor).toBe('2027-03-14');
    expect(v.daysLeft).toBe(292);
    expect(v.yearDay).toBe(73);
    expect(v.yearDays).toBe(365);
    expect(v).toMatchObject({ goalsDone: 0, goalsTotal: 10, battlesDone: 0, battlesTotal: 10, streak: 0 });
    expect(v.quarters.find((q) => q.current)?.q).toBe(1);
    expect(v.focus.map((g) => g.title)).toEqual(['Hyrox with Nava', 'Movana Profitable', 'Brazil']);
    expect(v.focus[0]).toMatchObject({ category: 'Physical', battlesTotal: 2, battlesDone: 0, nextBattle: 'Run 10KM again with great pace' });
    expect(v.habits.map((h) => h.title)).toHaveLength(3);
    expect(v.antiHabits).toHaveLength(3);
  });

  it('falls back to the whole year once the quarter is clear, and counts down before the year', () => {
    let p = seedPlan(2027, NOW);
    for (const id of ['g-hyrox', 'g-movana', 'g-brazil']) p = applyPlanAction(p, { type: 'goal.setDone', id, done: true }, NOW).plan;
    const v = buildBlockedView(p, null, NOW);
    expect(v.focus[0]?.title).toBe('Raíces profitable'); // first open goal of Q2
    const before = buildBlockedView(p, null, new Date(2026, 11, 28, 9, 0, 0));
    expect(before.anchor).toBe('2027-01-01');
    expect(before.daysLeft).toBe(-4);
    expect(before.yearDay).toBe(0);
    expect(v.goalsDone).toBe(3);
  });
});
