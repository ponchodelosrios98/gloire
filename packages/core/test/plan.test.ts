import { describe, it, expect } from 'vitest';
import { applyPlanAction, blankPlan, validatePlan, normalizePlan, rewardToGameEvent, PlanError, planStickies, habitStreak, daysClean, goalsInCell, GOAL_PALETTE, ADVENTURE_COLOR, type PlanState, type PlanAction } from '../src/plan.js';
import { seedPlan } from '../src/data/seed2027.js';
import { initialState, applyEvent, nextTerritory, normalizeGameState, type GameState } from '../src/events.js';
import { PLAN_GLOIRE, dayQualifies } from '../src/points.js';

const NOW = new Date(2027, 2, 14, 10, 0, 0); // 2027-03-14 10:00 local
const run = (p: PlanState, a: PlanAction, now = NOW, ctx = {}) => applyPlanAction(p, a, now, ctx);

describe('seed', () => {
  it('is a valid plan with the expected shape', () => {
    const s = seedPlan(2027, NOW);
    expect(validatePlan(s)).toBe(true);
    expect(s.categories).toHaveLength(3);
    expect(s.goals).toHaveLength(10);
    expect(s.milestones).toHaveLength(10);
    expect(s.adventures).toHaveLength(4);
    expect(s.habits).toHaveLength(3);
    expect(s.antiHabits).toHaveLength(3);
    const ids = [...s.categories, ...s.goals, ...s.milestones, ...s.adventures, ...s.habits, ...s.antiHabits].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of s.milestones) expect(s.goals.some((g) => g.id === m.goalId)).toBe(true);
    for (const g of s.goals) expect(s.categories.some((c) => c.id === g.categoryId)).toBe(true);
  });
  it('dated adventures, every battle and every goal show on the calendar', () => {
    const st = planStickies(seedPlan(2027, NOW));
    expect(st.filter((s) => s.kind === 'adventure').map((s) => s.id).sort()).toEqual(['a-burning-man', 'a-carnaval']);
    // every seeded goal has a target date at the end of its quarter
    expect(st.filter((s) => s.kind === 'goal')).toHaveLength(10);
    // and every seeded battle sits on the last day of its month
    expect(st.filter((s) => s.kind === 'milestone')).toHaveLength(10);
    expect(st.find((s) => s.id === 'm-hyrox-feb')).toMatchObject({ start: '2027-02-28', end: '2027-02-28' });
    expect(st.find((s) => s.id === 'g-hyrox')).toMatchObject({ start: '2027-03-31', end: '2027-03-31', color: 'green' });
  });
  it('a new battle lands on the calendar and keeps its day when moved to another month', () => {
    let p = run(seedPlan(2027, NOW), { type: 'milestone.add', id: 'mx', goalId: 'g-hyrox', month: 1, title: 'Shoes' }).plan;
    expect(p.milestones.find((m) => m.id === 'mx')!.day).toBe('2027-01-31');
    p = run(p, { type: 'milestone.move', id: 'mx', month: 2, index: 0 }).plan;
    expect(p.milestones.find((m) => m.id === 'mx')).toMatchObject({ month: 2, day: '2027-02-28' }); // clamped
    p = run(p, { type: 'milestone.update', id: 'mx', patch: { day: null } }).plan;
    expect(p.milestones.find((m) => m.id === 'mx')!.day).toBeNull(); // taking it off the calendar is still allowed
  });
  it('a goal target date in another quarter moves the campaign there', () => {
    const p = run(seedPlan(2027, NOW), { type: 'goal.update', id: 'g-hyrox', patch: { day: '2027-05-20' } }).plan;
    const g = p.goals.find((x) => x.id === 'g-hyrox')!;
    expect(g.day).toBe('2027-05-20');
    expect(g.quarter).toBe(2);
    expect(goalsInCell(p, 'cat-physical', 2).map((x) => x.id)).toEqual(['g-hyrox']);
    expect(goalsInCell(p, 'cat-physical', 1)).toHaveLength(0);
    const off = run(p, { type: 'goal.update', id: 'g-hyrox', patch: { day: null } }).plan;
    expect(off.goals.find((x) => x.id === 'g-hyrox')!.day).toBeNull();
    expect(() => run(p, { type: 'goal.update', id: 'g-hyrox', patch: { day: 'nope' } })).toThrow(PlanError);
  });
  it('blank plan keeps the three categories only', () => {
    const b = blankPlan(2027, NOW);
    expect(b.categories).toHaveLength(3);
    expect(b.goals).toHaveLength(0);
    expect(validatePlan(b)).toBe(true);
  });
  it('rejects garbage and dangling references', () => {
    expect(validatePlan({})).toBe(false);
    const s = seedPlan(2027, NOW);
    expect(validatePlan({ ...s, milestones: [{ ...s.milestones[0]!, goalId: 'nope' }] })).toBe(false);
  });
});

