/**
 * GLOIRE watcher — LaunchAgent de usuario. Cada 2 s lee las pestañas de Chrome
 * vía JXA; si alguna apunta a una red bloqueada, la redirige a la página
 * "Déserteur" y registra el intento (−gloire). Solo actúa en horario de bloqueo.
 *
 * La página de bloqueo se genera en la carpeta del usuario a partir de la plantilla instalada,
 * con el plan anual (calendario + objetivos) incrustado como JSON: así Chrome la abre como file://
 * sin pedir nada a la red y el desertor ve exactamente por qué debía estar enfocado.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { matchUrl, SYSTEM_FILES, userFiles, validatePlan, normalizePlan, normalizeGameState, buildBlockedView, dayKey, type DaemonStatus, type GameState } from '@gloire/core';
import { FilterController } from './filter.js';

const HOME = process.env.GLOIRE_HOME ?? process.env.HOME ?? '';
/** Dev: GLOIRE_DRY_ROOT prefixes the system paths (like the daemon and the app) and keeps the real display untouched. */
const DRY = process.env.GLOIRE_DRY_ROOT ?? '';
const TICK_MS = 2_000;
const uf = userFiles(DRY ? `${DRY}${HOME}` : HOME);
const STATUS_FILE = `${DRY}${SYSTEM_FILES.status}`;
const TEMPLATE = `${path.dirname(SYSTEM_FILES.watcherBin)}/blocked.html`;
const RENDERED = `${uf.dir}/blocked.html`;
const DATA_TAG = /<script id="gloire-data" type="application\/json">[\s\S]*?<\/script>/;

const recent = new Map<number, number>(); // tabId -> último intento registrado
let renderedKey = '';

function log(msg: string) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    const st = fs.existsSync(uf.watcherLog) ? fs.statSync(uf.watcherLog).size : 0;
    if (st > 500_000) fs.truncateSync(uf.watcherLog, 0);
    fs.appendFileSync(uf.watcherLog, line);
  } catch {
    /* */
  }
}

function jxa(script: string): string | null {
  const r = spawnSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script], { encoding: 'utf8', timeout: 8_000 });
  if (r.status !== 0) {
    if (r.stderr && !/isn't running|not running/i.test(r.stderr)) log(`osascript: ${r.stderr.trim().slice(0, 200)}`);
    return null;
  }
  return r.stdout.trim();
}

interface Tab {
  id: number;
  url: string;
  title: string;
}

function listTabs(): Tab[] {
  const script = `
    var app = Application('Google Chrome');
    if (!app.running()) { '[]' } else {
      var out = [];
      var ws = app.windows();
      for (var i = 0; i < ws.length; i++) {
        var ts = ws[i].tabs();
        for (var j = 0; j < ts.length; j++) {
          try { out.push({ id: ts[j].id(), url: ts[j].url(), title: ts[j].title() }); } catch (e) {}
        }
      }
      JSON.stringify(out)
    }`;
  const out = jxa(script);
  if (!out) return [];
  try {
    return JSON.parse(out) as Tab[];
  } catch {
    return [];
  }
}

function redirectTabs(ids: number[], target: string) {
  const script = `
    var app = Application('Google Chrome');
    var ids = ${JSON.stringify(ids)};
    var ws = app.windows();
    for (var i = 0; i < ws.length; i++) {
      var ts = ws[i].tabs();
      for (var j = 0; j < ts.length; j++) {
        try { if (ids.indexOf(ts[j].id()) !== -1) { ts[j].url = ${JSON.stringify(target)}; } } catch (e) {}
      }
    }
    'ok'`;
  jxa(script);
}

