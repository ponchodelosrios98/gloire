import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore, type View } from './lib/store';
import { Stars } from './components/Stars';
import { Hud } from './components/Hud';
import { Overlays } from './components/Overlays';
import { Campaign } from './screens/Campaign';
import { Battle } from './screens/Battle';
import { Marshals } from './screens/Marshals';
import { Log } from './screens/Log';
import { Settings } from './screens/Settings';
import { Title } from './screens/Title';
import { sfx } from './lib/sfx';

const NAV: Array<{ v: View; jp: string; l: string }> = [
  { v: 'campagne', jp: '陣', l: 'CAMPAIGN' },
  { v: 'marechaux', jp: '帥', l: 'MARSHALS' },
  { v: 'journal', jp: '記', l: 'LOG' },
  { v: 'reglages', jp: '設', l: 'SETTINGS' },
];

export function App() {
  const { ready, init, view, setView, onboarded, battle } = useStore();
  useEffect(() => {
    void init();
  }, [init]);

  if (!ready) return <div className="empty">LOADING…</div>;
  return (
    <>
      <div className="drag" />
      {!onboarded ? (
        <Title />
      ) : (
        <>
          <Stars />
          <div className="app">
            <Hud />
            <nav className="tabs">
              {NAV.map((n) => (
                <button
                  key={n.v}
                  className={`tab ${view === n.v || (n.v === 'campagne' && view === 'bataille') ? 'active' : ''}`}
                  disabled={!!battle && n.v !== 'campagne'}
                  onClick={() => {
                    if (battle) return;
                    sfx.click();
                    setView(n.v);
                  }}
                >
                  <span className="jp">{n.jp}</span>
                  {n.l}
                </button>
              ))}
            </nav>
            <AnimatePresence mode="wait">
              <motion.div key={view} className="screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                {view === 'campagne' && <Campaign />}
                {view === 'bataille' && <Battle />}
                {view === 'marechaux' && <Marshals />}
                {view === 'journal' && <Log />}
                {view === 'reglages' && <Settings />}
              </motion.div>
            </AnimatePresence>
          </div>
        </>
      )}
      <Overlays />
      <div className="crt" />
    </>
  );
}