describe('crud and moves', () => {
  it('adds, renames, deletes with cascades', () => {
    let p = blankPlan(2027, NOW);
    p = run(p, { type: 'goal.add', id: 'g1', categoryId: 'cat-physical', quarter: 1, title: '  Marathon  ' }).plan;
    expect(p.goals[0]!.title).toBe('Marathon');
    p = run(p, { type: 'milestone.add', id: 'm1', goalId: 'g1', month: 2, title: 'Half' }).plan;
    p = run(p, { type: 'goal.update', id: 'g1', patch: { title: 'Full marathon' } }).plan;
    expect(p.goals[0]!.title).toBe('Full marathon');
    p = run(p, { type: 'goal.delete', id: 'g1' }).plan;
    expect(p.goals).toHaveLength(0);
    expect(p.milestones).toHaveLength(0);
  });
  it('deleting a category cascades and the last one is protected', () => {
    let p = seedPlan(2027, NOW);
    p = run(p, { type: 'category.delete', id: 'cat-handle' }).plan;
    expect(p.goals.some((g) => g.categoryId === 'cat-handle')).toBe(false);
    expect(p.milestones.some((m) => m.goalId === 'g-10m-arr')).toBe(false);
    p = run(p, { type: 'category.delete', id: 'cat-physical' }).plan;
    expect(() => run(p, { type: 'category.delete', id: 'cat-family-office' })).toThrow(PlanError);
  });
  it('unknown ids throw', () => {
    expect(() => run(seedPlan(2027, NOW), { type: 'goal.setDone', id: 'zzz', done: true })).toThrow(PlanError);
  });
  it('moving a goal renumbers both cells and clamps the index', () => {
    let p = blankPlan(2027, NOW);
    for (const id of ['a', 'b', 'c']) p = run(p, { type: 'goal.add', id, categoryId: 'cat-physical', quarter: 1, title: id }).plan;
    p = run(p, { type: 'goal.add', id: 'd', categoryId: 'cat-handle', quarter: 2, title: 'd' }).plan;
    p = run(p, { type: 'goal.move', id: 'a', categoryId: 'cat-handle', quarter: 2, index: 99 }).plan;
    expect(goalsInCell(p, 'cat-physical', 1).map((g) => [g.id, g.order])).toEqual([
      ['b', 0],
      ['c', 1],
    ]);
    expect(goalsInCell(p, 'cat-handle', 2).map((g) => [g.id, g.order])).toEqual([
      ['d', 0],
      ['a', 1],
    ]);
    p = run(p, { type: 'goal.move', id: 'a', categoryId: 'cat-handle', quarter: 2, index: 0 }).plan;
    expect(goalsInCell(p, 'cat-handle', 2).map((g) => g.id)).toEqual(['a', 'd']);
  });
  it('an empty title tears the post-it off', () => {
    let p = seedPlan(2027, NOW);
    p = run(p, { type: 'milestone.update', id: 'm-hyrox-feb', patch: { title: '   ' } }).plan;
    expect(p.milestones.some((m) => m.id === 'm-hyrox-feb')).toBe(false);
  });
  it('a note becomes an adventure in the slot of its start date', () => {
    let p = blankPlan(2027, NOW);
    p = run(p, { type: 'note.add', id: 'n1', title: 'Ski', start: '2027-03-12', end: '2027-03-10' }).plan;
    expect(p.notes[0]).toMatchObject({ start: '2027-03-10', end: '2027-03-12' });
    p = run(p, { type: 'note.toAdventure', id: 'n1' }).plan;
    expect(p.notes).toHaveLength(0);
    expect(p.adventures[0]).toMatchObject({ id: 'n1', slot: 1, start: '2027-03-10', end: '2027-03-12' });
  });
  it('dating an adventure moves it to the matching slot', () => {
    let p = seedPlan(2027, NOW);
    p = run(p, { type: 'adventure.update', id: 'a-baja', patch: { start: '2027-05-02', end: '2027-05-06' } }).plan;
    expect(p.adventures.find((a) => a.id === 'a-baja')!.slot).toBe(2);
  });
});

