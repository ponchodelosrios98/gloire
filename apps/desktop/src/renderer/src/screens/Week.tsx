/**
 * THE WEEK — the short view: seven days with the campaigns, battles and adventures that land on them,
 * the drills check grid (same habit data as DRILLS, so a check here shows there and back), the NOT
 * to-do slips, and a journal entry per week. Any week can be opened and edited; only days that have
 * not happened yet are locked, the reducer refuses them anyway.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  MONTH_SHORT,
  WEEKDAY_INITIALS,
  addDays,
  anchorDay,
  categoriesSorted,
  dayKey,
  daysBetween,
  daysClean,
  habitStreak,
  newId,
  quarterOf,
  slotForDay,
  splitDayKey,
  weekAgenda,
  weekOf,
  weekdayOf,
  type PlanAction,
  type PlanState,
  type Quarter,
  type WeekItem,
} from '@gloire/core';
import { useStore } from '../lib/store';
import { useUi } from '../lib/uiStore';
import { useNow } from '../lib/useNow';
import { px } from '../lib/text';
import { sfx } from '../lib/sfx';
import { Napoleon, Flame } from '../components/Sprite';

const WEEKDAY_LONG = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const paper = (color: string): CSSProperties => ({ '--pi': `var(--pi-${color})`, '--pi-ink': `var(--pi-${color}-ink)` } as CSSProperties);
const fmt = (key: string) => {
  const { month, day } = splitDayKey(key);
  return `${day} ${MONTH_SHORT[month - 1]}`;
};

export function Week() {
  const plan = useStore((s) => s.plan);
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const now = useNow();
  const today = dayKey(now);
  const anchor = useUi((s) => s.weekAnchor) ?? anchorDay(plan.year, now);
  const setAnchor = useUi((s) => s.setWeekAnchor);
  const w = weekAgenda(plan, anchor, today);
  const first = w.days[0]!;
  const last = w.days[6]!;
  const isCurrent = weekOf(today)[0] === w.key;
  const { year: y1 } = splitDayKey(first);
  const { year: y2 } = splitDayKey(last);
  const range = `${fmt(first)} – ${fmt(last)} ${y1 === y2 ? y1 : `${y1}/${y2}`}`;
  const inYear = y1 === plan.year || y2 === plan.year;
  const p = w.progress;
  const [adding, setAdding] = useState<string | null>(null);
  /** quarter the drills grid adds habits to: the week's Monday, or the first day inside the plan year */
  const drillQuarter: Quarter | null = (() => {
    const d = w.days.find((x) => splitDayKey(x).year === plan.year);
    return d ? quarterOf(splitDayKey(d).month) : null;
  })();

  function toggle(it: WeekItem) {
    sfx.click();
    if (it.kind === 'goal') void dispatchPlan({ type: 'goal.setDone', id: it.id, done: !it.done });
    if (it.kind === 'milestone') void dispatchPlan({ type: 'milestone.setDone', id: it.id, done: !it.done });
    if (it.kind === 'adventure') void dispatchPlan({ type: 'adventure.setDone', id: it.id, done: !it.done });
  }

  return (
    <div className="week">
      <div className="wall-h">
        <div className="tag">{px('THE WEEK')}</div>
        <div className="sub">
          Week {w.number} · {range}
        </div>
        <div className="week-nav">
          <button className="wbtn sm" onClick={() => (sfx.click(), setAnchor(addDays(w.key, -7)))} title="Previous week">
            ‹
          </button>
          <button className={`wbtn sm ${isCurrent ? 'primary' : ''}`} onClick={() => (sfx.click(), setAnchor(null))} disabled={isCurrent} title="Back to this week">
            TODAY
          </button>
          <button className="wbtn sm" onClick={() => (sfx.click(), setAnchor(addDays(w.key, 7)))} title="Next week">
            ›
          </button>
        </div>
        <div className="spacer" />
        <div className="week-prog">
          <Chip label="DRILLS" value={`${p.checks}/${p.checksPossible}`} ok={p.checksPossible > 0 && p.checks === p.checksPossible} />
          <Chip label="BATTLES" value={`${p.battlesDone}/${p.battlesTotal}`} ok={p.battlesTotal > 0 && p.battlesDone === p.battlesTotal} dim={p.battlesTotal === 0} />
          <Chip label="CAMPAIGNS" value={`${p.campaignsDone}/${p.campaignsTotal}`} ok={p.campaignsTotal > 0 && p.campaignsDone === p.campaignsTotal} dim={p.campaignsTotal === 0} />
          <Chip label="ADVENTURES" value={`${p.adventuresDone}/${p.adventuresTotal}`} ok={p.adventuresTotal > 0 && p.adventuresDone === p.adventuresTotal} dim={p.adventuresTotal === 0} />
          <Chip label="SLIPS" value={String(p.slips)} bad={p.slips > 0} dim={p.slips === 0} />
        </div>
      </div>

      <div className="poster week-days">
        {w.days.map((d) => {
          const isToday = d === today;
          const past = daysBetween(d, today) > 0;
          const items = w.items[d] ?? [];
          return (
            <div key={d} className={`wday ${isToday ? 'today' : ''} ${past ? 'past' : ''} ${weekdayOf(d) === 0 || weekdayOf(d) === 6 ? 'wkend' : ''}`}>
              <div className="wday-h">
                <b>{WEEKDAY_LONG[weekdayOf(d)]}</b>
                <span>{fmt(d)}</span>
                {isToday && <Napoleon mode="idle" size={3} className="wday-nap" />}
              </div>
              <div className="wday-items">
                {items.length === 0 && adding !== d && <div className="wday-empty">{isToday ? 'nothing due · go train' : '—'}</div>}
                {items.map((it) => (
                  <button
                    key={`${it.kind}-${it.id}`}
                    type="button"
                    className={`witem ${it.kind} ${it.done ? 'done' : ''} ${it.contFrom ? 'cf' : ''} ${it.contTo ? 'ct' : ''}`}
                    style={paper(it.color)}
                    onClick={() => it.kind !== 'note' && toggle(it)}
                    title={it.kind === 'milestone' && it.goalTitle ? `Battle of ${it.goalTitle}` : it.kind === 'note' ? 'Calendar note' : it.done ? 'Done · click to reopen' : 'Click when done'}
                  >
                    {it.kind !== 'note' && <i className="box">{it.done ? '✓' : ''}</i>}
                    <span className="t">
                      {it.kind === 'goal' && <b>🚀🎉 {it.title}</b>}
                      {it.kind === 'milestone' && (
                        <>
                          ⚔ {it.title}
                          {it.goalTitle && <small> · {it.goalTitle}</small>}
                        </>
                      )}
                      {it.kind === 'adventure' && <>🥳 {it.title}</>}
                      {it.kind === 'note' && <>✎ {it.title}</>}
                    </span>
                  </button>
                ))}
                {splitDayKey(d).year === plan.year &&
                  (adding === d ? (
                    <DayAdd plan={plan} day={d} onClose={() => setAdding(null)} />
                  ) : (
                    <button type="button" className="wday-add" onClick={() => setAdding(d)} title="Add a battle, campaign, adventure or note on this day">
                      +
                    </button>
                  ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="week-bottom">
        <div className="poster week-drills">
          <div className="wk-title">
            {px('DRILLS')} <span>winning habits · one check a day</span>
          </div>
          {!inYear && <div className="wday-empty">This week is outside {plan.year}: no drills to check.</div>}
          {inYear && w.habits.length === 0 && <div className="wday-empty">No habits this quarter yet. Add one below; it shows up in DRILLS too.</div>}
          {w.habits.length > 0 && (
            <div className="wk-grid" style={{ gridTemplateColumns: `minmax(140px, 1fr) repeat(7, 34px) 44px` }}>
              <div />
              {w.days.map((d) => (
                <div key={d} className={`wk-dh ${d === today ? 'today' : ''}`}>
                  {WEEKDAY_INITIALS[weekdayOf(d)]}
                </div>
              ))}
              <div className="wk-dh">🔥</div>
              {w.habits.map((h) => {
                const streak = habitStreak(h, today);
                const weekChecks = w.days.filter((d) => !!h.checks[d]).length;
                return (
                  <HabitRow key={h.id} title={h.title} color={h.color} streak={streak} count={weekChecks}>
                    {w.days.map((d) => {
                      const on = !!h.checks[d];
                      const locked = daysBetween(today, d) > 0 || splitDayKey(d).year !== plan.year;
                      return (
                        <button
                          key={d}
                          type="button"
                          className={`wk-check ${on ? 'on' : ''} ${d === today ? 'today' : ''}`}
                          disabled={locked}
                          title={`${fmt(d)}${on ? ' · checked' : locked ? ' · not yet' : ''}`}
                          onClick={() => {
                            on ? sfx.click() : sfx.coin();
                            void dispatchPlan({ type: 'habit.check', id: h.id, day: d, checked: !on });
                          }}
                        >
                          {on ? '✓' : ''}
                        </button>
                      );
                    })}
                  </HabitRow>
                );
              })}
            </div>
          )}
          {drillQuarter !== null && (
            <QuickRow placeholder={`+ drill for Q${drillQuarter} (Enter)`} onAdd={(title) => dispatchPlan({ type: 'habit.add', id: newId(), title, quarter: drillQuarter })} />
          )}
          {inYear && (
            <>
              <div className="wk-title red">
                {px('NOT TO-DO')} <span>click a day to confess a slip · click again to take it back</span>
              </div>
              <div className="wk-grid" style={{ gridTemplateColumns: `minmax(140px, 1fr) repeat(7, 34px) 44px` }}>
                {w.antiHabits.map((n) => (
                  <HabitRow key={n.id} title={n.text} color="red" count={daysClean(n, today)} countLabel="clean">
                    {w.days.map((d) => {
                      const slip = n.slips.find((s) => s.day === d);
                      const locked = daysBetween(today, d) > 0 || splitDayKey(d).year !== plan.year;
                      return (
                        <button
                          key={d}
                          type="button"
                          className={`wk-check slip ${slip ? 'on' : ''} ${d === today ? 'today' : ''}`}
                          disabled={locked}
                          title={slip ? `${fmt(d)} · slipped · click to remove` : `${fmt(d)} · confess a slip`}
                          onClick={() => {
                            if (slip) {
                              sfx.click();
                              void dispatchPlan({ type: 'antiHabit.deleteSlip', id: n.id, slipId: slip.id });
                            } else {
                              sfx.penalty();
                              void dispatchPlan({ type: 'antiHabit.slip', id: n.id, slipId: newId(), day: d });
                            }
                          }}
                        >
                          {slip ? '✗' : ''}
                        </button>
                      );
                    })}
                  </HabitRow>
                ))}
              </div>
              <QuickRow placeholder="+ NOT to-do (Enter)" onAdd={(text) => dispatchPlan({ type: 'antiHabit.add', id: newId(), text })} red />
            </>
          )}
        </div>

        <Journal weekKey={w.key} text={w.journal} plan={plan} />
      </div>
    </div>
  );
}

type AddKind = 'milestone' | 'goal' | 'adventure' | 'note';
const ADD_KINDS: Array<{ k: AddKind; icon: string; label: string }> = [
  { k: 'milestone', icon: '⚔', label: 'Battle' },
  { k: 'goal', icon: '🚀', label: 'Campaign' },
  { k: 'adventure', icon: '🥳', label: 'Adventure' },
  { k: 'note', icon: '✎', label: 'Note' },
];

/** Inline form at the foot of a day column: pick what it is, type it, Enter. */
function DayAdd({ plan, day, onClose }: { plan: PlanState; day: string; onClose: () => void }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const toast = useStore((s) => s.toast);
  const { month } = splitDayKey(day);
  const quarter = quarterOf(month);
  const goals = plan.goals.filter((g) => !g.done).sort((a, b) => a.quarter - b.quarter || a.order - b.order);
  const sameQuarter = goals.filter((g) => g.quarter === quarter);
  const cats = categoriesSorted(plan);
  const [kind, setKind] = useState<AddKind>(sameQuarter.length > 0 || goals.length > 0 ? 'milestone' : 'goal');
  const [title, setTitle] = useState('');
  const [goalId, setGoalId] = useState(sameQuarter[0]?.id ?? goals[0]?.id ?? '');
  const [catId, setCatId] = useState(cats[0]?.id ?? '');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), [kind]);

  async function submit() {
    const t = title.trim();
    if (!t) return onClose();
    let action: PlanAction | null = null;
    if (kind === 'milestone') {
      if (!goalId) return toast('Create a campaign first; battles belong to one.', true);
      action = { type: 'milestone.add', id: newId(), goalId, month, title: t, day };
    } else if (kind === 'goal') {
      if (!catId) return toast('No category to put the campaign in.', true);
      action = { type: 'goal.add', id: newId(), categoryId: catId, quarter, title: t, day };
    } else if (kind === 'adventure') action = { type: 'adventure.add', id: newId(), title: t, slot: slotForDay(day), start: day, end: day };
    else action = { type: 'note.add', id: newId(), title: t, start: day, end: day };
    sfx.click();
    if (await dispatchPlan(action)) {
      setTitle('');
      if (kind !== 'milestone') onClose();
    }
  }

  return (
    <div className="dayadd" data-nodrag>
      <div className="dayadd-kinds">
        {ADD_KINDS.map((o) => (
          <button key={o.k} type="button" className={kind === o.k ? 'on' : ''} title={o.label} onClick={() => setKind(o.k)}>
            {o.icon}
          </button>
        ))}
        <button type="button" className="x" title="Close" onClick={onClose}>
          ×
        </button>
      </div>
      {kind === 'milestone' && (
        <select value={goalId} onChange={(e) => setGoalId(e.target.value)} title="Campaign this battle belongs to">
          {goals.length === 0 && <option value="">no campaigns yet</option>}
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.quarter !== quarter ? `Q${g.quarter} · ` : ''}
              {g.title || 'untitled campaign'}
            </option>
          ))}
        </select>
      )}
      {kind === 'goal' && (
        <select value={catId} onChange={(e) => setCatId(e.target.value)} title="Category">
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · Q{quarter}
            </option>
          ))}
        </select>
      )}
      <input
        ref={input}
        value={title}
        placeholder={kind === 'milestone' ? 'Battle for this day…' : kind === 'goal' ? `Campaign due ${fmt(day)}…` : kind === 'adventure' ? 'Mini adventure…' : 'Note…'}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void submit();
          if (e.key === 'Escape') onClose();
        }}
      />
    </div>
  );
}

