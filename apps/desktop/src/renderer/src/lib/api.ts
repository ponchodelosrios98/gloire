import type { GameState, DaemonStatus, Schedule, BattleMinutes } from '@gloire/core';

export interface Services {
  installed: boolean;
  daemonAlive: boolean;
  watcherAlive: boolean;
}
export interface Snapshot {
  state: GameState;
  status: DaemonStatus | null;
  services: Services;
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
  completeBattle(minutes: BattleMinutes): Promise<{ reward: number; marshalId: string | null }>;
  abandonBattle(minutes: BattleMinutes, elapsedSec: number): Promise<void>;
  conquer(id: string): Promise<{ ok: boolean; message?: string }>;
  resetGame(): Promise<void>;
  openExternal(url: string): Promise<void>;
  onUpdate(cb: (s: Snapshot) => void): () => void;
}

declare global {
  interface Window {
    gloire: GloireApi;
  }
}

export const api: GloireApi = window.gloire;