describe('rewards and the ledger', () => {
  it('a milestone pays once, undo never refunds, redo never pays again', () => {
    let p = seedPlan(2027, NOW);
    let r = run(p, { type: 'milestone.setDone', id: 'm-hyrox-feb', done: true });
    expect(r.rewards).toHaveLength(1);
    expect(r.rewards[0]).toMatchObject({ kind: 'milestone_done', key: 'milestone:m-hyrox-feb', gloire: PLAN_GLOIRE.MILESTONE });
    p = r.plan;
    expect(p.milestones.find((m) => m.id === 'm-hyrox-feb')!.doneAt).toBe(NOW.toISOString());
    expect(p.rewarded['milestone:m-hyrox-feb']).toBeTruthy();
    r = run(p, { type: 'milestone.setDone', id: 'm-hyrox-feb', done: false });
    expect(r.rewards).toHaveLength(0);
    expect(r.plan.milestones.find((m) => m.id === 'm-hyrox-feb')!.doneAt).toBeNull();
    r = run(r.plan, { type: 'milestone.setDone', id: 'm-hyrox-feb', done: true });
    expect(r.rewards).toHaveLength(0);
  });
  it('a conquered goal takes the next territory, or just gloire when the Empire is complete', () => {
    const r = run(seedPlan(2027, NOW), { type: 'goal.setDone', id: 'g-hyrox', done: true }, NOW, { nextTerritoryId: 'corse' });
    expect(r.rewards[0]).toMatchObject({ kind: 'goal_conquered', gloire: PLAN_GLOIRE.GOAL, territoryId: 'corse' });
    expect(r.plan.goals.find((g) => g.id === 'g-hyrox')!.conqueredTerritoryId).toBe('corse');
    const r2 = run(seedPlan(2027, NOW), { type: 'goal.setDone', id: 'g-hyrox', done: true }, NOW, { nextTerritoryId: null });
    expect(r2.rewards[0]!.territoryId).toBeNull();
  });
  it('habit checks pay once per day, reject the future, back-fill the past', () => {
    let p = seedPlan(2027, NOW);
    let r = run(p, { type: 'habit.check', id: 'h-reading', day: '2027-03-14', checked: true });
    expect(r.rewards[0]).toMatchObject({ kind: 'habit_checked', gloire: PLAN_GLOIRE.HABIT_CHECK, key: 'habit:h-reading:2027-03-14' });
    p = r.plan;
    r = run(p, { type: 'habit.check', id: 'h-reading', day: '2027-03-14', checked: false });
    expect(r.rewards).toHaveLength(0);
    expect(r.plan.habits.find((h) => h.id === 'h-reading')!.checks['2027-03-14']).toBeUndefined();
    r = run(r.plan, { type: 'habit.check', id: 'h-reading', day: '2027-03-14', checked: true });
    expect(r.rewards).toHaveLength(0);
    expect(() => run(p, { type: 'habit.check', id: 'h-reading', day: '2027-03-15', checked: true })).toThrow(PlanError);
    r = run(p, { type: 'habit.check', id: 'h-reading', day: '2027-03-12', checked: true });
    expect(r.rewards[0]!.ts.startsWith('2027-03-12')).toBe(true);
  });
  it('a slip costs gloire once; deleting the record does not refund', () => {
    let p = seedPlan(2027, NOW);
    let r = run(p, { type: 'antiHabit.slip', id: 'n-2', slipId: 's1', day: '2027-03-14' });
    expect(r.rewards[0]).toMatchObject({ kind: 'antihabit_slip', gloire: PLAN_GLOIRE.SLIP });
    p = r.plan;
    r = run(p, { type: 'antiHabit.slip', id: 'n-2', slipId: 's1', day: '2027-03-14' });
    expect(r.rewards).toHaveLength(0);
    expect(r.plan.antiHabits.find((n) => n.id === 'n-2')!.slips).toHaveLength(1);
    r = run(r.plan, { type: 'antiHabit.deleteSlip', id: 'n-2', slipId: 's1' });
    expect(r.rewards).toHaveLength(0);
    expect(r.plan.rewarded['slip:s1']).toBeTruthy();
  });
  it('reset keeps the ledger so the example cannot be farmed', () => {
    let p = seedPlan(2027, NOW);
    p = run(p, { type: 'milestone.setDone', id: 'm-hyrox-feb', done: true }).plan;
    p = run(p, { type: 'plan.reset', mode: 'seed' }).plan;
    expect(p.milestones.find((m) => m.id === 'm-hyrox-feb')!.done).toBe(false);
    const r = run(p, { type: 'milestone.setDone', id: 'm-hyrox-feb', done: true });
    expect(r.rewards).toHaveLength(0);
    const b = run(p, { type: 'plan.reset', mode: 'blank' }).plan;
    expect(b.goals).toHaveLength(0);
    expect(b.rewarded['milestone:m-hyrox-feb']).toBeTruthy();
  });
  it('an adventure pays once', () => {
    const r = run(seedPlan(2027, NOW), { type: 'adventure.setDone', id: 'a-carnaval', done: true });
    expect(r.rewards[0]).toMatchObject({ kind: 'adventure_done', gloire: PLAN_GLOIRE.ADVENTURE });
  });
});