/** A one-line "+ …" input that adds on Enter and clears. */
function QuickRow({ placeholder, onAdd, red }: { placeholder: string; onAdd: (text: string) => Promise<boolean>; red?: boolean }) {
  const [text, setText] = useState('');
  return (
    <input
      className={`wk-quick ${red ? 'red' : ''}`}
      value={text}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || !text.trim()) return;
        sfx.click();
        void onAdd(text.trim()).then((ok) => ok && setText(''));
      }}
    />
  );
}

function Chip({ label, value, ok, bad, dim }: { label: string; value: string; ok?: boolean; bad?: boolean; dim?: boolean }) {
  return (
    <div className={`wchip ${ok ? 'ok' : ''} ${bad ? 'bad' : ''} ${dim ? 'dim' : ''}`}>
      <span>{px(label)}</span>
      <b>{value}</b>
    </div>
  );
}

function HabitRow({ title, color, streak, count, countLabel, children }: { title: string; color: string; streak?: number; count: number; countLabel?: string; children: React.ReactNode }) {
  return (
    <>
      <div className="wk-habit" style={paper(color)}>
        <span className="t">{title || '…'}</span>
        {streak !== undefined && streak > 0 && (
          <span className="streak" title={`${streak}-day streak`}>
            <Flame on size={1} /> {streak}
          </span>
        )}
      </div>
      {children}
      <div className="wk-count" title={countLabel ? `${count} days ${countLabel}` : `${count} check-ins this week`}>
        {count}
        {countLabel && <small>{countLabel}</small>}
      </div>
    </>
  );
}

