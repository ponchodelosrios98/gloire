import { dayKey, daysBetween, addDays } from './dates.js';
import {
  GLOIRE,
  type BattleMinutes,
  type DayStats,
  emptyDay,
  dayQualifies,
  battleReward,
  territoryCost,
  cleanHourReward,
  marshalDrops,
  pickMarshal,
  MAX_ARMISTICES,
  ARMISTICE_EVERY_DAYS,
} from './points.js';
import { ordreDuJour, ordreComplete } from './ordre.js';
import { TERRITORIES } from './data/territories.js';
import { MARSHALS } from './data/marshals.js';

interface Base {
  id: string;
  ts: string;
}

export type GameEvent =
  | (Base & { type: 'clean_hour' })
  | (Base & { type: 'attempt'; url: string; rule?: string })
  | (Base & { type: 'bypass_attempt'; app: string })
  | (Base & { type: 'tamper_restored'; what: 'hosts' | 'chrome_policy' | 'watcher' })
  | (Base & { type: 'battle_done'; minutes: BattleMinutes; reward: number })
  | (Base & { type: 'battle_abandoned'; minutes: BattleMinutes; elapsedSec: number })
  | (Base & { type: 'territory_conquered'; territoryId: string; cost: number })
  | (Base & { type: 'marshal_unlocked'; marshalId: string })
  | (Base & { type: 'ordre_complete'; bonus: number })
  | (Base & { type: 'armistice_used'; day: string })
  | (Base & { type: 'armistice_earned' })
  | (Base & { type: 'streak_lost'; previous: number })
  | (Base & { type: 'rank_up'; rankId: string })
  // ---- planning wall ----
  | (Base & { type: 'milestone_done'; milestoneId: string; goalId: string; title: string; reward: number })
  | (Base & { type: 'goal_conquered'; goalId: string; title: string; territoryId: string | null; reward: number })
  | (Base & { type: 'adventure_done'; adventureId: string; title: string; reward: number })
  | (Base & { type: 'habit_checked'; habitId: string; title: string; day: string; reward: number })
  | (Base & { type: 'antihabit_slip'; antiHabitId: string; slipId: string; title: string; penalty: number });

export type GameEventType = GameEvent['type'];

/** Omit que distribuye sobre uniones discriminadas. */
export type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
export type EventInput = DistributiveOmit<GameEvent, 'id' | 'ts'>;

/** Eventos que genera el daemon/watcher (fuente externa). */
export type ExternalEvent = Extract<GameEvent, { type: 'clean_hour' | 'attempt' | 'bypass_attempt' | 'tamper_restored' }>;

export interface GameState {
  version: 1;
  gloire: number;
  totalEarned: number;
  streak: number;
  bestStreak: number;
  armistices: number;
  lastQualifiedDay: string | null;
  territories: string[];
  marshals: string[];
  battlesSinceDrop: number;
  totalBattles: number;
  days: Record<string, DayStats>;
  processed: string[];
  log: GameEvent[];
}

export const MAX_PROCESSED = 5000;
export const MAX_LOG = 600;

export function initialState(): GameState {
  return {
    version: 1,
    gloire: 0,
    totalEarned: 0,
    streak: 0,
    bestStreak: 0,
    armistices: 0,
    lastQualifiedDay: null,
    territories: [],
    marshals: [],
    battlesSinceDrop: 0,
    totalBattles: 0,
    days: {},
    processed: [],
    log: [],
  };
}

