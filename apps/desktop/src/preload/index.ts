import { contextBridge, ipcRenderer } from 'electron';

const api = {
  info: () => ipcRenderer.invoke('app:info'),
  snapshot: () => ipcRenderer.invoke('snapshot'),
  installServices: () => ipcRenderer.invoke('services:install'),
  getSchedule: () => ipcRenderer.invoke('schedule:get'),
  proposeSchedule: (s: unknown) => ipcRenderer.invoke('schedule:propose', s),
  proposeSettings: (s: unknown) => ipcRenderer.invoke('settings:propose', s),
  resetGame: () => ipcRenderer.invoke('game:reset'),
  openExternal: (url: string) => ipcRenderer.invoke('open:external', url),
  getPlan: () => ipcRenderer.invoke('plan:get'),
  dispatchPlan: (action: unknown) => ipcRenderer.invoke('plan:dispatch', action),
  exportPlan: () => ipcRenderer.invoke('plan:export'),
  importPlan: () => ipcRenderer.invoke('plan:import'),
  getFilter: () => ipcRenderer.invoke('filter:get'),
  setFilter: (patch: unknown) => ipcRenderer.invoke('filter:set', patch),
  toggleFilter: () => ipcRenderer.invoke('filter:toggle'),
  onUpdate: (cb: (payload: unknown) => void) => {
    const handler = (_: unknown, payload: unknown) => cb(payload);
    ipcRenderer.on('gloire:update', handler);
    return () => ipcRenderer.removeListener('gloire:update', handler);
  },
};

contextBridge.exposeInMainWorld('gloire', api);
export type GloireApi = typeof api;
