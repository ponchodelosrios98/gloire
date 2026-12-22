import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { sfx } from '../lib/sfx';
import { Napoleon, Flag } from '../components/Sprite';

const QUOTES = [
  'Victory belongs to the most persevering.',
  'An army marches on its attention.',
  'Never interrupt a man who is focused.',
  'Every minute is a league closer to Moscow.',
  'The Guard dies, it does not get distracted.',
  'Impossible is a word found only in the dictionary of fools.',
];

export function Battle() {
  const { battle, finishBattle, abandonBattle } = useStore();
  const [now, setNow] = useState(Date.now());
  const [quote] = useState(() => QUOTES[Math.floor(Math.random() * QUOTES.length)]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (battle && now >= battle.endsAt) void finishBattle();
  }, [now, battle, finishBattle]);

  if (!battle) return <div className="empty">No battle in progress.</div>;

  const total = battle.endsAt - battle.startedAt;
  const left = Math.max(0, battle.endsAt - now);
  const pct = Math.min(1, 1 - left / total);
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);

  return (
    <div className="battle">
      <div className="scene">
        {[0, 1, 2].map((i) => (
          <div key={i} className="cloud" style={{ top: 250 + i * 60, animationDuration: `${70 + i * 25}s`, animationDelay: `${-i * 30}s`, opacity: 0.5 + i * 0.15 }} />
        ))}
        <div className="timer">
          {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
        </div>
        <div className="sub">
          {battle.minutes} MIN BATTLE · IN PROGRESS · {Math.round(pct * 100)}%
        </div>
        <div className="quote">"{quote}"</div>
        <div className="track">
          <i style={{ width: `${pct * 100}%` }} />
        </div>
        <div className="goal">
          <Flag size={5} />
        </div>
        <div className="hero" style={{ left: `calc(60px + (100% - 220px) * ${pct})` }}>
          <Napoleon mode="march" size={5} />
        </div>
        <div className="grass" />
        <div className="ground" />
      </div>
      <div className="actions">
        <button
          className="btn gray"
          onClick={() => {
            sfx.penalty();
            void abandonBattle();
          }}
        >
          Retreat (no reward)
        </button>
      </div>
    </div>
  );
}
