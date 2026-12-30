import { POSTIT_COLORS, type PostItColor } from '@gloire/core';

export function ColorDots({ value, onChange }: { value: PostItColor; onChange: (c: PostItColor) => void }) {
  return (
    <div className="dots" role="radiogroup" aria-label="Post-it color">
      {POSTIT_COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} className={`dot ${value === c ? 'on' : ''}`} style={{ background: `var(--pi-${c})` }} title={c} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}