export function newId(): string {
  const rnd = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${rnd}`;
}

function clone(s: GameState): GameState {
  return {
    ...s,
    territories: [...s.territories],
    marshals: [...s.marshals],
    days: Object.fromEntries(Object.entries(s.days).map(([k, v]) => [k, { ...v }])),
    processed: [...s.processed],
    log: [...s.log],
  };
}

function day(s: GameState, key: string): DayStats {
  if (!s.days[key]) s.days[key] = emptyDay();
  return s.days[key]!;
}

function pushLog(s: GameState, ev: GameEvent) {
  s.log.push(ev);
  if (s.log.length > MAX_LOG) s.log = s.log.slice(-MAX_LOG);
}

function markProcessed(s: GameState, id: string) {
  s.processed.push(id);
  if (s.processed.length > MAX_PROCESSED) s.processed = s.processed.slice(-MAX_PROCESSED);
}

function addGloire(s: GameState, delta: number, key: string) {
  s.gloire = Math.max(0, s.gloire + delta);
  if (delta > 0) {
    s.totalEarned += delta;
    day(s, key).gloireEarned += delta;
  }
}

function derived(s: GameState, ts: string, ev: EventInput) {
  const full = { ...ev, id: newId(), ts } as GameEvent;
  pushLog(s, full);
}

/** Recalcula streak/ordre después de que cambian las stats de un día. */
function afterDayUpdate(s: GameState, key: string, ts: string) {
  const d = day(s, key);

  if (dayQualifies(d) && s.lastQualifiedDay !== key) {
    if (s.lastQualifiedDay === null || s.streak === 0) {
      s.streak = 1;
    } else {
      const gap = daysBetween(s.lastQualifiedDay, key);
      if (gap === 1) {
        s.streak += 1;
      } else if (gap === 2 && s.armistices > 0) {
        s.armistices -= 1;
        s.streak += 1;
        derived(s, ts, { type: 'armistice_used', day: addDays(s.lastQualifiedDay, 1) });
      } else if (gap <= 0) {
        // evento del pasado: no tocamos el streak
      } else {
        derived(s, ts, { type: 'streak_lost', previous: s.streak });
        s.streak = 1;
      }
    }
    if (daysBetween(s.lastQualifiedDay ?? key, key) >= 0) s.lastQualifiedDay = key;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    if (s.streak > 0 && s.streak % ARMISTICE_EVERY_DAYS === 0 && s.armistices < MAX_ARMISTICES) {
      s.armistices += 1;
      derived(s, ts, { type: 'armistice_earned' });
    }
  }

  if (!d.ordreDone && ordreComplete(ordreDuJour(key), d)) {
    d.ordreDone = true;
    addGloire(s, GLOIRE.ORDRE_BONUS, key);
    derived(s, ts, { type: 'ordre_complete', bonus: GLOIRE.ORDRE_BONUS });
  }
}

/** Aplica un evento (idempotente por id). Devuelve un estado nuevo. */
export function applyEvent(prev: GameState, ev: GameEvent): GameState {
  if (prev.processed.includes(ev.id)) return prev;
  const s = clone(prev);
  const key = dayKey(new Date(ev.ts));
  const d = day(s, key);

  switch (ev.type) {
    case 'clean_hour':
      d.cleanHours += 1;
      addGloire(s, cleanHourReward(s.territories.length), key);
      break;
    case 'attempt':
      d.attempts += 1;
      addGloire(s, GLOIRE.ATTEMPT, key);
      break;
    case 'bypass_attempt':
      d.bypasses += 1;
      addGloire(s, GLOIRE.BYPASS, key);
      break;
    case 'tamper_restored':
      d.bypasses += 1;
      addGloire(s, GLOIRE.TAMPER, key);
      break;
    case 'battle_done':
      d.battles += 1;
      d.battleMinutes += ev.minutes;
      s.totalBattles += 1;
      addGloire(s, ev.reward, key);
      break;
    case 'battle_abandoned':
      break;
    case 'territory_conquered':
      if (!s.territories.includes(ev.territoryId)) {
        s.territories.push(ev.territoryId);
        s.gloire = Math.max(0, s.gloire - ev.cost);
      }
      break;
    case 'marshal_unlocked':
      if (!s.marshals.includes(ev.marshalId)) s.marshals.push(ev.marshalId);
      break;
    case 'milestone_done':
    case 'adventure_done':
      addGloire(s, ev.reward, key);
      break;
    case 'goal_conquered':
      addGloire(s, ev.reward, key);
      // A won campaign takes the next territory for free (no gloire cost).
      if (ev.territoryId && !s.territories.includes(ev.territoryId)) s.territories.push(ev.territoryId);
      break;
    case 'habit_checked':
      d.habitChecks = (d.habitChecks ?? 0) + 1;
      addGloire(s, ev.reward, key);
      break;
    case 'antihabit_slip':
      addGloire(s, ev.penalty, key);
      break;
    case 'ordre_complete':
    case 'armistice_used':
    case 'armistice_earned':
    case 'streak_lost':
    case 'rank_up':
      break;
  }

  markProcessed(s, ev.id);
  pushLog(s, ev);
  afterDayUpdate(s, key, ev.ts);
  return s;
}

/** Fills fields added after a save file was written (additive, version stays 1). */
export function normalizeGameState(s: GameState): GameState {
  let changed = false;
  const days: Record<string, DayStats> = {};
  for (const [k, v] of Object.entries(s.days)) {
    if (typeof v.habitChecks !== 'number') {
      days[k] = { ...v, habitChecks: 0 };
      changed = true;
    } else days[k] = v;
  }
  return changed ? { ...s, days } : s;
}

export function applyEvents(state: GameState, evs: GameEvent[]): GameState {
  const sorted = [...evs].sort((a, b) => a.ts.localeCompare(b.ts));
  return sorted.reduce(applyEvent, state);
}

/**
 * Al abrir la app: si pasó ≥1 día completo sin calificar, el streak se pierde
 * (o se salva con un armisticio si el hueco es de exactamente un día).
 */
export function checkStreak(prev: GameState, now: Date): GameState {
  if (prev.streak === 0 || !prev.lastQualifiedDay) return prev;
  const today = dayKey(now);
  const gap = daysBetween(prev.lastQualifiedDay, today);
  if (gap <= 1) return prev;
  const s = clone(prev);
  if (gap === 2 && s.armistices > 0) {
    s.armistices -= 1;
    const saved = addDays(s.lastQualifiedDay!, 1);
    s.lastQualifiedDay = saved;
    derived(s, now.toISOString(), { type: 'armistice_used', day: saved });
    return s;
  }
  derived(s, now.toISOString(), { type: 'streak_lost', previous: s.streak });
  s.streak = 0;
  return s;
}

export function nextTerritory(s: GameState) {
  const t = TERRITORIES[s.territories.length];
  if (!t) return null;
  return { territory: t, cost: territoryCost(s.territories.length) };
}

export function conquerTerritory(s: GameState, territoryId: string, now: Date): GameState {
  const next = nextTerritory(s);
  if (!next) throw new Error('You already rule everything under the stars');
  if (next.territory.id !== territoryId) throw new Error(`You must take ${next.territory.name} first`);
  if (s.gloire < next.cost) throw new Error(`You need ${next.cost} gloire`);
  return applyEvent(s, {
    id: newId(),
    ts: now.toISOString(),
    type: 'territory_conquered',
    territoryId,
    cost: next.cost,
  });
}

export interface BattleResult {
  state: GameState;
  reward: number;
  marshalId: string | null;
}

export function completeBattle(
  prev: GameState,
  minutes: BattleMinutes,
  now: Date,
  rng: () => number = Math.random,
): BattleResult {
  const reward = battleReward(minutes, prev.streak);
  let s = applyEvent(prev, { id: newId(), ts: now.toISOString(), type: 'battle_done', minutes, reward });
  let marshalId: string | null = null;
  if (marshalDrops(rng, s.battlesSinceDrop)) {
    const m = pickMarshal(rng, MARSHALS, s.marshals);
    if (m) {
      marshalId = m.id;
      s = applyEvent(s, { id: newId(), ts: now.toISOString(), type: 'marshal_unlocked', marshalId: m.id });
    }
    s = { ...s, battlesSinceDrop: 0 };
  } else {
    s = { ...s, battlesSinceDrop: s.battlesSinceDrop + 1 };
  }
  return { state: s, reward, marshalId };
}

export function abandonBattle(prev: GameState, minutes: BattleMinutes, elapsedSec: number, now: Date): GameState {
  return applyEvent(prev, { id: newId(), ts: now.toISOString(), type: 'battle_abandoned', minutes, elapsedSec });
}

export function todayStats(s: GameState, now: Date): DayStats {
  return s.days[dayKey(now)] ?? emptyDay();
}
