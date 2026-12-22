import type React from 'react';
import { motion } from 'framer-motion';
import { TERRITORIES, territoryCost } from '@gloire/core';
import { useStore } from '../lib/store';
import { sfx } from '../lib/sfx';
import { PixelRects, NAPOLEON, FLAG, FLAG_WAVE, useFrames } from './Sprite';

const SEA_LABELS: Array<{ t: string; x: number; y: number }> = [
  { t: 'MEDITERRANEAN · 地中海', x: 330, y: 610 },
  { t: 'NORTH SEA', x: 360, y: 110 },
  { t: 'BALTIC', x: 760, y: 90 },
  { t: 'ATLANTIC', x: 110, y: 330 },
];

function Waves() {
  const rows: React.ReactElement[] = [];
  for (let y = 0; y < 700; y += 28) {
    for (let x = (y / 28) % 2 === 0 ? 0 : 20; x < 1000; x += 40) {
      rows.push(<rect key={`${x}-${y}`} x={x} y={y} width="12" height="3" fill="rgba(255,255,255,0.22)" />);
    }
  }
  return <>{rows}</>;
}

export function EuropeMap() {
  const { state, conquer } = useStore();
  const owned = new Set(state.territories);
  const nextIdx = state.territories.length;
  const next = TERRITORIES[nextIdx];
  const cost = territoryCost(nextIdx);
  const canAfford = state.gloire >= cost;
  const nap = useFrames(NAPOLEON.idle, 700);
  const flag = useFrames([FLAG, FLAG_WAVE], 420);
  const hero = next ?? TERRITORIES[TERRITORIES.length - 1]!;

  return (
    <div className="map-wrap px" style={{ padding: 4 }}>
      <svg viewBox="0 0 1000 700" role="img" aria-label="Campaign map">
        <rect width="1000" height="700" fill="#3f8fdc" />
        <Waves />
        {SEA_LABELS.map((s) => (
          <text key={s.t} x={s.x} y={s.y} fill="rgba(255,255,255,0.55)" fontSize="11" fontFamily="'Press Start 2P', monospace" textAnchor="middle">
            {s.t}
          </text>
        ))}
        <polygon points="200,60 260,40 300,80 290,150 250,190 210,170 190,120" fill="#8fd14f" stroke="#4e8a2a" strokeWidth="4" />
        <text x="245" y="122" fill="#2d5a1a" fontSize="9" textAnchor="middle" fontFamily="'Press Start 2P', monospace">
          ALBION
        </text>

        {TERRITORIES.map((t, i) => {
          const isOwned = owned.has(t.id);
          const isNext = i === nextIdx;
          const fill = isOwned ? '#3b63d9' : isNext ? '#ffd23f' : '#8fd14f';
          const stroke = isOwned ? '#1d3a9c' : isNext ? '#c7861b' : '#4e8a2a';
          return (
            <g
              key={t.id}
              style={{ cursor: isNext ? 'pointer' : 'default' }}
              onClick={() => {
                if (!isNext) return;
                sfx.click();
                void conquer(t.id);
              }}
            >
              <motion.polygon points={t.points} initial={false} animate={{ fill }} transition={{ duration: 0.5 }} stroke={stroke} strokeWidth={4} strokeLinejoin="miter" />
              {isNext && <motion.polygon points={t.points} fill="none" stroke="#ffffff" strokeWidth={4} animate={{ opacity: [0, 1, 0] }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }} />}
              {isOwned && (
                <g transform={`translate(${t.label[0] - 14} ${t.label[1] - 44})`}>
                  <PixelRects frame={flag} size={3} />
                </g>
              )}
              <text x={t.label[0]} y={t.label[1] + 6} textAnchor="middle" fontSize="9" fontFamily="'Press Start 2P', monospace" fill={isOwned ? '#ffffff' : '#1b1240'} style={{ paintOrder: 'stroke' }} stroke={isOwned ? '#1d3a9c' : 'rgba(255,255,255,0.6)'} strokeWidth="3">
                {t.name.toUpperCase()}
              </text>
            </g>
          );
        })}
        {/* Napoleón parado en el objetivo */}
        <motion.g animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 1.1, ease: 'linear', times: [0, 0.5, 1] }}>
          <g transform={`translate(${hero.label[0] - 24} ${hero.label[1] - 88})`}>
            <PixelRects frame={nap} size={3} />
          </g>
        </motion.g>
        {next && canAfford && (
          <motion.text x={hero.label[0]} y={hero.label[1] - 98} textAnchor="middle" fontSize="10" fill="#fff" fontFamily="'Press Start 2P', monospace" stroke="#1b1240" strokeWidth="3" style={{ paintOrder: 'stroke' }} animate={{ opacity: [1, 0, 1] }} transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }}>
            CONQUER!
          </motion.text>
        )}
      </svg>
      <div className="legend">
        <span>
          <i style={{ background: '#3b63d9' }} />
          EMPIRE
        </span>
        <span>
          <i style={{ background: '#ffd23f' }} />
          NEXT TARGET
        </span>
        <span>
          <i style={{ background: '#8fd14f' }} />
          FREE
        </span>
      </div>
    </div>
  );
}
