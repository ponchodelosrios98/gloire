import { px } from '../lib/text';
import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { TERRITORIES, territoryCost, worldOf, WORLDS, type Territory } from '@gloire/core';
import { useStore } from '../lib/store';
import { sfx } from '../lib/sfx';
import { PixelRects, NAPOLEON, NAPOLEON_SPACE, FLAG, FLAG_WAVE, SOLDIER, BOAT, SHIP, useFrames, type Frame } from './Sprite';

const FOG_AHEAD = 2;

const SEA_LABELS: Record<'earth' | 'stars', Array<{ t: string; x: number; y: number }>> = {
  earth: [
    { t: 'MEDITERRANEAN', x: 330, y: 625 },
    { t: 'NORTH SEA', x: 360, y: 110 },
    { t: 'BALTIC', x: 760, y: 90 },
    { t: 'ATLANTIC', x: 110, y: 330 },
  ],
  stars: [
    { t: 'MILKY WAY', x: 500, y: 40 },
    { t: 'KUIPER BELT', x: 820, y: 360 },
    { t: 'DEEP SPACE', x: 160, y: 200 },
  ],
};

function Waves() {
  const rows: React.ReactElement[] = [];
  for (let y = 0; y < 700; y += 28) {
    for (let x = (y / 28) % 2 === 0 ? 0 : 20; x < 1000; x += 40) rows.push(<rect key={`${x}-${y}`} x={x} y={y} width="12" height="3" fill="rgba(255,255,255,0.22)" />);
  }
  return <>{rows}</>;
}

function SpaceDust() {
  const dots = useMemo(() => Array.from({ length: 140 }, (_, i) => ({ id: i, x: Math.round(Math.random() * 1000), y: Math.round(Math.random() * 700), s: Math.random() < 0.15 ? 4 : 2, d: Math.random() * 3 })), []);
  return (
    <>
      <polygon points="0,420 180,300 420,340 520,480 380,640 120,660" fill="#ff6fae" opacity="0.08" />
      <polygon points="560,40 820,0 1000,120 980,340 760,300 600,180" fill="#4ff2e0" opacity="0.07" />
      {dots.map((d) => (
        <motion.rect key={d.id} x={d.x} y={d.y} width={d.s} height={d.s} fill="#fdfbf4" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 2 + d.d, delay: d.d }} />
      ))}
    </>
  );
}

/** Nave/barco que recorre un camino en loop. */
function Voyager({ frames, path, duration, size = 3, delay = 0 }: { frames: Frame[]; path: Array<[number, number]>; duration: number; size?: number; delay?: number }) {
  const f = useFrames(frames, 350);
  const xs = path.map((p) => p[0]);
  const ys = path.map((p) => p[1]);
  return (
    <motion.g animate={{ x: xs, y: ys }} transition={{ repeat: Infinity, duration, ease: 'linear', delay, repeatType: 'reverse' }}>
      <PixelRects frame={f} size={size} />
    </motion.g>
  );
}

function Garrison({ x, y }: { x: number; y: number }) {
  const f = useFrames(SOLDIER, 600);
  return (
    <g transform={`translate(${x} ${y})`}>
      <PixelRects frame={f} size={2} />
    </g>
  );
}

function Burst({ x, y }: { x: number; y: number }) {
  const bits = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ id: i, a: (i / 14) * Math.PI * 2, c: ['#ffd23f', '#fdfbf4', '#e84a3a', '#4ff2e0'][i % 4]! })), []);
  return (
    <g>
      {bits.map((b) => (
        <motion.rect key={b.id} x={x - 4} y={y - 4} width={8} height={8} fill={b.c} initial={{ opacity: 1, x: 0, y: 0 }} animate={{ x: Math.cos(b.a) * 70, y: Math.sin(b.a) * 70 - 20, opacity: 0 }} transition={{ duration: 0.8, ease: 'easeOut' }} />
      ))}
    </g>
  );
}

interface Hover {
  t: Territory;
  i: number;
  px: number;
  py: number;
}