describe('game integration', () => {
  const apply = (s: GameState, kind: PlanAction) => {
    const r = run(seedPlan(2027, NOW), kind, NOW, { nextTerritoryId: nextTerritory(s)?.territory.id ?? null });
    return r.rewards.reduce((st, rw) => applyEvent(st, rewardToGameEvent(rw)), s);
  };
  it('milestone and goal rewards land in gloire; the goal takes a free territory', () => {
    let s = initialState();
    s = apply(s, { type: 'milestone.setDone', id: 'm-hyrox-feb', done: true });
    expect(s.gloire).toBe(PLAN_GLOIRE.MILESTONE);
    s = apply(s, { type: 'goal.setDone', id: 'g-hyrox', done: true });
    expect(s.gloire).toBe(PLAN_GLOIRE.MILESTONE + PLAN_GLOIRE.GOAL);
    expect(s.territories).toEqual(['corse']);
    expect(nextTerritory(s)!.territory.id).toBe('provence');
  });
  it('the same reward applied twice is a no-op', () => {
    const r = run(seedPlan(2027, NOW), { type: 'milestone.setDone', id: 'm-hyrox-feb', done: true });
    const ev = rewardToGameEvent(r.rewards[0]!);
    const s = applyEvent(applyEvent(initialState(), ev), ev);
    expect(s.gloire).toBe(PLAN_GLOIRE.MILESTONE);
  });
  it('three habit check-ins qualify the day for the streak', () => {
    let s = initialState();
    let p = seedPlan(2027, NOW);
    for (const id of ['h-wake-6am', 'h-healthy-food', 'h-reading']) {
      const r = run(p, { type: 'habit.check', id, day: '2027-03-14', checked: true });
      p = r.plan;
      s = r.rewards.reduce((st, rw) => applyEvent(st, rewardToGameEvent(rw)), s);
    }
    expect(s.days['2027-03-14']!.habitChecks).toBe(3);
    expect(dayQualifies(s.days['2027-03-14']!)).toBe(true);
    expect(s.streak).toBe(1);
  });
  it('a slip on an empty purse clamps at zero', () => {
    const s = apply(initialState(), { type: 'antiHabit.slip', id: 'n-1', slipId: 'x', day: '2027-03-14' });
    expect(s.gloire).toBe(0);
  });
  it('normalizeGameState fills habitChecks on old save files', () => {
    const old = initialState();
    old.days['2027-01-01'] = { cleanHours: 1, attempts: 0, bypasses: 0, battles: 0, battleMinutes: 0, gloireEarned: 10, ordreDone: false } as never;
    const n = normalizeGameState(old);
    expect(n.days['2027-01-01']!.habitChecks).toBe(0);
    expect(normalizeGameState(n)).toBe(n);
  });
});

