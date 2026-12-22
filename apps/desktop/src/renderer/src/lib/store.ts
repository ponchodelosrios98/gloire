import { create } from 'zustand';
import type { GameState, DaemonStatus, BattleMinutes } from '@gloire/core';
import { initialState } from '@gloire/core';
import { api, type Services } from './api';

export type View = 'campagne' | 'bataille' | 'marechaux' | 'journal' | 'reglages';

export interface Battle {
  minutes: BattleMinutes;
  startedAt: number;
  endsAt: number;
}
export interface Reward {
  kind: 'battle';
  minutes: BattleMinutes;
  reward: number;
  marshalId: string | null;
}
export interface Toast {
  id: number;
  text: string;
  bad?: boolean;
}
export interface Floater {
  id: number;
  text: string;
  good: boolean;
}
export type Realm = 'earth' | 'stars';

interface Store {
  ready: boolean;
  fastTimer: boolean;
  version: string;
  state: GameState;
  status: DaemonStatus | null;
  services: Services;
  view: View;
  onboarded: boolean;
  battle: Battle | null;
  reward: Reward | null;
  conquest: string | null;
  /** territorio hacia el que Napoleón está marchando (animación previa a conquistar) */
  marching: string | null;
  floaters: Floater[];
  realm: Realm;
  toasts: Toast[];
  init(): Promise<void>;
  setView(v: View): void;
  finishOnboarding(): void;
  startBattle(minutes: BattleMinutes): void;
  finishBattle(): Promise<void>;
  abandonBattle(): Promise<void>;
  dismissReward(): void;
  conquer(id: string): Promise<void>;
  dismissConquest(): void;
  setRealm(r: Realm): void;
  floater(text: string, good: boolean): void;
  toast(text: string, bad?: boolean): void;
  refresh(): Promise<void>;
}

let toastId = 0;

const BATTLE_KEY = 'gloire.battle';
function loadBattle(): Battle | null {
  try {
    const raw = localStorage.getItem(BATTLE_KEY);
    if (!raw) return null;
    const b = JSON.parse(raw) as Battle;
    if (typeof b.endsAt !== 'number' || typeof b.startedAt !== 'number') return null;
    return b;
  } catch {
    return null;
  }
}

export const useStore = create<Store>((set, get) => ({
  ready: false,
  fastTimer: false,
  version: '',
  state: initialState(),
  status: null,
  services: { installed: false, daemonAlive: false, watcherAlive: false },
  view: 'campagne',
  onboarded: localStorage.getItem('gloire.onboarded') === '1',
  battle: null,
  reward: null,
  conquest: null,
  marching: null,
  floaters: [],
  realm: 'earth',
  toasts: [],

  async init() {
    const [info, snap] = await Promise.all([api.info(), api.snapshot()]);
    set({ ready: true, fastTimer: info.fastTimer, version: info.version, ...snap });
    // A battle survives an app restart: restore it, or pay it out if it ended while the app was closed.
    const saved = loadBattle();
    if (saved) {
      if (Date.now() >= saved.endsAt) {
        localStorage.removeItem(BATTLE_KEY);
        const r = await api.completeBattle(saved.minutes);
        set({ reward: { kind: 'battle', minutes: saved.minutes, reward: r.reward, marshalId: r.marshalId } });
      } else {
        set({ battle: saved, view: 'bataille' });
      }
    }
    api.onUpdate((s) => {
      const prev = get().state.log;
      set(s);
      // toasts por eventos externos nuevos
      const seen = new Set(prev.map((e) => e.id));
      for (const ev of s.state.log) {
        if (seen.has(ev.id)) continue;
        if (ev.type === 'attempt') get().floater('-25', false);
        if (ev.type === 'clean_hour') get().floater(`+${10 + s.state.territories.length}`, true);
        if (ev.type === 'bypass_attempt' || ev.type === 'tamper_restored') get().floater('-50', false);
        if (ev.type === 'attempt') get().toast(`DESERTER! ${new URL(ev.url.includes('://') ? ev.url : 'https://' + ev.url).hostname} · -25`, true);
        if (ev.type === 'clean_hour') get().toast('CLEAN HOUR · +10 gloire');
        if (ev.type === 'bypass_attempt') get().toast(`${ev.app} closed by the Guard · -50`, true);
        if (ev.type === 'tamper_restored') get().toast(`Tampering reverted (${ev.what}) · -50`, true);
        if (ev.type === 'ordre_complete') get().toast(`DAILY ORDERS COMPLETE · +${ev.bonus}`);
        if (ev.type === 'armistice_earned') get().toast('ARMISTICE EARNED: your streak has a shield.');
        if (ev.type === 'streak_lost') get().toast(`RETREAT FROM RUSSIA: ${ev.previous}-day streak lost.`, true);
      }
    });
  },
  setView: (view) => set({ view }),
  finishOnboarding() {
    localStorage.setItem('gloire.onboarded', '1');
    set({ onboarded: true });
  },
  startBattle(minutes) {
    const ms = get().fastTimer ? minutes * 1000 : minutes * 60_000;
    const now = Date.now();
    const battle: Battle = { minutes, startedAt: now, endsAt: now + ms };
    localStorage.setItem(BATTLE_KEY, JSON.stringify(battle));
    set({ battle, view: 'bataille' });
  },
  async finishBattle() {
    const b = get().battle;
    if (!b) return;
    localStorage.removeItem(BATTLE_KEY);
    set({ battle: null });
    const r = await api.completeBattle(b.minutes);
    set({ reward: { kind: 'battle', minutes: b.minutes, reward: r.reward, marshalId: r.marshalId } });
  },
  async abandonBattle() {
    const b = get().battle;
    if (!b) return;
    localStorage.removeItem(BATTLE_KEY);
    set({ battle: null, view: 'campagne' });
    await api.abandonBattle(b.minutes, Math.round((Date.now() - b.startedAt) / 1000));
    get().toast('Retreat. No gloire this time.', true);
  },
  dismissReward: () => set({ reward: null, view: 'campagne' }),
  async conquer(id) {
    if (get().marching) return;
    // Napoleón marcha primero (CampaignMap anima ~1.5 s), luego se consuma la conquista.
    set({ marching: id });
    await new Promise((r) => setTimeout(r, 1500));
    const r = await api.conquer(id);
    if (!r.ok) {
      set({ marching: null });
      get().toast(r.message ?? 'Could not conquer', true);
      return;
    }
    set({ conquest: id });
    setTimeout(() => set({ marching: null }), 400);
  },
  setRealm: (realm) => set({ realm }),
  floater(text, good) {
    const id = ++toastId;
    set((s) => ({ floaters: [...s.floaters.slice(-6), { id, text, good }] }));
    setTimeout(() => set((s) => ({ floaters: s.floaters.filter((f) => f.id !== id) })), 2200);
  },
  dismissConquest: () => set({ conquest: null }),
  toast(text, bad) {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, text, bad }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 5000);
  },
  async refresh() {
    const snap = await api.snapshot();
    set(snap);
  },
}));

declare global {
  interface Window {
    __gloire: typeof useStore;
  }
}
window.__gloire = useStore;
