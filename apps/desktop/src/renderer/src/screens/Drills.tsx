import { useState, type CSSProperties } from 'react';
import {
  QUARTERS,
  MONTH_SHORT,
  WEEKDAY_INITIALS,
  splitDayKey,
  weekdayOf,
  weekOf,
  quarterLabel,
  quarterOf,
  slotForMonth,
  adventureSlots,
  anchorDay,
  dayKey,
  daysBetween,
  yearRange,
  adventuresInSlot,
  habitsInQuarter,
  habitStreak,
  daysClean,
  newId,
  type AdventureSlot,
  type AdventureSlotRange,
  type Quarter,
  type PlanState,
  type PlanAdventure,
  type PlanHabit,
  type PlanAntiHabit,
  ADVENTURE_COLOR,
} from '@gloire/core';
import { useStore } from '../lib/store';
import { useUi } from '../lib/uiStore';
import { useDrag } from '../lib/dnd';
import { useNow } from '../lib/useNow';
import { QUIPS } from '../lib/quotes';
import { px } from '../lib/text';
import { sfx } from '../lib/sfx';
import { PostIt } from '../components/PostIt';
import { Popover } from '../components/Popover';
import { SpeechBubble } from '../components/SpeechBubble';
import { Napoleon, Flame } from '../components/Sprite';

const fmtDay = (key: string) => {
  const { month, day } = splitDayKey(key);
  return `${day} ${MONTH_SHORT[month - 1]}`;
};

export function Drills() {
  const plan = useStore((s) => s.plan);
  const now = useNow();
  const today = dayKey(now);
  const anchor = anchorDay(plan.year, now);
  const { month } = splitDayKey(anchor);
  const inYear = splitDayKey(today).year === plan.year;
  return (
    <div className="drills">
      <div className="wall-h">
        <div className="tag">{px('DRILLS')}</div>
        <div className="sub">Mini adventures · winning habits · the NOT to-do list</div>
      </div>
      <AdventureSlots plan={plan} curSlot={slotForMonth(month)} />
      <HabitBoard plan={plan} curQuarter={quarterOf(month)} today={today} inYear={inYear} />
      <AntiHabits plan={plan} today={today} />
    </div>
  );
}

/* ------------------------------------------------------------------ mini adventures */

function AdventureSlots({ plan, curSlot }: { plan: PlanState; curSlot: AdventureSlot }) {
  const slots = adventureSlots(plan.year);
  return (
    <section>
      <div className="wall-h" style={{ margin: '4px 4px 10px' }}>
        <div className="sub" style={{ fontSize: 19 }}>MINI ADVENTURES · one every eight weeks</div>
      </div>
      <div className="tickets">
        {slots.map((s) => (
          <Ticket key={s.index} slot={s} plan={plan} cur={s.index === curSlot} />
        ))}
      </div>
    </section>
  );
}

function Ticket({ slot, plan, cur }: { slot: AdventureSlotRange; plan: PlanState; cur: boolean }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const setEditing = useUi((s) => s.setEditing);
  const over = useUi((s) => (s.dragKind === 'adventure' && s.dndOver?.kind === 'slot' && s.dndOver.slot === slot.index ? s.dndOver.index : null));
  const advs = adventuresInSlot(plan, slot.index);
  const add = () => {
    const id = newId();
    void dispatchPlan({ type: 'adventure.add', id, title: '', slot: slot.index, color: ADVENTURE_COLOR });
    setEditing(id);
    sfx.click();
  };
  return (
    <div className={`ticket ${cur ? 'cur' : ''}`} data-drop="slot" data-slot={slot.index}>
      <div className="ticket-h">
        {px(`SLOT ${slot.index + 1} · ${slot.label}`)}
        <span>{advs.length === 0 ? 'no plans' : advs.filter((a) => a.done).length + '/' + advs.length + ' done'}</span>
      </div>
      {advs.length === 0 ? (
        <div className="ticket-empty">
          <Napoleon size={2} />
          <SpeechBubble lines={QUIPS.emptySlot} small interval={9000} />
        </div>
      ) : (
        advs.map((a, i) => (
          <div key={a.id} style={{ display: 'contents' }}>
            {over === i && <div className="ins" />}
            <AdventureCard a={a} plan={plan} slot={slot} />
          </div>
        ))
      )}
      {over !== null && over >= advs.length && <div className="ins" />}
      <button type="button" className={`ghost-add ${advs.length ? 'sm' : ''}`} onClick={add}>
        {advs.length ? '+ another' : '+ Plan one, Sire'}
      </button>
    </div>
  );
}

