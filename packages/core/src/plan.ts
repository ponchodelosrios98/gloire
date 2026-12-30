/**
 * The planning wall: yearly goals by category × quarter, monthly milestones, mini adventures,
 * winning habits, anti-habits and free calendar post-its. Pure reducer; rewards are returned,
 * never applied here (the main process turns them into GameEvents).
 */
import { dayKey, parseDayKey, daysBetween, addDays } from './dates.js';
import { PLAN_GLOIRE } from './points.js';
import type { GameEvent, GameState } from './events.js';
import {
  isValidDayKey,
  splitDayKey,
  yearRange,
  slotForDay,
  quarterOf,
  daysInMonth,
  makeDayKey,
  weekOf,
  monthRange,
  type Month,
  type Quarter,
  type AdventureSlot,
  ADVENTURE_SLOTS,
} from './calendar.js';
import { seedPlan } from './data/seed2027.js';

export type { Month, Quarter, AdventureSlot };

export type PostItColor = 'yellow' | 'pink' | 'green' | 'purple' | 'red' | 'blue' | 'orange' | 'teal' | 'lime' | 'coral' | 'rose';
export const POSTIT_COLORS: readonly PostItColor[] = ['yellow', 'pink', 'green', 'purple', 'red', 'blue', 'orange', 'teal', 'lime', 'coral', 'rose'];
/** Every campaign gets its own paper colour, shared with its battles; yellow is for free notes and orange for adventures. */
export const GOAL_PALETTE: readonly PostItColor[] = ['green', 'blue', 'purple', 'pink', 'red', 'teal', 'lime', 'coral', 'rose'];
/** Travel paper: mini adventures are orange everywhere unless recoloured. */
export const ADVENTURE_COLOR: PostItColor = 'orange';
/** The least-used palette colour among the given goals (first in palette order on a tie). */
export function pickGoalColor(goals: readonly { color?: PostItColor }[]): PostItColor {
  const used = new Map<PostItColor, number>();
  for (const g of goals) if (g.color) used.set(g.color, (used.get(g.color) ?? 0) + 1);
  let best = GOAL_PALETTE[0]!;
  let bestN = Infinity;
  for (const c of GOAL_PALETTE) {
    const n = used.get(c) ?? 0;
    if (n < bestN) {
      best = c;
      bestN = n;
    }
  }
  return best;
}

export interface PlanCategory {
  id: string;
  name: string;
  color: PostItColor;
  order: number;
}
export interface PlanGoal {
  id: string;
  categoryId: string;
  quarter: Quarter;
  title: string;
  note?: string;
  /** falls back to the category color */
  color?: PostItColor;
  /** position inside its (categoryId, quarter) cell */
  order: number;
  done: boolean;
  doneAt: string | null;
  /** optional target dayKey → the goal shows on the calendar as its deadline */
  day: string | null;
  /** territory that fell when this campaign was won */
  conqueredTerritoryId: string | null;
}
export interface PlanMilestone {
  id: string;
  goalId: string;
  month: Month;
  title: string;
  note?: string;
  /** optional dayKey pin → shows on the calendar */
  day: string | null;
  order: number;
  done: boolean;
  doneAt: string | null;
}
export interface PlanAdventure {
  id: string;
  title: string;
  note?: string;
  slot: AdventureSlot;
  color: PostItColor;
  /** dayKeys, both or neither; when set the adventure shows on the calendar */
  start: string | null;
  end: string | null;
  order: number;
  done: boolean;
  doneAt: string | null;
}
export interface PlanHabit {
  id: string;
  title: string;
  quarter: Quarter;
  color: PostItColor;
  order: number;
  /** dayKey → ISO ts of the check-in */
  checks: Record<string, string>;
}
export interface PlanSlip {
  id: string;
  day: string;
  ts: string;
  note?: string;
}
export interface PlanAntiHabit {
  id: string;
  text: string;
  order: number;
  /** dayKey; "days clean" counts from here when there is no slip */
  createdAt: string;
  slips: PlanSlip[];
}
/** Free post-it on the year calendar */
export interface PlanNote {
  id: string;
  title: string;
  start: string;
  end: string;
  color: PostItColor;
  order: number;
}

export interface PlanState {
  version: 1;
  year: number;
  quote: string;
  categories: PlanCategory[];
  goals: PlanGoal[];
  milestones: PlanMilestone[];
  adventures: PlanAdventure[];
  habits: PlanHabit[];
  antiHabits: PlanAntiHabit[];
  notes: PlanNote[];
  /** weekly log (bitácora): Monday dayKey → free text, written from THE WEEK */
  journal: Record<string, string>;
  /** reward ledger: ledgerKey → ISO ts. Survives resets, so every key pays once, ever. */
  rewarded: Record<string, string>;
  updatedAt: string;
}

export const PLAN_QUOTE = "If you don't plan your year, the year will plan itself—and you probably won't like the result.";
export const DEFAULT_PLAN_YEAR = 2027;

// ---------------------------------------------------------------- actions

type Patch<T, K extends keyof T> = Partial<Pick<T, K>>;

