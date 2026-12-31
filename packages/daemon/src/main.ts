/**
 * GLOIRE daemon — corre como root vía launchd (KeepAlive).
 * Cada 5 s: resuelve horario, aplica/retira bloqueo (/etc/hosts; el watcher hace el resto),
 * cierra navegadores bypass, consolida eventos del watcher, cuenta horas limpias,
 * vigila tamper y escribe status.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  toHostsSection,
  applyHostsSection,
  isBlockedAt,
  isOnBreak,
  acceptScheduleChange,
  resolveSchedule,
  minutesUntilChange,
  sameSchedule,
  validateSchedule,
  DEFAULT_SCHEDULE,
  BYPASS_BROWSER_PROCESSES,
  SYSTEM_DIR,
  SYSTEM_FILES,
  WATCHER_LABEL,
  userFiles,
  chromeManagedPlist,
  CHROME_SYSTEM_PLIST,
  nextMidnight,
  type AcceptedSchedule,
  type Schedule,
  type DaemonStatus,
  type ExternalEvent,
  type DistributiveOmit,
} from '@gloire/core';
import { readText, readJson, writeAtomic, appendLine, run, pgrep, Logger, randomId } from './util.js';
import { watcherPlistXml } from './plists.js';

const VERSION = '0.1.0';
/** Modo prueba sin root: todas las rutas del sistema se prefijan y no se matan procesos. */
const DRY = process.env.GLOIRE_DRY_ROOT ?? '';
const TICK_MS = Number(process.env.GLOIRE_TICK_MS ?? '') || 5_000;
const HOSTS_PATH = `${DRY}/etc/hosts`;
const SYS_DIR = `${DRY}${SYSTEM_DIR}`;
const SYS = Object.fromEntries(Object.entries(SYSTEM_FILES).map(([k, v]) => [k, `${DRY}${v}`])) as typeof SYSTEM_FILES;

const USER = process.env.GLOIRE_USER ?? '';
const HOME = process.env.GLOIRE_HOME ?? '';
const UID = Number(process.env.GLOIRE_UID ?? '0');
const GID = Number(process.env.GLOIRE_GID ?? '20');
const NODE_BIN = process.env.GLOIRE_NODE ?? process.execPath;
const INBOX_DIR = `${SYS_DIR}/inbox`;
const INBOX = {
  schedule: `${INBOX_DIR}/schedule.json`,
  settings: `${INBOX_DIR}/settings.json`,
};
const HOUR_STATE = `${SYS_DIR}/hour.json`;
const WATCHER_OFFSET = `${SYS_DIR}/watcher.offset`;

if (!USER || !HOME || !UID) {
  console.error('GLOIRE_USER / GLOIRE_HOME / GLOIRE_UID requeridos');
  process.exit(2);
}

const log = new Logger(SYS.daemonLog);
const uf = userFiles(DRY ? `${DRY}${HOME}` : HOME);

interface SettingsFile {
  killBypassBrowsers: boolean;
  pending?: { killBypassBrowsers: boolean; effectiveFrom: string };
}

interface HourState {
  hourStart: string | null;
  clean: boolean;
  /** el daemon vio el inicio de esta hora (o arrancó dentro de los primeros 5 min) */
  complete: boolean;
}

let hostsEverApplied = false;
let watcherEverLoaded = false;
let lastKill: Record<string, number> = {};

function emit(ev: DistributiveOmit<ExternalEvent, 'id' | 'ts'> & { id?: string; ts?: string }) {
  const full = { id: ev.id ?? randomId(ev.type), ts: ev.ts ?? new Date().toISOString(), ...ev } as ExternalEvent;
  appendLine(SYS.events, JSON.stringify(full));
  if (full.type !== 'clean_hour') markHourDirty();
  log.log('event', full.type, 'url' in full ? full.url : 'app' in full ? full.app : 'what' in full ? full.what : '');
}

// ---------- horario ----------
function loadAccepted(): AcceptedSchedule {
  const a = readJson<AcceptedSchedule>(SYS.schedule);
  if (a && a.current && validateSchedule(a.current) === null) return a;
  return { current: DEFAULT_SCHEDULE };
}

