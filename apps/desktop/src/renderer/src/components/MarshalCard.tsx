import { px } from '../lib/text';
import type { Marshal } from '@gloire/core';
import { motion } from 'framer-motion';

const PORTRAIT = [
  '..KKKKKKKK..',
  '.KKKKKKKKKK.',
  'KKKKKKKKKKKK',
  '...SSSSSS...',
  '...SKSSKS...',
  '...SSSSSS...',
  '....SSSS....',
  '..XXWWWWXX..',
  '.GXXWWWWXXG.',
  '.XXXWXXWXXX.',
  '.XXXXXXXXXX.',
  '.XXXXXXXXXX.',
];

export function MarshalPortrait({ hue, locked, size = 6 }: { hue: number; locked?: boolean; size?: number }) {
  const map: Record<string, string> = {
    K: locked ? '#2a2540' : '#16121f',
    S: locked ? '#55506a' : '#f4cba4',
    W: locked ? '#6a6580' : '#fdfbf4',
    G: locked ? '#6a6580' : '#ffd23f',
    X: locked ? '#3e3858' : `hsl(${hue} 60% 42%)`,
  };
  const w = PORTRAIT[0]!.length * size;
  const h = PORTRAIT.length * size;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {PORTRAIT.map((row, y) =>
        [...row].map((c, x) => (c === '.' ? null : <rect key={`${x}-${y}`} x={x * size} y={y * size} width={size} height={size} fill={map[c]} />)),
      )}
    </svg>
  );
}

export function MarshalCard({ m, owned, index }: { m: Marshal; owned: boolean; index: number }) {
  return (
    <motion.article className={`mcard ${owned ? 'owned' : 'locked'}`} style={{ ['--h' as string]: m.hue }} whileHover={owned ? { y: -4 } : undefined} layout>
      <div className="num">No.{String(index + 1).padStart(2, '0')}</div>
      <div className="kanji">{m.year}</div>
      <div className="portrait">
        <MarshalPortrait hue={m.hue} locked={!owned} />
      </div>
      <div className="nm">{owned ? px(m.name) : '???'}</div>
      <div className="ep">{owned ? m.epithet : 'Win battles to recruit'}</div>
      {owned && <div className="q">"{m.quote}"</div>}
    </motion.article>
  );
}
