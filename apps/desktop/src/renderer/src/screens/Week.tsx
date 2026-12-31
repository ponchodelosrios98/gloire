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
import { useDrag } from '../lib/dnd';
import { useNow } from '../lib/useNow';
import { px } from '../lib/text';
import { sfx } from '../lib/sfx';
import { Napoleon, Flame } from '../components/Sprite';
import { Popover } from '../components/Popover';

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
            <div key={d} className={`wday ${isToday ? 'today' : ''} ${past ? 'past' : ''} ${weekdayOf(d) === 0 || weekdayOf(d) === 6 ? 'wkend' : ''}`} data-drop="day" data-day={d}>
              <div className="wday-h">
                <b>{WEEKDAY_LONG[weekdayOf(d)]}</b>
                <span>{fmt(d)}</span>
                {isToday && <Napoleon mode="idle" size={3} className="wday-nap" />}
              </div>
              <div className="wday-items">
                {items.length === 0 && adding !== d && <div className="wday-empty">{isToday ? 'nothing due · go train' : '—'}</div>}
                {items.map((it) => (
                  <WeekItemCard key={`${it.kind}-${it.id}`} it={it} day={d} plan={plan} />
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
                  <HabitRow
                    key={h.id}
                    title={h.title}
                    color={h.color}
                    streak={streak}
                    count={weekChecks}
                    onRename={(title) => void dispatchPlan({ type: 'habit.update', id: h.id, patch: { title } })}
                    onDelete={() => (sfx.click(), void dispatchPlan({ type: 'habit.delete', id: h.id }))}
                  >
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
                  <HabitRow
                    key={n.id}
                    title={n.text}
                    color="red"
                    count={daysClean(n, today)}
                    countLabel="clean"
                    onRename={(text) => void dispatchPlan({ type: 'antiHabit.update', id: n.id, patch: { text } })}
                    onDelete={() => (sfx.click(), void dispatchPlan({ type: 'antiHabit.delete', id: n.id }))}
                  >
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

/** Move an item so that the piece of it that sat on `fromDay` lands on `toDay` (spans keep their length). */
function moveAction(plan: PlanState, it: WeekItem, fromDay: string, toDay: string): PlanAction | null {
  if (it.kind === 'goal') return { type: 'goal.update', id: it.id, patch: { day: toDay } };
  if (it.kind === 'milestone') return { type: 'milestone.update', id: it.id, patch: { day: toDay } };
  const delta = daysBetween(fromDay, toDay);
  if (it.kind === 'adventure') {
    const a = plan.adventures.find((x) => x.id === it.id);
    if (!a?.start || !a.end) return null;
    return { type: 'adventure.update', id: it.id, patch: { start: addDays(a.start, delta), end: addDays(a.end, delta) } };
  }
  const n = plan.notes.find((x) => x.id === it.id);
  return n ? { type: 'note.move', id: it.id, start: addDays(n.start, delta), end: addDays(n.end, delta) } : null;
}

const KIND_LABEL: Record<WeekItem['kind'], string> = { goal: 'Campaign', milestone: 'Battle', adventure: 'Adventure', note: 'Note' };

/** The item's own range on the calendar (spans for adventures and notes, one day otherwise). */
function itemRange(plan: PlanState, it: WeekItem, day: string): { start: string; end: string } {
  if (it.kind === 'adventure') {
    const a = plan.adventures.find((x) => x.id === it.id);
    if (a?.start && a.end) return { start: a.start, end: a.end };
  }
  if (it.kind === 'note') {
    const n = plan.notes.find((x) => x.id === it.id);
    if (n) return { start: n.start, end: n.end };
  }
  return { start: day, end: day };
}

/** One line in a day column: tick box, title, drag to another day, 📅 for a date, ⋯ to edit, convert or remove. */
function WeekItemCard({ it, day, plan }: { it: WeekItem; day: string; plan: PlanState }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const toast = useStore((s) => s.toast);
  const setAnchor = useUi((s) => s.setWeekAnchor);
  const dateInput = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<DOMRect | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(it.title);
  const editInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) {
      setDraft(it.title);
      setTimeout(() => editInput.current?.select(), 0);
    }
  }, [editing, it.title]);

  function rename(text: string) {
    setEditing(false);
    const t = text.trim();
    if (t === it.title) return;
    if (!t) return remove(); // an empty post-it is torn off, like everywhere else on the wall
    if (it.kind === 'goal') void dispatchPlan({ type: 'goal.update', id: it.id, patch: { title: t } });
    if (it.kind === 'milestone') void dispatchPlan({ type: 'milestone.update', id: it.id, patch: { title: t } });
    if (it.kind === 'adventure') void dispatchPlan({ type: 'adventure.update', id: it.id, patch: { title: t } });
    if (it.kind === 'note') void dispatchPlan({ type: 'note.update', id: it.id, patch: { title: t } });
  }
  const battles = it.kind === 'goal' ? plan.milestones.filter((m) => m.goalId === it.id).length : 0;
  function remove() {
    setMenu(null);
    sfx.click();
    if (it.kind === 'goal') void dispatchPlan({ type: 'goal.delete', id: it.id });
    if (it.kind === 'milestone') void dispatchPlan({ type: 'milestone.delete', id: it.id });
    if (it.kind === 'adventure') void dispatchPlan({ type: 'adventure.delete', id: it.id });
    if (it.kind === 'note') void dispatchPlan({ type: 'note.delete', id: it.id });
  }
  /** Re-create the item as another kind on the same day(s), then remove the old one. */
  async function convert(to: AddKind) {
    setMenu(null);
    if (to === it.kind) return;
    if (it.kind === 'goal' && battles > 0) return toast(`This campaign has ${battles} battle${battles > 1 ? 's' : ''}. Move or remove them first.`, true);
    const { start, end } = itemRange(plan, it, day);
    const { month } = splitDayKey(start);
    const quarter = quarterOf(month);
    let add: PlanAction;
    if (to === 'milestone') {
      const goal = plan.goals.filter((g) => !g.done && g.id !== it.id).sort((a, b) => Math.abs(a.quarter - quarter) - Math.abs(b.quarter - quarter) || a.order - b.order)[0];
      if (!goal) return toast('No campaign to attach the battle to. Create one first.', true);
      add = { type: 'milestone.add', id: newId(), goalId: goal.id, month, title: it.title, day: start };
    } else if (to === 'goal') {
      const cat = categoriesSorted(plan)[0];
      if (!cat) return toast('No category for a campaign.', true);
      add = { type: 'goal.add', id: newId(), categoryId: cat.id, quarter, title: it.title, day: start };
    } else if (to === 'adventure') {
      if (it.kind === 'note') add = { type: 'note.toAdventure', id: it.id };
      else add = { type: 'adventure.add', id: newId(), title: it.title, slot: slotForDay(start), start, end };
    } else add = { type: 'note.add', id: newId(), title: it.title, start, end };
    sfx.click();
    if (!(await dispatchPlan(add))) return;
    if (add.type !== 'note.toAdventure') {
      if (it.kind === 'goal') void dispatchPlan({ type: 'goal.delete', id: it.id });
      if (it.kind === 'milestone') void dispatchPlan({ type: 'milestone.delete', id: it.id });
      if (it.kind === 'adventure') void dispatchPlan({ type: 'adventure.delete', id: it.id });
      if (it.kind === 'note') void dispatchPlan({ type: 'note.delete', id: it.id });
    }
    toast(`Now a ${KIND_LABEL[to].toLowerCase()}${to === 'milestone' ? ' of the nearest open campaign' : ''}.`);
  }

  function moveTo(toDay: string, follow: boolean) {
    if (toDay === day) return;
    if (splitDayKey(toDay).year !== plan.year) return toast(`${plan.year} only: that day is outside the plan.`, true);
    const action = moveAction(plan, it, day, toDay);
    if (!action) return;
    sfx.click();
    void dispatchPlan(action).then((ok) => ok && follow && setAnchor(toDay));
  }
  const { dragProps } = useDrag<WeekItem>({
    data: it,
    kind: 'witem',
    accepts: ['day'],
    disabled: editing,
    onDrop: (t) => {
      if (t?.kind === 'day') moveTo(t.day, false);
    },
  });
  function toggle() {
    sfx.click();
    if (it.kind === 'goal') void dispatchPlan({ type: 'goal.setDone', id: it.id, done: !it.done });
    if (it.kind === 'milestone') void dispatchPlan({ type: 'milestone.setDone', id: it.id, done: !it.done });
    if (it.kind === 'adventure') void dispatchPlan({ type: 'adventure.setDone', id: it.id, done: !it.done });
  }
  const label = it.kind === 'milestone' && it.goalTitle ? `Battle of ${it.goalTitle}` : it.kind === 'note' ? 'Calendar note' : it.kind === 'goal' ? 'Campaign' : 'Mini adventure';
  return (
    <div
      className={`witem ${it.kind} ${it.done ? 'done' : ''} ${it.contFrom ? 'cf' : ''} ${it.contTo ? 'ct' : ''}`}
      style={paper(it.color)}
      title={editing ? undefined : `${label} · double-click to edit · drag to another day · 📅 date · ⋯ more`}
      data-item
      data-id={it.id}
      onPointerDown={dragProps.onPointerDown}
      onDoubleClick={() => setEditing(true)}
    >
      {it.kind !== 'note' ? (
        <button type="button" className="box" onClick={toggle} title={it.done ? 'Done · click to reopen' : 'Click when done'}>
          {it.done ? '✓' : ''}
        </button>
      ) : (
        <i className="box ghost" />
      )}
      {editing ? (
        <input
          ref={editInput}
          className="witem-edit"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => rename(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') rename(draft);
            if (e.key === 'Escape') setEditing(false);
          }}
        />
      ) : (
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
      )}
      <span className="witem-tools">
        <button type="button" className="witem-more" title="Edit, convert or remove" onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())}>
          ⋯
        </button>
        <button
          type="button"
          className="witem-date"
        title="Move to a date"
        onClick={() => {
          const el = dateInput.current;
          if (!el) return;
          el.value = day;
          const picker = el as HTMLInputElement & { showPicker?: () => void };
          if (picker.showPicker) picker.showPicker();
          else el.click();
        }}
      >
          📅
        </button>
      </span>
      <input ref={dateInput} type="date" className="witem-dateinput" tabIndex={-1} onChange={(e) => e.target.value && moveTo(e.target.value, true)} />
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} width={230}>
          <label>{KIND_LABEL[it.kind].toUpperCase()}</label>
          <div className="pop-row">
            <button type="button" className="wbtn sm" onClick={() => (setMenu(null), setEditing(true))}>
              ✎ Edit text
            </button>
          </div>
          <label>TURN INTO</label>
          <div className="pop-row">
            {ADD_KINDS.filter((k) => k.k !== it.kind).map((k) => (
              <button key={k.k} type="button" className="wbtn sm" onClick={() => void convert(k.k)}>
                {k.icon} {k.label}
              </button>
            ))}
          </div>
          <div className="pop-row">
            <button type="button" className="wbtn sm danger" onClick={remove}>
              ✕ Remove{it.kind === 'goal' && battles > 0 ? ` (+${battles} battle${battles > 1 ? 's' : ''})` : ''}
            </button>
          </div>
        </Popover>
      )}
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

function HabitRow({ title, color, streak, count, countLabel, onRename, onDelete, children }: { title: string; color: string; streak?: number; count: number; countLabel?: string; onRename: (t: string) => void; onDelete: () => void; children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) {
      setDraft(title);
      setTimeout(() => input.current?.select(), 0);
    }
  }, [editing, title]);
  function commit(t: string) {
    setEditing(false);
    if (t.trim() === title) return;
    if (!t.trim()) return onDelete();
    onRename(t.trim());
  }
  return (
    <>
      <div className="wk-habit" style={paper(color)} onDoubleClick={() => setEditing(true)} title={editing ? undefined : 'Double-click to edit · ✕ to remove'}>
        {editing ? (
          <input
            ref={input}
            className="wk-habit-edit"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => commit(draft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit(draft);
              if (e.key === 'Escape') setEditing(false);
            }}
          />
        ) : (
          <span className="t">{title || '…'}</span>
        )}
        {streak !== undefined && streak > 0 && !editing && (
          <span className="streak" title={`${streak}-day streak`}>
            <Flame on size={1} /> {streak}
          </span>
        )}
        {!editing && (
          <button type="button" className="wk-habit-x" title="Remove" onClick={onDelete}>
            ✕
          </button>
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
