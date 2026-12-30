import { useEffect, useRef, useState } from 'react';

/** Click-to-edit single-line text (category names). Enter/blur commit, Escape cancels. */
export function EditableLabel({ value, onCommit, className = '', placeholder = 'Name', autoEdit = false }: { value: string; onCommit: (v: string) => void; className?: string; placeholder?: string; autoEdit?: boolean }) {
  const [editing, setEditing] = useState(autoEdit);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) {
      setDraft(value);
      setTimeout(() => ref.current?.select(), 0);
    }
  }, [editing, value]);
  if (!editing)
    return (
      <span className={`elabel ${className}`} onClick={() => setEditing(true)} title="Click to rename">
        {value || <i style={{ opacity: 0.5 }}>{placeholder}</i>}
      </span>
    );
  const commit = () => {
    setEditing(false);
    if (draft.trim() && draft.trim() !== value) onCommit(draft.trim());
  };
  return (
    <input
      ref={ref}
      className={`elabel-input ${className}`}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') {
          setDraft(value);
          setEditing(false);
        }
      }}
      data-nodrag
    />
  );
}
