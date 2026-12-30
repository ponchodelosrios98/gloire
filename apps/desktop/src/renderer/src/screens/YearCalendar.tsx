import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react';
import { motion } from 'framer-motion';
import {
  MONTHS,
  MONTH_SHORT,
  MONTH_LONG,
  QUARTERS,
  WEEKDAY_INITIALS,
  daysInMonth,
  makeDayKey,
  splitDayKey,
  weekdayOf,
  isWeekend,
  quarterLabel,
  quarterOf,
  anchorDay,
  dayKey,
  addDays,
  daysBetween,
  daysLeftInYear,
  yearRange,
  segmentsForRange,
  layoutMonthLanes,
  planStickies,
  goalsInQuarter,
  goalColor,
  milestonesOf,
  nextMilestone,
  nextAdventure,
  habitsInQuarter,
  newId,
  type CalendarSegment,
  type CalendarSticky,
  type Month,
  type Quarter,
  type PlanGoal,
  type PlanState,
  type PostItColor,
} from '@gloire/core';
import { useStore } from '../lib/store';
import { useUi } from '../lib/uiStore';
import { useDrag, type DropTarget } from '../lib/dnd';
import { useElementSize } from '../lib/useElementSize';
import { useNow } from '../lib/useNow';
import { IDLE_QUOTES } from '../lib/quotes';
import { px } from '../lib/text';
import { sfx } from '../lib/sfx';
import { PostIt } from '../components/PostIt';
import { Popover } from '../components/Popover';
import { ColorDots } from '../components/ColorDots';
import { SpeechBubble } from '../components/SpeechBubble';
import { EditableLabel } from '../components/EditableLabel';
import { Napoleon, Flag } from '../components/Sprite';

const HDR = 20; // day header height inside a month row
const LANE = 16; // sticky lane height
const LANE_CUR = 26; // lane height in the current month (bigger paper, readable titles)
const CUR_EXT = 5; // short stickies in the current month are drawn this many cells wide so the title fits
const clamp = (min: number, v: number, max: number) => Math.max(min, Math.min(max, v));

/** Shift a range by `delta` days, keeping the whole range inside the plan year. */
function shiftRange(start: string, end: string, delta: number, year: number) {
  const yr = yearRange(year);
  let s = addDays(start, delta);
  let e = addDays(end, delta);
  const under = daysBetween(s, yr.start); // >0 when s is before Jan 1
  if (under > 0) {
    s = addDays(s, under);
    e = addDays(e, under);
  }
  const over = daysBetween(yr.end, e); // >0 when e is after Dec 31
  if (over > 0) {
    s = addDays(s, -over);
    e = addDays(e, -over);
  }
  return { start: s, end: e };
}

const fmtDay = (key: string) => {
  const { month, day } = splitDayKey(key);
  return `${day} ${MONTH_SHORT[month - 1]}`;
};
const fmtRange = (start: string, end: string) => (start === end ? fmtDay(start) : `${fmtDay(start)} – ${fmtDay(end)}`);

export function YearCalendar() {
  const plan = useStore((s) => s.plan);
  const now = useNow();
  return (
    <div className="year-screen">
      <Dispatch plan={plan} now={now} />
      <CalendarPoster plan={plan} now={now} />
    </div>
  );
}

/* ------------------------------------------------------------------ dispatch strip */