describe('selectors and normalization', () => {
  it('habit streak counts back from today or yesterday', () => {
    const h = { id: 'h', title: 't', quarter: 1 as const, color: 'green' as const, order: 0, checks: { '2027-03-12': 'x', '2027-03-13': 'x' } };
    expect(habitStreak(h, '2027-03-14')).toBe(2);
    expect(habitStreak({ ...h, checks: { ...h.checks, '2027-03-14': 'x' } }, '2027-03-14')).toBe(3);
    expect(habitStreak({ ...h, checks: {} }, '2027-03-14')).toBe(0);
  });
  it('days clean counts from the last slip or the creation day', () => {
    const n = { id: 'n', text: 't', order: 0, createdAt: '2027-01-01', slips: [] };
    expect(daysClean(n, '2027-03-14')).toBe(72);
    expect(daysClean({ ...n, slips: [{ id: 's', day: '2027-03-10', ts: 'x' }] }, '2027-03-14')).toBe(4);
    expect(daysClean(n, '2026-12-28')).toBe(0);
  });
  it('normalizePlan fills missing fields and drops dangling milestones', () => {
    const raw = seedPlan(2027, NOW) as unknown as Record<string, unknown>;
    delete raw.rewarded;
    delete raw.notes;
    (raw.milestones as unknown[]).push({ id: 'stray', goalId: 'gone', month: 1, title: 'x' });
    expect(validatePlan(raw)).toBe(false); // dangling ref rejected at import time
    const n = normalizePlan({ ...(raw as unknown as PlanState) });
    expect(n.rewarded).toEqual({});
    expect(n.notes).toEqual([]);
    expect(n.milestones.some((m) => m.id === 'stray')).toBe(false);
  });
});

describe('paper colours', () => {
  it('every seeded campaign owns a palette colour and its battles wear it on the calendar', () => {
    const s = seedPlan(2027, NOW);
    expect(s.goals.every((g) => g.color && GOAL_PALETTE.includes(g.color))).toBe(true);
    expect(new Set(s.goals.slice(0, GOAL_PALETTE.length).map((g) => g.color)).size).toBe(Math.min(s.goals.length, GOAL_PALETTE.length));
    const st = planStickies(s);
    const brazil = s.goals.find((g) => g.id === 'g-brazil')!;
    for (const m of s.milestones.filter((m) => m.goalId === 'g-brazil')) expect(st.find((x) => x.id === m.id)?.color).toBe(brazil.color);
  });
  it('goal.add picks the least-used palette colour; adventures default to the travel colour', () => {
    let p = blankPlan(2027, NOW);
    const seen: string[] = [];
    for (let i = 0; i < GOAL_PALETTE.length; i++) {
      p = run(p, { type: 'goal.add', id: `g${i}`, categoryId: p.categories[0]!.id, quarter: 1, title: `G${i}` }).plan;
      seen.push(p.goals[i]!.color!);
    }
    expect(new Set(seen).size).toBe(GOAL_PALETTE.length);
    p = run(p, { type: 'adventure.add', id: 'a1', title: 'Baja', slot: 0 }).plan;
    expect(p.adventures[0]!.color).toBe(ADVENTURE_COLOR);
  });
  it('normalizePlan colours goals saved without a colour', () => {
    const s = seedPlan(2027, NOW);
    const old = { ...s, goals: s.goals.map(({ color: _c, ...g }) => g) } as unknown as PlanState;
    const n = normalizePlan(old);
    expect(n.goals.every((g) => g.color)).toBe(true);
    expect(n.goals[0]!.color).toBe(GOAL_PALETTE[0]);
  });
});