function syncSchedule(now: Date): AcceptedSchedule {
  let accepted = resolveSchedule(loadAccepted(), now);
  const proposed = readJson<Schedule>(INBOX.schedule);
  if (proposed && validateSchedule(proposed) === null) {
    const alreadyCurrent = sameSchedule(proposed, accepted.current) && !accepted.pending;
    const alreadyPending = accepted.pending && sameSchedule(proposed, accepted.pending.schedule);
    if (!alreadyCurrent && !alreadyPending) {
      try {
        const next = acceptScheduleChange(accepted, proposed, now);
        log.log('schedule change', next.pending ? `pendiente hasta ${next.pending.effectiveFrom}` : 'inmediato', proposed);
        accepted = next;
      } catch (e) {
        log.log('schedule rechazado', (e as Error).message);
      }
    } else if (alreadyCurrent && accepted.pending) {
      // el usuario volvió al horario actual: cancelamos el pending
      accepted = { current: accepted.current };
    }
  }
  const serialized = JSON.stringify(accepted, null, 2);
  if (readText(SYS.schedule) !== serialized) writeAtomic(SYS.schedule, serialized);
  return accepted;
}

// ---------- settings ----------
function syncSettings(now: Date): SettingsFile {
  let s = readJson<SettingsFile>(SYS.settings) ?? { killBypassBrowsers: true };
  if (s.pending && new Date(s.pending.effectiveFrom).getTime() <= now.getTime()) {
    s = { killBypassBrowsers: s.pending.killBypassBrowsers };
  }
  const proposed = readJson<{ killBypassBrowsers?: boolean }>(INBOX.settings);
  if (proposed && typeof proposed.killBypassBrowsers === 'boolean' && proposed.killBypassBrowsers !== s.killBypassBrowsers) {
    if (proposed.killBypassBrowsers) {
      s = { killBypassBrowsers: true }; // apretar: inmediato
    } else if (!s.pending || s.pending.killBypassBrowsers !== false) {
      s = { killBypassBrowsers: true, pending: { killBypassBrowsers: false, effectiveFrom: nextMidnight(now).toISOString() } };
    }
  } else if (proposed && proposed.killBypassBrowsers === s.killBypassBrowsers && s.pending) {
    s = { killBypassBrowsers: s.killBypassBrowsers };
  }
  const serialized = JSON.stringify(s, null, 2);
  if (readText(SYS.settings) !== serialized) writeAtomic(SYS.settings, serialized);
  return s;
}

// ---------- hosts ----------
function flushDns() {
  run('/usr/bin/dscacheutil', ['-flushcache']);
  run('/usr/bin/killall', ['-HUP', 'mDNSResponder']);
}

function enforceHosts(blocked: boolean): boolean {
  const current = readText(HOSTS_PATH);
  if (current === null) {
    log.log('no pude leer /etc/hosts');
    return false;
  }
  const section = blocked ? toHostsSection() : null;
  const desired = applyHostsSection(current, section);
  if (desired !== current) {
    const wasApplied = hostsEverApplied;
    writeAtomic(HOSTS_PATH, desired, { mode: 0o644 });
    try {
      if (!DRY) fs.chownSync(HOSTS_PATH, 0, 0);
    } catch {
      /* */
    }
    if (!DRY) flushDns();
    if (blocked) {
      if (wasApplied) emit({ type: 'tamper_restored', what: 'hosts' });
      log.log(wasApplied ? 'hosts restaurado (tamper)' : 'hosts aplicado');
    } else {
      log.log('hosts limpiado (fuera de horario)');
    }
  }
  hostsEverApplied = blocked;
  return true;
}

