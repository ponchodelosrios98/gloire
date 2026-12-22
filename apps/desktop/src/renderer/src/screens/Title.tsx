import { useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import { Stars } from '../components/Stars';
import { Napoleon, Flag } from '../components/Sprite';
import { sfx } from '../lib/sfx';

export function Title() {
  const { services, finishOnboarding, toast, refresh } = useStore();
  const [installing, setInstalling] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const installed = services.installed;

  async function install() {
    sfx.click();
    setInstalling(true);
    const r = await api.installServices();
    setInstalling(false);
    setMsg(r.message);
    toast(r.message, !r.ok);
    setTimeout(() => void refresh(), 2500);
    setTimeout(() => void refresh(), 7000);
  }

  return (
    <>
      <Stars />
      <div className="title">
        <div className="hero">
          <motion.h1 className="logo" initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 12 }}>
            GLOIRE
            <span className="jp">EST. 1769</span>
            <small>THE ARCADE CAMPAIGN AGAINST DISTRACTION</small>
          </motion.h1>
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.4, type: 'spring' }} style={{ marginTop: 36, display: 'flex', alignItems: 'flex-end', gap: 30 }}>
            <Flag size={6} />
            <Napoleon mode="idle" size={9} />
            <Flag size={6} />
          </motion.div>
          <div className="press blink">PRESS START</div>
          <div className="floor" />
        </div>
        <div className="steps">
          <p style={{ fontSize: 22, color: 'var(--cream)', margin: '0 0 10px 58px', lineHeight: 1.15 }}>
            Social media is blocked during your campaign hours with three layers: a Chrome admin policy, the system hosts file, and a watcher that catches tabs. Only YouTube and Spotify pass. Every clean hour and every focus battle earns gloire. Spend gloire to conquer Europe, from Corsica to Moscow.
          </p>
          <p style={{ fontSize: 22, color: 'var(--gold)', margin: '0 0 14px 58px' }}>There is no off switch. Loosening the schedule waits until midnight. That is how empires are built.</p>
          <div className={`step ${installed ? 'done' : 'active'}`}>
            <div className="n">{installed ? '✓' : '1'}</div>
            <div>
              <h4>INSTALL THE GUARD</h4>
              <p>Asks for your admin password once. Installs a root daemon and a Chrome watcher that restart themselves.</p>
              {!installed && (
                <button className="btn mt" onClick={() => void install()} disabled={installing}>
                  {installing ? 'Installing…' : 'Install protection'}
                </button>
              )}
              {msg && <div className="notice">{msg}</div>}
            </div>
          </div>
          <div className={`step ${installed ? 'active' : ''}`}>
            <div className="n">2</div>
            <div>
              <h4>AUTOMATION PERMISSION</h4>
              <p>
                macOS will ask whether <b>node</b> may control Google Chrome. Say yes so the watcher can catch forbidden tabs. If you declined, enable it in System Settings → Privacy → Automation.
              </p>
            </div>
          </div>
          <div className="step">
            <div className="n">3</div>
            <div>
              <h4>SCHEDULE</h4>
              <p>Default 08:00–20:00 every day. Change it in Settings; tightening applies instantly, loosening waits for midnight.</p>
            </div>
          </div>
          <div className="row mt" style={{ paddingLeft: 58 }}>
            <button
              className="btn lg green"
              onClick={() => {
                sfx.start();
                finishOnboarding();
              }}
              disabled={!installed}
            >
              Start campaign
            </button>
            {!installed && (
              <button className="btn gray" onClick={finishOnboarding} title="You can install later in Settings">
                Enter unprotected
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