function Dispatch({ plan, now }: { plan: PlanState; now: Date }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const setView = useStore((s) => s.setView);
  const today = dayKey(now);
  const inYear = splitDayKey(today).year === plan.year;
  const anchor = anchorDay(plan.year, now);
  const { month } = splitDayKey(anchor);
  const yr = yearRange(plan.year);
  const habits = habitsInQuarter(plan, quarterOf(month));
  const battle = nextMilestone(plan, month);
  const adventure = nextAdventure(plan, inYear ? today : yr.start);
  const goalOf = (id: string) => plan.goals.find((g) => g.id === id)?.title ?? '';

  let yearLine: React.ReactNode;
  if (now.getFullYear() < plan.year) yearLine = <>campaign starts in <b>{daysBetween(today, yr.start)}</b> days</>;
  else if (now.getFullYear() > plan.year) yearLine = <>campaign over</>;
  else yearLine = <><b>{daysLeftInYear(plan.year, today)}</b> days left in {plan.year}</>;

  return (
    <div className="dispatch">
      <div className="clip" />
      <div className="dsp-nap">
        <Napoleon size={2} mode="idle" />
        <SpeechBubble lines={IDLE_QUOTES} small />
      </div>
      <div className="dsp-stats">
        <div className="dsp-stat">
          <div className="k">{px('TODAY')}</div>
          <div className="v">{now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div>
        </div>
        <div className="dsp-stat">
          <div className="k">{px('THE YEAR')}</div>
          <div className="v">{yearLine}</div>
          <div className="ybar" aria-hidden>
            {MONTHS.map((m) => (
              <i key={m} className={inYear && m <= month ? 'on' : ''} />
            ))}
          </div>
        </div>
        <div className="dsp-stat" style={{ cursor: 'pointer' }} onClick={() => setView('warroom')} title="Open the War Room">
          <div className="k">{px('NEXT BATTLE')}</div>
          <div className="v">{battle ? <>{battle.title} <span style={{ opacity: 0.6 }}>· {MONTH_SHORT[battle.month - 1]}</span></> : <i style={{ opacity: 0.6 }}>no battles planned</i>}</div>
          {battle && <div className="k" style={{ marginTop: 3 }}>{px(goalOf(battle.goalId).toUpperCase())}</div>}
        </div>
        <div className="dsp-stat" style={{ cursor: 'pointer' }} onClick={() => setView('drills')} title="Open Drills">
          <div className="k">{px('NEXT ADVENTURE')}</div>
          <div className="v">{adventure ? <>🥳 {adventure.title} {adventure.start && adventure.end && <span style={{ opacity: 0.6 }}>· {fmtRange(adventure.start, adventure.end)}</span>}</> : <i style={{ opacity: 0.7 }}>No adventure planned — Sire?</i>}</div>
        </div>
      </div>
      <div className="dsp-habits">
        <div className="k">{px(`DRILLS · Q${quarterOf(month)}`)}</div>
        {habits.length === 0 && <span style={{ fontSize: 13, color: 'var(--ink)', opacity: 0.7 }}>no habits this quarter</span>}
        <div className="chip-row">
          {habits.slice(0, 4).map((h) => {
            const on = !!h.checks[today];
            return (
              <button key={h.id} type="button" className={`chip ${on ? 'on' : ''}`} disabled={!inYear} title={inYear ? (on ? 'Uncheck today' : 'Check in for today') : `Drills begin on Jan 1, ${plan.year}`} onClick={() => void dispatchPlan({ type: 'habit.check', id: h.id, day: today, checked: !on })}>
                <span className={`pbox ${on ? 'on' : ''}`}>{on ? '✓' : ''}</span>
                {h.title}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the poster */

interface PlacedSeg extends CalendarSegment {
  sticky: CalendarSticky;
  /** first cell the paper is drawn over (≤ fromDay in the current month) */
  visFrom: number;
  /** cells the paper is drawn over (≥ the real span in the current month) */
  visLen: number;
  /** segment sits in the current month: taller lane, bigger type */
  cur: boolean;
}
interface Preview {
  id: string;
  start: string;
  end: string;
}
interface Open {
  id: string;
  anchor: DOMRect;
  isNew: boolean;
}

function CalendarPoster({ plan, now }: { plan: PlanState; now: Date }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const setView = useStore((s) => s.setView);
  const setHighlight = useUi((s) => s.setHighlight);
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; sticky: CalendarSticky } | null>(null);
  const year = plan.year;
  const today = dayKey(now);
  const anchor = anchorDay(year, now);

  const w = width || 1100;
  const gutter = clamp(180, Math.round(w * 0.18), 240);
  const cell = clamp(24, Math.floor((w - 40 - 40 - gutter) / 31), 40);

  const stickies = useMemo(() => planStickies(plan), [plan]);
  const curMonth = splitDayKey(anchor).month as Month;
  const bigMonths = useUi((s) => s.bigMonths);
  const toggleMonth = useUi((s) => s.toggleMonth);
  const big = bigMonths ?? [curMonth];
  const bigKey = big.join(',');
  const isBig = (m: number) => big.includes(m);

  // Visual extent of a segment: in the current month short stickies are stretched so their titles read.
  // Papers that would run past the end of the month stretch to the left instead.
  const visualRange = (seg: CalendarSegment): { from: number; to: number } => {
    if (!isBig(seg.month)) return { from: seg.fromDay, to: seg.toDay };
    const dim = daysInMonth(year, seg.month);
    const to = Math.min(Math.max(seg.toDay, seg.fromDay + CUR_EXT - 1), dim);
    const from = Math.max(1, Math.min(seg.fromDay, to - CUR_EXT + 1));
    return { from, to };
  };

  // Committed layout only: lanes and row heights never change while a sticky is being dragged.
  const { segs: laid, lanes } = useMemo(() => {
    const byMonth = new Map<Month, { seg: CalendarSegment; sticky: CalendarSticky }[]>();
    for (const st of stickies) {
      for (const seg of segmentsForRange(st.id, st.start, st.end, year)) {
        const list = byMonth.get(seg.month) ?? [];
        list.push({ seg, sticky: st });
        byMonth.set(seg.month, list);
      }
    }
    const lanes: Record<number, number> = {};
    const segs: PlacedSeg[] = [];
    for (const m of MONTHS) {
      const list = byMonth.get(m) ?? [];
      // pack by the drawn extent so stretched papers never overlap
      const packed = layoutMonthLanes(list.map(({ seg }) => { const v = visualRange(seg); return { ...seg, fromDay: v.from, toDay: v.to }; }));
      lanes[m] = packed.lanes;
      for (const p of packed.segments) {
        const { seg, sticky } = list.find((x) => x.seg.id === p.id)!;
        segs.push({ ...seg, lane: p.lane, sticky, visFrom: p.fromDay, visLen: p.toDay - p.fromDay + 1, cur: isBig(m) });
      }
    }
    return { segs, lanes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stickies, year, bigKey]);

  // While dragging or stretching, only the previewed sticky moves: it floats on the first lane that is free
  // of the other committed papers (or a new lane under them) and nothing else is re-laid.
  const segs = useMemo(() => {
    if (!preview) return laid;
    const others = laid.filter((s) => s.id !== preview.id);
    const st = stickies.find((s) => s.id === preview.id);
    if (!st) return laid;
    const mine: PlacedSeg[] = segmentsForRange(st.id, preview.start, preview.end, year).map((seg) => {
      const v = visualRange(seg);
      const taken = new Set(others.filter((o) => o.month === seg.month && o.visFrom <= v.to && o.visFrom + o.visLen - 1 >= v.from).map((o) => o.lane));
      let lane = 0;
      while (taken.has(lane)) lane++;
      return { ...seg, lane, sticky: st, visFrom: v.from, visLen: v.to - v.from + 1, cur: isBig(seg.month) };
    });
    return [...others, ...mine];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laid, preview, stickies, year, bigKey]);

  const setPreviewIfChanged = (p: Preview | null) =>
    setPreview((cur) => (cur === p || (cur && p && cur.id === p.id && cur.start === p.start && cur.end === p.end) ? cur : p));

  // The whole year fits the window when lanes allow; busy months grow and the poster scrolls.
  // Expanded months (the current one by default; click a month name to toggle) are the tallest rows.
  const base = clamp(HDR + LANE + 4, Math.floor(((height || 600) - 96) / 12), 60);
  const rows = MONTHS.map((m) => {
    if (isBig(m)) return Math.max(Math.round(base * 1.8), HDR + Math.max(2, lanes[m] ?? 0) * LANE_CUR + 8);
    return Math.max(base, HDR + (lanes[m] ?? 0) * LANE + 4);
  });
  const gridStyle = {
    gridTemplateColumns: `40px repeat(31, ${cell}px) ${gutter}px`,
    gridTemplateRows: `auto ${rows.map((r) => `${r}px`).join(' ')}`,
    '--cell': `${cell}px`,
    '--hdr': `${HDR}px`,
    '--lane': `${LANE}px`,
    '--lane-cur': `${LANE_CUR}px`,
  } as CSSProperties;

  const openSticky = (id: string, anchorRect: DOMRect, isNew = false) => setOpen({ id, anchor: anchorRect, isNew });

  const onCellClick = (key: string, e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.detail > 1) return;
    if (open) return; // closing a popover must not plant a new note
    const id = newId();
    void dispatchPlan({ type: 'note.add', id, title: '', start: key, end: key, color: 'yellow' });
    sfx.click();
    openSticky(id, e.currentTarget.getBoundingClientRect(), true);
  };

  const commitRange = (st: CalendarSticky, start: string, end: string) => {
    if (start === st.start && end === st.end) return;
    if (st.kind === 'note') void dispatchPlan({ type: 'note.move', id: st.id, start, end });
    else if (st.kind === 'adventure') void dispatchPlan({ type: 'adventure.update', id: st.id, patch: { start, end } });
    else if (st.kind === 'goal') void dispatchPlan({ type: 'goal.update', id: st.id, patch: { day: start } });
    else void dispatchPlan({ type: 'milestone.update', id: st.id, patch: { day: start } });
  };

  const openSt = open ? stickies.find((s) => s.id === open.id) : null;
  // the sticky of a freshly created note exists optimistically; if the dispatch was rejected it is gone → close
  useEffect(() => {
    if (open && !openSt) setOpen(null);
  }, [open, openSt]);
  // a hovered sticky that vanishes (deleted, reset, moved off the calendar) never fires mouseleave
  useEffect(() => {
    if (tip && !stickies.some((s) => s.id === tip.sticky.id)) setTip(null);
  }, [tip, stickies]);

  return (
    <div className="cal-scroll" ref={ref}>
      <div className="poster cal" style={gridStyle}>
        <i className="pin tl" />
        <i className="pin tr" />
        <i className="pin bl" />
        <i className="pin br" />
        <div className="poster-head">
          <h1>THE YEAR</h1>
          <div className="q">
            <EditableLabel value={plan.quote} onCommit={(q) => void dispatchPlan({ type: 'plan.setQuote', quote: q })} placeholder="A motto for the year" />
          </div>
          <div className="yr">{year}</div>
        </div>

        {MONTHS.map((m) => (
          <div
            key={`l${m}`}
            className={`mlabel ${isBig(m) ? 'big' : ''} ${m === curMonth ? 'cur' : ''}`}
            style={{ gridRow: m + 1 }}
            role="button"
            tabIndex={0}
            title={`${MONTH_LONG[m - 1]} · click to ${isBig(m) ? 'collapse' : 'expand'}`}
            onClick={() => (toggleMonth(m, curMonth), sfx.click())}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggleMonth(m, curMonth))}
          >
            {MONTH_SHORT[m - 1]}
          </div>
        ))}

        {MONTHS.map((m) => {
          const dim = daysInMonth(year, m);
          return Array.from({ length: 31 }, (_, i) => {
            const d = i + 1;
            const style = { gridColumn: d + 1, gridRow: m + 1 };
            if (d > dim) return <div key={`${m}-${d}`} className="dcell void" style={style} aria-hidden />;
            const key = makeDayKey(year, m, d);
            const past = daysBetween(key, today) > 0;
            const cls = ['dcell', isWeekend(key) ? 'we' : '', past ? 'past' : '', key === today ? 'today' : '', isBig(m) ? 'big' : ''].join(' ');
            return (
              <div key={key} className={cls} style={style} data-drop="day" data-day={key} onClick={(e) => onCellClick(key, e)} title={`${WEEKDAY_INITIALS[weekdayOf(key)]} ${d} ${MONTH_LONG[m - 1]} · click to add a post-it`}>
                <div className="wd">{WEEKDAY_INITIALS[weekdayOf(key)]}</div>
                <div className="dn">{d}</div>
              </div>
            );
          });
        })}

        {segs.map((seg) => (
          <Sticky
            key={`${seg.id}-${seg.month}`}
            seg={seg}
            year={year}
            previewing={preview?.id === seg.id}
            onPreview={setPreviewIfChanged}
            onCommit={(start, end) => {
              setPreview(null);
              commitRange(seg.sticky, start, end);
            }}
            onOpen={(rect) => {
              if (seg.sticky.kind === 'milestone' || seg.sticky.kind === 'goal') {
                const goalId = seg.sticky.kind === 'goal' ? seg.id : (plan.milestones.find((x) => x.id === seg.id)?.goalId ?? null);
                setHighlight(goalId);
                setView('warroom');
                return;
              }
              openSticky(seg.id, rect);
            }}
            onDelete={() => {
              const st = seg.sticky;
              if (st.kind === 'note') void dispatchPlan({ type: 'note.delete', id: st.id });
              else if (st.kind === 'adventure') void dispatchPlan({ type: 'adventure.update', id: st.id, patch: { start: null, end: null } });
              else if (st.kind === 'goal') void dispatchPlan({ type: 'goal.update', id: st.id, patch: { day: null } });
              else void dispatchPlan({ type: 'milestone.update', id: st.id, patch: { day: null } });
            }}
            onTip={(x, y) => setTip(x < 0 ? null : { x, y, sticky: seg.sticky })}
          />
        ))}

        <TodayMarker anchor={anchor} />

        {QUARTERS.map((q) => (
          <QuarterGutter key={q} q={q} plan={plan} onOpen={(goalId) => (setHighlight(goalId), setView('warroom'))} />
        ))}
      </div>

      {tip && (
        <div className="cal-tip" style={{ left: tip.x + 12, top: tip.y + 14 }}>
          {tip.sticky.title || <i>untitled</i>}
          <div className="d">
            {px(tip.sticky.kind === 'goal' ? 'GOAL · TARGET DATE' : tip.sticky.kind === 'milestone' ? 'BATTLE' : tip.sticky.kind.toUpperCase())} · {fmtRange(tip.sticky.start, tip.sticky.end)}
            {tip.sticky.done ? ' · DONE' : ''}
          </div>
        </div>
      )}

      {open && openSt && (
        <StickyPopover
          sticky={openSt}
          anchor={open.anchor}
          isNew={open.isNew}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ one calendar segment */

function Sticky({ seg, year, previewing, onPreview, onCommit, onOpen, onDelete, onTip }: { seg: PlacedSeg; year: number; previewing: boolean; onPreview: (p: Preview | null) => void; onCommit: (start: string, end: string) => void; onOpen: (rect: DOMRect) => void; onDelete: () => void; onTip: (x: number, y: number) => void }) {
  const st = seg.sticky;
  const len = seg.toDay - seg.fromDay + 1;
  const vis = seg.visLen;
  const laneH = seg.cur ? LANE_CUR : LANE;
  const resizable = st.kind !== 'milestone' && st.kind !== 'goal';
  const tipTimer = useRef<number | null>(null);

  const moveFrom = (grab: DropTarget | null, t: DropTarget | null) => {
    if (!grab || grab.kind !== 'day' || !t || t.kind !== 'day') return null;
    return shiftRange(st.start, st.end, daysBetween(grab.day, t.day), year);
  };
  const { dragProps, dragged } = useDrag<CalendarSticky>({
    data: st,
    kind: 'sticky',
    accepts: ['day'],
    onStart: () => onTip(-1, -1),
    onOver: (t, grab) => {
      const r = moveFrom(grab, t);
      onPreview(r ? { id: st.id, ...r } : null);
    },
    onDrop: (t, _d, grab) => {
      const r = moveFrom(grab, t);
      if (r) {
        onCommit(r.start, r.end);
        sfx.click();
      } else onPreview(null);
    },
    onCancel: () => onPreview(null),
  });
  const left = useDrag<null>({
    data: null,
    kind: 'resize',
    accepts: ['day'],
    ghost: false,
    onOver: (t) => {
      if (!t || t.kind !== 'day') return onPreview(null);
      onPreview({ id: st.id, start: daysBetween(t.day, st.end) < 0 ? st.end : t.day, end: st.end });
    },
    onDrop: (t) => {
      if (!t || t.kind !== 'day') return onPreview(null);
      onCommit(daysBetween(t.day, st.end) < 0 ? st.end : t.day, st.end);
    },
    onCancel: () => onPreview(null),
  });
  const right = useDrag<null>({
    data: null,
    kind: 'resize',
    accepts: ['day'],
    ghost: false,
    onOver: (t) => {
      if (!t || t.kind !== 'day') return onPreview(null);
      onPreview({ id: st.id, start: st.start, end: daysBetween(st.start, t.day) < 0 ? st.start : t.day });
    },
    onDrop: (t) => {
      if (!t || t.kind !== 'day') return onPreview(null);
      onCommit(st.start, daysBetween(st.start, t.day) < 0 ? st.start : t.day);
    },
    onCancel: () => onPreview(null),
  });

  const badge = st.kind === 'goal' ? '🚀🎉' : st.kind === 'adventure' ? '🥳' : '';
  let text: string;
  if (vis >= 3) text = badge ? `${badge} ${st.title}` : st.title;
  else if (vis === 2) text = badge ? `${badge.slice(0, 2)} ${st.title.slice(0, 3)}…` : st.title.length > 6 ? st.title.slice(0, 5) + '…' : st.title;
  else if (st.kind === 'goal') text = '🚀';
  else if (st.kind === 'adventure') text = '🥳';
  else {
    // two initials from the words that start with a letter or digit (emoji and punctuation are skipped; no split surrogates)
    const initials = st.title
      .trim()
      .split(/\s+/)
      .map((w) => Array.from(w)[0] ?? '')
      .filter((c) => /[\p{L}\p{N}$]/u.test(c));
    text = initials.length >= 2 ? (initials[0]! + initials[1]!).toUpperCase() : Array.from(st.title.replace(/\s+/g, '')).slice(0, 2).join('').toUpperCase();
  }

  const extL = seg.visFrom < seg.fromDay; // stretched leftwards: the pin marks the real day on the right
  const cls = ['sticky', st.kind, seg.isStart ? 'first' : '', seg.isEnd ? 'last' : '', vis === 1 ? 'one' : '', seg.cur ? 'big' : '', vis > len ? (extL ? 'ext ext-l' : 'ext') : '', previewing ? 'preview' : ''].join(' ');
  const style: CSSProperties = {
    gridColumn: `${seg.visFrom + 1} / span ${vis}`,
    gridRow: seg.month + 1,
    marginTop: HDR + seg.lane * laneH,
    height: laneH - (seg.cur ? 4 : 2),
    alignSelf: 'start',
  };

  const keyMove = (delta: number, resize: boolean) => {
    if (resize) {
      if (!resizable) return;
      const end = addDays(st.end, delta);
      if (daysBetween(st.start, end) < 0 || daysBetween(end, yearRange(year).end) < 0) return;
      onCommit(st.start, end);
    } else {
      const r = shiftRange(st.start, st.end, delta, year);
      onCommit(r.start, r.end);
    }
  };

  return (
    <motion.div layout={!previewing} transition={{ type: 'spring', stiffness: 500, damping: 36 }} className={cls} style={style} data-item data-id={st.id} tabIndex={0}
      {...dragProps}
      onClick={(e) => {
        if (dragged.current) return;
        e.stopPropagation();
        onOpen(e.currentTarget.getBoundingClientRect());
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(e.currentTarget.getBoundingClientRect());
        else if (e.key === 'Delete' || e.key === 'Backspace') onDelete();
        else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault();
          keyMove(e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey);
        } else return;
        e.stopPropagation();
      }}
      onMouseEnter={(e) => {
        const { clientX: x, clientY: y } = e;
        tipTimer.current = window.setTimeout(() => onTip(x, y), 250);
      }}
      onMouseMove={(e) => {
        if (tipTimer.current !== null) return;
        onTip(e.clientX, e.clientY);
      }}
      onMouseLeave={() => {
        if (tipTimer.current !== null) clearTimeout(tipTimer.current);
        tipTimer.current = null;
        onTip(-1, -1);
      }}
      title={undefined}
    >
      <PostIt id={st.id} color={st.color} size="sm" text={text} done={st.done} rotate={false} className="sticky-paper" />
      {resizable && seg.isStart && <i className="sticky-h l" title="Drag to stretch" onPointerDown={(e) => (e.stopPropagation(), left.dragProps.onPointerDown(e))} onClick={(e) => e.stopPropagation()} />}
      {resizable && seg.isEnd && <i className="sticky-h r" title="Drag to stretch" onPointerDown={(e) => (e.stopPropagation(), right.dragProps.onPointerDown(e))} onClick={(e) => e.stopPropagation()} />}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ popover for a calendar sticky */

function StickyPopover({ sticky, anchor, isNew, onClose }: { sticky: CalendarSticky; anchor: DOMRect; isNew: boolean; onClose: () => void }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const setView = useStore((s) => s.setView);
  const [title, setTitle] = useState(sticky.title);
  const committed = useRef(false);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    const t = title.trim();
    if (!t) {
      if (isNew || sticky.kind === 'note') void dispatchPlan({ type: 'note.delete', id: sticky.id });
    } else if (t !== sticky.title) {
      if (sticky.kind === 'note') void dispatchPlan({ type: 'note.update', id: sticky.id, patch: { title: t } });
      else if (sticky.kind === 'adventure') void dispatchPlan({ type: 'adventure.update', id: sticky.id, patch: { title: t } });
    }
    onClose();
  };
  const setColor = (c: PostItColor) => {
    if (sticky.kind === 'note') void dispatchPlan({ type: 'note.update', id: sticky.id, patch: { color: c } });
    else if (sticky.kind === 'adventure') void dispatchPlan({ type: 'adventure.update', id: sticky.id, patch: { color: c } });
  };

  return (
    <Popover anchor={anchor} onClose={commit} width={280}>
      <label>{px(sticky.kind === 'adventure' ? 'MINI ADVENTURE' : 'POST-IT')} · {fmtRange(sticky.start, sticky.end)}</label>
      <input
        type="text"
        autoFocus
        value={title}
        placeholder={sticky.kind === 'adventure' ? 'Where to, Sire?' : 'What happens here?'}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') {
            if (isNew) setTitle('');
            setTimeout(commit, 0);
          }
        }}
      />
      <ColorDots value={sticky.color} onChange={setColor} />
      <div className="pop-row">
        {sticky.kind === 'note' && (
          <button type="button" className="wbtn sm" onClick={() => (committed.current = true, void dispatchPlan({ type: 'note.toAdventure', id: sticky.id }), onClose())}>
            Make it an adventure
          </button>
        )}
        {sticky.kind === 'adventure' && (
          <>
            <button type="button" className="wbtn sm" onClick={() => (commit(), setView('drills'))}>
              Open in Drills
            </button>
            <button type="button" className="wbtn sm" onClick={() => (committed.current = true, void dispatchPlan({ type: 'adventure.update', id: sticky.id, patch: { start: null, end: null } }), onClose())}>
              Take off the calendar
            </button>
          </>
        )}
        {sticky.kind === 'note' && (
          <button type="button" className="wbtn sm danger" onClick={() => (committed.current = true, void dispatchPlan({ type: 'note.delete', id: sticky.id }), onClose())}>
            Tear off
          </button>
        )}
      </div>
      <div className="hint">Drag to move · drag the edges to stretch · Alt+←/→ nudges a day</div>
    </Popover>
  );
}

/* ------------------------------------------------------------------ Napoleon on today */

function TodayMarker({ anchor }: { anchor: string }) {
  const { month, day } = splitDayKey(anchor);
  const col = day + 1;
  const [marching, setMarching] = useState(true);
  const [c, setC] = useState(Math.max(2, col - 3));
  useEffect(() => {
    setMarching(true);
    setC(Math.max(2, col - 3));
    const a = setTimeout(() => setC(col), 30);
    const b = setTimeout(() => setMarching(false), 1250);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [anchor, col]);
  return (
    <motion.div layout transition={{ duration: 1.2, ease: 'linear' }} className="today-marker" style={{ gridColumn: c, gridRow: month + 1, position: 'relative' }} aria-label="today">
      <span className="today-tag" style={{ top: -10, right: 'auto', left: '50%', transform: 'translateX(-50%)' }}>
        {px('TODAY')}
      </span>
      <Napoleon size={2} mode={marching ? 'march' : 'idle'} />
    </motion.div>
  );
}

/* ------------------------------------------------------------------ quarter gutter */

function QuarterGutter({ q, plan, onOpen }: { q: Quarter; plan: PlanState; onOpen: (goalId: string | null) => void }) {
  const goals = goalsInQuarter(plan, q);
  const MAX = 6;
  return (
    <div className="qg" style={{ gridColumn: 33, gridRow: `${3 * q - 1} / span 3` }} onClick={() => onOpen(null)} title="Open the War Room">
      <div className="qg-h">{px(`Q${q} · ${quarterLabel(q).toUpperCase()}`)}</div>
      {goals.length === 0 && <div className="qg-empty">+ set a goal for Q{q}</div>}
      {goals.slice(0, MAX).map((g) => (
        <GutterGoal key={g.id} goal={g} plan={plan} onOpen={() => onOpen(g.id)} />
      ))}
      {goals.length > MAX && <div className="qg-more">{px(`+${goals.length - MAX} MORE`)}</div>}
    </div>
  );
}

/** One goal in the quarter gutter: tick it off, drag it onto a day to set its target date, click to open it. */
function GutterGoal({ goal: g, plan, onOpen }: { goal: PlanGoal; plan: PlanState; onOpen: () => void }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const ms = milestonesOf(plan, g.id);
  const done = ms.filter((m) => m.done).length;
  const color = goalColor(plan, g);
  const { dragProps, dragged } = useDrag<PlanGoal>({
    data: g,
    kind: 'goal-date',
    accepts: ['day'],
    onDrop: (t) => {
      if (!t || t.kind !== 'day') return;
      void dispatchPlan({ type: 'goal.update', id: g.id, patch: { day: t.day } });
      sfx.stick();
    },
  });
  return (
    <div
      className={`qg-goal ${g.done ? 'done' : ''}`}
      style={{ '--pi': `var(--pi-${color})`, '--pi-ink': `var(--pi-${color}-ink)` } as CSSProperties}
      {...dragProps}
      onClick={(e) => {
        e.stopPropagation();
        if (dragged.current) return;
        onOpen();
      }}
      title={`${g.title}${ms.length ? ` · ${done}/${ms.length} battles` : ''}${g.day ? ` · by ${fmtDay(g.day)}` : ''} · drag onto a day to set the target date`}
    >
      <button
        type="button"
        className={`box ${g.done ? 'on' : ''}`}
        title={g.done ? 'Undo' : 'Mark the goal as achieved'}
        onClick={(e) => {
          e.stopPropagation();
          void dispatchPlan({ type: 'goal.setDone', id: g.id, done: !g.done });
        }}
      >
        {g.done ? '✓' : ''}
      </button>
      <span className="t">🚀 {g.title}</span>
      {g.done ? <Flag size={1} /> : ms.length > 0 ? <span className="n">{px(`${done}/${ms.length}`)}</span> : <span />}
    </div>
  );
}
