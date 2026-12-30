/**
 * Dopamine filter, app side. The watcher owns the display (see packages/watcher/src/filter.ts); the app
 * writes the user's wishes to filter.json, reads the watcher's filter.state.json, and additionally drives
 * the helper itself on a manual toggle so the hotkey feels instant. Both sides compute the same
 * `desiredFilter`, so they never fight.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  desiredFilter,
  normalizeFilterPrefs,
  normalizeFilterState,
  parseDisplayFilterRaw,
  penaltyActive,
  penaltyMinutesLeft,
  restoreArgs,
  blankFilterState,
  type FilterKind,
  type FilterPrefs,
  type FilterState,
} from '@gloire/core';
import { DRY, SYS, UF, servicesInstalled } from './services.js';

export interface FilterSnapshot {
  prefs: FilterPrefs;
  state: FilterState;
  /** What should be on the display right now (manual switch or penalty). */
  desired: FilterKind | null;
  helperInstalled: boolean;
  penaltyMinutes: number;
}

export type ToggleResult = { ok: true; snapshot: FilterSnapshot } | { ok: false; reason: 'penalty' | 'helper'; minutesLeft: number; snapshot: FilterSnapshot };

/** Dry runs (GLOIRE_DRY_ROOT) never touch the real screen unless GLOIRE_FILTER_REAL=1. */
const REAL = process.env.GLOIRE_FILTER_REAL === '1' || !DRY;
const HELPER = process.env.GLOIRE_FILTER_BIN ?? SYS.filterBin;

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

function writeJsonAtomic(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

export function readFilterPrefs(): FilterPrefs {
  return normalizeFilterPrefs(readJson(UF.filter));
}

export function readFilterState(): FilterState {
  const raw = readJson(UF.filterState);
  return raw ? normalizeFilterState(raw) : blankFilterState();
}

export function helperInstalled(): boolean {
  return REAL ? fs.existsSync(HELPER) : true;
}

export function filterSnapshot(now: Date = new Date()): FilterSnapshot {
  const prefs = readFilterPrefs();
  const state = readFilterState();
  return { prefs, state, desired: desiredFilter(prefs, state, now), helperInstalled: helperInstalled(), penaltyMinutes: penaltyMinutesLeft(state, now) };
}

/** Patch the prefs (kind and/or manual switch), apply at once when we can, return the new snapshot. */
export function setFilterPrefs(patch: Partial<Pick<FilterPrefs, 'filter' | 'manual'>>, now: Date = new Date()): FilterSnapshot {
  const before = readFilterPrefs();
  const prefs: FilterPrefs = normalizeFilterPrefs({ ...before, ...patch, updatedAt: now.toISOString() });
  const state = readFilterState();
  const desired = desiredFilter(prefs, state, now);
  // Instant feedback: mirror the watcher's apply/restore before publishing the prefs, so the watcher's own
  // tick finds the snapshot already taken (turning on) or already restored (turning off).
  if (desired) applyNow(desired);
  else if (desiredFilter(before, state, now)) restoreNow();
  writeJsonAtomic(UF.filter, prefs);
  return filterSnapshot(now);
}

/** The hotkey / tray / HUD toggle. Refused while a penalty runs: Napoleon does not forgive. */
export function toggleFilter(now: Date = new Date()): ToggleResult {
  const snap = filterSnapshot(now);
  if (penaltyActive(snap.state, now)) return { ok: false, reason: 'penalty', minutesLeft: snap.penaltyMinutes, snapshot: snap };
  if (!snap.helperInstalled) return { ok: false, reason: 'helper', minutesLeft: 0, snapshot: snap };
  return { ok: true, snapshot: setFilterPrefs({ manual: !snap.prefs.manual }, now) };
}

// ---------- direct helper calls (best effort; the watcher reconciles within 2 s anyway) ----------

function run(args: string[]): string | null {
  if (!REAL || !fs.existsSync(HELPER)) return null;
  const r = spawnSync(HELPER, args, { encoding: 'utf8', timeout: 5_000 });
  return r.status === 0 ? (r.stdout || '').trim() : null;
}

function applyNow(kind: FilterKind) {
  if (!REAL) return;
  if (!fs.existsSync(UF.filterPrevious)) {
    const out = run(['status']);
    let snap: ReturnType<typeof parseDisplayFilterRaw> = null;
    try {
      snap = out ? parseDisplayFilterRaw(JSON.parse(out)) : null;
    } catch {
      snap = null;
    }
    if (!snap) return; // leave it to the watcher
    writeJsonAtomic(UF.filterPrevious, snap);
  }
  run(['set', kind]);
}

function restoreNow() {
  if (!REAL) return;
  const snap = parseDisplayFilterRaw(readJson(UF.filterPrevious));
  if (!snap) return;
  if (run(restoreArgs(snap)) !== null) fs.rmSync(UF.filterPrevious, { force: true });
}

/** The watcher is the one applying penalties; without it the app alone would miss them. */
export function watcherAlive(): boolean {
  return servicesInstalled().watcherAlive;
}
