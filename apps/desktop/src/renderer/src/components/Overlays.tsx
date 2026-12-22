import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MARSHALS, TERRITORIES } from '@gloire/core';
import { useStore } from '../lib/store';
import { sfx } from '../lib/sfx';
import { MarshalPortrait } from './MarshalCard';
import { Napoleon, Flag } from './Sprite';

const COLORS = ['#ffd23f', '#e84a3a', '#3b63d9', '#8fd14f', '#ff6fae', '#4ff2e0', '#fdfbf4'];

function Confetti({ n = 70 }: { n?: number }) {
  const bits = useMemo(() => Array.from({ length: n }, (_, i) => ({ id: i, x: Math.random() * 100, d: Math.random() * 1.2, c: COLORS[i % COLORS.length]!, r: Math.random() * 360, t: 2 + Math.random() * 2 })), [n]);
  return (
    <div className="confetti">
      {bits.map((b) => (
        <motion.i key={b.id} style={{ left: `${b.x}%`, background: b.c }} initial={{ y: -20, rotate: 0, opacity: 1 }} animate={{ y: '110vh', rotate: b.r + 720, opacity: [1, 1, 0.6] }} transition={{ delay: b.d, duration: b.t, ease: 'linear' }} />
      ))}
    </div>
  );
}

export function Overlays() {
  const { reward, dismissReward, conquest, dismissConquest, toasts } = useStore();
  const marshal = reward?.marshalId ? MARSHALS.find((m) => m.id === reward.marshalId) : null;
  const territory = conquest ? TERRITORIES.find((t) => t.id === conquest) : null;

  useEffect(() => {
    if (reward) {
      sfx.reward();
      if (reward.marshalId) setTimeout(() => sfx.marshal(), 700);
    }
  }, [reward]);
  useEffect(() => {
    if (conquest) sfx.conquest();
  }, [conquest]);

  return (
    <>
      <AnimatePresence>
        {reward && (
          <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={dismissReward}>
            <Confetti />
            <motion.div className="px card" initial={{ scale: 0.6, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
              <div className="eyebrow">STAGE CLEAR · 勝利</div>
              <h1>VICTORY!</h1>
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 18 }}>
                <Napoleon mode="cheer" size={6} />
              </div>
              <motion.div className="gain" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.35, type: 'spring', stiffness: 400 }}>
                +{reward.reward} GLOIRE
              </motion.div>
              <p>{reward.minutes} minutes of pure focus. The Grande Armée marches one league closer to Moscow.</p>
              {marshal && (
                <motion.div className="unlock" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }}>
                  <MarshalPortrait hue={marshal.hue} size={8} />
                  <div>
                    <div className="eyebrow">NEW MARSHAL RECRUITED · 新元帥</div>
                    <div className="nm" style={{ marginTop: 8 }}>
                      {marshal.name.toUpperCase()}
                    </div>
                    <div className="ep">{marshal.epithet}</div>
                    <div className="q">"{marshal.quote}"</div>
                  </div>
                </motion.div>
              )}
              <div className="hint blink">CLICK TO CONTINUE</div>
            </motion.div>
          </motion.div>
        )}
        {territory && (
          <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={dismissConquest}>
            <Confetti n={40} />
            <motion.div className="px blue card" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
              <div className="eyebrow">TERRITORY CAPTURED · 征服 · {territory.year}</div>
              <h1 className="blue">{territory.name.toUpperCase()}</h1>
              <div style={{ fontFamily: 'var(--jp)', color: 'var(--pink)', letterSpacing: '.4em', marginTop: 10, fontWeight: 700 }}>{territory.jp}</div>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 20, marginTop: 20 }}>
                <Napoleon mode="cheer" size={6} />
                <motion.div initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 300, damping: 14 }}>
                  <Flag size={7} />
                </motion.div>
              </div>
              <p>{territory.battle}. The imperial eagle now flies over {territory.name}.</p>
              <div className="hint blink">CLICK TO CONTINUE</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="toasts">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} className={`toast ${t.bad ? 'bad' : ''}`} initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 80, opacity: 0 }}>
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
