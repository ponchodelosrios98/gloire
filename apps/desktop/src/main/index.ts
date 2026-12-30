import { app, BrowserWindow, ipcMain, shell, Tray, nativeImage, Menu, Notification, dialog, globalShortcut } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { DEFAULT_SCHEDULE, FILTER_LABEL, penaltyActive, type Schedule, type GameEvent, type PlanAction, type FilterPrefs } from '@gloire/core';
import { installServices, servicesInstalled, readStatus, writeInbox, readInbox } from './services.js';
import * as game from './game.js';
import * as planStore from './plan.js';
import { filterSnapshot, setFilterPrefs, toggleFilter } from './filter.js';

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
const FAST_TIMER = process.env.GLOIRE_FAST_TIMER === '1';

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    title: 'GLOIRE',
    backgroundColor: '#1b1240',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 18 },
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.once('ready-to-show', () => win?.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });
  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
  win.on('closed', () => (win = null));
}

function trayIcon(): Electron.NativeImage {
  // Laurel minimalista 18x18 como template (se tiñe solo según el tema).
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><g fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"><path d="M10 28c-4-5-4-14 1-19"/><path d="M26 28c4-5 4-14-1-19"/><path d="M11 11l4 1M9 17l4 1M10 23l4 0M25 11l-4 1M27 17l-4 1M26 23l-4 0"/></g><circle cx="18" cy="18" r="3" fill="#000"/></svg>`;
  const img = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
  const resized = img.resize({ width: 18, height: 18 });
  resized.setTemplateImage(true);
  return resized;
}

const FILTER_SHORTCUT = 'Control+Alt+Command+G';

function buildTrayMenu(): Electron.Menu {
  const f = filterSnapshot();
  const now = new Date();
  const penalty = penaltyActive(f.state, now);
  const label = !f.helperInstalled
    ? 'Dopamine filter · helper missing, reinstall'
    : penalty
      ? `Dopamine filter · penalty ${f.penaltyMinutes} min`
      : `Dopamine filter · ${FILTER_LABEL[f.prefs.filter]}`;
  return Menu.buildFromTemplate([
    { label: 'Open GLOIRE', click: () => (win ? win.show() : createWindow()) },
    { type: 'separator' },
    { label, type: 'checkbox', checked: f.desired !== null, enabled: f.helperInstalled && !penalty, accelerator: FILTER_SHORTCUT, click: () => doToggleFilter() },
    { type: 'separator' },
    { label: 'Quit', role: 'quit' },
  ]);
}

function updateTray() {
  if (!tray) return;
  const s = game.getState();
  const status = readStatus();
  const f = filterSnapshot();
  tray.setTitle(`${s.streak}🔥 ${s.gloire}${f.desired ? ' ▦' : ''}`);
  tray.setToolTip(`GLOIRE — ${s.streak}-day streak · ${s.gloire} gloire · ${status?.blocked ? 'BLOCK ON' : 'REST'}${f.desired ? ` · filter ${FILTER_LABEL[f.prefs.filter].toLowerCase()}` : ''}`);
  tray.setContextMenu(buildTrayMenu());
}

function snapshot() {
  return { state: game.getState(), status: readStatus(), services: servicesInstalled(), plan: planStore.getPlan(), filter: filterSnapshot() };
}

function broadcast() {
  win?.webContents.send('gloire:update', snapshot());
  updateTray();
}

/** Tray checkbox, ⌃⌥⌘G and the HUD all land here. */
function doToggleFilter() {
  const r = toggleFilter();
  if (Notification.isSupported()) {
    const title = r.ok
      ? r.snapshot.desired
        ? `Dopamine filter on · ${FILTER_LABEL[r.snapshot.prefs.filter]}`
        : 'Dopamine filter off'
      : r.reason === 'penalty'
        ? `Napoleon does not forgive · ${r.minutesLeft} min left`
        : 'Dopamine filter helper missing';
    const body = r.ok ? (r.snapshot.desired ? 'Colours off, dopamine down. ⌃⌥⌘G to lift it.' : 'Colours are back.') : r.reason === 'penalty' ? 'A blocked attempt forced the filter. It lifts by itself.' : 'Settings → Services → Reinstall / update.';
    new Notification({ title, body, silent: true }).show();
  }
  broadcast();
  return r;
}

function notifyNewEvents(before: GameEvent[], after: GameEvent[]) {
  if (!Notification.isSupported()) return;
  const seen = new Set(before.map((e) => e.id));
  for (const ev of after) {
    if (seen.has(ev.id)) continue;
    if (ev.type === 'attempt') new Notification({ title: 'DESERTER! -25 gloire', body: `Blocked attempt: ${ev.url.slice(0, 60)}`, silent: true }).show();
    if (ev.type === 'clean_hour') new Notification({ title: 'CLEAN HOUR · +10 gloire', body: 'The Grande Armée advances.', silent: true }).show();
    if (ev.type === 'bypass_attempt') new Notification({ title: 'BYPASS DETECTED · -50 gloire', body: `${ev.app} closed by the Guard.`, silent: true }).show();
  }
}

