import { useEffect, useState } from 'react';
import { DEFAULT_SCHEDULE, isTighterOrEqual, validateSchedule, BREAK_MINUTES, MAX_BREAKS, type Schedule } from '@gloire/core';
import { api, type ScheduleInfo } from '../lib/api';
import { useStore } from '../lib/store';
import { Panel } from '../components/Panel';
import { sfx, setSound, soundEnabled } from '../lib/sfx';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function Settings() {
  const { status, services, toast, refresh, version } = useStore();
  const [info, setInfo] = useState<ScheduleInfo | null>(null);
  const [draft, setDraft] = useState<Schedule>(DEFAULT_SCHEDULE);
  const [sound, setSoundState] = useState(soundEnabled());
  const [installing, setInstalling] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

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
          <Panel title="The Guard" sub="BYPASS PROTECTION">
            <div className="toggle">
              <div>
                <div>Kill other browsers during block hours</div>
                <div className="d">Safari, Firefox, Arc, Brave, Edge… get closed on launch (-50 gloire). Turning this off applies at midnight.</div>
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
              <span>Chrome URLBlocklist policy</span>
              <span className={status?.chromePolicyOk ? 'ok' : 'bad'}>{status ? (status.blocked ? 'ACTIVE' : 'EMPTY') : '—'}</span>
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
                Reset game progress
              </button>
            ) : (
              <div className="row">
                <span>Sure? You lose gloire, territories and marshals.</span>
                <button
                  className="btn red"
                  onClick={() => {
                    void api.resetGame();
                    setConfirmReset(false);
                    toast('Empire reset.');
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
