import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore, type View } from './lib/store';
import { Stars } from './components/Stars';
import { Hud } from './components/Hud';
import { Overlays } from './components/Overlays';
import { Log } from './screens/Log';
import { Settings } from './screens/Settings';
import { Title } from './screens/Title';
import { YearCalendar } from './screens/YearCalendar';
import { WarRoom } from './screens/WarRoom';
import { Drills } from './screens/Drills';
import { Week } from './screens/Week';
import { sfx } from './lib/sfx';

const NAV: Array<{ v: View; l: string }> = [
  { v: 'year', l: 'THE YEAR' },
  { v: 'week', l: 'THE WEEK' },
  { v: 'warroom', l: 'WAR ROOM' },
  { v: 'drills', l: 'DRILLS' },
  { v: 'journal', l: 'LOG' },
  { v: 'reglages', l: 'SETTINGS' },
];

const WALL_VIEWS: View[] = ['year', 'week', 'warroom', 'drills'];

export function App() {
  const { ready, init, view, setView, onboarded } = useStore();
  useEffect(() => {
    void init();
  }, [init]);

  if (!ready) return <div className="empty">LOADING…</div>;
  const wall = WALL_VIEWS.includes(view);
  return (
    <>
      <div className="drag" />
      {!onboarded ? (
        <Title />
      ) : (
        <>
          {!wall && <Stars />}
          <div className={`app ${wall ? 'wall' : 'arcade'}`}>
            <Hud />
            <nav className="tabs">
              {NAV.map((n) => (
                <button
                  key={n.v}
                  className={`tab ${view === n.v ? 'active' : ''}`}
                  onClick={() => {
                    sfx.click();
                    setView(n.v);
                  }}
                >
                  {n.l}
                </button>
              ))}
            </nav>
            <AnimatePresence mode="wait">
              <motion.div key={view} className={`screen ${view}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                {view === 'year' && <YearCalendar />}
                {view === 'week' && <Week />}
                {view === 'warroom' && <WarRoom />}
                {view === 'drills' && <Drills />}
                {view === 'journal' && <Log />}
                {view === 'reglages' && <Settings />}
              </motion.div>
            </AnimatePresence>
          </div>
        </>
      )}
      <Overlays />
      <div id="drag-layer" />
      {!wall && <div className="crt" />}
    </>
  );
}
