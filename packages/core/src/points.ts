/** Fórmulas de gloire, rangos, streak, territorios y drops. */

export const GLOIRE = {
  CLEAN_HOUR: 10,
  ATTEMPT: -25,
  BYPASS: -50,
  TAMPER: -50,
  ORDRE_BONUS: 80,
} as const;

export type BattleMinutes = 25 | 50 | 90;
export const BATTLE_TIERS: readonly BattleMinutes[] = [25, 50, 90];
export const BATTLE_BASE: Record<BattleMinutes, number> = { 25: 50, 50: 120, 90: 250 };

export function streakMultiplier(streak: number): number {
  return 1 + 0.1 * Math.min(Math.max(streak, 0), 10);
}

export function battleReward(minutes: BattleMinutes, streak: number): number {
  return Math.round(BATTLE_BASE[minutes] * streakMultiplier(streak));
}

export function territoryCost(index: number): number {
  return Math.round(100 * Math.pow(1.25, index));
}

export interface Rank {
  id: string;
  name: string;
  jp: string;
  threshold: number;
}

export const RANKS: readonly Rank[] = [
  { id: 'caporal', name: 'Caporal', jp: '伍長', threshold: 0 },
  { id: 'lieutenant', name: 'Lieutenant', jp: '中尉', threshold: 200 },
  { id: 'capitaine', name: 'Capitaine', jp: '大尉', threshold: 600 },
  { id: 'colonel', name: 'Colonel', jp: '大佐', threshold: 1500 },
  { id: 'general', name: 'Général', jp: '将軍', threshold: 3500 },
  { id: 'marechal', name: 'Maréchal', jp: '元帥', threshold: 7000 },
  { id: 'empereur', name: 'Empereur', jp: '皇帝', threshold: 12000 },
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
}

export function emptyDay(): DayStats {
  return { cleanHours: 0, attempts: 0, bypasses: 0, battles: 0, battleMinutes: 0, gloireEarned: 0, ordreDone: false };
}

/** Un día cuenta para el streak si hubo ≥1 batalla o ≥4 horas limpias, con ≤2 intentos. */
export function dayQualifies(d: DayStats): boolean {
  return (d.battles >= 1 || d.cleanHours >= 4) && d.attempts <= 2;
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
