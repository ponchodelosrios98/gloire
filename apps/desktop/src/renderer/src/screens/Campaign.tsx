import { px } from '../lib/text';
import { TERRITORIES, territoryCost, battleReward, ordreDuJour, todayStats, BATTLE_TIERS, dayKey, worldOf, WORLDS, cleanHourReward, type BattleMinutes } from '@gloire/core';
import { useStore } from '../lib/store';
import { CampaignMap } from '../components/CampaignMap';
import { Panel } from '../components/Panel';
import { Napoleon, Flag } from '../components/Sprite';
import { sfx } from '../lib/sfx';

const TIER_NAMES: Record<BattleMinutes, string> = { 25: 'Skirmish', 50: 'Battle', 90: 'Campaign' };

export function Campaign() {
  const { state, status, startBattle, conquer, marching } = useStore();
  const idx = state.territories.length;
  const next = TERRITORIES[idx];
  const cost = territoryCost(idx);
  const segs = 12;
  const filled = Math.min(segs, Math.floor((state.gloire / cost) * segs));
  const today = todayStats(state, new Date());
  const goals = ordreDuJour(dayKey(new Date()));
  const cleanNow = status?.currentHourClean ?? false;
  const mult = (1 + 0.1 * Math.min(state.streak, 10)).toFixed(1);
  const world = worldOf(Math.min(idx, TERRITORIES.length - 1));
  const worldNo = WORLDS.indexOf(world) + 1;
  const worldSize = world.range[1] - world.range[0] + 1;
  const worldDone = Math.max(0, Math.min(worldSize, idx - world.range[0]));
  const inStars = next?.realm === 'stars';

  return (
    <div className="campaign">
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="world-bar">
          <div className="wn">
            WORLD {worldNo}-{worldDone + 1} · {px(world.name)}
          </div>
          <div className="wp">
            {Array.from({ length: worldSize }, (_, k) => (
              <i key={k} className={k < worldDone ? 'on' : k === worldDone ? 'next' : ''} />
            ))}
          </div>
          <div className="wt">
            EMPIRE {state.territories.length}/{TERRITORIES.length} · TRIBUTE +{cleanHourReward(state.territories.length)}/CLEAN HR
          </div>
        </div>
        <CampaignMap />
      </div>
      <div className="col">
        <Panel title="Objective" sub="NEXT TARGET" className="objective">
          {next ? (
            <>
              <div className="hero-slot">
                <Napoleon mode={marching ? 'march' : 'idle'} size={4} space={inStars} />
                <div>
                  <div className="name">{px(next.name)}</div>
                  <div className="meta">
                    {next.battle} · {next.year}
                  </div>
                </div>
              </div>
              <div className="row-cost">
                <span style={{ color: 'var(--cyan)' }}>COST</span>
                <b>{cost}</b>
                <span style={{ color: 'var(--muted)', fontSize: 9 }}>/ you have {state.gloire}</span>
              </div>
              <div className="pbar gold">
                {Array.from({ length: segs }, (_, i) => (
                  <i key={i} className={i < filled ? 'on' : ''} />
                ))}
              </div>
              <button
                className="btn green block mt"
                disabled={state.gloire < cost || !!marching}
                onClick={() => {
                  sfx.click();
                  void conquer(next.id);
                }}
              >
                <Flag size={2} wave={false} /> {marching ? 'MARCHING…' : `CONQUER ${px(next.name)}`}
              </button>
            </>
          ) : (
            <div className="hero-slot">
              <Napoleon mode="cheer" size={4} />
              <div>
                <div className="name">THE WHOLE SKY</div>
                <div className="meta">32 / 32 territories. Vive l'Empereur des Étoiles.</div>
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Start battle" sub="FOCUS SESSION" tone="red">
          <div style={{ color: 'var(--cream)', fontSize: 19 }}>Focus session. Streak multiplier x{mult}</div>
          <div className="tiers">
            {BATTLE_TIERS.map((m) => (
              <button
                key={m}
                className="tier"
                onClick={() => {
                  sfx.start();
                  startBattle(m);
                }}
              >
                <div className="m">{m}</div>
                <div className="r">+{battleReward(m, state.streak)}</div>
                <div className="n">{TIER_NAMES[m].toUpperCase()}</div>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Daily orders" sub="+80 BONUS" className="orders">
          <ul>
            {goals.map((g) => {
              const p = Math.min(g.target, g.progress(today));
              const done = p >= g.target;
              return (
                <li key={g.id} className={done ? 'done' : ''}>
                  <div className={`box ${done ? 'on' : ''}`}>{done ? '✓' : ''}</div>
                  <div className="t">
                    {g.title}
                  </div>
                  <div className="p">{done ? 'OK' : `${p}/${g.target}`}</div>
                </li>
              );
            })}
          </ul>
          <div style={{ marginTop: 10, fontSize: 18, color: today.ordreDone ? 'var(--grass)' : 'var(--muted)' }}>{today.ordreDone ? 'COMPLETE · +80 gloire banked' : 'Clear all three: +80 gloire bonus'}</div>
        </Panel>

        <Panel title="Today">
          <div className="today">
            <div>
              <div className="v">{today.cleanHours}</div>
              <div className="k">clean hrs</div>
            </div>
            <div>
              <div className={`v ${today.attempts > 2 ? 'bad' : ''}`}>{today.attempts}</div>
              <div className="k">attempts (max 2)</div>
            </div>
            <div>
              <div className="v">{today.battles}</div>
              <div className="k">battles</div>
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 18, color: 'var(--muted)' }}>{status?.blocked ? (cleanNow ? 'Current hour: clean. +10 when it closes.' : "Current hour: won't count (attempt or late start).") : 'Off hours: battles count, clean hours do not.'}</div>
        </Panel>
      </div>
    </div>
  );
}
