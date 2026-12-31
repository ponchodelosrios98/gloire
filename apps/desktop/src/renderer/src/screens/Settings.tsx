import { useEffect, useState } from 'react';
import { DEFAULT_SCHEDULE, isTighterOrEqual, validateSchedule, BREAK_MINUTES, MAX_BREAKS, PENALTY_MINUTES, type Schedule } from '@gloire/core';
import { api, type ScheduleInfo } from '../lib/api';
import { useStore } from '../lib/store';
import { Panel } from '../components/Panel';
import { sfx, setSound, soundEnabled } from '../lib/sfx';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function Settings() {
  const { status, services, toast, refresh, version, plan, dispatchPlan, filter, toggleFilter, setFilter } = useStore();
  const [info, setInfo] = useState<ScheduleInfo | null>(null);
  const [draft, setDraft] = useState<Schedule>(DEFAULT_SCHEDULE);
  const [sound, setSoundState] = useState(soundEnabled());
  const [installing, setInstalling] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmPlan, setConfirmPlan] = useState<'seed' | 'blank' | null>(null);
  const [yearDraft, setYearDraft] = useState<number | null>(null);
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => thisYear - 1 + i);
  if (!years.includes(plan.year)) years.unshift(plan.year);

  useEffect(() => {
    void api.getSchedule().then((i) => {
      setInfo(i);
      setDraft(i.proposed ?? i.pending ?? i.current);
    });
  }, [status?.updatedAt]);

  const current = info?.current ?? DEFAULT_SCHEDULE;
  function setBreak(i: number, value: string) {
    const slots = Array.from({ length: MAX_BREAKS }, (_, k) => draft.breaks?.[k] ?? '');
    slots[i] = value;
    const breaks = slots.filter((b) => b.trim() !== '');
    setDraft({ ...draft, breaks });
  }
  const err = validateSchedule(draft);
  const tighter = !err && isTighterOrEqual(draft, current);
  const kill = status?.killBypassBrowsers ?? true;
  const filterOn = filter.desired !== null;
  const penalty = filter.penaltyMinutes > 0;

  async function save() {
    if (err) return toast(err, true);
    sfx.click();
    await api.proposeSchedule(draft);
    toast(tighter ? 'Schedule applied instantly.' : 'Looser schedule: applies tomorrow at midnight.');
    setTimeout(() => void refresh(), 6000);
  }
  async function install() {
    setInstalling(true);
    const r = await api.installServices();
    setInstalling(false);
    toast(r.message, !r.ok);
    setTimeout(() => void refresh(), 3000);
  }

  return (
    <div>
      <h2 className="title-h">
        SETTINGS <span>v{version}</span>
      </h2>
      <div className="settings">
        <Panel title="Block schedule" sub="BLOCKING HOURS">
          <div className="row">
            <div className="field">
              <label>BLOCK STARTS</label>
              <input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
            </div>
            <div className="field">
              <label>BLOCK ENDS</label>
              <input type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label>DAYS</label>
            <div className="days">
              {DAYS.map((d, i) => (
                <button key={i} className={draft.days.includes(i) ? 'on' : ''} onClick={() => setDraft({ ...draft, days: draft.days.includes(i) ? draft.days.filter((x) => x !== i) : [...draft.days, i].sort() })}>
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>NAPOLEON'S FURLOUGHS · {BREAK_MINUTES} MIN EACH</label>
            <div className="row">
              {Array.from({ length: MAX_BREAKS }, (_, i) => (
                <input key={i} type="time" value={draft.breaks?.[i] ?? ''} onChange={(e) => setBreak(i, e.target.value)} />
              ))}
            </div>
            <div style={{ fontSize: 17, color: 'var(--muted)', marginTop: 6 }}>
              Two short windows a day when the block lifts so you can publish on social. Leave blank for none. Adding or moving a furlough loosens the day, so it only takes effect at the next midnight.
            </div>
          </div>
          <div className={`notice ${tighter ? '' : 'warn'}`}>{err ? err : tighter ? 'Equal or stricter than the current schedule: applies instantly.' : 'Looser than the current schedule. By design it only applies at the next midnight. No escape today.'}</div>
          {info?.pending && (
            <div className="notice">
              Pending: {info.pending.start}–{info.pending.end} from {new Date(info.pending.effectiveFrom).toLocaleString('en-US')}
            </div>
          )}
          <button className="btn mt" onClick={() => void save()} disabled={!!err}>
            Save schedule
          </button>
          <div style={{ marginTop: 12, fontSize: 19, color: 'var(--muted)' }}>
            Active now: {current.start}–{current.end} · {current.days.length === 7 ? 'every day' : current.days.map((d) => DAYS[d]).join(' ')}
            {current.breaks && current.breaks.length > 0 && ` · furloughs ${current.breaks.join(', ')}`}
          </div>
        </Panel>

        <div className="col">
          <Panel title="Planner" sub={`THE PLANNING WALL · ${plan.year}`}>
            <div className="field">
              <label>PLAN YEAR</label>
              <div className="row">
                <select value={yearDraft ?? plan.year} onChange={(e) => setYearDraft(Number(e.target.value))}>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                {yearDraft !== null && yearDraft !== plan.year && (
                  <>
                    <button
                      className="btn"
                      onClick={() => {
                        void dispatchPlan({ type: 'plan.setYear', year: yearDraft });
                        setYearDraft(null);
                        toast(`Planning wall moved to ${yearDraft}.`);
                      }}
                    >
                      Move to {yearDraft}
                    </button>
                    <button className="btn gray" onClick={() => setYearDraft(null)}>
                      Cancel
                    </button>
                  </>
                )}
              </div>
              <div style={{ fontSize: 17, color: 'var(--muted)', marginTop: 6 }}>Dated post-its, pinned battles and adventure dates move to the same day of the new year.</div>
            </div>
            <div className="planner-row">
              <button className="btn blue" onClick={() => void api.exportPlan().then((r) => toast(r.message, !r.ok))}>
                Export JSON
              </button>
              <button className="btn blue" onClick={() => void api.importPlan().then((r) => toast(r.message, !r.ok))}>
                Import JSON
              </button>
            </div>
            <div className="planner-row">
              {confirmPlan === null ? (
                <>
                  <button className="btn gray" onClick={() => setConfirmPlan('seed')}>
                    Reload example plan
                  </button>
                  <button className="btn gray" onClick={() => setConfirmPlan('blank')}>
                    Reset to blank
                  </button>
                </>
              ) : (
                <>
                  <span>{confirmPlan === 'seed' ? 'Replace the whole wall with the example plan?' : 'Tear everything off the wall?'} Gloire already earned stays earned.</span>
                  <button
                    className="btn red"
                    onClick={() => {
                      void dispatchPlan({ type: 'plan.reset', mode: confirmPlan });
                      setConfirmPlan(null);
                      toast(confirmPlan === 'seed' ? 'Example plan loaded.' : 'The wall is blank.');
                    }}
                  >
                    Yes
                  </button>
                  <button className="btn gray" onClick={() => setConfirmPlan(null)}>
                    No
                  </button>
                </>
              )}
            </div>
          </Panel>

          <Panel title="The Guard" sub="BYPASS PROTECTION">
            <div className="toggle">
              <div>
                <div>Kill other browsers during block hours</div>
                <div className="d">Safari, Firefox, Arc, Brave, Edge… get closed on launch. Turning this off applies at midnight.</div>
              </div>
              <button
                className={`switch ${kill ? 'on' : ''}`}
                onClick={() => {
                  sfx.click();
                  void api.proposeSettings({ killBypassBrowsers: !kill });
                  toast(kill ? 'Will turn off at midnight.' : 'Guard enabled.');
                }}
              >
                <i />
              </button>
            </div>
            <div className="toggle">
              <div>
                <div>Sound</div>
                <div className="d">8-bit victory, conquest and deserter jingles.</div>
              </div>
              <button
                className={`switch ${sound ? 'on' : ''}`}
                onClick={() => {
                  setSound(!sound);
                  setSoundState(!sound);
                  if (!sound) sfx.reward();
                }}
              >
                <i />
              </button>
            </div>
          </Panel>

          <Panel title="Dopamine filter" sub="WHOLE-MAC COLOR FILTER">
            <div className="toggle">
              <div>
                <div>Filter the whole screen</div>
                <div className="d">The iPhone Color Filters trick, for the Mac. ⌃⌥⌘G toggles it from anywhere, the tray and the top bar too.</div>
              </div>
              <button className={`switch ${filterOn ? 'on' : ''}`} onClick={() => void toggleFilter()} disabled={penalty} title={penalty ? `Penalty · ${filter.penaltyMinutes} min left` : filterOn ? 'Turn off' : 'Turn on'}>
                <i />
              </button>
            </div>
            <div className="field">
              <label>FILTER</label>
              <div className="row">
                <button className={`btn ${filter.prefs.filter === 'gray' ? 'blue' : 'gray'}`} onClick={() => void setFilter({ filter: 'gray' })}>
                  ▦ Grayscale
                </button>
                <button className={`btn ${filter.prefs.filter === 'red' ? 'red' : 'gray'}`} onClick={() => void setFilter({ filter: 'red' })}>
                  ● Red tint
                </button>
              </div>
            </div>
            <div className={`notice ${penalty ? 'warn' : ''}`}>
              {penalty
                ? `PENALTY · ${filter.penaltyMinutes} min left. A blocked attempt forced the filter; the switch is locked until it lifts by itself.`
                : `Manual only: GLOIRE never turns it on by schedule. But every blocked attempt during block hours forces it for ${PENALTY_MINUTES} minutes, no toggle allowed.`}
            </div>
            {!filter.helperInstalled && <div className="notice warn">Filter helper not installed yet. Run Reinstall / update in Services below.</div>}
            {filter.helperInstalled && filter.state.helper === 'error' && (
              <div className="notice warn">Helper error: {filter.state.lastError ?? 'unknown'}. Manual escape: System Settings → Accessibility → Display → Color filters.</div>
            )}
            {filter.helperInstalled && !services.watcherAlive && <div className="notice warn">The tab watcher is not running, so penalties cannot be enforced right now.</div>}
          </Panel>

          <Panel title="Services" sub="DAEMON & WATCHER">
            <div className="svc">
              <span>Root daemon (hosts + Chrome policy)</span>
              <span className={services.daemonAlive ? 'ok' : 'bad'}>{services.daemonAlive ? 'ALIVE' : services.installed ? 'INSTALLED · NO SIGNAL' : 'NOT INSTALLED'}</span>
            </div>
            <div className="svc">
              <span>Chrome tab watcher</span>
              <span className={services.watcherAlive ? 'ok' : 'bad'}>{services.watcherAlive ? 'ALIVE' : 'NO SIGNAL'}</span>
            </div>
            <div className="svc">
              <span>/etc/hosts</span>
              <span className={status?.hostsOk ? 'ok' : 'bad'}>{status ? (status.blocked ? 'BLOCKING' : 'FREE') : '—'}</span>
            </div>
            <div className="svc">
              <span>Chrome admin policy (retired: Chrome caches it, hosts + watcher block)</span>
              <span className={status?.chromePolicyOk ? 'ok' : 'bad'}>{status ? (status.chromePolicyOk ? 'CLEAN' : 'LEFTOVER') : '—'}</span>
            </div>
            <button className="btn blue mt" onClick={() => void install()} disabled={installing}>
              {installing ? 'Installing…' : services.installed ? 'Reinstall / update' : 'Install protection'}
            </button>
            <div style={{ marginTop: 12, fontSize: 19, color: 'var(--muted)' }}>
              There is no off switch. On purpose. If you truly must remove it, Terminal only:
              <pre style={{ marginTop: 6 }}>sudo bash scripts/uninstall.sh</pre>
            </div>
          </Panel>

          <Panel title="Danger zone" tone="red">
            {!confirmReset ? (
              <button className="btn gray" onClick={() => setConfirmReset(true)}>
                Reset focus history
              </button>
            ) : (
              <div className="row">
                <span>Sure? You lose your focus streak and the log. The wall stays.</span>
                <button
                  className="btn red"
                  onClick={() => {
                    void api.resetGame();
                    setConfirmReset(false);
                    toast('Focus history reset.');
                  }}
                >
                  Yes, reset
                </button>
                <button className="btn gray" onClick={() => setConfirmReset(false)}>
                  No
                </button>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
