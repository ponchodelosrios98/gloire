import { px } from '../lib/text';
import { dayKey, daysBetween, daysLeftInYear, yearRange, planProgress } from '@gloire/core';
import { useStore } from '../lib/store';
import { useNow } from '../lib/useNow';
import { Flame } from './Sprite';

function Bar({ value, max, segs = 12, tone = 'gold' }: { value: number; max: number; segs?: number; tone?: 'gold' | 'green' }) {
  const filled = max > 0 ? Math.round((value / max) * segs) : 0;
  return (
    <div className={`bar ${tone}`} aria-hidden>
      {Array.from({ length: segs }, (_, i) => (
        <i key={i} className={i < filled ? 'on' : ''} />
      ))}
    </div>
  );
}

export function Hud() {
  const { state, status, services, plan, filter, toggleFilter } = useStore();
  const now = useNow(60_000);
  const today = dayKey(now);
  const yr = yearRange(plan.year);
  const yearDays = daysBetween(yr.start, yr.end) + 1;
  const before = now.getFullYear() < plan.year;
  const after = now.getFullYear() > plan.year;
  const yearDay = before ? 0 : after ? yearDays : yearDays - daysLeftInYear(plan.year, today);
  const prog = planProgress(plan, now);

  const blocked = status?.blocked ?? false;
  const onBreak = status?.onBreak ?? false;
  const mins = status?.minutesUntilChange ?? 0;
  const until = Number.isFinite(mins) ? `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}` : '--';
  const alive = services.daemonAlive;

  return (
    <header className="hud">
      <div className="logo">
        GLOIRE
        <small>PLANNING WALL · {plan.year}</small>
      </div>
      <div className="score">
        <div>
          <div className="k">{plan.year} · DAY</div>
          <div className="v gold">
            {before ? (
              <>
                {px(`T−${daysBetween(today, yr.start)}`)} <span className="u">DAYS</span>
              </>
            ) : (
              <>
                {String(yearDay).padStart(3, '0')} <span className="u">/ {yearDays}</span>
              </>
            )}
          </div>
          <Bar value={yearDay} max={yearDays} />
        </div>
        <div>
          <div className="k">GOALS</div>
          <div className="v">
            {prog.goalsDone} <span className="u">/ {prog.goalsTotal}</span>
          </div>
          <Bar value={prog.goalsDone} max={prog.goalsTotal} tone="green" />
        </div>
        <div>
          <div className="k">BATTLES</div>
          <div className="v">
            {prog.milestonesDone} <span className="u">/ {prog.milestonesTotal}</span>
          </div>
          <Bar value={prog.milestonesDone} max={prog.milestonesTotal} tone="green" />
        </div>
        <div>
          <div className="k">ADVENTURES</div>
          <div className="v">
            {prog.adventuresDone} <span className="u">/ 6</span>
          </div>
          <Bar value={prog.adventuresDone} max={6} segs={6} tone="green" />
        </div>
      </div>
      <div className="flame" title="Consecutive focused days: clean hours or habit check-ins, two attempts at most">
        <Flame on={state.streak > 0} size={4} />
        <div>
          <div className="k">FOCUS STREAK</div>
          <div className="v">
            {String(state.streak).padStart(2, '0')} <span className="u">DAYS</span>
          </div>
          {state.armistices > 0 && <div style={{ fontSize: 8, color: 'var(--cyan)', marginTop: 4 }}>SHIELD x{state.armistices}</div>}
        </div>
      </div>
      {filter.desired ? (
        <button
          className={`badge dopa ${filter.penaltyMinutes > 0 ? 'pen' : ''}`}
          onClick={() => void toggleFilter()}
          title={filter.penaltyMinutes > 0 ? 'A blocked attempt forced the filter. No toggle until it lifts.' : 'Dopamine filter on · click or ⌃⌥⌘G to lift it'}
        >
          {filter.penaltyMinutes > 0 ? <span className="blink">▦ PENALTY</span> : `▦ ${filter.prefs.filter === 'gray' ? 'GRAY' : 'RED'}`}
          <small>{filter.penaltyMinutes > 0 ? `${filter.penaltyMinutes}′ no escape` : 'click to lift'}</small>
        </button>
      ) : (
        <div />
      )}
      <div className={`badge ${!alive ? 'none' : blocked ? '' : onBreak ? 'furlough' : 'off'}`} title={status ? `Updated ${new Date(status.updatedAt).toLocaleTimeString()}` : 'Guard not installed'}>
        {!alive ? 'NO GUARD' : blocked ? <span className="blink">● BLOCK ON</span> : onBreak ? <span className="blink">✎ FURLOUGH</span> : 'REST'}
        <small>{!alive ? 'install in settings' : blocked ? `${until} left` : onBreak ? `post now · ${until} left` : `resumes in ${until}`}</small>
      </div>
    </header>
  );
}
