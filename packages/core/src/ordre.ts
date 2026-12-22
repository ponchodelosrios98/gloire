import type { DayStats } from './points.js';

/** "Ordre du jour": 3 metas diarias deterministas por fecha. */
export interface OrdreGoal {
  id: string;
  title: string;
  jp: string;
  target: number;
  progress: (d: DayStats) => number;
}

const POOL: OrdreGoal[] = [
  { id: 'battles2', title: 'Win 2 battles', jp: '二つの戦い', target: 2, progress: (d) => d.battles },
  { id: 'battles3', title: 'Win 3 battles', jp: '三つの戦い', target: 3, progress: (d) => d.battles },
  { id: 'clean4', title: '4 clean hours', jp: '清き四時間', target: 4, progress: (d) => d.cleanHours },
  { id: 'clean6', title: '6 clean hours', jp: '清き六時間', target: 6, progress: (d) => d.cleanHours },
  { id: 'minutes90', title: '90 minutes of focus', jp: '九十分の集中', target: 90, progress: (d) => d.battleMinutes },
  { id: 'minutes150', title: '150 minutes of focus', jp: '百五十分の集中', target: 150, progress: (d) => d.battleMinutes },
  { id: 'zeroattempts', title: '3 clean hours, zero attempts', jp: '無欲の三時間', target: 3, progress: (d) => (d.attempts === 0 ? d.cleanHours : 0) },
  { id: 'long1', title: 'One 90-minute battle', jp: '長き戦い', target: 1, progress: (d) => (d.battleMinutes >= 90 ? 1 : 0) },
];

function hashKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function ordreDuJour(dateKey: string): OrdreGoal[] {
  const seed = hashKey(dateKey);
  const idx = [seed % POOL.length, (seed >>> 8) % POOL.length, (seed >>> 16) % POOL.length];
  const chosen: OrdreGoal[] = [];
  const usedFamilies = new Set<string>();
  let i = 0;
  let k = 0;
  while (chosen.length < 3 && k < POOL.length * 3) {
    const cand = POOL[(idx[i % 3]! + k) % POOL.length]!;
    const family = cand.id.replace(/\d+$/, '');
    if (!usedFamilies.has(family)) {
      usedFamilies.add(family);
      chosen.push(cand);
      i++;
    }
    k++;
  }
  return chosen;
}

export function ordreComplete(goals: OrdreGoal[], d: DayStats): boolean {
  return goals.every((g) => g.progress(d) >= g.target);
}
