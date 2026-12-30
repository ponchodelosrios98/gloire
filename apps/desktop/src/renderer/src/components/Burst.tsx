import { useMemo } from 'react';
import { motion } from 'framer-motion';

const COLORS = ['#ffd23f', '#fdfbf4', '#e84a3a', '#4ff2e0', '#8fd14f'];

/** DOM version of the map's pixel burst. Mount with a fresh key inside a position:relative parent. */
export function Burst({ n = 12, radius = 54 }: { n?: number; radius?: number }) {
  const bits = useMemo(() => Array.from({ length: n }, (_, i) => ({ id: i, a: (i / n) * Math.PI * 2, c: COLORS[i % COLORS.length]! })), [n]);
  return (
    <div className="burst" aria-hidden>
      {bits.map((b) => (
        <motion.i key={b.id} style={{ background: b.c }} initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(b.a) * radius, y: Math.sin(b.a) * radius - 14, opacity: 0 }} transition={{ duration: 0.65, ease: 'easeOut' }} />
      ))}
    </div>
  );
}
