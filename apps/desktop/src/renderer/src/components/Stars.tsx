import { useMemo } from 'react';

export function Stars({ count = 70 }: { count?: number }) {
  const stars = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        x: Math.round(Math.random() * 100),
        y: Math.round(Math.random() * 70),
        d: (Math.random() * 3).toFixed(2),
        big: Math.random() < 0.12,
      })),
    [count],
  );
  return (
    <div className="stars" aria-hidden>
      {stars.map((s) => (
        <i key={s.id} className={s.big ? 'big' : ''} style={{ left: `${s.x}%`, top: `${s.y}%`, animationDelay: `${s.d}s` }} />
      ))}
    </div>
  );
}