function recordAttempt(url: string, rule: string | undefined) {
  const ev = {
    id: `attempt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    ts: new Date().toISOString(),
    type: 'attempt',
    url,
    rule,
  };
  fs.mkdirSync(uf.dir, { recursive: true });
  fs.appendFileSync(uf.watcherEvents, JSON.stringify(ev) + '\n');
  filter.penalty(new Date());
}

/** El daemon escribe status.json cada 5 s; si lleva más de esto sin escribir, está muerto. */
const STATUS_STALE_MS = 60_000;
let daemonSilent = false;

function readStatus(): DaemonStatus | null {
  let status: DaemonStatus;
  try {
    status = JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8')) as DaemonStatus;
  } catch {
    return null;
  }
  // Un status viejo no es un status: si el daemon murió con blocked=true (p. ej. un reinstall
  // a medias) el watcher no debe seguir redirigiendo ni castigando con el filtro para siempre.
  const age = Date.now() - Date.parse(status.updatedAt);
  const stale = !Number.isFinite(age) || age > STATUS_STALE_MS;
  if (stale !== daemonSilent) {
    daemonSilent = stale;
    log(stale ? `daemon en silencio desde ${status.updatedAt}: el watcher se retira hasta que vuelva` : 'daemon de vuelta');
  }
  return stale ? null : status;
}

function heartbeat() {
  try {
    fs.mkdirSync(uf.dir, { recursive: true });
    fs.writeFileSync(`${uf.dir}/watcher.heartbeat`, new Date().toISOString());
  } catch {
    /* */
  }
}

const mtime = (f: string) => {
  try {
    return String(fs.statSync(f).mtimeMs);
  } catch {
    return '0';
  }
};

/**
 * Returns the URL of the blocked page, re-rendering it from the template when the plan, the game or
 * the day changed. Falls back to the bare installed template if anything goes wrong.
 */
function blockedPageUrl(): string {
  const now = new Date();
  try {
    const key = [mtime(uf.plan), mtime(uf.game), mtime(TEMPLATE), dayKey(now)].join('|');
    if (key !== renderedKey || !fs.existsSync(RENDERED)) {
      const tpl = fs.readFileSync(TEMPLATE, 'utf8');
      let view: unknown = null;
      try {
        const raw = JSON.parse(fs.readFileSync(uf.plan, 'utf8')) as unknown;
        if (validatePlan(raw)) {
          let game: GameState | null = null;
          try {
            game = normalizeGameState(JSON.parse(fs.readFileSync(uf.game, 'utf8')) as GameState);
          } catch {
            /* no game yet */
          }
          view = buildBlockedView(normalizePlan(raw), game, now);
        }
      } catch {
        /* no plan yet: the page shows the plain decree */
      }
      const json = JSON.stringify(view).replace(/</g, '\\u003c');
      const html = tpl.replace(DATA_TAG, `<script id="gloire-data" type="application/json">${json}</script>`);
      fs.mkdirSync(uf.dir, { recursive: true });
      fs.writeFileSync(`${RENDERED}.tmp`, html);
      fs.renameSync(`${RENDERED}.tmp`, RENDERED);
      renderedKey = key;
      log(`página de bloqueo generada (${view ? 'con plan' : 'sin plan'})`);
    }
    return `file://${encodeURI(RENDERED)}`;
  } catch (e) {
    log(`no pude generar la página de bloqueo: ${String(e).slice(0, 200)}`);
    return `file://${encodeURI(TEMPLATE)}`;
  }
}

/**
 * Dopamine filter (system-wide grayscale / red tint). The watcher owns it because it is always alive in
 * the GUI session and it is the process that sees the attempts that trigger the penalty.
 */
const filter = new FilterController({
  helperBin: process.env.GLOIRE_FILTER_BIN ?? SYSTEM_FILES.filterBin,
  prefsFile: uf.filter,
  stateFile: uf.filterState,
  previousFile: uf.filterPrevious,
  real: process.env.GLOIRE_FILTER_REAL === '1' || !DRY,
  log,
});
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) {
  process.on(sig, () => {
    filter.shutdown();
    process.exit(0);
  });
}
process.on('exit', () => filter.shutdown());

function tick() {
  heartbeat();
  const status = readStatus();
  filter.tick(new Date());
  if (!status || !status.blocked) return;
  const tabs = listTabs();
  if (tabs.length === 0) return;
  const now = Date.now();
  const toRedirect: number[] = [];
  for (const t of tabs) {
    const m = matchUrl(t.url);
    if (!m.blocked) continue;
    toRedirect.push(t.id);
    const last = recent.get(t.id) ?? 0;
    if (now - last > 15_000) {
      recent.set(t.id, now);
      recordAttempt(t.url, m.rule);
      log(`intento: ${t.url}`);
    }
  }
  if (toRedirect.length > 0) {
    const first = tabs.find((t) => t.id === toRedirect[0]);
    const target = `${blockedPageUrl()}?u=${encodeURIComponent(first?.url ?? '')}&t=${now}`;
    redirectTabs(toRedirect, target);
  }
  // limpieza de ids viejos
  for (const [id, ts] of recent) if (now - ts > 300_000) recent.delete(id);
}

log(`watcher arrancando (home ${HOME})`);
tick();
setInterval(tick, TICK_MS);