// ---------- política Chrome ----------
/**
 * La política de Chrome (URLBlocklist en Managed Preferences) ya no se enciende y apaga.
 * Motivo, medido en macOS 26: cfprefsd solo lee ese plist al arrancar, así que cada cambio
 * exige `killall cfprefsd`; y tras ese kill, el Chrome que ya está abierto se queda con la
 * copia que tenía en memoria y no hay forma externa fiable de que la relea (ni tocar el
 * archivo, ni escribir en su dominio, ni "Reload policies"). Resultado: Chrome seguía
 * bloqueando horas después de las 20:00. El bloqueo lo hacen /etc/hosts (Chrome lo respeta
 * incluso con DNS seguro) y el watcher (reglas por ruta como linkedin.com/feed).
 * Aquí solo retiramos, una vez, los plists que dejó una versión anterior.
 */
function retireChromePolicy(): boolean {
  const targets = [chromeManagedPlist(USER), CHROME_SYSTEM_PLIST].map((p) => `${DRY}${p}`);
  let removed = false;
  for (const p of targets) {
    if (!fs.existsSync(p)) continue;
    try {
      fs.unlinkSync(p);
      removed = true;
    } catch (e) {
      log.log('no pude retirar la política Chrome', p, (e as Error).message);
      return false;
    }
  }
  if (removed) {
    if (!DRY) run('/usr/bin/killall', ['cfprefsd']);
    log.log('política Chrome retirada (el bloqueo lo hacen hosts + watcher)');
  }
  return true;
}

// ---------- navegadores bypass ----------
function killBypassBrowsers() {
  const now = Date.now();
  for (const name of BYPASS_BROWSER_PROCESSES) {
    const pids = pgrep(name);
    if (pids.length === 0) continue;
    for (const pid of pids) {
      if (DRY) break;
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        /* ya murió */
      }
    }
    if (!lastKill[name] || now - lastKill[name]! > 30_000) {
      emit({ type: 'bypass_attempt', app: name });
    }
    lastKill[name] = now;
  }
}

// ---------- horas limpias ----------
function loadHour(): HourState {
  return readJson<HourState>(HOUR_STATE) ?? { hourStart: null, clean: true, complete: false };
}
function saveHour(h: HourState) {
  writeAtomic(HOUR_STATE, JSON.stringify(h));
}
function markHourDirty() {
  const h = loadHour();
  if (h.clean) {
    h.clean = false;
    saveHour(h);
  }
}
function hourStartOf(d: Date): Date {
  const h = new Date(d);
  h.setMinutes(0, 0, 0);
  return h;
}
function trackCleanHour(blocked: boolean, now: Date) {
  const h = loadHour();
  const start = hourStartOf(now).toISOString();
  if (h.hourStart !== start) {
    // cerramos la hora anterior
    if (h.hourStart && h.complete && h.clean) {
      const prev = new Date(h.hourStart);
      if (now.getTime() - prev.getTime() < 2 * 3_600_000) {
        emit({ type: 'clean_hour', ts: new Date(prev.getTime() + 3_600_000 - 1).toISOString() });
      }
    }
    const minutesIn = now.getMinutes();
    saveHour({ hourStart: start, clean: blocked, complete: blocked && minutesIn <= 5 });
    return;
  }
  if (!blocked && (h.clean || h.complete)) {
    saveHour({ ...h, clean: false, complete: false });
  }
}

// ---------- watcher ----------
function consolidateWatcherEvents() {
  const text = readText(uf.watcherEvents);
  if (text === null) return;
  const offset = Number(readText(WATCHER_OFFSET) ?? '0') || 0;
  if (text.length < offset) {
    writeAtomic(WATCHER_OFFSET, '0');
    return;
  }
  const chunk = text.slice(offset);
  const lastNl = chunk.lastIndexOf('\n');
  if (lastNl === -1) return;
  const complete = chunk.slice(0, lastNl);
  for (const line of complete.split('\n')) {
    if (!line.trim()) continue;
    try {
      const ev = JSON.parse(line) as ExternalEvent;
      if (ev.type === 'attempt' && typeof ev.url === 'string') {
        emit({ type: 'attempt', url: ev.url.slice(0, 500), rule: ev.rule, id: ev.id, ts: ev.ts });
      }
    } catch {
      /* línea corrupta */
    }
  }
  writeAtomic(WATCHER_OFFSET, String(offset + lastNl + 1));
}

