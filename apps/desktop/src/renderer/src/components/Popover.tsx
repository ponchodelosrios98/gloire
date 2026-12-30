import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Paper popover anchored to a DOMRect. Closes on outside pointerdown or Escape. */
export function Popover({ anchor, onClose, children, className = '', width = 260 }: { anchor: DOMRect; onClose: () => void; children: ReactNode; className?: string; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: anchor.left, top: anchor.bottom + 8 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const h = el.offsetHeight;
    const w = el.offsetWidth;
    let left = anchor.left;
    let top = anchor.bottom + 8;
    if (left + w > window.innerWidth - 12) left = window.innerWidth - 12 - w;
    if (left < 12) left = 12;
    if (top + h > window.innerHeight - 12) top = Math.max(12, anchor.top - h - 8);
    setPos({ left, top });
  }, [anchor]);

  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    // defer so the opening click does not close it
    const id = setTimeout(() => {
      window.addEventListener('pointerdown', down, true);
      window.addEventListener('keydown', key, true);
    }, 0);
    return () => {
      clearTimeout(id);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [onClose]);

  return createPortal(
    <div ref={ref} className={`popover ${className}`} style={{ left: pos.left, top: pos.top, width }} data-nodrag onPointerDown={(e) => e.stopPropagation()}>
      {children}
    </div>,
    document.body,
  );
}
