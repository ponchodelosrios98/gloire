import { create } from 'zustand';
import type { DropTarget } from './dnd';

/** Ephemeral UI state for the planning wall (never persisted). */
interface UiStore {
  /** post-it currently in text-edit mode */
  editingId: string | null;
  setEditing(id: string | null): void;
  /** goal to flash when jumping into the War Room from the calendar */
  highlightGoalId: string | null;
  setHighlight(id: string | null): void;
  /** drop target under the pointer during a drag (for insertion indicators) */
  dndOver: DropTarget | null;
  dragKind: string | null;
  setDnd(kind: string | null, over: DropTarget | null): void;
  /** months drawn tall on THE YEAR; null = just the current month (click a month name to toggle) */
  bigMonths: number[] | null;
  toggleMonth(month: number, current: number): void;
  /** any dayKey inside the week THE WEEK shows; null = the current week */
  weekAnchor: string | null;
  setWeekAnchor(key: string | null): void;
}

export const useUi = create<UiStore>((set) => ({
  editingId: null,
  setEditing: (editingId) => set({ editingId }),
  highlightGoalId: null,
  setHighlight: (highlightGoalId) => set({ highlightGoalId }),
  dndOver: null,
  dragKind: null,
  setDnd: (dragKind, dndOver) => set({ dragKind, dndOver }),
  weekAnchor: null,
  setWeekAnchor: (weekAnchor) => set({ weekAnchor }),
  bigMonths: null,
  toggleMonth: (month, current) =>
    set((s) => {
      const cur = s.bigMonths ?? [current];
      return { bigMonths: cur.includes(month) ? cur.filter((m) => m !== month) : [...cur, month] };
    }),
}));
