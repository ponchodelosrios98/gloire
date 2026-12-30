import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  MONTHS,
  MONTH_SHORT,
  QUARTERS,
  POSTIT_COLORS,
  daysInMonth,
  makeDayKey,
  splitDayKey,
  quarterLabel,
  quarterOf,
  anchorDay,
  yearRange,
  categoriesSorted,
  goalsInCell,
  goalColor,
  milestonesOf,
  milestonesInCell,
  newId,
  type Month,
  type Quarter,
  type PlanState,
  type PlanCategory,
  type PlanGoal,
  type PlanMilestone,
  type PostItColor,
} from '@gloire/core';
import { useStore } from '../lib/store';
import { useUi } from '../lib/uiStore';
import { useDrag } from '../lib/dnd';
import { useNow } from '../lib/useNow';
import { px } from '../lib/text';
import { sfx } from '../lib/sfx';
import { PostIt } from '../components/PostIt';
import { Popover } from '../components/Popover';
import { ColorDots } from '../components/ColorDots';
import { EditableLabel } from '../components/EditableLabel';
import { Burst } from '../components/Burst';
import { Napoleon, Flag } from '../components/Sprite';

const fmtDay = (key: string) => {
  const d = splitDayKey(key);
  return `${d.day} ${MONTH_SHORT[d.month - 1]}`;
};

export function WarRoom() {
  const plan = useStore((s) => s.plan);
  const now = useNow();
  const anchor = anchorDay(plan.year, now);
  const { month } = splitDayKey(anchor);
  return (
    <div className="warroom">
      <div className="wall-h">
        <div className="tag">{px('WAR ROOM')}</div>
        <div className="sub">Campaigns by quarter · battles by month</div>
        <div className="spacer" />
        <div className="sub" style={{ fontSize: 16, opacity: 0.85 }}>
          {plan.goals.filter((g) => g.done).length}/{plan.goals.length} campaigns won · {plan.milestones.filter((m) => m.done).length}/{plan.milestones.length} battles
        </div>
      </div>
      <GoalsBoard plan={plan} curQuarter={quarterOf(month)} />
      <MilestoneGrid plan={plan} curMonth={month} />
    </div>
  );
}

/* ------------------------------------------------------------------ goals board */

function GoalsBoard({ plan, curQuarter }: { plan: PlanState; curQuarter: Quarter }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const cats = categoriesSorted(plan);
  const [newCat, setNewCat] = useState<string | null>(null);

  const addCategory = () => {
    const used = new Set(cats.map((c) => c.color));
    const color = POSTIT_COLORS.find((c) => !used.has(c)) ?? 'yellow';
    const id = newId();
    void dispatchPlan({ type: 'category.add', id, name: 'New category', color });
    setNewCat(id);
    sfx.click();
  };

  return (
    <div className="poster board">
      <i className="pin tl" />
      <i className="pin tr" />
      <div className="gboard" style={{ gridTemplateColumns: `56px repeat(${cats.length}, minmax(200px, 1fr)) 120px` }}>
        <div className="gb-corner" />
        {cats.map((c) => (
          <CategoryHeader key={c.id} cat={c} plan={plan} autoEdit={newCat === c.id} canDelete={cats.length > 1} />
        ))}
        <div className="cat-add">
          <button type="button" className="ghost-add" onClick={addCategory}>
            + CATEGORY
          </button>
        </div>
        {QUARTERS.map((q) => (
          <GoalRow key={q} q={q} cats={cats} plan={plan} cur={q === curQuarter} />
        ))}
      </div>
    </div>
  );
}

function GoalRow({ q, cats, plan, cur }: { q: Quarter; cats: PlanCategory[]; plan: PlanState; cur: boolean }) {
  return (
    <>
      <div className="qlabel">
        <b>Q{q}</b>
        <span>{quarterLabel(q)}</span>
      </div>
      {cats.map((c) => (
        <GoalCell key={c.id} cat={c} q={q} plan={plan} cur={cur} />
      ))}
      <div />
    </>
  );
}