function AdventureCard({ a, plan, slot }: { a: PlanAdventure; plan: PlanState; slot: AdventureSlotRange }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const editingId = useUi((s) => s.editingId);
  const setEditing = useUi((s) => s.setEditing);
  const [dates, setDates] = useState<DOMRect | null>(null);
  const [start, setStart] = useState(a.start ?? slot.start);
  const [end, setEnd] = useState(a.end ?? a.start ?? slot.start);
  const yr = yearRange(plan.year);
  const { dragProps } = useDrag<PlanAdventure>({
    data: a,
    kind: 'adventure',
    accepts: ['slot'],
    onDrop: (t) => {
      if (!t || t.kind !== 'slot') return;
      void dispatchPlan({ type: 'adventure.move', id: a.id, slot: t.slot, index: t.index });
      sfx.click();
    },
  });
  const saveDates = () => {
    if (!start || !end) return;
    const s = daysBetween(start, end) < 0 ? end : start;
    const e = daysBetween(start, end) < 0 ? start : end;
    void dispatchPlan({ type: 'adventure.update', id: a.id, patch: { start: s, end: e } });
    setDates(null);
  };
  return (
    <PostIt
      id={a.id}
      color={a.color}
      prefix="🥳"
      size="lg"
      tape
      text={a.title}
      placeholder="Where to, Sire?"
      editing={editingId === a.id}
      onEditStart={() => setEditing(a.id)}
      onCommit={(title) => (setEditing(null), void dispatchPlan({ type: 'adventure.update', id: a.id, patch: { title } }))}
      onCancel={() => setEditing(null)}
      onDelete={() => (setEditing(null), void dispatchPlan({ type: 'adventure.delete', id: a.id }))}
      onColor={(color) => void dispatchPlan({ type: 'adventure.update', id: a.id, patch: { color } })}
      done={a.done}
      onToggleDone={() => void dispatchPlan({ type: 'adventure.setDone', id: a.id, done: !a.done })}
      stamp="DONE"
      dragProps={dragProps}
      className="adv"
    >
      <div className="dates">{a.start && a.end ? px(`${fmtDay(a.start)} – ${fmtDay(a.end)}`.toUpperCase()) : px('NOT ON THE CALENDAR YET')}</div>
      <div className="adv-tools">
        <button type="button" className="wbtn sm" data-nodrag onClick={(e) => (e.stopPropagation(), setStart(a.start ?? slot.start), setEnd(a.end ?? a.start ?? slot.start), setDates(e.currentTarget.getBoundingClientRect()))}>
          {a.start ? 'Change dates' : 'Put on the calendar'}
        </button>
        {a.start && (
          <button type="button" className="wbtn sm" data-nodrag onClick={(e) => (e.stopPropagation(), void dispatchPlan({ type: 'adventure.update', id: a.id, patch: { start: null, end: null } }))}>
            Take off
          </button>
        )}
      </div>
      {dates && (
        <Popover anchor={dates} onClose={() => setDates(null)} width={280}>
          <label>{px(`DATES · ${slot.label}`)}</label>
          <div className="pop-row">
            <input type="date" value={start} min={yr.start} max={yr.end} onChange={(e) => setStart(e.target.value)} />
            <input type="date" value={end} min={yr.start} max={yr.end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div className="hint">Dates outside {slot.label} move it to that slot.</div>
          <div className="pop-row">
            <button type="button" className="wbtn sm primary" onClick={saveDates}>
              Put on the calendar
            </button>
            <button type="button" className="wbtn sm" onClick={() => setDates(null)}>
              Cancel
            </button>
          </div>
        </Popover>
      )}
    </PostIt>
  );
}

/* ------------------------------------------------------------------ habits */

function HabitBoard({ plan, curQuarter, today, inYear }: { plan: PlanState; curQuarter: Quarter; today: string; inYear: boolean }) {
  const cols = QUARTERS.map((q) => (q === curQuarter ? '1.4fr' : '1fr')).join(' ');
  return (
    <section>
      <div className="wall-h" style={{ margin: '4px 4px 10px' }}>
        <div className="sub" style={{ fontSize: 19 }}>WINNING HABITS · one check a day, every day</div>
        {!inYear && <div className="sub" style={{ fontSize: 14, opacity: 0.8 }}>· check-ins open on Jan 1, {plan.year}</div>}
      </div>
      <div className="habits-grid" style={{ gridTemplateColumns: cols }}>
        {QUARTERS.map((q) => (
          <HabitColumn key={q} q={q} plan={plan} cur={q === curQuarter} today={today} inYear={inYear} />
        ))}
      </div>
    </section>
  );
}

function HabitColumn({ q, plan, cur, today, inYear }: { q: Quarter; plan: PlanState; cur: boolean; today: string; inYear: boolean }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const setEditing = useUi((s) => s.setEditing);
  const over = useUi((s) => (s.dragKind === 'habit' && s.dndOver?.kind === 'habitcell' && s.dndOver.quarter === q ? s.dndOver.index : null));
  const habits = habitsInQuarter(plan, q);
  const add = () => {
    const id = newId();
    void dispatchPlan({ type: 'habit.add', id, title: '', quarter: q, color: 'green' });
    setEditing(id);
    sfx.click();
  };
  return (
    <div className={`hcol ${cur ? 'cur' : ''}`} data-drop="habitcell" data-q={q}>
      <div className="hcol-h">
        <b>Q{q}</b>
        <span>{quarterLabel(q)}</span>
      </div>
      {habits.length === 0 && cur && <div className="empty" style={{ fontSize: 14, padding: 0 }}>{QUIPS.noHabits[0]}</div>}
      {habits.map((h, i) => (
        <div key={h.id} style={{ display: 'contents' }}>
          {over === i && <div className="ins" />}
          <HabitCard h={h} today={today} inYear={inYear} showWeek={cur} />
        </div>
      ))}
      {over !== null && over >= habits.length && <div className="ins" />}
      <button type="button" className="ghost-add sm" onClick={add}>
        + habit
      </button>
    </div>
  );
}

function HabitCard({ h, today, inYear, showWeek }: { h: PlanHabit; today: string; inYear: boolean; showWeek: boolean }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const editingId = useUi((s) => s.editingId);
  const setEditing = useUi((s) => s.setEditing);
  const streak = habitStreak(h, today);
  const week = weekOf(today);
  const { dragProps } = useDrag<PlanHabit>({
    data: h,
    kind: 'habit',
    accepts: ['habitcell'],
    onDrop: (t) => {
      if (!t || t.kind !== 'habitcell') return;
      void dispatchPlan({ type: 'habit.move', id: h.id, quarter: t.quarter, index: t.index });
      sfx.click();
    },
  });
  return (
    <PostIt
      id={h.id}
      color={h.color}
      size="md"
      tape
      text={h.title}
      placeholder="A drill for the Guard…"
      editing={editingId === h.id}
      onEditStart={() => setEditing(h.id)}
      onCommit={(title) => (setEditing(null), void dispatchPlan({ type: 'habit.update', id: h.id, patch: { title } }))}
      onCancel={() => setEditing(null)}
      onDelete={() => (setEditing(null), void dispatchPlan({ type: 'habit.delete', id: h.id }))}
      onColor={(color) => void dispatchPlan({ type: 'habit.update', id: h.id, patch: { color } })}
      dragProps={dragProps}
      className="habit"
    >
      {streak > 0 && (
        <span className="streak" title={`${streak}-day streak`}>
          <Flame on size={1} /> {streak}
        </span>
      )}
      {showWeek && (
        <div className="weekstrip" data-nodrag>
          {week.map((d) => {
            const on = !!h.checks[d];
            const future = daysBetween(today, d) > 0;
            const disabled = future || !inYear || splitDayKey(d).year !== splitDayKey(today).year;
            return (
              <button key={d} type="button" className={`${on ? 'on' : ''} ${d === today ? 'today' : ''}`} disabled={disabled} title={`${fmtDay(d)}${on ? ' · checked' : ''}`} onClick={(e) => (e.stopPropagation(), void dispatchPlan({ type: 'habit.check', id: h.id, day: d, checked: !on }))}>
                {WEEKDAY_INITIALS[weekdayOf(d)]}
                <i>{on ? '✓' : ''}</i>
              </button>
            );
          })}
        </div>
      )}
      {!showWeek && <div className="meta" style={{ fontFamily: 'var(--px)', fontSize: 6, opacity: 0.7, marginTop: 8 }}>{px(`${Object.keys(h.checks).length} CHECK-INS`)}</div>}
    </PostIt>
  );
}

/* ------------------------------------------------------------------ NOT to-do */

function AntiHabits({ plan, today }: { plan: PlanState; today: string }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const setEditing = useUi((s) => s.setEditing);
  const list = [...plan.antiHabits].sort((a, b) => a.order - b.order);
  const add = () => {
    const id = newId();
    void dispatchPlan({ type: 'antiHabit.add', id, text: '' });
    setEditing(id);
    sfx.click();
  };
  return (
    <section>
      <div className="drills-h" style={{ margin: '4px 4px 14px' }}>
        <Napoleon size={2} />
        <SpeechBubble lines={QUIPS.notToDo} small interval={10000} />
        <div className="sub" style={{ fontFamily: 'var(--hand-b)', fontSize: 19, color: 'var(--paper)', textShadow: '2px 2px 0 rgba(0,0,0,.35)', marginLeft: 8 }}>
          NOT TO-DO · the things the empire refuses
        </div>
      </div>
      <div className="antis">
        {list.map((n) => (
          <AntiCard key={n.id} n={n} today={today} />
        ))}
        <button type="button" className="ghost-add" style={{ minHeight: 96 }} onClick={add}>
          + NOT to-do
        </button>
      </div>
    </section>
  );
}

function AntiCard({ n, today }: { n: PlanAntiHabit; today: string }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const toast = useStore((s) => s.toast);
  const editingId = useUi((s) => s.editingId);
  const setEditing = useUi((s) => s.setEditing);
  const [confirm, setConfirm] = useState(false);
  const clean = daysClean(n, today);
  const slipped = n.slips.some((s) => s.day === today);
  const confess = () => {
    setConfirm(false);
    void dispatchPlan({ type: 'antiHabit.slip', id: n.id, slipId: newId(), day: today });
    toast(QUIPS.slip[Math.floor(Math.random() * QUIPS.slip.length)]!, true);
  };
  return (
    <PostIt
      id={n.id}
      color="red"
      size="md"
      text={n.text}
      placeholder="Something the Guard will not do…"
      editing={editingId === n.id}
      onEditStart={() => setEditing(n.id)}
      onCommit={(text) => (setEditing(null), void dispatchPlan({ type: 'antiHabit.update', id: n.id, patch: { text } }))}
      onCancel={() => setEditing(null)}
      onDelete={() => (setEditing(null), void dispatchPlan({ type: 'antiHabit.delete', id: n.id }))}
      className="anti"
      style={{ '--rot': `${((n.id.charCodeAt(0) % 5) - 2) * 1.2}deg` } as CSSProperties}
    >
      <div className="anti-days">
        <b>{clean}</b>
        <span>{px(clean === 1 ? 'DAY CLEAN' : 'DAYS CLEAN')}</span>
        {n.slips.length > 0 && <span style={{ marginLeft: 'auto' }}>{px(`${n.slips.length} SLIP${n.slips.length === 1 ? '' : 'S'}`)}</span>}
      </div>
      <div className="confess" data-nodrag>
        {!confirm ? (
          <button type="button" className="wbtn sm" disabled={slipped} title={slipped ? 'Already confessed today' : 'Confess a slip for today'} onClick={(e) => (e.stopPropagation(), setConfirm(true))}>
            {slipped ? 'Confessed today' : 'I slipped…'}
          </button>
        ) : (
          <>
            <span>Confess the slip?</span>
            <button type="button" className="wbtn sm danger" onClick={(e) => (e.stopPropagation(), confess())}>
              Yes
            </button>
            <button type="button" className="wbtn sm" onClick={(e) => (e.stopPropagation(), setConfirm(false))}>
              No
            </button>
          </>
        )}
      </div>
    </PostIt>
  );
}