/** One journal entry per week. Saves 700 ms after you stop typing, and on blur. */
function Journal({ weekKey, text, plan }: { weekKey: string; text: string; plan: PlanState }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const [draft, setDraft] = useState(text);
  const timer = useRef<number | null>(null);
  const savedFor = useRef(weekKey);
  useEffect(() => {
    // new week opened (or the plan changed underneath while we are not typing): reload
    if (savedFor.current !== weekKey || timer.current === null) {
      savedFor.current = weekKey;
      setDraft(text);
    }
  }, [weekKey, text]);
  function save(value: string) {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (value.trim() === (plan.journal[weekKey] ?? '')) return;
    void dispatchPlan({ type: 'week.setNote', week: weekKey, text: value });
  }
  function onChange(value: string) {
    setDraft(value);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save(value), 700);
  }
  const words = draft.trim() ? draft.trim().split(/\s+/).length : 0;
  return (
    <div className="poster week-journal">
      <div className="wk-title">
        {px('LOGBOOK')} <span>what happened this week, in your words</span>
      </div>
      <textarea value={draft} placeholder={'Wins, losses, what the Guard saw…\nOne honest paragraph beats a perfect one.'} onChange={(e) => onChange(e.target.value)} onBlur={() => save(draft)} spellCheck={false} />
      <div className="wk-foot">
        {words > 0 ? `${words} words` : 'empty'} · saved with the plan
      </div>
    </div>
  );
}
