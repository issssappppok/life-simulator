// Preload: a minimal, typed bridge between the sandboxed renderer and the main process.
import { contextBridge, ipcRenderer } from 'electron';

const api = {
  isDesktop: true,
  saves: {
    list: () => ipcRenderer.invoke('saves:list'),
    write: (slot: string, meta: unknown, json: string) => ipcRenderer.invoke('saves:write', slot, meta, json),
    read: (slot: string) => ipcRenderer.invoke('saves:read', slot),
    delete: (slot: string) => ipcRenderer.invoke('saves:delete', slot),
    backups: (slot: string) => ipcRenderer.invoke('saves:backups', slot),
    restore: (slot: string, file: string) => ipcRenderer.invoke('saves:restore', slot, file),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch: Record<string, unknown>) => ipcRenderer.invoke('settings:set', patch),
  },
  info: () => ipcRenderer.invoke('app:info'),
  onMenu: (cb: (action: string) => void) => {
    const handler = (_e: unknown, action: string) => cb(action);
    ipcRenderer.on('menu:action', handler);
    return () => ipcRenderer.removeListener('menu:action', handler);
  },
  onBeforeClose: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on('app:before-close', handler);
    return () => ipcRenderer.removeListener('app:before-close', handler);
  },
  closeReady: () => ipcRenderer.send('app:close-ready'),
  quit: () => ipcRenderer.send('app:quit'),
};

contextBridge.exposeInMainWorld('lifesim', api);
