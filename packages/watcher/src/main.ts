/**
 * GLOIRE watcher — LaunchAgent de usuario. Cada 2 s lee las pestañas de Chrome
 * vía JXA; si alguna apunta a una red bloqueada, la redirige a la página
 * "Déserteur" y registra el intento (−gloire). Solo actúa en horario de bloqueo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { matchUrl, SYSTEM_FILES, userFiles, type DaemonStatus } from '@gloire/core';

const HOME = process.env.GLOIRE_HOME ?? process.env.HOME ?? '';
const TICK_MS = 2_000;
const uf = userFiles(HOME);
const BLOCKED_PAGE = `file://${path.dirname(SYSTEM_FILES.watcherBin)}/blocked.html`;

const recent = new Map<number, number>(); // tabId -> último intento registrado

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
}

function readStatus(): DaemonStatus | null {
  try {
    return JSON.parse(fs.readFileSync(SYSTEM_FILES.status, 'utf8')) as DaemonStatus;
  } catch {
    return null;
  }
}

function heartbeat() {
  try {
    fs.mkdirSync(uf.dir, { recursive: true });
    fs.writeFileSync(`${uf.dir}/watcher.heartbeat`, new Date().toISOString());
  } catch {
    /* */
  }
}

function tick() {
  heartbeat();
  const status = readStatus();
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
    const target = `${BLOCKED_PAGE}?u=${encodeURIComponent(first?.url ?? '')}&t=${now}`;
    redirectTabs(toRedirect, target);
  }
  // limpieza de ids viejos
  for (const [id, ts] of recent) if (now - ts > 300_000) recent.delete(id);
}

log(`watcher arrancando (home ${HOME})`);
tick();
setInterval(tick, TICK_MS);