export function CampaignMap() {
  const { state, conquer, marching, realm, setRealm, floaters } = useStore();
  const owned = new Set(state.territories);
  const nextIdx = state.territories.length;
  const next = TERRITORIES[nextIdx];
  const cost = territoryCost(nextIdx);
  const canAfford = state.gloire >= cost;
  const [hover, setHover] = useState<Hover | null>(null);
  const [burst, setBurst] = useState<{ x: number; y: number; id: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const shake = useAnimationControls();
  const flag = useFrames([FLAG, FLAG_WAVE], 420);

  const inStars = realm === 'stars';
  const starsUnlocked = nextIdx >= 24 || state.territories.some((id) => TERRITORIES.find((t) => t.id === id)?.realm === 'stars');
  const visible = TERRITORIES.filter((t) => t.realm === realm);

  // Auto-cambia de mapa cuando el objetivo cruza de reino.
  useEffect(() => {
    if (next && next.realm !== realm) setRealm(next.realm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next?.id]);

  // Héroe: parado en la última conquista del reino actual; si no hay, en el objetivo.
  const lastOwned = [...state.territories].reverse().map((id) => TERRITORIES.find((t) => t.id === id)!).find((t) => t.realm === realm);
  const heroHome = lastOwned ?? (next && next.realm === realm ? next : visible[0]!);
  const marchTarget = marching ? TERRITORIES.find((t) => t.id === marching) : null;
  const heroMode = marching ? 'march' : 'idle';
  const heroFrames = (inStars ? NAPOLEON_SPACE : NAPOLEON)[heroMode];
  const heroFrame = useFrames(heroFrames, marching ? 140 : 700);
  const heroPos = (t: Territory): [number, number] => [t.label[0] - 24, t.label[1] - 88];
  const from = heroPos(heroHome);
  const to = marchTarget && marchTarget.realm === realm ? heroPos(marchTarget) : from;

  useEffect(() => {
    if (!marching) return;
    const t = TERRITORIES.find((x) => x.id === marching);
    if (!t) return;
    sfx.start();
    const timer = setTimeout(() => {
      setBurst({ x: t.label[0], y: t.label[1] - 20, id: Date.now() });
      void shake.start({ x: [0, -8, 8, -6, 6, -3, 3, 0], y: [0, 4, -4, 3, -3, 1, -1, 0], transition: { duration: 0.5 } });
    }, 1400);
    return () => clearTimeout(timer);
  }, [marching, shake]);

  const onMove = (e: React.MouseEvent, t: Territory, i: number) => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return;
    setHover({ t, i, px: e.clientX - r.left, py: e.clientY - r.top });
  };

  const fogFrom = nextIdx + FOG_AHEAD + 1;
  const floaterAnchor = lastOwned ?? heroHome;

  return (
    <motion.div className="map-wrap px" style={{ padding: 4, background: inStars ? '#0a0620' : '#3f8fdc' }} ref={wrapRef} animate={shake} onMouseLeave={() => setHover(null)}>
      <div className="realm-tabs">
        <button className={`rtab ${!inStars ? 'on' : ''}`} onClick={() => setRealm('earth')}>
          EUROPE
        </button>
        <button className={`rtab ${inStars ? 'on' : ''}`} disabled={!starsUnlocked} onClick={() => setRealm('stars')} title={starsUnlocked ? '' : 'Take Moscow to unlock the stars'}>
          {starsUnlocked ? 'THE STARS' : '🔒 THE STARS'}
        </button>
      </div>
      <svg viewBox="0 0 1000 700" role="img" aria-label="Campaign map">
        <defs>
          <pattern id="fog" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="12" height="12" fill="#6e7389" />
            <rect width="6" height="12" fill="#585d72" />
          </pattern>
        </defs>
        <rect width="1000" height="700" fill={inStars ? '#0a0620' : '#3f8fdc'} />
        {inStars ? <SpaceDust /> : <Waves />}
        {SEA_LABELS[realm].map((s) => (
          <text key={s.t} x={s.x} y={s.y} fill="rgba(255,255,255,0.5)" fontSize="11" fontFamily="'Press Start 2P', monospace" textAnchor="middle">
            {s.t}
          </text>
        ))}
        {!inStars && (
          <>
            <polygon points="200,60 260,40 300,80 290,150 250,190 210,170 190,120" fill="#8fd14f" stroke="#4e8a2a" strokeWidth="4" />
            <text x="245" y="122" fill="#2d5a1a" fontSize="9" textAnchor="middle" fontFamily="'Press Start 2P', monospace">
              ALBION
            </text>
            <Voyager frames={BOAT} path={[[40, 240], [120, 300], [60, 400], [30, 480]]} duration={26} />
            <Voyager frames={BOAT} path={[[600, 560], [700, 600], [820, 560], [900, 520]]} duration={30} delay={-9} />
            <Voyager frames={BOAT} path={[[330, 110], [420, 90], [500, 40]]} duration={22} delay={-4} />
          </>
        )}
        {inStars && (
          <>
            <Voyager frames={SHIP} path={[[60, 120], [300, 60], [700, 150], [980, 60]]} duration={24} />
            <Voyager frames={SHIP} path={[[980, 460], [600, 660], [200, 640]]} duration={28} delay={-11} />
          </>
        )}

        {visible.map((t) => {
          const i = TERRITORIES.indexOf(t);
          const isOwned = owned.has(t.id);
          const isNext = i === nextIdx;
          const fogged = !isOwned && i >= fogFrom;
          const w = worldOf(i);
          const fill = isOwned ? '#3b63d9' : isNext ? '#ffd23f' : fogged ? 'url(#fog)' : w.land;
          const stroke = isOwned ? '#1d3a9c' : isNext ? '#c7861b' : fogged ? '#3a3d4d' : w.landDark;
          const hovered = hover?.t.id === t.id;
          return (
            <g
              key={t.id}
              style={{ cursor: isNext ? 'pointer' : 'default' }}
              onMouseMove={(e) => onMove(e, t, i)}
              onMouseLeave={() => setHover(null)}
              onClick={() => {
                if (!isNext) return;
                sfx.click();
                void conquer(t.id);
              }}
            >
              <motion.polygon points={t.points} initial={false} animate={{ fill: fogged ? 'url(#fog)' : fill }} transition={{ duration: 0.6 }} stroke={hovered ? '#fdfbf4' : stroke} strokeWidth={hovered ? 6 : 4} strokeLinejoin="miter" />
              {isNext && <motion.polygon points={t.points} fill="none" stroke="#ffffff" strokeWidth={4} animate={{ opacity: [0, 1, 0] }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }} />}
              {inStars && !fogged && <polygon points={t.points} fill="rgba(0,0,0,0.28)" transform={`translate(10 8)`} style={{ mixBlendMode: 'multiply' }} clipPath={undefined} />}
              {isOwned && (
                <g transform={`translate(${t.label[0] - 14} ${t.label[1] - 44})`}>
                  <PixelRects frame={flag} size={3} />
                </g>
              )}
              {isOwned && t.id !== heroHome.id && <Garrison x={t.label[0] + 26} y={t.label[1] - 40} />}
              <text x={t.label[0]} y={t.label[1] + 6} textAnchor="middle" fontSize="9" fontFamily="'Press Start 2P', monospace" fill={isOwned ? '#ffffff' : fogged ? '#c9cbd6' : '#1b1240'} style={{ paintOrder: 'stroke' }} stroke={isOwned ? '#1d3a9c' : fogged ? '#2a2d3a' : 'rgba(255,255,255,0.6)'} strokeWidth="3">
                {fogged ? '? ? ?' : px(t.name)}
              </text>
            </g>
          );
        })}

        {/* Napoleón: parado o marchando */}
        <motion.g initial={false} animate={{ x: to[0], y: to[1] }} transition={{ duration: marching ? 1.4 : 0, ease: 'linear' }}>
          <motion.g animate={marching ? { y: [0, -6, 0] } : { y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: marching ? 0.3 : 1.1, ease: 'linear' }}>
            <PixelRects frame={heroFrame} size={3} />
          </motion.g>
        </motion.g>
        {burst && <Burst key={burst.id} x={burst.x} y={burst.y} />}
        {next && canAfford && !marching && next.realm === realm && (
          <motion.text x={next.label[0]} y={next.label[1] - 98} textAnchor="middle" fontSize="10" fill="#fff" fontFamily="'Press Start 2P', monospace" stroke="#1b1240" strokeWidth="3" style={{ paintOrder: 'stroke' }} animate={{ opacity: [1, 0, 1] }} transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }}>
            CONQUER!
          </motion.text>
        )}
        <AnimatePresence>
          {floaters.map((f, k) => (
            <motion.text key={f.id} x={floaterAnchor.label[0] + (k % 3) * 22 - 22} y={floaterAnchor.label[1] - 60} textAnchor="middle" fontSize="14" fontFamily="'Press Start 2P', monospace" fill={f.good ? '#8fd14f' : '#e84a3a'} stroke="#1b1240" strokeWidth="4" style={{ paintOrder: 'stroke' }} initial={{ opacity: 0, y: 0 }} animate={{ opacity: [0, 1, 1, 0], y: -70 }} exit={{ opacity: 0 }} transition={{ duration: 2 }}>
              {f.text}
            </motion.text>
          ))}
        </AnimatePresence>
        {/* nubes por encima del mapa */}
        {!inStars &&
          [0, 1].map((i) => (
            <motion.g key={i} initial={{ x: -200 - i * 500 }} animate={{ x: 1200 }} transition={{ repeat: Infinity, duration: 60 + i * 25, ease: 'linear', delay: -i * 20 }} opacity={0.5}>
              <rect x="0" y={140 + i * 260} width="90" height="22" fill="#fdfbf4" />
              <rect x="20" y={126 + i * 260} width="50" height="14" fill="#fdfbf4" />
              <rect x="60" y={132 + i * 260} width="50" height="12" fill="#fdfbf4" />
            </motion.g>
          ))}
      </svg>

      <div className="legend">
        <span>
          <i style={{ background: '#3b63d9' }} />
          EMPIRE
        </span>
        <span>
          <i style={{ background: '#ffd23f' }} />
          NEXT
        </span>
        {WORLDS.filter((w) => w.realm === realm).map((w) => (
          <span key={w.id}>
            <i style={{ background: w.land }} />
            {px(w.name)}
          </span>
        ))}
        <span>
          <i style={{ background: '#6e7389' }} />
          FOG
        </span>
      </div>

      <AnimatePresence>
        {hover && (
          <motion.div className="tip" style={{ left: Math.min(hover.px + 16, (wrapRef.current?.clientWidth ?? 800) - 280), top: hover.py + 16 }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.1 }}>
            {(() => {
              const i = hover.i;
              const isOwned = owned.has(hover.t.id);
              const fogged = !isOwned && i >= fogFrom;
              const w = worldOf(i);
              return (
                <>
                  <div className="tip-w">
                    WORLD {WORLDS.indexOf(w) + 1} · {px(w.name)}
                  </div>
                  <div className="tip-n">{fogged ? '? ? ?' : px(hover.t.name)}</div>
                  <div className="tip-b">{fogged ? 'Shrouded in fog. Advance to reveal.' : `${hover.t.battle} · ${hover.t.year}`}</div>
                  <div className={`tip-s ${isOwned ? 'own' : i === nextIdx ? 'next' : ''}`}>{isOwned ? `★ PART OF THE EMPIRE · +1 tribute/hr` : i === nextIdx ? `TARGET · COST ${cost}` : `LOCKED · take ${TERRITORIES[i - 1]?.name ?? '?'} first · ${territoryCost(i)}`}</div>
                </>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
