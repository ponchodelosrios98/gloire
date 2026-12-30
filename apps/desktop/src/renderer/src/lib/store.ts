import { create } from 'zustand';
import type { GameState, DaemonStatus, PlanState, PlanAction, FilterPrefs } from '@gloire/core';
import { initialState, applyPlanAction, blankPlan, nextTerritory, PlanError, DEFAULT_FILTER_PREFS, blankFilterState, FILTER_LABEL } from '@gloire/core';
import { api, type Services, type FilterSnapshot } from './api';
import { sfx } from './sfx';

export type View = 'year' | 'week' | 'warroom' | 'drills' | 'journal' | 'reglages';

/** Full-screen celebration when a goal is struck off the wall. */
export interface Reward {
  title: string;
}
export interface Toast {
  id: number;
  text: string;
  bad?: boolean;
}

interface Store {
  ready: boolean;
  version: string;
  state: GameState;
  status: DaemonStatus | null;
  services: Services;
  plan: PlanState;
  filter: FilterSnapshot;
  /** >0 while a plan dispatch is in flight: a stale broadcast must not undo the optimistic update */
  planPending: number;
  view: View;
  onboarded: boolean;
  reward: Reward | null;
  toasts: Toast[];
  init(): Promise<void>;
  setView(v: View): void;
  finishOnboarding(): void;
  dismissReward(): void;
  toast(text: string, bad?: boolean): void;
  refresh(): Promise<void>;
  /** Applies a planning-wall action optimistically, then through the main process. Resolves false when rejected. */
  dispatchPlan(action: PlanAction): Promise<boolean>;
  /** Dopamine filter: flip the manual switch (refused with a toast while a penalty runs). */
  toggleFilter(): Promise<void>;
  setFilter(patch: Partial<Pick<FilterPrefs, 'filter' | 'manual'>>): Promise<void>;
}

let toastId = 0;

const hostOf = (url: string) => {
  try {
    return new URL(url.includes('://') ? url : 'https://' + url).hostname;
  } catch {
    return url;
  }
};

export const useStore = create<Store>((set, get) => ({
  ready: false,
  version: '',
  state: initialState(),
  status: null,
  services: { installed: false, daemonAlive: false, watcherAlive: false },
  plan: blankPlan(),
  filter: { prefs: DEFAULT_FILTER_PREFS, state: blankFilterState(), desired: null, helperInstalled: false, penaltyMinutes: 0 },
  planPending: 0,
  view: 'year',
  onboarded: localStorage.getItem('gloire.onboarded') === '1',
  reward: null,
  toasts: [],

  async init() {
    const [info, snap] = await Promise.all([api.info(), api.snapshot()]);
    set({ ready: true, version: info.version, ...snap });
    api.onUpdate((s) => {
      const prev = get().state.log;
      // Keep the optimistic plan while a dispatch is in flight.
      set(get().planPending > 0 ? { ...s, plan: get().plan } : s);
      // toasts for new external events (the guard, the watcher, the streak)
      const seen = new Set(prev.map((e) => e.id));
      for (const ev of s.state.log) {
        if (seen.has(ev.id)) continue;
        if (ev.type === 'attempt') get().toast(`DESERTER! ${hostOf(ev.url)} · your streak is watching`, true);
        if (ev.type === 'bypass_attempt') get().toast(`${ev.app} closed by the Guard`, true);
        if (ev.type === 'tamper_restored') get().toast(`Tampering reverted (${ev.what})`, true);
        if (ev.type === 'armistice_earned') get().toast('ARMISTICE EARNED: your streak has a shield.');
        if (ev.type === 'streak_lost') get().toast(`RETREAT FROM RUSSIA: ${ev.previous}-day streak lost.`, true);
      }
    });
  },
  async toggleFilter() {
    const r = await api.toggleFilter();
    set({ filter: r.snapshot });
    if (!r.ok) {
      get().toast(r.reason === 'penalty' ? `Napoleon does not forgive: ${r.minutesLeft} min left.` : 'Filter helper missing: Reinstall / update in Settings.', true);
      sfx.penalty();
      return;
    }
    sfx.click();
    get().toast(r.snapshot.desired ? `Dopamine filter on · ${FILTER_LABEL[r.snapshot.prefs.filter]}` : 'Dopamine filter off. Colours are back.');
  },
  async setFilter(patch) {
    const snap = await api.setFilter(patch);
    set({ filter: snap });
  },
  setView: (view) => set({ view }),
  finishOnboarding() {
    localStorage.setItem('gloire.onboarded', '1');
    set({ onboarded: true });
  },
  dismissReward: () => set({ reward: null }),
  toast(text, bad) {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, text, bad }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 5000);
  },
  async refresh() {
    const snap = await api.snapshot();
    set(snap);
  },

  async dispatchPlan(action) {
    const prev = get().plan;
    // 1. optimistic: same pure reducer the main process runs
    try {
      const ctx = { nextTerritoryId: nextTerritory(get().state)?.territory.id ?? null };
      const r = applyPlanAction(prev, action, new Date(), ctx);
      set((s) => ({ plan: r.plan, planPending: s.planPending + 1 }));
    } catch (e) {
      get().toast(e instanceof PlanError ? e.message : 'Invalid action', true);
      return false;
    }
    // 2. authoritative
    let res: Awaited<ReturnType<typeof api.dispatchPlan>>;
    try {
      res = await api.dispatchPlan(action);
    } finally {
      set((s) => ({ planPending: Math.max(0, s.planPending - 1) }));
    }
    if (!res.ok) {
      set({ plan: prev });
      get().toast(res.message, true);
      return false;
    }
    set({ plan: res.plan, state: res.state });
    // 3. celebrate (once per item, ever: the ledger in the reducer guarantees it)
    for (const r of res.rewards) {
      switch (r.kind) {
        case 'milestone_done':
          get().toast(`BATTLE WON · ${r.title}`);
          sfx.reward();
          break;
        case 'adventure_done':
          get().toast(`ADVENTURE DONE · ${r.title}`);
          sfx.reward();
          break;
        case 'habit_checked':
          sfx.coin();
          break;
        case 'antihabit_slip':
          get().toast(`SLIP CONFESSED · ${r.title.length > 48 ? r.title.slice(0, 48) + '…' : r.title}`, true);
          sfx.penalty();
          break;
        case 'goal_conquered':
          set({ reward: { title: r.title } });
          break;
      }
    }
    return true;
  },
}));

declare global {
  interface Window {
    __gloire: typeof useStore;
  }
}
window.__gloire = useStore;