function CategoryHeader({ cat, plan, autoEdit, canDelete }: { cat: PlanCategory; plan: PlanState; autoEdit: boolean; canDelete: boolean }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const [menu, setMenu] = useState<DOMRect | null>(null);
  const [confirm, setConfirm] = useState(false);
  const nGoals = plan.goals.filter((g) => g.categoryId === cat.id).length;
  return (
    <div className="cat-h" style={{ '--pi': `var(--pi-${cat.color})`, '--pi-ink': `var(--pi-${cat.color}-ink)` } as CSSProperties}>
      <EditableLabel value={cat.name} autoEdit={autoEdit} onCommit={(name) => void dispatchPlan({ type: 'category.update', id: cat.id, patch: { name } })} />
      <div className="cat-tools">
        <button type="button" title="Color and options" onClick={(e) => (setConfirm(false), setMenu(e.currentTarget.getBoundingClientRect()))}>
          ⋯
        </button>
      </div>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} width={250}>
          <label>{px('CATEGORY COLOR')}</label>
          <ColorDots value={cat.color} onChange={(color) => void dispatchPlan({ type: 'category.update', id: cat.id, patch: { color } })} />
          <div className="pop-row">
            {!confirm ? (
              <button type="button" className="wbtn sm danger" disabled={!canDelete} title={canDelete ? '' : 'The last category stays'} onClick={() => setConfirm(true)}>
                Tear off category
              </button>
            ) : (
              <>
                <span className="hint">Also tears off {nGoals} goal{nGoals === 1 ? '' : 's'} and their battles.</span>
                <button type="button" className="wbtn sm danger" onClick={() => (setMenu(null), void dispatchPlan({ type: 'category.delete', id: cat.id }))}>
                  Yes, tear it off
                </button>
                <button type="button" className="wbtn sm" onClick={() => setConfirm(false)}>
                  Keep
                </button>
              </>
            )}
          </div>
        </Popover>
      )}
    </div>
  );
}

function GoalCell({ cat, q, plan, cur }: { cat: PlanCategory; q: Quarter; plan: PlanState; cur: boolean }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const setEditing = useUi((s) => s.setEditing);
  const over = useUi((s) => (s.dragKind === 'goal' && s.dndOver?.kind === 'goalcell' && s.dndOver.categoryId === cat.id && s.dndOver.quarter === q ? s.dndOver.index : null));
  const goals = goalsInCell(plan, cat.id, q);
  const add = () => {
    const id = newId();
    void dispatchPlan({ type: 'goal.add', id, categoryId: cat.id, quarter: q, title: '' });
    setEditing(id);
    sfx.click();
  };
  return (
    <div className={`gcell ${cur ? 'cur' : ''}`} data-drop="goalcell" data-cat={cat.id} data-q={q}>
      {goals.map((g, i) => (
        <div key={g.id} style={{ display: 'contents' }}>
          {over === i && <div className="ins" />}
          <GoalCard goal={g} plan={plan} />
        </div>
      ))}
      {over !== null && over >= goals.length && <div className="ins" />}
      <button type="button" className="ghost-add sm" onClick={add}>
        + goal
      </button>
    </div>
  );
}

function GoalCard({ goal, plan }: { goal: PlanGoal; plan: PlanState }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const editingId = useUi((s) => s.editingId);
  const setEditing = useUi((s) => s.setEditing);
  const highlight = useUi((s) => s.highlightGoalId === goal.id);
  const setHighlight = useUi((s) => s.setHighlight);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!highlight) return;
    ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const id = setTimeout(() => setHighlight(null), 2600);
    return () => clearTimeout(id);
  }, [highlight, setHighlight]);

  const ms = milestonesOf(plan, goal.id);
  const done = ms.filter((m) => m.done).length;
  const yr = yearRange(plan.year);
  const [dayDraft, setDayDraft] = useState(goal.day ?? '');
  useEffect(() => setDayDraft(goal.day ?? ''), [goal.day]);
  const setDay = (day: string | null, close: () => void) => {
    if (day && (day < yr.start || day > yr.end)) return;
    void dispatchPlan({ type: 'goal.update', id: goal.id, patch: { day } });
    close();
  };
  const { dragProps } = useDrag<PlanGoal>({
    data: goal,
    kind: 'goal',
    accepts: ['goalcell'],
    onDrop: (t) => {
      if (!t || t.kind !== 'goalcell') return;
      void dispatchPlan({ type: 'goal.move', id: goal.id, categoryId: t.categoryId, quarter: t.quarter, index: t.index });
      sfx.click();
    },
  });
  return (
    <div ref={ref} style={{ display: 'contents' }}>
      <PostIt
        id={goal.id}
        color={goalColor(plan, goal)}
        size="md"
        tape
        text={goal.title}
        prefix="🚀🎉"
        placeholder="A campaign to win this quarter…"
        editing={editingId === goal.id}
        onEditStart={() => setEditing(goal.id)}
        onCommit={(title) => (setEditing(null), void dispatchPlan({ type: 'goal.update', id: goal.id, patch: { title } }))}
        onCancel={() => setEditing(null)}
        onDelete={() => (setEditing(null), void dispatchPlan({ type: 'goal.delete', id: goal.id }))}
        onColor={(color) => void dispatchPlan({ type: 'goal.update', id: goal.id, patch: { color } })}
        done={goal.done}
        onToggleDone={() => void dispatchPlan({ type: 'goal.setDone', id: goal.id, done: !goal.done })}
        stamp="WON"
        dragProps={dragProps}
        className={`goal-card ${highlight ? 'hl' : ''}`}
        title={goal.day ? `Target date: ${fmtDay(goal.day)}` : 'No target date yet · menu → Target date'}
        menu={(close) => (
          <div>
            <label>{px('TARGET DATE · SHOWS ON THE YEAR')}</label>
            <div className="pop-row">
              <input type="date" min={yr.start} max={yr.end} value={dayDraft} onChange={(e) => setDayDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setDay(dayDraft || null, close)} />
              <button type="button" className="wbtn sm" onClick={() => setDay(dayDraft || null, close)}>
                Set
              </button>
              {goal.day && (
                <button type="button" className="wbtn sm" onClick={() => setDay(null, close)}>
                  Take off the calendar
                </button>
              )}
            </div>
            <div className="hint">A date in another quarter moves the goal there.</div>
          </div>
        )}
      >
        <div className="meta">{px(`${ms.length ? `${done}/${ms.length} BATTLES · ` : ''}${goal.day ? `BY ${fmtDay(goal.day).toUpperCase()}` : `Q${goal.quarter}`}`)}</div>
        {goal.done && (
          <span className="flagpin">
            <Flag size={2} />
          </span>
        )}
      </PostIt>
    </div>
  );
}

