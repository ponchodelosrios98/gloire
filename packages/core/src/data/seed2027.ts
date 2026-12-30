/** Example plan loaded on first run. Deterministic ids so the reward ledger survives "reload example". */
import { GOAL_PALETTE, ADVENTURE_COLOR, type PlanState, type PlanGoal, type PlanMilestone, type PlanAdventure, type PlanHabit, type PlanAntiHabit, type Month, type Quarter, type AdventureSlot } from '../plan.js';
import { daysInMonth, makeDayKey } from '../calendar.js';

const QUOTE = "If you don't plan your year, the year will plan itself—and you probably won't like the result.";

/** Goals carry a target date so they show on THE YEAR; the default is the last day of their quarter. */
const Q_END: Record<Quarter, string> = { 1: '03-31', 2: '06-30', 3: '09-30', 4: '12-31' };
const goal = (id: string, categoryId: string, quarter: Quarter, title: string, order: number, year: number, day?: string): PlanGoal => ({ id, categoryId, quarter, title, order, done: false, doneAt: null, day: `${year}-${day ?? Q_END[quarter]}`, conqueredTerritoryId: null });
/** Each campaign gets the next paper colour of the palette, in the order it is written on the wall. */
const paint = (goals: PlanGoal[]): PlanGoal[] => goals.map((g, i) => ({ ...g, color: GOAL_PALETTE[i % GOAL_PALETTE.length]! }));
/** Battles sit on the calendar too; without a known date they go on the last day of their month. */
const ms = (id: string, goalId: string, month: Month, title: string, year: number, day?: number): PlanMilestone => ({ id, goalId, month, title, day: makeDayKey(year, month, day ?? daysInMonth(year, month)), order: 0, done: false, doneAt: null });
const adv = (id: string, slot: AdventureSlot, title: string, start: string | null = null, end: string | null = null): PlanAdventure => ({ id, title, slot, color: ADVENTURE_COLOR, start, end, order: 0, done: false, doneAt: null });
const habit = (id: string, quarter: Quarter, title: string, order: number): PlanHabit => ({ id, title, quarter, color: 'green', order, checks: {} });

export function seedPlan(year = 2027, now: Date = new Date()): PlanState {
  const y = String(year);
  const anti = (id: string, text: string, order: number): PlanAntiHabit => ({ id, text, order, createdAt: `${y}-01-01`, slips: [] });
  return {
    version: 1,
    year,
    quote: QUOTE,
    categories: [
      { id: 'cat-physical', name: 'Physical', color: 'green', order: 0 },
      { id: 'cat-family-office', name: 'Family Office', color: 'blue', order: 1 },
      { id: 'cat-handle', name: 'Handle', color: 'purple', order: 2 },
    ],
    goals: paint([
      goal('g-hyrox', 'cat-physical', 1, 'Hyrox with Nava', 0, year),
      goal('g-marathon', 'cat-physical', 3, 'Marathon', 0, year),
      goal('g-hike', 'cat-physical', 4, 'Hike BIG Mountain', 0, year),
      goal('g-movana', 'cat-family-office', 1, 'Movana Profitable', 0, year),
      goal('g-raices', 'cat-family-office', 2, 'Raíces profitable', 0, year),
      goal('g-buy-company', 'cat-family-office', 4, 'Buy 1 Traditional Company', 0, year),
      goal('g-brazil', 'cat-handle', 1, 'Brazil', 0, year),
      goal('g-10m-arr', 'cat-handle', 2, '$10M ARR', 0, year),
      goal('g-series-b', 'cat-handle', 3, 'Series B', 0, year),
      goal('g-europe-asia', 'cat-handle', 4, 'Europe & Asia', 0, year),
    ]),
    milestones: [
      ms('m-hyrox-jan', 'g-hyrox', 1, 'Run 10KM again with great pace', year),
      ms('m-hyrox-feb', 'g-hyrox', 2, 'HYROX!! 🎉', year),
      ms('m-brazil-jan', 'g-brazil', 1, 'Launch Brazil ($1M ARR < 60 Days)', year),
      ms('m-arr-feb', 'g-10m-arr', 2, 'Handle $4M ARR 🎉', year),
      ms('m-arr-jun', 'g-10m-arr', 6, '$10M ARR 🎉', year),
      ms('m-seriesb-may', 'g-series-b', 5, 'Series B 🎉', year),
      ms('m-movana-jan', 'g-movana', 1, 'Movana unit economics', year),
      ms('m-raices-feb', 'g-raices', 2, 'Raices profitable by March', year),
      ms('m-raices-mar', 'g-raices', 3, 'Raices Profitable 🎉', year),
      ms('m-buy-jun', 'g-buy-company', 6, 'Start DD of Traditional company', year),
    ],
    adventures: [
      adv('a-carnaval', 0, 'Carnaval in Brazil', `${y}-02-05`, `${y}-02-10`),
      adv('a-baja', 1, 'Baja with Texaz Boys'),
      adv('a-japan', 2, 'Travel all across Japan'),
      adv('a-burning-man', 3, 'Burning Man', `${y}-08-29`, `${y}-09-06`),
    ],
    habits: [habit('h-wake-6am', 1, 'Wake up 6AM', 0), habit('h-healthy-food', 1, '5 healthy day food', 1), habit('h-reading', 1, 'Reading habit', 2)],
    antiHabits: [
      anti('n-1', 'Postergar decisiones de cosas que ya sé, como dejar ir a alguien que es malo, irme de un negocio que no quiero estar, o convivir en un evento al que en verdad no quería ir', 0),
      anti('n-2', 'No quiero que la comida me reine a mi. Yo quiero ser el dueño de mis hábitos, de mi sueño, de mi disciplina, etc.', 1),
      anti('n-3', 'Quiero siempre estar de buen humor en el trabajo, si bien sé que tengo que ser duro a veces, no quiero quejarme de problemas en los que yo mismo me metí. (Business are problems)', 2),
    ],
    notes: [],
    journal: {},
    rewarded: {},
    updatedAt: now.toISOString(),
  };
}
