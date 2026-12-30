/**
 * Dopamine filter — the iPhone "Color Filters" trick for the whole Mac.
 *
 * Pure rules shared by the watcher (which owns the screen) and the app (which flips the switch):
 * the filter is on when the user turned it on by hand OR a penalty is running. Every blocked
 * attempt the watcher records forces the filter for PENALTY_MINUTES; the toggle cannot end it early.
 * GLOIRE never turns it on by schedule.
 */
export type FilterKind = 'gray' | 'red';
export const FILTER_KINDS: readonly FilterKind[] = ['gray', 'red'] as const;
export const PENALTY_MINUTES = 15;

/** app → watcher (filter.json) */
export interface FilterPrefs {
  filter: FilterKind;
  manual: boolean;
  updatedAt: string;
}

/** The user's own Color Filters as `gloire-filter status` reports them (snapshot in filter.previous.json). */
export interface DisplayFilterRaw {
  enabled: boolean;
  type: number;
  hue: number;
  intensity: number;
  /** WindowServer grayscale flag System Settings toggles together with the Grayscale type. */
  grayscale?: boolean;
}

export type FilterHelperStatus = 'ok' | 'missing' | 'error' | 'simulated';

/** watcher → app (filter.state.json) */
export interface FilterState {
  /** What GLOIRE currently has applied to the display, null when the user's own prefs are in place. */
  applied: FilterKind | null;
  penaltyUntil: string | null;
  helper: FilterHelperStatus;
  lastError?: string;
  /** Times the watcher had to re-apply after the user turned Color Filters off by hand. */
  reapplies: number;
  updatedAt: string;
}

export const DEFAULT_FILTER_PREFS: FilterPrefs = { filter: 'gray', manual: false, updatedAt: new Date(0).toISOString() };

export function blankFilterState(now: Date = new Date()): FilterState {
  return { applied: null, penaltyUntil: null, helper: 'ok', reapplies: 0, updatedAt: now.toISOString() };
}

export function penaltyActive(state: Pick<FilterState, 'penaltyUntil'>, now: Date): boolean {
  if (!state.penaltyUntil) return false;
  const t = Date.parse(state.penaltyUntil);
  return Number.isFinite(t) && t > now.getTime();
}

/** Whole minutes left in the penalty, rounded up; 0 when none is running. */
export function penaltyMinutesLeft(state: Pick<FilterState, 'penaltyUntil'>, now: Date): number {
  if (!penaltyActive(state, now)) return 0;
  return Math.max(1, Math.ceil((Date.parse(state.penaltyUntil as string) - now.getTime()) / 60_000));
}

/** The filter that should be on the display right now. */
export function desiredFilter(prefs: FilterPrefs, state: Pick<FilterState, 'penaltyUntil'>, now: Date): FilterKind | null {
  return prefs.manual || penaltyActive(state, now) ? prefs.filter : null;
}

/** A blocked attempt: the penalty runs until now + PENALTY_MINUTES, never shortening one already running. */
export function withAttemptPenalty<T extends Pick<FilterState, 'penaltyUntil'>>(state: T, now: Date): T {
  const until = now.getTime() + PENALTY_MINUTES * 60_000;
  const existing = state.penaltyUntil ? Date.parse(state.penaltyUntil) : NaN;
  const next = Number.isFinite(existing) && existing > until ? existing : until;
  return { ...state, penaltyUntil: new Date(next).toISOString() };
}

export function isFilterKind(x: unknown): x is FilterKind {
  return typeof x === 'string' && (FILTER_KINDS as readonly string[]).includes(x);
}

export function normalizeFilterPrefs(x: unknown): FilterPrefs {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const updatedAt = typeof o.updatedAt === 'string' && Number.isFinite(Date.parse(o.updatedAt)) ? o.updatedAt : DEFAULT_FILTER_PREFS.updatedAt;
  return { filter: isFilterKind(o.filter) ? o.filter : 'gray', manual: o.manual === true, updatedAt };
}

export function normalizeFilterState(x: unknown, now: Date = new Date()): FilterState {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const base = blankFilterState(now);
  const helpers: FilterHelperStatus[] = ['ok', 'missing', 'error', 'simulated'];
  const penaltyUntil = typeof o.penaltyUntil === 'string' && Number.isFinite(Date.parse(o.penaltyUntil)) ? o.penaltyUntil : null;
  return {
    applied: isFilterKind(o.applied) ? o.applied : null,
    penaltyUntil,
    helper: helpers.includes(o.helper as FilterHelperStatus) ? (o.helper as FilterHelperStatus) : base.helper,
    lastError: typeof o.lastError === 'string' ? o.lastError : undefined,
    reapplies: typeof o.reapplies === 'number' && Number.isFinite(o.reapplies) ? o.reapplies : 0,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : base.updatedAt,
  };
}

export function parseDisplayFilterRaw(x: unknown): DisplayFilterRaw | null {
  const o = (x && typeof x === 'object' ? x : null) as Record<string, unknown> | null;
  if (!o || typeof o.enabled !== 'boolean' || typeof o.type !== 'number' || typeof o.hue !== 'number' || typeof o.intensity !== 'number') return null;
  return { enabled: o.enabled, type: o.type, hue: o.hue, intensity: o.intensity, grayscale: typeof o.grayscale === 'boolean' ? o.grayscale : undefined };
}

/** Argument list for `gloire-filter restore` from a snapshot. */
export function restoreArgs(raw: DisplayFilterRaw): string[] {
  const args = ['restore', raw.enabled ? '1' : '0', String(raw.type), raw.hue.toFixed(4), raw.intensity.toFixed(4)];
  if (typeof raw.grayscale === 'boolean') args.push(raw.grayscale ? '1' : '0');
  return args;
}

export const FILTER_LABEL: Record<FilterKind, string> = { gray: 'Grayscale', red: 'Red tint' };
