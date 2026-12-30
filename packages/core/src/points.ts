/** Fórmulas de gloire, rangos, streak, territorios y drops. */

export const GLOIRE = {
  CLEAN_HOUR: 10,
  ATTEMPT: -25,
  BYPASS: -50,
  TAMPER: -50,
  ORDRE_BONUS: 80,
} as const;

/** Gloire paid by the planning wall. Milestones are battles, goals are campaigns. */
export const PLAN_GLOIRE = {
  /** one clean hour per habit per day; 3 habits ≈ 30/day, below a single battle */
  HABIT_CHECK: 10,
  /** a monthly milestone = a 50-minute battle */
  MILESTONE: 120,
  /** a mini adventure = a 90-minute battle */
  ADVENTURE: 250,
  /** a yearly goal conquered: two long battles, plus the next territory falls for free */
  GOAL: 500,
  /** breaking an anti-habit is desertion, same as a blocked attempt */
  SLIP: -25,
} as const;
/** habit check-ins in one day that make the day qualify for the streak */
export const HABITS_FOR_STREAK = 3;

export type BattleMinutes = 25 | 50 | 90;
export const BATTLE_TIERS: readonly BattleMinutes[] = [25, 50, 90];
export const BATTLE_BASE: Record<BattleMinutes, number> = { 25: 50, 50: 120, 90: 250 };

export function streakMultiplier(streak: number): number {
  return 1 + 0.1 * Math.min(Math.max(streak, 0), 10);
}

export function battleReward(minutes: BattleMinutes, streak: number): number {
  return Math.round(BATTLE_BASE[minutes] * streakMultiplier(streak));
}

/** Europa: curva exponencial. Estrellas (índice ≥ 24): lineal y cara. */
export function territoryCost(index: number): number {
  if (index < 24) return Math.round(100 * Math.pow(1.25, index));
  return 20_000 + 4_000 * (index - 24);
}

/** Cada territorio conquistado paga tributo en cada hora limpia. */
export const TRIBUTE_PER_TERRITORY = 1;
export function cleanHourReward(territories: number): number {
  return GLOIRE.CLEAN_HOUR + TRIBUTE_PER_TERRITORY * territories;
}

export interface Rank {
  id: string;
  name: string;
  threshold: number;
}

export const RANKS: readonly Rank[] = [
  { id: 'caporal', name: 'Caporal', threshold: 0 },
  { id: 'lieutenant', name: 'Lieutenant', threshold: 200 },
  { id: 'capitaine', name: 'Capitaine', threshold: 600 },
  { id: 'colonel', name: 'Colonel', threshold: 1500 },
  { id: 'general', name: 'Général', threshold: 3500 },
  { id: 'marechal', name: 'Maréchal', threshold: 7000 },
  { id: 'empereur', name: 'Empereur', threshold: 12000 },
];

export function rankFor(totalEarned: number): Rank {
  let r: Rank = RANKS[0]!;
  for (const rank of RANKS) if (totalEarned >= rank.threshold) r = rank;
  return r;
}

export function nextRank(totalEarned: number): Rank | null {
  return RANKS.find((r) => r.threshold > totalEarned) ?? null;
}

export interface DayStats {
  cleanHours: number;
  attempts: number;
  bypasses: number;
  battles: number;
  battleMinutes: number;
  gloireEarned: number;
  ordreDone: boolean;
  /** habit check-ins from the planning wall (may be missing in files saved before the planner) */
  habitChecks: number;
}

export function emptyDay(): DayStats {
  return { cleanHours: 0, attempts: 0, bypasses: 0, battles: 0, battleMinutes: 0, gloireEarned: 0, ordreDone: false, habitChecks: 0 };
}

/** Un día cuenta para el streak si hubo ≥1 batalla, ≥4 horas limpias o ≥3 hábitos, con ≤2 intentos. */
export function dayQualifies(d: DayStats): boolean {
  return (d.battles >= 1 || d.cleanHours >= 4 || (d.habitChecks ?? 0) >= HABITS_FOR_STREAK) && d.attempts <= 2;
}

export const MAX_ARMISTICES = 2;
export const ARMISTICE_EVERY_DAYS = 7;

export const MARSHAL_DROP_RATE = 0.2;
export const MARSHAL_PITY = 5;

/** Decide si cae un mariscal al terminar una batalla. `battlesSinceDrop` cuenta las anteriores sin drop. */
export function marshalDrops(rng: () => number, battlesSinceDrop: number): boolean {
  if (battlesSinceDrop + 1 >= MARSHAL_PITY) return true;
  return rng() < MARSHAL_DROP_RATE;
}

export function pickMarshal<T extends { id: string }>(rng: () => number, all: readonly T[], owned: readonly string[]): T | null {
  const pool = all.filter((m) => !owned.includes(m.id));
  if (pool.length === 0) return null;
  return pool[Math.floor(rng() * pool.length)] ?? null;
}