describe('THE WEEK', () => {
  it('collects campaigns, battles, adventures and notes of the week and counts progress', async () => {
    const { blankPlan, applyPlanAction, weekAgenda, weekNumber } = await import('../src/plan.js');
    const now = new Date('2027-03-17T12:00:00Z'); // Wednesday
    let plan = blankPlan(2027, now);
    const run = (a: Parameters<typeof applyPlanAction>[1]) => (plan = applyPlanAction(plan, a, now).plan);
    run({ type: 'goal.add', id: 'g1', categoryId: 'cat-handle', quarter: 1, title: 'Ship v2', day: '2027-03-19' });
    run({ type: 'milestone.add', id: 'm1', goalId: 'g1', month: 3, title: 'Beta out', day: '2027-03-16' });
    run({ type: 'milestone.add', id: 'm2', goalId: 'g1', month: 3, title: 'Launch post' }); // unpinned → Mar 31, not this week
    run({ type: 'adventure.add', id: 'a1', title: 'Cabo', slot: 1, start: '2027-03-13', end: '2027-03-16' });
    run({ type: 'note.add', id: 'n1', title: 'Taxes', start: '2027-03-21', end: '2027-03-23' });
    run({ type: 'habit.add', id: 'h1', title: 'Run', quarter: 1 });
    run({ type: 'habit.add', id: 'h2', title: 'Read', quarter: 1 });
    run({ type: 'habit.check', id: 'h1', day: '2027-03-15', checked: true });
    run({ type: 'habit.check', id: 'h1', day: '2027-03-17', checked: true });
    run({ type: 'milestone.setDone', id: 'm1', done: true });
    const w = weekAgenda(plan, '2027-03-17', '2027-03-17');
    expect(w.key).toBe('2027-03-15');
    expect(w.number).toBe(12);
    expect(weekNumber(2027, '2027-01-01')).toBe(1);
    expect(w.items['2027-03-19']!.map((i) => i.kind)).toEqual(['goal']);
    expect(w.items['2027-03-16']!.map((i) => `${i.kind}:${i.id}`)).toEqual(['milestone:m1', 'adventure:a1']);
    expect(w.items['2027-03-15']![0]).toMatchObject({ kind: 'adventure', contFrom: true, contTo: true });
    expect(w.items['2027-03-16']![1]).toMatchObject({ kind: 'adventure', contFrom: true, contTo: false });
    expect(w.items['2027-03-21']![0]).toMatchObject({ kind: 'note', contFrom: false, contTo: true });
    expect(w.items['2027-03-18']).toEqual([]);
    expect(w.habits.map((h) => h.id)).toEqual(['h1', 'h2']);
    expect(w.progress).toMatchObject({ checks: 2, checksPossible: 6, battlesDone: 1, battlesTotal: 1, campaignsDone: 0, campaignsTotal: 1, adventuresDone: 0, adventuresTotal: 1, slips: 0 });
  });

  it('keeps a journal per week, keyed by Monday, and normalizes it', async () => {
    const { blankPlan, applyPlanAction, normalizePlan, weekAgenda } = await import('../src/plan.js');
    const now = new Date('2027-03-17T12:00:00Z');
    let plan = blankPlan(2027, now);
    plan = applyPlanAction(plan, { type: 'week.setNote', week: '2027-03-19', text: '  Good week.  ' }, now).plan;
    expect(plan.journal).toEqual({ '2027-03-15': 'Good week.' });
    expect(weekAgenda(plan, '2027-03-15', '2027-03-17').journal).toBe('Good week.');
    plan = applyPlanAction(plan, { type: 'week.setNote', week: '2027-03-15', text: '' }, now).plan;
    expect(plan.journal).toEqual({});
    const legacy = { ...plan, journal: { '2027-03-18': ' x ', bad: 'y', '2027-03-22': '' } } as typeof plan;
    expect(normalizePlan(legacy).journal).toEqual({ '2027-03-15': 'x' });
    const noJournal = { ...plan } as Partial<typeof plan>;
    delete noJournal.journal;
    expect(normalizePlan(noJournal as typeof plan).journal).toEqual({});
  });
});
