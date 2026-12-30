import { app } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { DAEMON_PLIST, SYSTEM_FILES, userFiles, type DaemonStatus } from '@gloire/core';

/** Dev: GLOIRE_DRY_ROOT prefija todas las rutas del sistema (igual que el daemon). */
export const DRY = process.env.GLOIRE_DRY_ROOT ?? '';
export const HOME = os.homedir();
export const USER = os.userInfo().username;
export const UF = userFiles(DRY ? `${DRY}${HOME}` : HOME);
export const SYS = Object.fromEntries(Object.entries(SYSTEM_FILES).map(([k, v]) => [k, `${DRY}${v}`])) as typeof SYSTEM_FILES;
const DAEMON_PLIST_PATH = `${DRY}${DAEMON_PLIST}`;
export const INBOX_DIR = `${path.dirname(SYS.status)}/inbox`;

/** Carpeta con daemon.cjs, watcher.cjs, blocked.html, gloire-filter e install-daemon.sh. */
export function servicesSourceDir(): string {
  if (app.isPackaged) return path.join(process.resourcesPath, 'services');
  const root = path.resolve(__dirname, '../../../..');
  const staged = path.join(app.getPath('temp'), 'gloire-services');
  fs.mkdirSync(staged, { recursive: true });
  const map: Record<string, string> = {
    'daemon.cjs': path.join(root, 'packages/daemon/dist/daemon.cjs'),
    'watcher.cjs': path.join(root, 'packages/watcher/dist/watcher.cjs'),
    'blocked.html': path.join(root, 'packages/watcher/assets/blocked.html'),
    'install-daemon.sh': path.join(root, 'scripts/install-daemon.sh'),
    'gloire-filter': path.join(root, 'packages/filter/dist/gloire-filter'),
  };
  for (const [name, src] of Object.entries(map)) {
    if (name === 'gloire-filter' && !fs.existsSync(src)) continue; // optional in dev until `npm run build:filter`
    fs.copyFileSync(src, path.join(staged, name));
    if (name === 'gloire-filter') fs.chmodSync(path.join(staged, name), 0o755);
  }
  return staged;
}

export function findNode(): string | null {
  const candidates = [
    process.env.GLOIRE_NODE,
    '/opt/homebrew/opt/node@20/bin/node',
    '/opt/homebrew/opt/node@22/bin/node',
    '/opt/homebrew/bin/node',
    '/usr/local/bin/node',
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    try {
      fs.accessSync(c, fs.constants.X_OK);
      return fs.realpathSync(c);
    } catch {
      /* siguiente */
    }
  }
  try {
    const out = execFileSync('/bin/zsh', ['-lc', 'command -v node'], { encoding: 'utf8' }).trim();
    if (out) return fs.realpathSync(out);
  } catch {
    /* sin node */
  }
  return null;
}

export interface InstallResult {
  ok: boolean;
  message: string;
}

/** Corre el instalador con privilegios de administrador (diálogo nativo de contraseña). */
export function installServices(): InstallResult {
  const node = findNode();
  if (!node) return { ok: false, message: 'Node.js not found on this Mac. Install it with Homebrew (brew install node) and retry.' };
  const src = servicesSourceDir();
  const script = path.join(src, 'install-daemon.sh');
  const { uid, gid } = os.userInfo();
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const cmd = `/bin/bash ${q(script)} ${q(src)} ${q(USER)} ${q(HOME)} ${uid} ${gid} ${q(node)}`;
  const osa = `do shell script ${JSON.stringify(cmd)} with administrator privileges`;
  const r = spawnSync('/usr/bin/osascript', ['-e', osa], { encoding: 'utf8', timeout: 120_000 });
  if (r.status !== 0) {
    const err = (r.stderr || r.stdout || '').trim();
    if (/-128|User canceled/i.test(err)) return { ok: false, message: 'Installation cancelled.' };
    return { ok: false, message: `Installation failed: ${err.slice(0, 400)}` };
  }
  return { ok: true, message: r.stdout.trim() || 'Installed' };
}

export function readStatus(): DaemonStatus | null {
  try {
    return JSON.parse(fs.readFileSync(SYS.status, 'utf8')) as DaemonStatus;
  } catch {
    return null;
  }
}

export function servicesInstalled(): { installed: boolean; daemonAlive: boolean; watcherAlive: boolean } {
  const installed = fs.existsSync(DAEMON_PLIST_PATH) || (!!DRY && fs.existsSync(SYS.status));
  const status = readStatus();
  const daemonAlive = !!status && Date.now() - new Date(status.updatedAt).getTime() < 30_000;
  let watcherAlive = false;
  try {
    const hb = fs.readFileSync(`${UF.dir}/watcher.heartbeat`, 'utf8');
    watcherAlive = Date.now() - new Date(hb).getTime() < 30_000;
  } catch {
    /* */
  }
  return { installed, daemonAlive, watcherAlive };
}

export function writeInbox(name: 'schedule.json' | 'settings.json', data: unknown): boolean {
  try {
    fs.mkdirSync(INBOX_DIR, { recursive: true });
    fs.writeFileSync(path.join(INBOX_DIR, name), JSON.stringify(data, null, 2));
    return true;
  } catch {
    return false;
  }
}

export function readInbox<T>(name: 'schedule.json' | 'settings.json'): T | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(INBOX_DIR, name), 'utf8')) as T;
  } catch {
    return null;
  }
}