export type PlanAction =
  | { type: 'plan.setYear'; year: number }
  | { type: 'plan.setQuote'; quote: string }
  | { type: 'plan.reset'; mode: 'seed' | 'blank' }
  | { type: 'plan.replace'; plan: PlanState }
  | { type: 'category.add'; id: string; name: string; color: PostItColor }
  | { type: 'category.update'; id: string; patch: Patch<PlanCategory, 'name' | 'color'> }
  | { type: 'category.reorder'; ids: string[] }
  | { type: 'category.delete'; id: string }
  | { type: 'goal.add'; id: string; categoryId: string; quarter: Quarter; title: string; color?: PostItColor; day?: string | null }
  | { type: 'goal.update'; id: string; patch: Patch<PlanGoal, 'title' | 'note' | 'color' | 'day'> }
  | { type: 'goal.move'; id: string; categoryId: string; quarter: Quarter; index: number }
  | { type: 'goal.setDone'; id: string; done: boolean }
  | { type: 'goal.delete'; id: string }
  | { type: 'milestone.add'; id: string; goalId: string; month: Month; title: string; day?: string | null }
  | { type: 'milestone.update'; id: string; patch: Patch<PlanMilestone, 'title' | 'note' | 'day'> }
  | { type: 'milestone.move'; id: string; month: Month; index: number; goalId?: string }
  | { type: 'milestone.setDone'; id: string; done: boolean }
  | { type: 'milestone.delete'; id: string }
  | { type: 'adventure.add'; id: string; title: string; slot: AdventureSlot; color?: PostItColor; start?: string | null; end?: string | null }
  | { type: 'adventure.update'; id: string; patch: Patch<PlanAdventure, 'title' | 'note' | 'color' | 'start' | 'end'> }
  | { type: 'adventure.move'; id: string; slot: AdventureSlot; index: number }
  | { type: 'adventure.setDone'; id: string; done: boolean }
  | { type: 'adventure.delete'; id: string }
  | { type: 'habit.add'; id: string; title: string; quarter: Quarter; color?: PostItColor }
  | { type: 'habit.update'; id: string; patch: Patch<PlanHabit, 'title' | 'color'> }
  | { type: 'habit.move'; id: string; quarter: Quarter; index: number }
  | { type: 'habit.check'; id: string; day: string; checked: boolean }
  | { type: 'habit.delete'; id: string }
  | { type: 'antiHabit.add'; id: string; text: string }
  | { type: 'antiHabit.update'; id: string; patch: Patch<PlanAntiHabit, 'text'> }
  | { type: 'antiHabit.reorder'; ids: string[] }
  | { type: 'antiHabit.slip'; id: string; slipId: string; day: string; note?: string }
  | { type: 'antiHabit.deleteSlip'; id: string; slipId: string }
  | { type: 'antiHabit.delete'; id: string }
  | { type: 'note.add'; id: string; title: string; start: string; end: string; color?: PostItColor }
  | { type: 'note.update'; id: string; patch: Patch<PlanNote, 'title' | 'color'> }
  | { type: 'note.move'; id: string; start: string; end: string }
  | { type: 'note.toAdventure'; id: string; slot?: AdventureSlot }
  | { type: 'note.delete'; id: string }
  | { type: 'week.setNote'; week: string; text: string };

export type RewardKind = 'milestone_done' | 'goal_conquered' | 'adventure_done' | 'habit_checked' | 'antihabit_slip';

export interface RewardEvent {
  kind: RewardKind;
  /** ledger key; the GameEvent id is `plan:${key}` */
  key: string;
  /** signed gloire delta */
  gloire: number;
  title: string;
  ts: string;
  refId: string;
  goalId?: string;
  day?: string;
  territoryId?: string | null;
}

export interface PlanContext {
  /** territory the Empire would grant next; null when everything is conquered */
  nextTerritoryId?: string | null;
}

export type PlanDispatchResult = { ok: true; plan: PlanState; state: GameState; rewards: RewardEvent[] } | { ok: false; message: string };

export class PlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlanError';
  }
}

// ---------------------------------------------------------------- helpers

function clonePlan(p: PlanState): PlanState {
  return {
    ...p,
    categories: p.categories.map((c) => ({ ...c })),
    goals: p.goals.map((g) => ({ ...g })),
    milestones: p.milestones.map((m) => ({ ...m })),
    adventures: p.adventures.map((a) => ({ ...a })),
    habits: p.habits.map((h) => ({ ...h, checks: { ...h.checks } })),
    antiHabits: p.antiHabits.map((n) => ({ ...n, slips: n.slips.map((s) => ({ ...s })) })),
    notes: p.notes.map((n) => ({ ...n })),
    journal: { ...(p.journal ?? {}) },
    rewarded: { ...p.rewarded },
  };
}

