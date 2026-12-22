import { app, BrowserWindow, ipcMain, shell, Tray, nativeImage, Menu, Notification } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { DEFAULT_SCHEDULE, type Schedule, type BattleMinutes, type GameEvent } from '@gloire/core';
import { installServices, servicesInstalled, readStatus, writeInbox, readInbox } from './services.js';
import * as game from './game.js';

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

function updateTray() {
  if (!tray) return;
  const s = game.getState();
  const status = readStatus();
  tray.setTitle(`${s.streak}🔥 ${s.gloire}`);
  tray.setToolTip(`GLOIRE — ${s.streak}-day streak · ${s.gloire} gloire · ${status?.blocked ? 'BLOCK ON' : 'REST'}`);
}

function broadcast() {
  const payload = { state: game.getState(), status: readStatus(), services: servicesInstalled() };
  win?.webContents.send('gloire:update', payload);
  updateTray();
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
  createWindow();
  tray = new Tray(trayIcon());
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open GLOIRE', click: () => (win ? win.show() : createWindow()) },
      { type: 'separator' },
      { label: 'Quit', role: 'quit' },
    ]),
  );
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
      if (cmd.js) await win.webContents.executeJavaScript(cmd.js, true);
      if (cmd.wait) await new Promise((r) => setTimeout(r, cmd.wait));
      if (cmd.shot) {
        const img = await win.webContents.capturePage();
        fs.writeFileSync(cmd.shot, img.toPNG());
      }
      fs.writeFileSync(file + '.done', 'ok');
    } catch (e) {
      fs.writeFileSync(file + '.done', String(e));
    }
  }, 500);
}

app.on('window-all-closed', () => {
  // seguimos vivos en el tray
});

// ---------- IPC ----------
ipcMain.handle('app:info', () => ({ fastTimer: FAST_TIMER, version: app.getVersion(), platform: process.platform }));
ipcMain.handle('snapshot', () => ({ state: game.getState(), status: readStatus(), services: servicesInstalled() }));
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
ipcMain.handle('battle:complete', (_e, minutes: BattleMinutes) => {
  const r = game.doCompleteBattle(minutes);
  broadcast();
  return { reward: r.reward, marshalId: r.marshalId };
});
ipcMain.handle('battle:abandon', (_e, minutes: BattleMinutes, elapsedSec: number) => {
  game.doAbandonBattle(minutes, elapsedSec);
  broadcast();
});
ipcMain.handle('territory:conquer', (_e, id: string) => {
  try {
    game.doConquer(id);
    broadcast();
    return { ok: true };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
});
ipcMain.handle('game:reset', () => {
  game.resetGame();
  broadcast();
});
ipcMain.handle('open:external', (_e, url: string) => shell.openExternal(url));
