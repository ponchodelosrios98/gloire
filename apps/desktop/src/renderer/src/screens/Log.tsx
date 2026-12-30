import { dayKey, type GameEvent } from '@gloire/core';
import { useStore } from '../lib/store';

/** Only what feeds the focus streak or the wall is worth a line; the rest of the ledger stays silent. */
function describe(ev: GameEvent): { icon: string; text: string; bad?: boolean } | null {
  switch (ev.type) {
    case 'clean_hour':
      return { icon: '⏳', text: 'Clean hour' };
    case 'attempt': {
      let host = ev.url;
      try {
        host = new URL(ev.url.includes('://') ? ev.url : 'https://' + ev.url).hostname;
      } catch {
        /* */
      }
      return { icon: '✖', text: `DESERTER: ${host}`, bad: true };
    }
    case 'bypass_attempt':
      return { icon: '⛨', text: `${ev.app} closed by the Guard`, bad: true };
    case 'tamper_restored':
      return { icon: '⚙', text: `Tampering reverted: ${ev.what}`, bad: true };
    case 'armistice_used':
      return { icon: '⛉', text: `Armistice shield saved ${ev.day}` };
    case 'armistice_earned':
      return { icon: '⛉', text: 'Armistice shield earned' };
    case 'streak_lost':
      return { icon: '❄', text: `Retreat from Russia · ${ev.previous}-day streak lost`, bad: true };
    case 'milestone_done':
      return { icon: '⚑', text: `Battle won: ${ev.title}` };
    case 'goal_conquered':
      return { icon: '★', text: `Goal achieved: ${ev.title}` };
    case 'adventure_done':
      return { icon: '✦', text: `Adventure done: ${ev.title}` };
    case 'habit_checked':
      return { icon: '✓', text: `Habit: ${ev.title}` };
    case 'antihabit_slip':
      return { icon: '✖', text: `Slip: ${ev.title}`, bad: true };
    case 'battle_done':
    case 'battle_abandoned':
    case 'territory_conquered':
    case 'marshal_unlocked':
    case 'ordre_complete':
    case 'rank_up':
      return null; // legacy arcade events
  }
}

export function Log() {
  const { state } = useStore();
  const byDay = new Map<string, Array<{ ev: GameEvent; d: NonNullable<ReturnType<typeof describe>> }>>();
  for (const ev of [...state.log].reverse()) {
    const d = describe(ev);
    if (!d) continue;
    const k = dayKey(new Date(ev.ts));
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push({ ev, d });
  }
  const days = [...byDay.entries()];
  return (
    <div className="log">
      <h2 className="title-h">
        FOCUS LOG <span>EVERY CLEAN HOUR, EVERY ATTEMPT</span>
      </h2>
      {days.length === 0 && <div className="empty">No history yet. Keep the block on and the hours will show up here.</div>}
      {days.map(([k, evs]) => {
        const st = state.days[k];
        return (
          <div className="day" key={k}>
            <div className="dh">
              <b>{new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()}</b>
              {st && (
                <span>
                  {st.cleanHours} clean hrs · {st.habitChecks ?? 0} habits · {st.attempts} attempts
                </span>
              )}
            </div>
            {evs.map(({ ev, d }) => (
              <div className="ev" key={ev.id}>
                <div className="tm">{new Date(ev.ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
                <div className="ic">{d.icon}</div>
                <div className="tx" title={d.text}>
                  {d.text}
                </div>
                <div className={`dl ${d.bad ? 'minus' : ''}`}>{d.bad ? '!' : ''}</div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