function must<T extends { id: string }>(list: T[], id: string, what: string): T {
  const x = list.find((i) => i.id === id);
  if (!x) throw new PlanError(`${what} not found`);
  return x;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/**
 * Renumbers `order` inside every cell. When `moved` is given, that item is placed at `index`
 * inside its (new) cell first. Source cells renumber naturally.
 */
function renumberCells<T extends { id: string; order: number }>(items: T[], cellOf: (t: T) => string, moved?: { id: string; index: number }) {
  const groups = new Map<string, T[]>();
  for (const it of items) {
    const k = cellOf(it);
    let g = groups.get(k);
    if (!g) groups.set(k, (g = []));
    g.push(it);
  }
  for (const g of groups.values()) {
    g.sort((a, b) => a.order - b.order);
    if (moved) {
      const i = g.findIndex((x) => x.id === moved.id);
      if (i >= 0) {
        const [m] = g.splice(i, 1);
        g.splice(clamp(moved.index, 0, g.length), 0, m!);
      }
    }
    g.forEach((it, i) => (it.order = i));
  }
}

const goalCell = (g: PlanGoal) => `${g.categoryId}|${g.quarter}`;
const milestoneCell = (m: PlanMilestone) => `${m.goalId}|${m.month}`;
const adventureCell = (a: PlanAdventure) => String(a.slot);
const habitCell = (h: PlanHabit) => String(h.quarter);
const one = () => '*';

function assertColor(c: unknown): asserts c is PostItColor {
  if (!POSTIT_COLORS.includes(c as PostItColor)) throw new PlanError('Unknown post-it color');
}
function assertMonth(m: unknown): asserts m is Month {
  if (!Number.isInteger(m) || (m as number) < 1 || (m as number) > 12) throw new PlanError('Month must be 1–12');
}
function assertQuarter(q: unknown): asserts q is Quarter {
  if (!Number.isInteger(q) || (q as number) < 1 || (q as number) > 4) throw new PlanError('Quarter must be 1–4');
}
function assertSlot(s: unknown): asserts s is AdventureSlot {
  if (!Number.isInteger(s) || (s as number) < 0 || (s as number) >= ADVENTURE_SLOTS) throw new PlanError('Slot must be 0–5');
}
function assertDay(d: unknown, what = 'Date'): asserts d is string {
  if (!isValidDayKey(d)) throw new PlanError(`${what} must be YYYY-MM-DD`);
}
function cleanTitle(t: unknown): string {
  return typeof t === 'string' ? t.replace(/\s+/g, ' ').trim() : '';
}
/** Both or neither; start ≤ end. */
function normalizeRange(start: string | null | undefined, end: string | null | undefined): { start: string | null; end: string | null } {
  if (!start && !end) return { start: null, end: null };
  const a = start ?? end!;
  const b = end ?? start!;
  assertDay(a, 'Start');
  assertDay(b, 'End');
  return daysBetween(a, b) < 0 ? { start: b, end: a } : { start: a, end: b };
}
/** Check-ins made today carry the real time; back-filled days land at noon of that day. */
function tsForDay(day: string, now: Date): string {
  return day === dayKey(now) ? now.toISOString() : parseDayKey(day).toISOString();
}

function pay(p: PlanState, rewards: RewardEvent[], nowIso: string, r: RewardEvent) {
  if (p.rewarded[r.key]) return;
  p.rewarded[r.key] = nowIso;
  rewards.push(r);
}

function deleteGoalCascade(p: PlanState, goalId: string) {
  p.goals = p.goals.filter((g) => g.id !== goalId);
  p.milestones = p.milestones.filter((m) => m.goalId !== goalId);
}

// ---------------------------------------------------------------- reducer

export function applyPlanAction(plan: PlanState, action: PlanAction, now: Date, ctx: PlanContext = {}): { plan: PlanState; rewards: RewardEvent[] } {
  const p = clonePlan(plan);
  const rewards: RewardEvent[] = [];
  const nowIso = now.toISOString();
  const today = dayKey(now);

  switch (action.type) {
    // ---- plan
    case 'plan.setYear': {
      if (!Number.isInteger(action.year) || action.year < 2000 || action.year > 2100) throw new PlanError('Year out of range');
      p.year = action.year;
      break;
    }
    case 'plan.setQuote':
      p.quote = cleanTitle(action.quote) || PLAN_QUOTE;
      break;
    case 'plan.reset': {
      const base = action.mode === 'seed' ? seedPlan(p.year, now) : blankPlan(p.year, now);
      base.rewarded = { ...p.rewarded, ...base.rewarded };
      base.updatedAt = nowIso;
      return { plan: base, rewards };
    }
    case 'plan.replace': {
      if (!validatePlan(action.plan)) throw new PlanError('That file is not a GLOIRE plan');
      const next = normalizePlan(clonePlan(action.plan));
      next.rewarded = { ...p.rewarded, ...next.rewarded };
      next.updatedAt = nowIso;
      return { plan: next, rewards };
    }

    // ---- categories
    case 'category.add': {
      assertColor(action.color);
      if (p.categories.some((c) => c.id === action.id)) throw new PlanError('Duplicate id');
      p.categories.push({ id: action.id, name: cleanTitle(action.name) || 'New front', color: action.color, order: Number.MAX_SAFE_INTEGER });
      renumberCells(p.categories, one);
      break;
    }
    case 'category.update': {
      const c = must(p.categories, action.id, 'Category');
      if (action.patch.name !== undefined) c.name = cleanTitle(action.patch.name) || c.name;
      if (action.patch.color !== undefined) {
        assertColor(action.patch.color);
        c.color = action.patch.color;
      }
      break;
    }
    case 'category.reorder': {
      const ids = new Set(action.ids);
      if (ids.size !== p.categories.length || p.categories.some((c) => !ids.has(c.id))) throw new PlanError('Reorder must list every category');
      p.categories.forEach((c) => (c.order = action.ids.indexOf(c.id)));
      p.categories.sort((a, b) => a.order - b.order);
      break;
    }
    case 'category.delete': {
      must(p.categories, action.id, 'Category');
      if (p.categories.length <= 1) throw new PlanError('Keep at least one category');
      for (const g of p.goals.filter((g) => g.categoryId === action.id)) deleteGoalCascade(p, g.id);
      p.categories = p.categories.filter((c) => c.id !== action.id);
      renumberCells(p.categories, one);
      break;
    }

    // ---- goals
    case 'goal.add': {
      must(p.categories, action.categoryId, 'Category');
      assertQuarter(action.quarter);
      if (action.color !== undefined) assertColor(action.color);
      if (action.day) assertDay(action.day);
      if (p.goals.some((g) => g.id === action.id)) throw new PlanError('Duplicate id');
      p.goals.push({
        id: action.id,
        categoryId: action.categoryId,
        quarter: action.quarter,
        title: cleanTitle(action.title),
        color: action.color ?? pickGoalColor(p.goals),
        order: Number.MAX_SAFE_INTEGER,
        done: false,
        doneAt: null,
        day: action.day ?? null,
        conqueredTerritoryId: null,
      });
      renumberCells(p.goals, goalCell);
      break;
    }
    case 'goal.update': {
      const g = must(p.goals, action.id, 'Goal');
      if (action.patch.title !== undefined) {
        const t = cleanTitle(action.patch.title);
        if (!t) {
          deleteGoalCascade(p, g.id);
          renumberCells(p.goals, goalCell);
          break;
        }
        g.title = t;
      }
      if (action.patch.note !== undefined) g.note = cleanTitle(action.patch.note) || undefined;
      if (action.patch.color !== undefined) {
        if (action.patch.color) assertColor(action.patch.color);
        g.color = action.patch.color || undefined;
      }
      if (action.patch.day !== undefined) {
        if (action.patch.day) {
          assertDay(action.patch.day);
          g.day = action.patch.day;
          const dq = splitDayKey(action.patch.day);
          const q = quarterOf(dq.month);
          if (dq.year === p.year && q !== g.quarter) {
            g.quarter = q; // a target date in another quarter moves the campaign there
            g.order = Number.MAX_SAFE_INTEGER;
            renumberCells(p.goals, goalCell);
          }
        } else g.day = null;
      }
      break;
    }
    case 'goal.move': {
      const g = must(p.goals, action.id, 'Goal');
      must(p.categories, action.categoryId, 'Category');
      assertQuarter(action.quarter);
      g.categoryId = action.categoryId;
      g.quarter = action.quarter;
      renumberCells(p.goals, goalCell, { id: g.id, index: action.index });
      break;
    }
    case 'goal.setDone': {
      const g = must(p.goals, action.id, 'Goal');
      if (action.done && !g.done) {
        g.done = true;
        g.doneAt = nowIso;
        const key = `goal:${g.id}`;
        if (!p.rewarded[key]) {
          const territoryId = ctx.nextTerritoryId ?? null;
          g.conqueredTerritoryId = territoryId;
          pay(p, rewards, nowIso, { kind: 'goal_conquered', key, gloire: PLAN_GLOIRE.GOAL, title: g.title, ts: nowIso, refId: g.id, goalId: g.id, territoryId });
        }
      } else if (!action.done && g.done) {
        g.done = false;
        g.doneAt = null; // the Empire keeps the land; no refund
      }
      break;
    }
    case 'goal.delete': {
      must(p.goals, action.id, 'Goal');
      deleteGoalCascade(p, action.id);
      renumberCells(p.goals, goalCell);
      break;
    }

    // ---- milestones
    case 'milestone.add': {
      must(p.goals, action.goalId, 'Goal');
      assertMonth(action.month);
      if (action.day) assertDay(action.day);
      if (p.milestones.some((m) => m.id === action.id)) throw new PlanError('Duplicate id');
      // Every battle lands on the calendar: without an explicit day it sits on the last day of its month.
      const day = action.day === undefined ? makeDayKey(p.year, action.month, daysInMonth(p.year, action.month)) : action.day;
      p.milestones.push({ id: action.id, goalId: action.goalId, month: action.month, title: cleanTitle(action.title), day, order: Number.MAX_SAFE_INTEGER, done: false, doneAt: null });
      renumberCells(p.milestones, milestoneCell);
      break;
    }
    case 'milestone.update': {
      const m = must(p.milestones, action.id, 'Milestone');
      if (action.patch.title !== undefined) {
        const t = cleanTitle(action.patch.title);
        if (!t) {
          p.milestones = p.milestones.filter((x) => x.id !== m.id);
          renumberCells(p.milestones, milestoneCell);
          break;
        }
        m.title = t;
      }
      if (action.patch.note !== undefined) m.note = cleanTitle(action.patch.note) || undefined;
      if (action.patch.day !== undefined) {
        if (action.patch.day) {
          assertDay(action.patch.day);
          m.day = action.patch.day;
          const dm = splitDayKey(action.patch.day);
          if (dm.year === p.year && dm.month !== m.month) {
            m.month = dm.month; // pinning a day moves the milestone to that month
            renumberCells(p.milestones, milestoneCell);
          }
        } else m.day = null;
      }
      break;
    }
    case 'milestone.move': {
      const m = must(p.milestones, action.id, 'Milestone');
      assertMonth(action.month);
      if (action.goalId) {
        must(p.goals, action.goalId, 'Goal');
        m.goalId = action.goalId;
      }
      if (m.month !== action.month) {
        // keep the same day-of-month in the new month (clamped), so the battle stays on the calendar
        if (m.day) m.day = makeDayKey(p.year, action.month, Math.min(splitDayKey(m.day).day, daysInMonth(p.year, action.month)));
        m.month = action.month;
      }
      renumberCells(p.milestones, milestoneCell, { id: m.id, index: action.index });
      break;
    }
    case 'milestone.setDone': {
      const m = must(p.milestones, action.id, 'Milestone');
      if (action.done && !m.done) {
        m.done = true;
        m.doneAt = nowIso;
        const goal = p.goals.find((g) => g.id === m.goalId);
        pay(p, rewards, nowIso, { kind: 'milestone_done', key: `milestone:${m.id}`, gloire: PLAN_GLOIRE.MILESTONE, title: m.title, ts: nowIso, refId: m.id, goalId: goal?.id });
      } else if (!action.done && m.done) {
        m.done = false;
        m.doneAt = null;
      }
      break;
    }
    case 'milestone.delete': {
      must(p.milestones, action.id, 'Milestone');
      p.milestones = p.milestones.filter((x) => x.id !== action.id);
      renumberCells(p.milestones, milestoneCell);
      break;
    }

    // ---- adventures
    case 'adventure.add': {
      assertSlot(action.slot);
      if (action.color !== undefined) assertColor(action.color);
      if (p.adventures.some((a) => a.id === action.id)) throw new PlanError('Duplicate id');
      const range = normalizeRange(action.start, action.end);
      p.adventures.push({ id: action.id, title: cleanTitle(action.title), slot: action.slot, color: action.color ?? ADVENTURE_COLOR, start: range.start, end: range.end, order: Number.MAX_SAFE_INTEGER, done: false, doneAt: null });
      renumberCells(p.adventures, adventureCell);
      break;
    }
    case 'adventure.update': {
      const a = must(p.adventures, action.id, 'Adventure');
      if (action.patch.title !== undefined) {
        const t = cleanTitle(action.patch.title);
        if (!t) {
          p.adventures = p.adventures.filter((x) => x.id !== a.id);
          renumberCells(p.adventures, adventureCell);
          break;
        }
        a.title = t;
      }
      if (action.patch.note !== undefined) a.note = cleanTitle(action.patch.note) || undefined;
      if (action.patch.color !== undefined) {
        assertColor(action.patch.color);
        a.color = action.patch.color;
      }
      if (action.patch.start !== undefined || action.patch.end !== undefined) {
        const range = normalizeRange(action.patch.start !== undefined ? action.patch.start : a.start, action.patch.end !== undefined ? action.patch.end : a.end);
        a.start = range.start;
        a.end = range.end;
        if (range.start && splitDayKey(range.start).year === p.year) {
          const slot = slotForDay(range.start);
          if (slot !== a.slot) {
            a.slot = slot; // dating an adventure moves it to the matching slot
            renumberCells(p.adventures, adventureCell);
          }
        }
      }
      break;
    }
    case 'adventure.move': {
      const a = must(p.adventures, action.id, 'Adventure');
      assertSlot(action.slot);
      a.slot = action.slot;
      renumberCells(p.adventures, adventureCell, { id: a.id, index: action.index });
      break;
    }
    case 'adventure.setDone': {
      const a = must(p.adventures, action.id, 'Adventure');
      if (action.done && !a.done) {
        a.done = true;
        a.doneAt = nowIso;
        pay(p, rewards, nowIso, { kind: 'adventure_done', key: `adventure:${a.id}`, gloire: PLAN_GLOIRE.ADVENTURE, title: a.title, ts: nowIso, refId: a.id });
      } else if (!action.done && a.done) {
        a.done = false;
        a.doneAt = null;
      }
      break;
    }
    case 'adventure.delete': {
      must(p.adventures, action.id, 'Adventure');
      p.adventures = p.adventures.filter((x) => x.id !== action.id);
      renumberCells(p.adventures, adventureCell);
      break;
    }

    // ---- habits
    case 'habit.add': {
      assertQuarter(action.quarter);
      if (action.color !== undefined) assertColor(action.color);
      if (p.habits.some((h) => h.id === action.id)) throw new PlanError('Duplicate id');
      p.habits.push({ id: action.id, title: cleanTitle(action.title), quarter: action.quarter, color: action.color ?? 'green', order: Number.MAX_SAFE_INTEGER, checks: {} });
      renumberCells(p.habits, habitCell);
      break;
    }
    case 'habit.update': {
      const h = must(p.habits, action.id, 'Habit');
      if (action.patch.title !== undefined) {
        const t = cleanTitle(action.patch.title);
        if (!t) {
          p.habits = p.habits.filter((x) => x.id !== h.id);
          renumberCells(p.habits, habitCell);
          break;
        }
        h.title = t;
      }
      if (action.patch.color !== undefined) {
        assertColor(action.patch.color);
        h.color = action.patch.color;
      }
      break;
    }
    case 'habit.move': {
      const h = must(p.habits, action.id, 'Habit');
      assertQuarter(action.quarter);
      h.quarter = action.quarter;
      renumberCells(p.habits, habitCell, { id: h.id, index: action.index });
      break;
    }
    case 'habit.check': {
      const h = must(p.habits, action.id, 'Habit');
      assertDay(action.day);
      if (daysBetween(today, action.day) > 0) throw new PlanError('You cannot check a day that has not happened');
      if (action.checked) {
        if (!h.checks[action.day]) h.checks[action.day] = nowIso;
        const ts = tsForDay(action.day, now);
        pay(p, rewards, nowIso, { kind: 'habit_checked', key: `habit:${h.id}:${action.day}`, gloire: PLAN_GLOIRE.HABIT_CHECK, title: h.title, ts, refId: h.id, day: action.day });
      } else {
        delete h.checks[action.day];
      }
      break;
    }
    case 'habit.delete': {
      must(p.habits, action.id, 'Habit');
      p.habits = p.habits.filter((x) => x.id !== action.id);
      renumberCells(p.habits, habitCell);
      break;
    }

    // ---- anti-habits
    case 'antiHabit.add': {
      if (p.antiHabits.some((n) => n.id === action.id)) throw new PlanError('Duplicate id');
      p.antiHabits.push({ id: action.id, text: cleanTitle(action.text), order: Number.MAX_SAFE_INTEGER, createdAt: today, slips: [] });
      renumberCells(p.antiHabits, one);
      break;
    }
    case 'antiHabit.update': {
      const n = must(p.antiHabits, action.id, 'Anti-habit');
      if (action.patch.text !== undefined) {
        const t = cleanTitle(action.patch.text);
        if (!t) {
          p.antiHabits = p.antiHabits.filter((x) => x.id !== n.id);
          renumberCells(p.antiHabits, one);
          break;
        }
        n.text = t;
      }
      break;
    }
    case 'antiHabit.reorder': {
      const ids = new Set(action.ids);
      if (ids.size !== p.antiHabits.length || p.antiHabits.some((n) => !ids.has(n.id))) throw new PlanError('Reorder must list every anti-habit');
      p.antiHabits.forEach((n) => (n.order = action.ids.indexOf(n.id)));
      p.antiHabits.sort((a, b) => a.order - b.order);
      break;
    }
    case 'antiHabit.slip': {
      const n = must(p.antiHabits, action.id, 'Anti-habit');
      assertDay(action.day);
      if (daysBetween(today, action.day) > 0) throw new PlanError('You cannot confess a slip from the future');
      if (n.slips.some((s) => s.id === action.slipId)) break;
      const ts = tsForDay(action.day, now);
      n.slips.push({ id: action.slipId, day: action.day, ts, ...(action.note ? { note: cleanTitle(action.note) } : {}) });
      pay(p, rewards, nowIso, { kind: 'antihabit_slip', key: `slip:${action.slipId}`, gloire: PLAN_GLOIRE.SLIP, title: n.text, ts, refId: action.slipId, day: action.day });
      break;
    }
    case 'antiHabit.deleteSlip': {
      const n = must(p.antiHabits, action.id, 'Anti-habit');
      n.slips = n.slips.filter((s) => s.id !== action.slipId); // an incident is an incident: no refund
      break;
    }
    case 'antiHabit.delete': {
      must(p.antiHabits, action.id, 'Anti-habit');
      p.antiHabits = p.antiHabits.filter((x) => x.id !== action.id);
      renumberCells(p.antiHabits, one);
      break;
    }

    // ---- weekly log
    case 'week.setNote': {
      assertDay(action.week, 'Week');
      const key = weekOf(action.week)[0]!;
      const text = typeof action.text === 'string' ? action.text.replace(/\r/g, '').trim().slice(0, 4000) : '';
      if (text) p.journal[key] = text;
      else delete p.journal[key];
      break;
    }

    // ---- calendar notes
    case 'note.add': {
      if (action.color !== undefined) assertColor(action.color);
      if (p.notes.some((n) => n.id === action.id)) throw new PlanError('Duplicate id');
      const range = normalizeRange(action.start, action.end);
      if (!range.start || !range.end) throw new PlanError('A calendar note needs dates');
      p.notes.push({ id: action.id, title: cleanTitle(action.title), start: range.start, end: range.end, color: action.color ?? 'yellow', order: Number.MAX_SAFE_INTEGER });
      renumberCells(p.notes, one);
      break;
    }
    case 'note.update': {
      const n = must(p.notes, action.id, 'Note');
      if (action.patch.title !== undefined) {
        const t = cleanTitle(action.patch.title);
        if (!t) {
          p.notes = p.notes.filter((x) => x.id !== n.id);
          renumberCells(p.notes, one);
          break;
        }
        n.title = t;
      }
      if (action.patch.color !== undefined) {
        assertColor(action.patch.color);
        n.color = action.patch.color;
      }
      break;
    }
    case 'note.move': {
      const n = must(p.notes, action.id, 'Note');
      const range = normalizeRange(action.start, action.end);
      n.start = range.start!;
      n.end = range.end!;
      break;
    }
    case 'note.toAdventure': {
      const n = must(p.notes, action.id, 'Note');
      const slot = action.slot ?? slotForDay(n.start);
      assertSlot(slot);
      p.notes = p.notes.filter((x) => x.id !== n.id);
      renumberCells(p.notes, one);
      p.adventures.push({ id: n.id, title: n.title, slot, color: n.color === 'yellow' ? ADVENTURE_COLOR : n.color, start: n.start, end: n.end, order: Number.MAX_SAFE_INTEGER, done: false, doneAt: null });
      renumberCells(p.adventures, adventureCell);
      break;
    }
    case 'note.delete': {
      must(p.notes, action.id, 'Note');
      p.notes = p.notes.filter((x) => x.id !== action.id);
      renumberCells(p.notes, one);
      break;
    }
    default: {
      const never: never = action;
      throw new PlanError(`Unknown action ${(never as { type?: string }).type ?? ''}`);
    }
  }

  p.updatedAt = nowIso;
  return { plan: p, rewards };
}

/** Builds the GameEvent for the game reducer. The deterministic id makes applyEvent drop duplicates. */
export function rewardToGameEvent(r: RewardEvent): GameEvent {
  const id = `plan:${r.key}`;
  switch (r.kind) {
    case 'milestone_done':
      return { id, ts: r.ts, type: 'milestone_done', milestoneId: r.refId, goalId: r.goalId ?? '', title: r.title, reward: r.gloire };
    case 'goal_conquered':
      return { id, ts: r.ts, type: 'goal_conquered', goalId: r.refId, title: r.title, territoryId: r.territoryId ?? null, reward: r.gloire };
    case 'adventure_done':
      return { id, ts: r.ts, type: 'adventure_done', adventureId: r.refId, title: r.title, reward: r.gloire };
    case 'habit_checked':
      return { id, ts: r.ts, type: 'habit_checked', habitId: r.refId, title: r.title, day: r.day ?? '', reward: r.gloire };
    case 'antihabit_slip':
      return { id, ts: r.ts, type: 'antihabit_slip', antiHabitId: r.goalId ?? '', slipId: r.refId, title: r.title, penalty: r.gloire };
  }
}

// ---------------------------------------------------------------- construction / validation

export function blankPlan(year: number = DEFAULT_PLAN_YEAR, now: Date = new Date()): PlanState {
  return {
    version: 1,
    year,
    quote: PLAN_QUOTE,
    categories: [
      { id: 'cat-physical', name: 'Physical', color: 'green', order: 0 },
      { id: 'cat-family-office', name: 'Family Office', color: 'blue', order: 1 },
      { id: 'cat-handle', name: 'Handle', color: 'purple', order: 2 },
    ],
    goals: [],
    milestones: [],
    adventures: [],
    habits: [],
    antiHabits: [],
    notes: [],
    journal: {},
    rewarded: {},
    updatedAt: now.toISOString(),
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isColor = (x: unknown): x is PostItColor => POSTIT_COLORS.includes(x as PostItColor);
const isInt = (x: unknown, lo: number, hi: number) => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;

/** Structural + referential check. Tolerates missing optional fields that normalizePlan fills. */
export function validatePlan(p: unknown): p is PlanState {
  if (!isObj(p) || p.version !== 1 || !isInt(p.year, 2000, 2100)) return false;
  const lists = ['categories', 'goals', 'milestones', 'adventures', 'habits', 'antiHabits'] as const;
  for (const k of lists) if (!Array.isArray(p[k])) return false;
  if (p.notes !== undefined && !Array.isArray(p.notes)) return false;
  const ids = new Set<string>();
  const uniq = (id: unknown) => {
    if (!isStr(id) || !id || ids.has(id)) return false;
    ids.add(id);
    return true;
  };
  const cats = new Set<string>();
  for (const c of p.categories as unknown[]) {
    if (!isObj(c) || !uniq(c.id) || !isStr(c.name) || !isColor(c.color)) return false;
    cats.add(c.id as string);
  }
  if (cats.size === 0) return false;
  const goals = new Set<string>();
  for (const g of p.goals as unknown[]) {
    if (!isObj(g) || !uniq(g.id) || !isStr(g.title) || !cats.has(g.categoryId as string) || !isInt(g.quarter, 1, 4)) return false;
    if (g.color !== undefined && !isColor(g.color)) return false;
    if (g.day !== undefined && g.day !== null && !isStr(g.day)) return false;
    goals.add(g.id as string);
  }
  for (const m of p.milestones as unknown[]) {
    if (!isObj(m) || !uniq(m.id) || !isStr(m.title) || !goals.has(m.goalId as string) || !isInt(m.month, 1, 12)) return false;
    if (m.day !== undefined && m.day !== null && !isValidDayKey(m.day)) return false;
  }
  for (const a of p.adventures as unknown[]) {
    if (!isObj(a) || !uniq(a.id) || !isStr(a.title) || !isInt(a.slot, 0, ADVENTURE_SLOTS - 1)) return false;
    if (a.color !== undefined && !isColor(a.color)) return false;
    if (a.start !== undefined && a.start !== null && !isValidDayKey(a.start)) return false;
    if (a.end !== undefined && a.end !== null && !isValidDayKey(a.end)) return false;
  }
  for (const h of p.habits as unknown[]) {
    if (!isObj(h) || !uniq(h.id) || !isStr(h.title) || !isInt(h.quarter, 1, 4)) return false;
    if (h.checks !== undefined && !isObj(h.checks)) return false;
  }
  for (const n of p.antiHabits as unknown[]) {
    if (!isObj(n) || !uniq(n.id) || !isStr(n.text)) return false;
    if (n.slips !== undefined && !Array.isArray(n.slips)) return false;
  }
  for (const n of (p.notes ?? []) as unknown[]) {
    if (!isObj(n) || !uniq(n.id) || !isStr(n.title) || !isValidDayKey(n.start) || !isValidDayKey(n.end)) return false;
  }
  if (p.rewarded !== undefined && !isObj(p.rewarded)) return false;
  if (p.journal !== undefined && !isObj(p.journal)) return false;
  return true;
}

/** Fills optional fields, drops dangling references and renumbers every cell. */
export function normalizePlan(p: PlanState): PlanState {
  const yr = yearRange(p.year);
  const out: PlanState = {
    version: 1,
    year: p.year,
    quote: isStr(p.quote) && p.quote.trim() ? p.quote : PLAN_QUOTE,
    categories: p.categories.map((c, i) => ({ id: c.id, name: c.name, color: c.color, order: typeof c.order === 'number' ? c.order : i })),
    goals: [],
    milestones: [],
    adventures: [],
    habits: [],
    antiHabits: [],
    notes: [],
    journal: isObj(p.journal) ? Object.fromEntries(Object.entries(p.journal).filter(([k, v]) => isValidDayKey(k) && isStr(v) && v.trim()).map(([k, v]) => [weekOf(k)[0]!, (v as string).trim()])) : {},
    rewarded: isObj(p.rewarded) ? { ...p.rewarded } : {},
    updatedAt: isStr(p.updatedAt) ? p.updatedAt : new Date().toISOString(),
  };
  const cats = new Set(out.categories.map((c) => c.id));
  out.goals = p.goals
    .filter((g) => cats.has(g.categoryId))
    .map((g, i) => ({
      id: g.id,
      categoryId: g.categoryId,
      quarter: g.quarter,
      title: g.title,
      ...(g.note ? { note: g.note } : {}),
      ...(g.color ? { color: g.color } : {}),
      order: typeof g.order === 'number' ? g.order : i,
      done: !!g.done,
      doneAt: g.doneAt ?? null,
      day: g.day ?? null,
      conqueredTerritoryId: g.conqueredTerritoryId ?? null,
    }));
  // older plans coloured goals by category; every campaign now owns a colour (its battles wear it too)
  for (const g of out.goals) if (!g.color) g.color = pickGoalColor(out.goals);
  const goals = new Set(out.goals.map((g) => g.id));
  out.milestones = p.milestones
    .filter((m) => goals.has(m.goalId))
    .map((m, i) => ({ id: m.id, goalId: m.goalId, month: m.month, title: m.title, ...(m.note ? { note: m.note } : {}), day: m.day ?? null, order: typeof m.order === 'number' ? m.order : i, done: !!m.done, doneAt: m.doneAt ?? null }));
  out.adventures = p.adventures.map((a, i) => {
    const range = a.start && a.end ? (daysBetween(a.start, a.end) < 0 ? { start: a.end, end: a.start } : { start: a.start, end: a.end }) : { start: a.start ?? a.end ?? null, end: a.end ?? a.start ?? null };
    return { id: a.id, title: a.title, ...(a.note ? { note: a.note } : {}), slot: a.slot, color: a.color ?? ADVENTURE_COLOR, start: range.start, end: range.end, order: typeof a.order === 'number' ? a.order : i, done: !!a.done, doneAt: a.doneAt ?? null };
  });
  out.habits = p.habits.map((h, i) => ({ id: h.id, title: h.title, quarter: h.quarter, color: h.color ?? 'green', order: typeof h.order === 'number' ? h.order : i, checks: isObj(h.checks) ? { ...h.checks } : {} }));
  out.antiHabits = p.antiHabits.map((n, i) => ({ id: n.id, text: n.text, order: typeof n.order === 'number' ? n.order : i, createdAt: isValidDayKey(n.createdAt) ? n.createdAt : yr.start, slips: Array.isArray(n.slips) ? n.slips.filter((s) => s && isStr(s.id) && isValidDayKey(s.day)).map((s) => ({ ...s })) : [] }));
  out.notes = (p.notes ?? []).map((n, i) => ({ id: n.id, title: n.title, start: daysBetween(n.start, n.end) < 0 ? n.end : n.start, end: daysBetween(n.start, n.end) < 0 ? n.start : n.end, color: n.color ?? 'yellow', order: typeof n.order === 'number' ? n.order : i }));
  renumberCells(out.categories, one);
  renumberCells(out.goals, goalCell);
  renumberCells(out.milestones, milestoneCell);
  renumberCells(out.adventures, adventureCell);
  renumberCells(out.habits, habitCell);
  renumberCells(out.antiHabits, one);
  renumberCells(out.notes, one);
  return out;
}

// ---------------------------------------------------------------- selectors (pure, no React)

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

export function categoriesSorted(p: PlanState): PlanCategory[] {
  return [...p.categories].sort(byOrder);
}
export function goalsInCell(p: PlanState, categoryId: string, quarter: Quarter): PlanGoal[] {
  return p.goals.filter((g) => g.categoryId === categoryId && g.quarter === quarter).sort(byOrder);
}
export function goalsInQuarter(p: PlanState, quarter: Quarter): PlanGoal[] {
  const catOrder = new Map(p.categories.map((c) => [c.id, c.order]));
  return p.goals.filter((g) => g.quarter === quarter).sort((a, b) => (catOrder.get(a.categoryId) ?? 0) - (catOrder.get(b.categoryId) ?? 0) || a.order - b.order);
}
export function milestonesOf(p: PlanState, goalId: string): PlanMilestone[] {
  return p.milestones.filter((m) => m.goalId === goalId).sort((a, b) => a.month - b.month || a.order - b.order);
}
export function milestonesInCell(p: PlanState, goalId: string, month: Month): PlanMilestone[] {
  return p.milestones.filter((m) => m.goalId === goalId && m.month === month).sort(byOrder);
}
export function adventuresInSlot(p: PlanState, slot: AdventureSlot): PlanAdventure[] {
  return p.adventures.filter((a) => a.slot === slot).sort(byOrder);
}
export function habitsInQuarter(p: PlanState, quarter: Quarter): PlanHabit[] {
  return p.habits.filter((h) => h.quarter === quarter).sort(byOrder);
}
export function goalColor(p: PlanState, g: PlanGoal): PostItColor {
  return g.color ?? p.categories.find((c) => c.id === g.categoryId)?.color ?? 'yellow';
}

/** Consecutive checked days ending today (or yesterday, if today is still open). */
export function habitStreak(h: PlanHabit, today: string): number {
  let day = h.checks[today] ? today : addDays(today, -1);
  let n = 0;
  while (h.checks[day]) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** Days since the last slip (or since the anti-habit was written), never negative. */
export function daysClean(n: PlanAntiHabit, today: string): number {
  const last = n.slips.reduce<string | null>((acc, s) => (acc === null || daysBetween(acc, s.day) > 0 ? s.day : acc), null);
  const since = last ?? n.createdAt;
  return Math.max(0, daysBetween(since, today));
}

export interface PlanProgress {
  goalsDone: number;
  goalsTotal: number;
  milestonesDone: number;
  milestonesTotal: number;
  adventuresDone: number;
  adventuresTotal: number;
  habitChecksToday: number;
  habitsTotalToday: number;
  slipsThisMonth: number;
}

export function planProgress(p: PlanState, now: Date): PlanProgress {
  const today = dayKey(now);
  const { month } = splitDayKey(today);
  const q = Math.ceil(month / 3) as Quarter;
  const habits = p.habits.filter((h) => h.quarter === q);
  const ym = today.slice(0, 7);
  return {
    goalsDone: p.goals.filter((g) => g.done).length,
    goalsTotal: p.goals.length,
    milestonesDone: p.milestones.filter((m) => m.done).length,
    milestonesTotal: p.milestones.length,
    adventuresDone: p.adventures.filter((a) => a.done).length,
    adventuresTotal: p.adventures.length,
    habitChecksToday: habits.filter((h) => !!h.checks[today]).length,
    habitsTotalToday: habits.length,
    slipsThisMonth: p.antiHabits.reduce((n, a) => n + a.slips.filter((s) => s.day.startsWith(ym)).length, 0),
  };
}

export interface CalendarSticky {
  kind: 'adventure' | 'milestone' | 'note' | 'goal';
  id: string;
  title: string;
  color: PostItColor;
  start: string;
  end: string;
  done: boolean;
}

/** Everything the year grid draws: dated adventures, goals with a target date, day-pinned milestones, free notes. */
export function planStickies(p: PlanState): CalendarSticky[] {
  const out: CalendarSticky[] = [];
  for (const a of p.adventures) if (a.start && a.end) out.push({ kind: 'adventure', id: a.id, title: a.title, color: a.color, start: a.start, end: a.end, done: a.done });
  for (const g of p.goals) if (g.day) out.push({ kind: 'goal', id: g.id, title: g.title, color: goalColor(p, g), start: g.day, end: g.day, done: g.done });
  const goalById = new Map(p.goals.map((g) => [g.id, g]));
  for (const m of p.milestones) {
    if (!m.day) continue;
    const g = goalById.get(m.goalId);
    out.push({ kind: 'milestone', id: m.id, title: m.title, color: g ? goalColor(p, g) : 'green', start: m.day, end: m.day, done: m.done });
  }
  for (const n of p.notes) out.push({ kind: 'note', id: n.id, title: n.title, color: n.color, start: n.start, end: n.end, done: false });
  return out;
}

/** Earliest undone milestone from `month` on (then any earlier one still open). */
export function nextMilestone(p: PlanState, month: Month): PlanMilestone | null {
  const open = p.milestones.filter((m) => !m.done).sort((a, b) => a.month - b.month || a.order - b.order);
  return open.find((m) => m.month >= month) ?? open[0] ?? null;
}

/** Next dated adventure on/after `today`, else the first undone one. */
export function nextAdventure(p: PlanState, today: string): PlanAdventure | null {
  const dated = p.adventures.filter((a) => !a.done && a.end && daysBetween(today, a.end) >= 0).sort((a, b) => daysBetween(b.start!, a.start!));
  return dated[0] ?? p.adventures.filter((a) => !a.done).sort((a, b) => a.slot - b.slot || a.order - b.order)[0] ?? null;
}

// ---------------------------------------------------------------- THE WEEK

export interface WeekItem {
  kind: 'goal' | 'milestone' | 'adventure' | 'note';
  id: string;
  title: string;
  color: PostItColor;
  done: boolean;
  /** for spans (adventures, notes): does the span continue from before / after this day */
  contFrom: boolean;
  contTo: boolean;
  /** campaign title for battles */
  goalTitle?: string;
}

export interface WeekProgress {
  /** habit check-ins made this week / possible so far (habits × days up to today) */
  checks: number;
  checksPossible: number;
  battlesDone: number;
  battlesTotal: number;
  campaignsDone: number;
  campaignsTotal: number;
  adventuresDone: number;
  adventuresTotal: number;
  slips: number;
}

export interface WeekAgenda {
  /** Monday dayKey */
  key: string;
  /** 1-based week number inside the plan year (weeks start on Monday; week 1 holds Jan 1) */
  number: number;
  days: string[];
  items: Record<string, WeekItem[]>;
  habits: PlanHabit[];
  antiHabits: PlanAntiHabit[];
  journal: string;
  progress: WeekProgress;
}

/** The day a battle sits on: its pin, or the last day of its month. */
export function milestoneDay(p: PlanState, m: PlanMilestone): string {
  return m.day ?? monthRange(p.year, m.month).end;
}

export function weekNumber(year: number, key: string): number {
  const first = weekOf(yearRange(year).start)[0]!;
  return Math.floor(daysBetween(first, weekOf(key)[0]!) / 7) + 1;
}

/** Everything THE WEEK shows for the week containing `anchor`, with `today` deciding what counts as elapsed. */
export function weekAgenda(p: PlanState, anchor: string, today: string): WeekAgenda {
  const days = weekOf(anchor);
  const key = days[0]!;
  const end = days[6]!;
  const inWeek = (d: string) => daysBetween(key, d) >= 0 && daysBetween(d, end) >= 0;
  const items: Record<string, WeekItem[]> = Object.fromEntries(days.map((d) => [d, []]));
  const push = (d: string, it: WeekItem) => items[d]?.push(it);
  const span = (start: string, end2: string, make: (contFrom: boolean, contTo: boolean) => WeekItem) => {
    for (const d of days) {
      if (daysBetween(start, d) < 0 || daysBetween(d, end2) < 0) continue;
      push(d, make(daysBetween(start, d) > 0, daysBetween(d, end2) > 0));
    }
  };
  const goalById = new Map(p.goals.map((g) => [g.id, g]));
  const campaigns = p.goals.filter((g) => g.day && inWeek(g.day));
  for (const g of campaigns) push(g.day!, { kind: 'goal', id: g.id, title: g.title, color: goalColor(p, g), done: g.done, contFrom: false, contTo: false });
  const battles = p.milestones.filter((m) => inWeek(milestoneDay(p, m)));
  for (const m of battles.sort((a, b) => a.order - b.order)) {
    const g = goalById.get(m.goalId);
    push(milestoneDay(p, m), { kind: 'milestone', id: m.id, title: m.title, color: g ? goalColor(p, g) : 'green', done: m.done, contFrom: false, contTo: false, goalTitle: g?.title });
  }
  const adventures = p.adventures.filter((a) => a.start && a.end && daysBetween(a.start, end) >= 0 && daysBetween(key, a.end) >= 0);
  for (const a of adventures) span(a.start!, a.end!, (contFrom, contTo) => ({ kind: 'adventure', id: a.id, title: a.title, color: a.color, done: a.done, contFrom, contTo }));
  for (const n of p.notes) span(n.start, n.end, (contFrom, contTo) => ({ kind: 'note', id: n.id, title: n.title, color: n.color, done: false, contFrom, contTo }));

  const quarters = new Set<Quarter>();
  for (const d of days) if (splitDayKey(d).year === p.year) quarters.add(quarterOf(splitDayKey(d).month));
  const habits = p.habits.filter((h) => quarters.has(h.quarter)).sort((a, b) => a.quarter - b.quarter || a.order - b.order);
  const antiHabits = [...p.antiHabits].sort((a, b) => a.order - b.order);
  const elapsed = days.filter((d) => daysBetween(d, today) >= 0 && splitDayKey(d).year === p.year);
  const checks = habits.reduce((n, h) => n + days.filter((d) => !!h.checks[d]).length, 0);
  return {
    key,
    number: weekNumber(p.year, key),
    days,
    items,
    habits,
    antiHabits,
    journal: p.journal[key] ?? '',
    progress: {
      checks,
      checksPossible: habits.length * elapsed.length,
      battlesDone: battles.filter((m) => m.done).length,
      battlesTotal: battles.length,
      campaignsDone: campaigns.filter((g) => g.done).length,
      campaignsTotal: campaigns.length,
      adventuresDone: adventures.filter((a) => a.done).length,
      adventuresTotal: adventures.length,
      slips: antiHabits.reduce((n, a) => n + a.slips.filter((s) => inWeek(s.day)).length, 0),
    },
  };
}
