import { px } from '../lib/text';
import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../lib/store';
import { sfx } from '../lib/sfx';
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
  const { reward, dismissReward, toasts, plan } = useStore();
  const done = plan.goals.filter((g) => g.done).length;

  useEffect(() => {
    if (reward) sfx.conquest();
  }, [reward]);

  return (
    <>
      <AnimatePresence>
        {reward && (
          <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={dismissReward}>
            <Confetti />
            <motion.div className="px blue card" initial={{ scale: 0.6, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
              <div className="eyebrow">GOAL ACHIEVED · {done} OF {plan.goals.length}</div>
              <h1 className="blue">{px(reward.title)}</h1>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 20, marginTop: 20 }}>
                <Napoleon mode="cheer" size={6} />
                <motion.div initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 300, damping: 14 }}>
                  <Flag size={7} />
                </motion.div>
              </div>
              <p>A goal struck off the wall. You wrote it in January and you kept your word. On to the next one.</p>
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
