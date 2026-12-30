import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import type { PostItColor } from '@gloire/core';
import { tiltFor } from '../lib/useElementSize';
import { Popover } from './Popover';
import { ColorDots } from './ColorDots';

export type PostItSize = 'xs' | 'sm' | 'md' | 'lg';

export interface PostItProps {
  id: string;
  color: PostItColor;
  size?: PostItSize;
  text: string;
  /** decoration shown before the text (never part of the edited value), e.g. an emoji */
  prefix?: string;
  placeholder?: string;
  /** controlled edit mode (from uiStore.editingId) */
  editing?: boolean;
  onEditStart?(): void;
  onCommit?(text: string): void;
  onCancel?(): void;
  onDelete?(): void;
  onColor?(c: PostItColor): void;
  done?: boolean;
  onToggleDone?(): void;
  /** label on the stamp shown when done */
  stamp?: string;
  tape?: boolean;
  rotate?: boolean;
  dragProps?: { onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void };
  /** extra popover entries, rendered below the color dots */
  menu?: (close: () => void) => ReactNode;
  className?: string;
  style?: CSSProperties;
  title?: string;
  children?: ReactNode;
  onClick?(e: React.MouseEvent): void;
}

/**
 * A paper post-it. Double-click to edit (Enter commits, Shift+Enter newline, Esc cancels, empty text tears it off).
 * Right-click or the ⋯ button opens the paper menu (colors, delete, extras).
 */
export function PostIt(p: PostItProps) {
  const size = p.size ?? 'md';
  const rotate = p.rotate ?? (size === 'md' || size === 'lg');
  const [draft, setDraft] = useState(p.text);
  const [menu, setMenu] = useState<DOMRect | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const committed = useRef(false);

  useEffect(() => {
    if (p.editing) {
      setDraft(p.text);
      committed.current = false;
      setTimeout(() => {
        ta.current?.focus();
        ta.current?.select();
      }, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.editing]);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    const t = draft.replace(/\s+/g, ' ').trim();
    if (!t) p.onDelete?.();
    else if (t !== p.text) p.onCommit?.(t);
    else p.onCancel?.();
  };
  const cancel = () => {
    if (committed.current) return;
    committed.current = true;
    if (!p.text.trim()) p.onDelete?.();
    else p.onCancel?.();
  };

  const style = {
    ...p.style,
    '--rot': rotate ? `${tiltFor(p.id)}deg` : '0deg',
    '--pi': `var(--pi-${p.color})`,
    '--pi-ink': `var(--pi-${p.color}-ink)`,
  } as CSSProperties;

  const hasMenu = !!(p.onColor || p.onDelete || p.menu);

  return (
    <div
      ref={rootRef}
      className={`postit ${size} ${p.tape ? 'tape' : ''} ${p.done ? 'done' : ''} ${p.editing ? 'editing' : ''} ${p.className ?? ''}`}
      style={style}
      title={p.title}
      data-item
      data-id={p.id}
      tabIndex={0}
      onPointerDown={p.dragProps?.onPointerDown}
      onClick={p.onClick}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('[data-nodrag], button, textarea')) return;
        e.stopPropagation();
        p.onEditStart?.();
      }}
      onContextMenu={(e) => {
        if (!hasMenu) return;
        e.preventDefault();
        setMenu(new DOMRect(e.clientX, e.clientY, 0, 0));
      }}
      onKeyDown={(e) => {
        if (p.editing || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
        if (e.key === 'Enter') {
          e.preventDefault();
          p.onEditStart?.();
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && p.onDelete) {
          e.preventDefault();
          p.onDelete();
        }
      }}
    >
      {p.onToggleDone && (
        <button type="button" className={`pbox ${p.done ? 'on' : ''}`} data-nodrag title={p.done ? 'Undo' : 'Mark done'} onClick={(e) => (e.stopPropagation(), p.onToggleDone?.())}>
          {p.done ? '✓' : ''}
        </button>
      )}
      {p.editing ? (
        <textarea
          ref={ta}
          className="postit-ta"
          value={draft}
          placeholder={p.placeholder}
          rows={1}
          data-nodrag
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              commit();
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              cancel();
            }
            e.stopPropagation();
          }}
        />
      ) : (
        <div className="postit-text">
          {p.prefix && p.text && <span className="pre">{p.prefix} </span>}
          {p.text || <span className="ph">{p.placeholder ?? '…'}</span>}
        </div>
      )}
      {p.children}
      {p.done && size !== 'sm' && size !== 'xs' && <span className="stamp">{p.stamp ?? 'DONE'}</span>}
      {hasMenu && !p.editing && (
        <button type="button" className="kebab" data-nodrag title="Options" onClick={(e) => (e.stopPropagation(), setMenu(e.currentTarget.getBoundingClientRect()))}>
          ⋯
        </button>
      )}
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} width={240}>
          {p.onColor && <ColorDots value={p.color} onChange={(c) => p.onColor?.(c)} />}
          {p.menu?.(() => setMenu(null))}
          <div className="pop-row">
            <button type="button" className="wbtn" onClick={() => (setMenu(null), p.onEditStart?.())}>
              Edit text
            </button>
            {p.onDelete && (
              <button type="button" className="wbtn danger" onClick={() => (setMenu(null), p.onDelete?.())}>
                Tear off
              </button>
            )}
          </div>
        </Popover>
      )}
    </div>
  );
}
