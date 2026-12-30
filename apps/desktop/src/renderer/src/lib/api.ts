import type { GameState, DaemonStatus, Schedule, PlanState, PlanAction, PlanDispatchResult, FilterPrefs, FilterState, FilterKind } from '@gloire/core';

export interface Services {
  installed: boolean;
  daemonAlive: boolean;
  watcherAlive: boolean;
}
/** Dopamine filter as the main process sees it (prefs from the app, state from the watcher). */
export interface FilterSnapshot {
  prefs: FilterPrefs;
  state: FilterState;
  desired: FilterKind | null;
  helperInstalled: boolean;
  penaltyMinutes: number;
}
export type FilterToggleResult = { ok: true; snapshot: FilterSnapshot } | { ok: false; reason: 'penalty' | 'helper'; minutesLeft: number; snapshot: FilterSnapshot };
export interface Snapshot {
  state: GameState;
  status: DaemonStatus | null;
  services: Services;
  plan: PlanState;
  filter: FilterSnapshot;
}
export interface ScheduleInfo {
  current: Schedule;
  pending: (Schedule & { effectiveFrom: string }) | null;
  proposed: Schedule | null;
}

interface GloireApi {
  info(): Promise<{ fastTimer: boolean; version: string; platform: string }>;
  snapshot(): Promise<Snapshot>;
  installServices(): Promise<{ ok: boolean; message: string }>;
  getSchedule(): Promise<ScheduleInfo>;
  proposeSchedule(s: Schedule): Promise<boolean>;
  proposeSettings(s: { killBypassBrowsers: boolean }): Promise<boolean>;
  /** Wipes the focus history (streak, log). The plan is untouched. */
  resetGame(): Promise<void>;
  openExternal(url: string): Promise<void>;
  getPlan(): Promise<PlanState>;
  dispatchPlan(action: PlanAction): Promise<PlanDispatchResult>;
  exportPlan(): Promise<{ ok: boolean; message: string }>;
  importPlan(): Promise<{ ok: boolean; message: string }>;
  getFilter(): Promise<FilterSnapshot>;
  setFilter(patch: Partial<Pick<FilterPrefs, 'filter' | 'manual'>>): Promise<FilterSnapshot>;
  toggleFilter(): Promise<FilterToggleResult>;
  onUpdate(cb: (s: Snapshot) => void): () => void;
}

declare global {
  interface Window {
    gloire: GloireApi;
  }
}

export const api: GloireApi = window.gloire;
