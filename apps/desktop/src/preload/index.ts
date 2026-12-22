import { contextBridge, ipcRenderer } from 'electron';

const api = {
  info: () => ipcRenderer.invoke('app:info'),
  snapshot: () => ipcRenderer.invoke('snapshot'),
  installServices: () => ipcRenderer.invoke('services:install'),
  getSchedule: () => ipcRenderer.invoke('schedule:get'),
  proposeSchedule: (s: unknown) => ipcRenderer.invoke('schedule:propose', s),
  proposeSettings: (s: unknown) => ipcRenderer.invoke('settings:propose', s),
  completeBattle: (minutes: number) => ipcRenderer.invoke('battle:complete', minutes),
  abandonBattle: (minutes: number, elapsedSec: number) => ipcRenderer.invoke('battle:abandon', minutes, elapsedSec),
  conquer: (id: string) => ipcRenderer.invoke('territory:conquer', id),
  resetGame: () => ipcRenderer.invoke('game:reset'),
  openExternal: (url: string) => ipcRenderer.invoke('open:external', url),
  onUpdate: (cb: (payload: unknown) => void) => {
    const handler = (_: unknown, payload: unknown) => cb(payload);
    ipcRenderer.on('gloire:update', handler);
    return () => ipcRenderer.removeListener('gloire:update', handler);
  },
};

contextBridge.exposeInMainWorld('gloire', api);
export type GloireApi = typeof api;
