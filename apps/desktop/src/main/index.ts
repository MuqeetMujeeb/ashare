import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage } from 'electron';
import path from 'path';
import { SyncDaemon } from './SyncDaemon';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let syncDaemon: SyncDaemon | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 700,
    minWidth: 360,
    minHeight: 500,
    frame: false,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0a0a1a',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('close', (event) => {
    if (app.isQuitting) return;
    event.preventDefault();
    mainWindow?.hide();
  });
}

function createTray(): void {
  const iconPath = path.join(__dirname, '../../assets/tray-icon.png');
  let icon: Electron.NativeImage;

  try {
    icon = nativeImage.createFromPath(iconPath);
  } catch {
    icon = nativeImage.createEmpty();
  }

  tray = new Tray(icon.resize({ width: 16, height: 16 }));

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open Ashare', click: () => mainWindow?.show() },
    { type: 'separator' },
    { label: 'Sync Status', enabled: false },
    { label: 'Force Sync', click: () => syncDaemon?.forceSync() },
    { type: 'separator' },
    { label: 'Preferences...', click: () => mainWindow?.show() },
    { type: 'separator' },
    {
      label: 'Quit Ashare',
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setToolTip('Ashare — Sync Daemon');
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    mainWindow?.isVisible() ? mainWindow.hide() : mainWindow?.show();
  });
}

// ── IPC Handlers ──

ipcMain.handle('sync:start', async (_event, config: { projectId: string; localPath: string; apiToken: string }) => {
  if (syncDaemon) {
    await syncDaemon.stop();
  }
  syncDaemon = new SyncDaemon(config.projectId, config.localPath, config.apiToken);
  await syncDaemon.start();
  return { success: true };
});

ipcMain.handle('sync:stop', async () => {
  if (syncDaemon) {
    await syncDaemon.stop();
    syncDaemon = null;
  }
  return { success: true };
});

ipcMain.handle('sync:status', () => {
  return {
    isRunning: syncDaemon?.isRunning ?? false,
    lastSync: syncDaemon?.lastSyncTime ?? null,
    syncedFiles: syncDaemon?.syncedFileCount ?? 0,
  };
});

ipcMain.handle('sync:forceSync', async () => {
  if (syncDaemon) {
    await syncDaemon.forceSync();
    return { success: true };
  }
  return { success: false, error: 'Sync daemon not running' };
});

ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
  mainWindow?.isMaximized() ? mainWindow.unmaximize() : mainWindow?.maximize();
});
ipcMain.handle('window:close', () => mainWindow?.hide());

// ── App lifecycle ──

app.whenReady().then(() => {
  createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  // Keep running in tray on macOS
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  } else {
    mainWindow?.show();
  }
});

app.on('before-quit', async () => {
  app.isQuitting = true;
  if (syncDaemon) {
    await syncDaemon.stop();
  }
});

declare module 'electron' {
  interface App {
    isQuitting: boolean;
  }
}

app.isQuitting = false;