function ensureWatcherLoaded(): boolean {
  if (DRY) return true;
  const expected = watcherPlistXml({ nodeBin: NODE_BIN, watcherBin: SYS.watcherBin, home: HOME, user: USER, logFile: uf.watcherLog });
  let rewrote = false;
  if (readText(uf.watcherPlist) !== expected) {
    writeAtomic(uf.watcherPlist, expected, { mode: 0o644, uid: UID, gid: GID });
    rewrote = true;
  }
  const loaded = run('/bin/launchctl', ['print', `gui/${UID}/${WATCHER_LABEL}`]).ok;
  if (!loaded || rewrote) {
    if (loaded) run('/bin/launchctl', ['bootout', `gui/${UID}/${WATCHER_LABEL}`]);
    const r = run('/bin/launchctl', ['bootstrap', `gui/${UID}`, uf.watcherPlist]);
    const nowLoaded = run('/bin/launchctl', ['print', `gui/${UID}/${WATCHER_LABEL}`]).ok;
    if (nowLoaded && watcherEverLoaded) emit({ type: 'tamper_restored', what: 'watcher' });
    log.log(nowLoaded ? 'watcher cargado' : `watcher no cargó: ${r.out.trim()}`);
    watcherEverLoaded = watcherEverLoaded || nowLoaded;
    return nowLoaded;
  }
  watcherEverLoaded = true;
  return true;
}

// ---------- status ----------
function writeStatus(s: DaemonStatus) {
  writeAtomic(SYS.status, JSON.stringify(s, null, 2), { mode: 0o644 });
}

function ensureDirs() {
  fs.mkdirSync(SYS_DIR, { recursive: true, mode: 0o755 });
  fs.mkdirSync(INBOX_DIR, { recursive: true, mode: 0o755 });
  try {
    if (!DRY) fs.chownSync(INBOX_DIR, UID, GID);
    fs.chmodSync(INBOX_DIR, 0o755);
  } catch {
    /* ya está */
  }
  fs.mkdirSync(uf.dir, { recursive: true });
  try {
    if (!DRY) fs.chownSync(uf.dir, UID, GID);
  } catch {
    /* */
  }
  if (!fs.existsSync(SYS.events)) writeAtomic(SYS.events, '', { mode: 0o644 });
  fs.chmodSync(SYS.events, 0o644);
}

function tick() {
  const now = new Date();
  try {
    ensureDirs();
    const accepted = syncSchedule(now);
    const settings = syncSettings(now);
    const blocked = isBlockedAt(accepted.current, now);
    const onBreak = !blocked && isOnBreak(accepted.current, now);

    const hostsOk = enforceHosts(blocked);
    const policyOk = retireChromePolicy();
    if (blocked && settings.killBypassBrowsers) killBypassBrowsers();
    consolidateWatcherEvents();
    trackCleanHour(blocked, now);
    const watcherLoaded = ensureWatcherLoaded();
    const hour = loadHour();

    writeStatus({
      updatedAt: now.toISOString(),
      blocked,
      onBreak,
      schedule: accepted.current,
      pendingSchedule: accepted.pending ? { ...accepted.pending.schedule, effectiveFrom: accepted.pending.effectiveFrom } : undefined,
      minutesUntilChange: minutesUntilChange(accepted.current, now),
      hostsOk,
      chromePolicyOk: policyOk,
      watcherLoaded,
      killBypassBrowsers: settings.killBypassBrowsers,
      currentHourStart: hour.hourStart,
      currentHourClean: hour.clean && hour.complete,
      version: VERSION,
      pid: process.pid,
    });
  } catch (e) {
    log.log('tick error', (e as Error).stack ?? String(e));
  }
}

log.log(`GLOIRE daemon ${VERSION} arrancando para ${USER} (uid ${UID})${DRY ? ` · DRY en ${DRY}` : ''}`);
tick();
setInterval(tick, TICK_MS);

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    log.log(`señal ${sig}: launchd me reiniciará (KeepAlive)`);
    process.exit(0);
  });
}
