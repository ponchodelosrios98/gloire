import fs from 'node:fs';
import {
  initialState,
  applyEvents,
  checkStreak,
  normalizeGameState,
  type GameState,
  type GameEvent,
  type ExternalEvent,
} from '@gloire/core';
import { UF, SYS } from './services.js';

let state: GameState = load();
let eventsOffset = -1; // -1 = nunca leído

function load(): GameState {
  try {
    const s = JSON.parse(fs.readFileSync(UF.game, 'utf8')) as GameState;
    if (s && s.version === 1) return normalizeGameState(s);
  } catch {
    /* nuevo */
  }
  return initialState();
}

function save() {
  fs.mkdirSync(UF.dir, { recursive: true });
  const tmp = `${UF.game}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, UF.game);
}

/** Lee eventos nuevos del daemon y los aplica (el reducer deduplica por id). */
export function syncExternalEvents(): boolean {
  let text: string;
  try {
    text = fs.readFileSync(SYS.events, 'utf8');
  } catch {
    return false;
  }
  if (eventsOffset < 0 || text.length < eventsOffset) eventsOffset = 0;
  const chunk = text.slice(eventsOffset);
  const lastNl = chunk.lastIndexOf('\n');
  if (lastNl === -1) return false;
  const evs: GameEvent[] = [];
  for (const line of chunk.slice(0, lastNl).split('\n')) {
    if (!line.trim()) continue;
    try {
      const ev = JSON.parse(line) as ExternalEvent;
      if (ev && ev.id && ev.ts && ev.type && !state.processed.includes(ev.id)) evs.push(ev);
    } catch {
      /* línea corrupta */
    }
  }
  eventsOffset += lastNl + 1;
  if (evs.length === 0) return false;
  state = applyEvents(state, evs);
  save();
  return true;
}

export function getState(): GameState {
  return state;
}

export function runStreakCheck(): boolean {
  const next = checkStreak(state, new Date());
  if (next !== state) {
    state = next;
    save();
    return true;
  }
  return false;
}

/** Applies already-built events (planning-wall rewards). applyEvents dedupes by id. */
export function applyGameEvents(evs: GameEvent[]): GameState {
  if (evs.length === 0) return state;
  state = applyEvents(state, evs);
  save();
  return state;
}

export function resetGame() {
  state = initialState();
  save();
  return state;
}