function poll() {
  const before = game.getState().log;
  const synced = game.syncExternalEvents();
  const changed = game.runStreakCheck() || synced;
  if (changed) notifyNewEvents(before, game.getState().log);
  broadcast();
}

app.whenReady().then(() => {
  app.setName('GLOIRE');
  // Packaged builds take the icon from the bundle; in dev the Dock would show Electron's.
  if (!app.isPackaged && process.platform === 'darwin') {
    const png = path.join(app.getAppPath(), 'resources', 'icon.png');
    if (fs.existsSync(png)) app.dock?.setIcon(png);
  }
  createWindow();
  tray = new Tray(trayIcon());
  tray.setContextMenu(buildTrayMenu());
  if (!globalShortcut.register(FILTER_SHORTCUT, () => doToggleFilter())) console.warn(`[gloire] could not register ${FILTER_SHORTCUT}`);
  // Primero aplicamos lo que pasó con la app cerrada (horas limpias del daemon), luego evaluamos el streak.
  game.syncExternalEvents();
  game.runStreakCheck();
  updateTray();
  setInterval(poll, 5_000);
  devHarness();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else win?.show();
  });
});

/** Dev: GLOIRE_DEV_CMDS=<archivo>. Escribe {"js":"…","shot":"/ruta.png"} y el main lo ejecuta y captura. */
function devHarness() {
  const file = process.env.GLOIRE_DEV_CMDS;
  if (!file) return;
  setInterval(async () => {
    if (!fs.existsSync(file) || !win) return;
    let cmd: { js?: string; shot?: string; wait?: number };
    try {
      cmd = JSON.parse(fs.readFileSync(file, 'utf8'));
      fs.unlinkSync(file);
    } catch {
      return;
    }
    try {
      let result: unknown = 'ok';
      if (cmd.js) result = await win.webContents.executeJavaScript(cmd.js, true);
      if (cmd.wait) await new Promise((r) => setTimeout(r, cmd.wait));
      if (cmd.shot) {
        const img = await win.webContents.capturePage();
        fs.writeFileSync(cmd.shot, img.toPNG());
      }
      fs.writeFileSync(file + '.done', typeof result === 'string' ? result : 'ok');
    } catch (e) {
      fs.writeFileSync(file + '.done', String(e));
    }
  }, 500);
}

app.on('window-all-closed', () => {
  // seguimos vivos en el tray
});
app.on('will-quit', () => globalShortcut.unregisterAll());

// ---------- IPC ----------
ipcMain.handle('app:info', () => ({ fastTimer: FAST_TIMER, version: app.getVersion(), platform: process.platform }));
ipcMain.handle('snapshot', () => snapshot());
// ---------- dopamine filter ----------
ipcMain.handle('filter:get', () => filterSnapshot());
ipcMain.handle('filter:set', (_e, patch: Partial<Pick<FilterPrefs, 'filter' | 'manual'>>) => {
  const snap = setFilterPrefs(patch);
  broadcast();
  return snap;
});
ipcMain.handle('filter:toggle', () => doToggleFilter());
// ---------- planning wall ----------
ipcMain.handle('plan:get', () => planStore.getPlan());
ipcMain.handle('plan:dispatch', (_e, action: PlanAction) => {
  const r = planStore.dispatch(action);
  if (r.ok) broadcast();
  return r;
});
ipcMain.handle('plan:export', async () => {
  if (!win) return { ok: false, message: 'No window' };
  const r = await dialog.showSaveDialog(win, { title: 'Export plan', defaultPath: `gloire-plan-${planStore.getPlan().year}.json`, filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return { ok: false, message: 'Export cancelled' };
  fs.writeFileSync(r.filePath, planStore.exportJson());
  return { ok: true, message: `Plan saved to ${path.basename(r.filePath)}` };
});
ipcMain.handle('plan:import', async () => {
  if (!win) return { ok: false, message: 'No window' };
  const r = await dialog.showOpenDialog(win, { title: 'Import plan', properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
  const file = r.filePaths[0];
  if (r.canceled || !file) return { ok: false, message: 'Import cancelled' };
  const res = planStore.importJson(fs.readFileSync(file, 'utf8'));
  if (res.ok) broadcast();
  return res.ok ? { ok: true, message: `Plan loaded from ${path.basename(file)}` } : res;
});
ipcMain.handle('services:install', () => {
  const r = installServices();
  setTimeout(broadcast, 1500);
  setTimeout(broadcast, 6000);
  return r;
});
ipcMain.handle('schedule:get', () => {
  const status = readStatus();
  const proposed = readInbox<Schedule>('schedule.json');
  return { current: status?.schedule ?? DEFAULT_SCHEDULE, pending: status?.pendingSchedule ?? null, proposed };
});
ipcMain.handle('schedule:propose', (_e, schedule: Schedule) => writeInbox('schedule.json', schedule));
ipcMain.handle('settings:propose', (_e, settings: { killBypassBrowsers: boolean }) => writeInbox('settings.json', settings));
ipcMain.handle('game:reset', () => {
  game.resetGame();
  broadcast();
});
ipcMain.handle('open:external', (_e, url: string) => shell.openExternal(url));
