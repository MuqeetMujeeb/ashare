import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('ashare', {
  sync: {
    start: (config: { projectId: string; localPath: string; apiToken: string }) =>
      ipcRenderer.invoke('sync:start', config),
    stop: () => ipcRenderer.invoke('sync:stop'),
    status: () => ipcRenderer.invoke('sync:status'),
    forceSync: () => ipcRenderer.invoke('sync:forceSync'),
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
  },
});

export type AshareAPI = {
  sync: {
    start: (config: { projectId: string; localPath: string; apiToken: string }) => Promise<{ success: boolean }>;
    stop: () => Promise<{ success: boolean }>;
    status: () => Promise<{ isRunning: boolean; lastSync: string | null; syncedFiles: number }>;
    forceSync: () => Promise<{ success: boolean; error?: string }>;
  };
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<void>;
    close: () => Promise<void>;
  };
};
