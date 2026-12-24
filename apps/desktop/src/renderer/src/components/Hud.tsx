import { px } from '../lib/text';
import { rankFor, nextRank } from '@gloire/core';
import { useStore } from '../lib/store';
import { AnimatedNumber } from './AnimatedNumber';
import { Flame, Coin } from './Sprite';

const pad = (n: number, w = 6) => String(Math.max(0, n)).padStart(w, '0');

export function Hud() {
  const { state, status, services } = useStore();
  const rank = rankFor(state.totalEarned);
  const next = nextRank(state.totalEarned);
  const segs = 10;
  const filled = next ? Math.round(((state.totalEarned - rank.threshold) / (next.threshold - rank.threshold)) * segs) : segs;
  const blocked = status?.blocked ?? false;
  const onBreak = status?.onBreak ?? false;
  const mins = status?.minutesUntilChange ?? 0;
  const until = Number.isFinite(mins) ? `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}` : '--';
  const alive = services.daemonAlive;

  return (
    <header className="hud">
      <div className="logo">
        GLOIRE
        <small>ARCADE EMPIRE</small>
      </div>
      <div className="score">
        <div>
          <div className="k">1UP · GLOIRE</div>
          <div className="v gold" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Coin size={2} />
            <AnimatedNumber value={state.gloire} format={(n) => pad(n)} />
          </div>
        </div>
        <div>
          <div className="k">HI-SCORE</div>
          <div className="v">{pad(state.totalEarned)}</div>
        </div>
        <div className="rank">
          <div>
            <div className="k">RANK</div>
            <div className="v" style={{ fontSize: 12 }}>
              {px(rank.name)}
            </div>
            <div className="bar">
              {Array.from({ length: segs }, (_, i) => (
                <i key={i} className={i < filled ? 'on' : ''} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="flame">
        <Flame on={state.streak > 0} size={4} />
        <div>
          <div className="k">STREAK</div>
          <div className="v">
            {String(state.streak).padStart(2, '0')} <span style={{ fontSize: 9, color: 'var(--muted)' }}>DAYS</span>
          </div>
          {state.armistices > 0 && <div style={{ fontSize: 8, color: 'var(--cyan)', marginTop: 4 }}>SHIELD x{state.armistices}</div>}
        </div>
      </div>
      <div />
      <div className={`badge ${!alive ? 'none' : blocked ? '' : onBreak ? 'furlough' : 'off'}`} title={status ? `Updated ${new Date(status.updatedAt).toLocaleTimeString()}` : 'Guard not installed'}>
        {!alive ? 'NO GUARD' : blocked ? <span className="blink">● BLOCK ON</span> : onBreak ? <span className="blink">✎ FURLOUGH</span> : 'REST'}
        <small>{!alive ? 'install in settings' : blocked ? `${until} left` : onBreak ? `post now · ${until} left` : `resumes in ${until}`}</small>
      </div>
    </header>
  );
}