/* ------------------------------------------------------------------ milestone grid */

function MilestoneGrid({ plan, curMonth }: { plan: PlanState; curMonth: Month }) {
  const cats = categoriesSorted(plan);
  const [cheer, setCheer] = useState(0);
  useEffect(() => {
    if (!cheer) return;
    const id = setTimeout(() => setCheer(0), 1200);
    return () => clearTimeout(id);
  }, [cheer]);
  const goalsByCat = (catId: string) => plan.goals.filter((g) => g.categoryId === catId).sort((a, b) => a.quarter - b.quarter || a.order - b.order);
  return (
    <div className="poster board">
      <i className="pin tl" />
      <i className="pin tr" />
      <div className="mgrid">
        {/* explicit span: with implicit rows, "1 / -1" collapses to the first row and steals a header cell */}
        <div className="mg-cur" style={{ gridColumn: curMonth + 1, gridRow: `1 / ${2 + cats.length + plan.goals.length + (plan.goals.length === 0 ? 1 : 0)}` }} />
        <div className="mg-h0" style={{ gridColumn: 1, gridRow: 1 }}>
          Breaking down the impossible
        </div>
        {MONTHS.map((m) => (
          <div key={m} className={`mg-h ${m === curMonth ? 'cur' : ''}`} style={{ gridColumn: m + 1, gridRow: 1 }}>
            {m === curMonth && (
              <span className="nap">
                <Napoleon size={2} mode={cheer ? 'cheer' : 'idle'} />
              </span>
            )}
            {MONTH_SHORT[m - 1]}
          </div>
        ))}
        {plan.goals.length === 0 && <div className="mg-empty">No campaigns yet. Set a goal above and its battles appear here, month by month.</div>}
        {cats.map((c) => {
          const goals = goalsByCat(c.id);
          if (goals.length === 0) return null;
          return (
            <div key={c.id} style={{ display: 'contents' }}>
              <div className="mg-band">
                <i style={{ '--pi': `var(--pi-${c.color})` } as CSSProperties} />
                {c.name.toUpperCase()}
              </div>
              {goals.map((g) => (
                <div key={g.id} style={{ display: 'contents' }}>
                  <div className={`mg-goal ${g.done ? 'done' : ''}`}>
                    <i className="sw" style={{ '--pi': `var(--pi-${goalColor(plan, g)})` } as CSSProperties} />
                    <span className="t" title={g.title}>
                      🚀 {g.title || <i style={{ opacity: 0.5 }}>untitled</i>}
                    </span>
                    <span className="n">{px(`Q${g.quarter}`)}</span>
                  </div>
                  {MONTHS.map((m) => (
                    <MilestoneCell key={m} goal={g} month={m} plan={plan} onCheck={() => setCheer((x) => x + 1)} />
                  ))}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MilestoneCell({ goal, month, plan, onCheck }: { goal: PlanGoal; month: Month; plan: PlanState; onCheck: () => void }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const setEditing = useUi((s) => s.setEditing);
  const over = useUi((s) => (s.dragKind === 'milestone' && s.dndOver?.kind === 'milestonecell' && s.dndOver.goalId === goal.id && s.dndOver.month === month ? s.dndOver.index : null));
  const ms = milestonesInCell(plan, goal.id, month);
  const add = () => {
    const id = newId();
    void dispatchPlan({ type: 'milestone.add', id, goalId: goal.id, month, title: '' });
    setEditing(id);
    sfx.click();
  };
  return (
    <div className="mcell" data-drop="milestonecell" data-goal={goal.id} data-month={month}>
      {ms.map((m, i) => (
        <div key={m.id} style={{ display: 'contents' }}>
          {over === i && <div className="ins" />}
          <MilestoneChip m={m} plan={plan} onCheck={onCheck} />
        </div>
      ))}
      {over !== null && over >= ms.length && <div className="ins" />}
      <button type="button" className="ms-add" onClick={add} title="Add a battle">
        +
      </button>
    </div>
  );
}

function MilestoneChip({ m, plan, onCheck }: { m: PlanMilestone; plan: PlanState; onCheck: () => void }) {
  const dispatchPlan = useStore((s) => s.dispatchPlan);
  const goal = plan.goals.find((g) => g.id === m.goalId);
  const editingId = useUi((s) => s.editingId);
  const setEditing = useUi((s) => s.setEditing);
  const [burst, setBurst] = useState(0);
  const [dayDraft, setDayDraft] = useState<string>(m.day ? String(splitDayKey(m.day).day) : '');
  useEffect(() => setDayDraft(m.day ? String(splitDayKey(m.day).day) : ''), [m.day]);
  const dim = daysInMonth(plan.year, m.month);

  const { dragProps } = useDrag<PlanMilestone>({
    data: m,
    kind: 'milestone',
    accepts: ['milestonecell'],
    onDrop: (t) => {
      if (!t || t.kind !== 'milestonecell') return;
      void dispatchPlan({ type: 'milestone.move', id: m.id, month: t.month, index: t.index, goalId: t.goalId });
      sfx.click();
    },
  });
  const toggle = () => {
    const done = !m.done;
    void dispatchPlan({ type: 'milestone.setDone', id: m.id, done });
    if (done) {
      setBurst((x) => x + 1);
      onCheck();
    }
  };
  const pin = (close: () => void) => {
    const d = Number(dayDraft);
    if (!d || d < 1 || d > dim) return;
    void dispatchPlan({ type: 'milestone.update', id: m.id, patch: { day: makeDayKey(plan.year, m.month, d) } });
    close();
  };
  return (
    <PostIt
      id={m.id}
      color={goal ? goalColor(plan, goal) : 'green'}
      size="xs"
      className={`light ${m.day ? 'pinned' : ''}`}
      text={m.title}
      placeholder="battle…"
      editing={editingId === m.id}
      onEditStart={() => setEditing(m.id)}
      onCommit={(title) => (setEditing(null), void dispatchPlan({ type: 'milestone.update', id: m.id, patch: { title } }))}
      onCancel={() => setEditing(null)}
      onDelete={() => (setEditing(null), void dispatchPlan({ type: 'milestone.delete', id: m.id }))}
      done={m.done}
      onToggleDone={toggle}
      dragProps={dragProps}
      title={m.day ? `Pinned on ${splitDayKey(m.day).day} ${MONTH_SHORT[m.month - 1]}` : undefined}
      menu={(close) => (
        <div>
          <label>{px(`PIN ON A DAY IN ${MONTH_SHORT[m.month - 1]}`)}</label>
          <div className="pop-row">
            <input type="number" min={1} max={dim} value={dayDraft} onChange={(e) => setDayDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && pin(close)} style={{ width: 64 }} />
            <button type="button" className="wbtn sm" onClick={() => pin(close)}>
              Pin
            </button>
            {m.day && (
              <button type="button" className="wbtn sm" onClick={() => (void dispatchPlan({ type: 'milestone.update', id: m.id, patch: { day: null } }), close())}>
                Unpin
              </button>
            )}
          </div>
          <div className="hint">A pinned battle shows up on THE YEAR.</div>
        </div>
      )}
    >
      {m.day && <span className="ms-day">{splitDayKey(m.day).day}</span>}
      {burst > 0 && <Burst key={burst} n={10} radius={40} />}
    </PostIt>
  );
}
