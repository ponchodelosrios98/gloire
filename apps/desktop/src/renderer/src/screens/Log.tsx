import { dayKey, type GameEvent, TERRITORIES, MARSHALS, GLOIRE } from '@gloire/core';
import { useStore } from '../lib/store';

function describe(ev: GameEvent): { icon: string; text: string; delta: number | null } {
  switch (ev.type) {
    case 'clean_hour':
      return { icon: '⏳', text: 'Clean hour', delta: GLOIRE.CLEAN_HOUR };
    case 'attempt': {
      let host = ev.url;
      try {
        host = new URL(ev.url.includes('://') ? ev.url : 'https://' + ev.url).hostname;
      } catch {
        /* */
      }
      return { icon: '✖', text: `DESERTER: ${host}`, delta: GLOIRE.ATTEMPT };
    }
    case 'bypass_attempt':
      return { icon: '⛨', text: `${ev.app} closed by the Guard`, delta: GLOIRE.BYPASS };
    case 'tamper_restored':
      return { icon: '⚙', text: `Tampering reverted: ${ev.what}`, delta: GLOIRE.TAMPER };
    case 'battle_done':
      return { icon: '⚔', text: `Battle won · ${ev.minutes} min`, delta: ev.reward };
    case 'battle_abandoned':
      return { icon: '⚐', text: `Retreated after ${Math.round(ev.elapsedSec / 60)} min`, delta: 0 };
    case 'territory_conquered':
      return { icon: '★', text: `${TERRITORIES.find((t) => t.id === ev.territoryId)?.name ?? ev.territoryId} captured`, delta: -ev.cost };
    case 'marshal_unlocked':
      return { icon: '♛', text: `Marshal ${MARSHALS.find((m) => m.id === ev.marshalId)?.name ?? ev.marshalId} recruited`, delta: null };
    case 'ordre_complete':
      return { icon: '✔', text: 'Daily orders complete', delta: ev.bonus };
    case 'armistice_used':
      return { icon: '⛉', text: `Armistice shield saved ${ev.day}`, delta: null };
    case 'armistice_earned':
      return { icon: '⛉', text: 'Armistice shield earned', delta: null };
    case 'streak_lost':
      return { icon: '❄', text: `Retreat from Russia · ${ev.previous}-day streak lost`, delta: null };
    case 'rank_up':
      return { icon: '▲', text: `Promoted: ${ev.rankId}`, delta: null };
  }
}

export function Log() {
  const { state } = useStore();
  const byDay = new Map<string, GameEvent[]>();
  for (const ev of [...state.log].reverse()) {
    const k = dayKey(new Date(ev.ts));
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(ev);
  }
  const days = [...byDay.entries()];
  return (
    <div className="log">
      <h2 className="title-h">
        CAMPAIGN LOG <span>EVERY HOUR, EVERY ATTEMPT</span>
      </h2>
      {days.length === 0 && <div className="empty">No history yet. Start your first battle.</div>}
      {days.map(([k, evs]) => {
        const st = state.days[k];
        return (
          <div className="day" key={k}>
            <div className="dh">
              <b>{new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()}</b>
              {st && (
                <span>
                  {st.cleanHours} clean hrs · {st.battles} battles · {st.attempts} attempts · +{st.gloireEarned} earned
                </span>
              )}
            </div>
            {evs.map((ev) => {
              const d = describe(ev);
              return (
                <div className="ev" key={ev.id}>
                  <div className="tm">{new Date(ev.ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
                  <div className="ic">{d.icon}</div>
                  <div className="tx" title={d.text}>
                    {d.text}
                  </div>
                  <div className={`dl ${d.delta === null ? '' : d.delta >= 0 ? 'plus' : 'minus'}`}>{d.delta === null ? '' : d.delta > 0 ? `+${d.delta}` : d.delta === 0 ? '—' : d.delta}</div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
