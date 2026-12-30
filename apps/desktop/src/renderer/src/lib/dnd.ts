/**
 * Pointer-event drag and drop with elementFromPoint hit-testing.
 * Drop targets are any element with `data-drop` (+ data-* payload); dragged items carry `data-item`.
 * No pointer capture, so synthetic PointerEvents from the dev harness work too.
 */
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { Quarter, Month, AdventureSlot } from '@gloire/core';
import { useUi } from './uiStore';

export type DropTarget =
  | { kind: 'day'; day: string }
  | { kind: 'goalcell'; categoryId: string; quarter: Quarter; index: number }
  | { kind: 'milestonecell'; goalId: string; month: Month; index: number }
  | { kind: 'slot'; slot: AdventureSlot; index: number }
  | { kind: 'habitcell'; quarter: Quarter; index: number };

const DRAG_THRESHOLD = 5;

/** Index = number of non-dragging items in the cell whose vertical midpoint is above the pointer. */
function insertIndex(cell: HTMLElement, y: number): number {
  const kids = Array.from(cell.querySelectorAll<HTMLElement>('[data-item]:not(.dragging)'));
  return kids.filter((k) => {
    const r = k.getBoundingClientRect();
    return y > r.top + r.height / 2;
  }).length;
}

export function dropElementAt(x: number, y: number): HTMLElement | null {
  return document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]') ?? null;
}

export function parseDrop(el: HTMLElement, y: number): DropTarget | null {
  const d = el.dataset;
  switch (d.drop) {
    case 'day':
      return d.day ? { kind: 'day', day: d.day } : null;
    case 'goalcell':
      return { kind: 'goalcell', categoryId: d.cat ?? '', quarter: Number(d.q) as Quarter, index: insertIndex(el, y) };
    case 'milestonecell':
      return { kind: 'milestonecell', goalId: d.goal ?? '', month: Number(d.month) as Month, index: insertIndex(el, y) };
    case 'slot':
      return { kind: 'slot', slot: Number(d.slot) as AdventureSlot, index: insertIndex(el, y) };
    case 'habitcell':
      return { kind: 'habitcell', quarter: Number(d.q) as Quarter, index: insertIndex(el, y) };
  }
  return null;
}

export function targetAt(x: number, y: number): DropTarget | null {
  const el = dropElementAt(x, y);
  return el ? parseDrop(el, y) : null;
}

const sameTarget = (a: DropTarget | null, b: DropTarget | null) => JSON.stringify(a) === JSON.stringify(b);

export interface DragSpec<T> {
  data: T;
  /** e.g. 'goal' | 'milestone' | 'sticky' | 'resize' — lets cells light up only for compatible kinds */
  kind: string;
  /** which drop kinds accept this drag */
  accepts: DropTarget['kind'][];
  disabled?: boolean;
  /** render a ghost (default: a clone of the element). Return false to drag without a ghost (resize handles). */
  ghost?: boolean;
  onStart?(): void;
  onOver?(t: DropTarget | null, grab: DropTarget | null): void;
  onDrop(t: DropTarget | null, data: T, grab: DropTarget | null): void;
  onCancel?(): void;
}

export function useDrag<T>(spec: DragSpec<T>) {
  const specRef = useRef(spec);
  specRef.current = spec;
  const dragged = useRef(false);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const s = specRef.current;
    if (e.button !== 0 || s.disabled) return;
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, button, select, [data-nodrag]')) return;
    const el = e.currentTarget;
    const sx = e.clientX;
    const sy = e.clientY;
    // the cell under the pointer at grab time, looking through the dragged element itself
    const prevPE = el.style.pointerEvents;
    el.style.pointerEvents = 'none';
    const grab = targetAt(sx, sy);
    el.style.pointerEvents = prevPE;
    let active = false;
    let cancelled = false;
    let ghost: HTMLElement | null = null;
    let over: HTMLElement | null = null;
    let overTarget: DropTarget | null = null;
    let dx = 0;
    let dy = 0;
    const layer = document.getElementById('drag-layer');

    const accepts = (t: DropTarget | null) => !!t && s.accepts.includes(t.kind);

    const move = (ev: PointerEvent) => {
      if (!active) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < DRAG_THRESHOLD) return;
        active = true;
        dragged.current = true;
        const r = el.getBoundingClientRect();
        dx = sx - r.left;
        dy = sy - r.top;
        if (s.ghost !== false && layer) {
          ghost = el.cloneNode(true) as HTMLElement;
          ghost.classList.add('ghost');
          ghost.classList.remove('dragging');
          ghost.style.width = `${r.width}px`;
          ghost.style.height = `${r.height}px`;
          layer.appendChild(ghost);
        }
        el.classList.add('dragging');
        document.body.classList.add('is-dragging');
        document.body.dataset.dragKind = s.kind;
        useUi.getState().setDnd(s.kind, null);
        s.onStart?.();
      }
      if (ghost) ghost.style.transform = `translate(${ev.clientX - dx}px, ${ev.clientY - dy}px) rotate(2deg) scale(1.04)`;
      const tEl = dropElementAt(ev.clientX, ev.clientY);
      const t = tEl ? parseDrop(tEl, ev.clientY) : null;
      const ok = accepts(t);
      const nextOver = ok ? tEl : null;
      if (nextOver !== over) {
        over?.classList.remove('over');
        nextOver?.classList.add('over');
        over = nextOver;
      }
      const nextTarget = ok ? t : null;
      if (!sameTarget(nextTarget, overTarget)) {
        overTarget = nextTarget;
        useUi.getState().setDnd(s.kind, nextTarget);
        s.onOver?.(nextTarget, grab);
      }
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key);
      ghost?.remove();
      over?.classList.remove('over');
      el.classList.remove('dragging');
      document.body.classList.remove('is-dragging');
      delete document.body.dataset.dragKind;
      if (active) {
        useUi.getState().setDnd(null, null);
        s.onOver?.(null, grab);
      }
    };
    const up = (ev: PointerEvent) => {
      const wasActive = active;
      finish();
      if (wasActive && !cancelled) {
        const t = targetAt(ev.clientX, ev.clientY);
        specRef.current.onDrop(accepts(t) ? t : null, specRef.current.data, grab);
      }
      // let the click that follows pointerup see `dragged`, then reset
      setTimeout(() => (dragged.current = false), 0);
    };
    const cancel = () => {
      cancelled = true;
      finish();
      specRef.current.onCancel?.();
      setTimeout(() => (dragged.current = false), 0);
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') cancel();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key);
  };

  return { dragProps: { onPointerDown }, dragged };
}
