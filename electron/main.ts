// Electron main process: window lifecycle, native menus, IPC and safe shutdown.
import { app, BrowserWindow, ipcMain, Menu, shell, nativeTheme, screen, type MenuItemConstructorOptions } from 'electron';
import path from 'node:path';
import { SaveManager, SettingsStore, type SaveMeta } from './saves';

const isMac = process.platform === 'darwin';
const devUrl = process.env.VITE_DEV_SERVER_URL;
let win: BrowserWindow | null = null;
let readyToClose = false;
let saves: SaveManager;
let settings: SettingsStore;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
}

app.setName('Life Simulator');

function createWindow() {
  const stored = settings.get().window as { width?: number; height?: number; x?: number; y?: number; maximized?: boolean } | undefined;
  const { workAreaSize } = screen.getPrimaryDisplay();
  const width = Math.min(stored?.width ?? 1480, workAreaSize.width);
  const height = Math.min(stored?.height ?? 940, workAreaSize.height);
  win = new BrowserWindow({
    width, height, x: stored?.x, y: stored?.y, minWidth: 1100, minHeight: 700,
    show: false,
    title: 'Life Simulator',
    backgroundColor: '#0b1020',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 16, y: 18 } : undefined,
    autoHideMenuBar: false,
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  if (stored?.maximized) win.maximize();
  win.once('ready-to-show', () => win?.show());

  if (devUrl) win.loadURL(devUrl);
  else win.loadFile(path.join(__dirname, '../dist/index.html'));

  // Never navigate away from the app; open external links in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!devUrl || !url.startsWith(devUrl)) e.preventDefault(); });

  const persistBounds = () => {
    if (!win || win.isDestroyed()) return;
    const b = win.getNormalBounds();
    settings.set({ window: { ...b, maximized: win.isMaximized() } });
  };
  win.on('resized', persistBounds);
  win.on('moved', persistBounds);
  win.on('maximize', persistBounds);
  win.on('unmaximize', persistBounds);

  // Ask the renderer to autosave before the window closes (never lose progress).
  win.on('close', (e) => {
    if (readyToClose || !win) return;
    e.preventDefault();
    win.webContents.send('app:before-close');
    setTimeout(() => { readyToClose = true; win?.close(); }, 5000);
  });
  win.on('closed', () => { win = null; });
}

function send(action: string) {
  win?.webContents.send('menu:action', action);
}

function buildMenu() {
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{
      label: 'Life Simulator',
      submenu: [
        { role: 'about' as const },
        { type: 'separator' as const },
        { label: 'Settings…', accelerator: 'Cmd+,', click: () => send('settings') },
        { type: 'separator' as const },
        { role: 'services' as const },
        { type: 'separator' as const },
        { role: 'hide' as const }, { role: 'hideOthers' as const }, { role: 'unhide' as const },
        { type: 'separator' as const },
        { role: 'quit' as const },
      ],
    }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Life…', accelerator: 'CmdOrCtrl+N', click: () => send('new') },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => send('save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => send('saveAs') },
        { label: 'Load Game…', accelerator: 'CmdOrCtrl+O', click: () => send('load') },
        { type: 'separator' },
        { label: 'Main Menu', accelerator: 'CmdOrCtrl+Shift+M', click: () => send('mainMenu') },
        ...(isMac ? [] : [{ type: 'separator' as const }, { label: 'Settings…', accelerator: 'Ctrl+,', click: () => send('settings') }, { type: 'separator' as const }, { role: 'quit' as const, label: 'Exit' }]),
      ],
    },
    {
      label: 'Game',
      submenu: [
        { label: 'Pause / Resume', accelerator: 'CmdOrCtrl+P', click: () => send('togglePause') },
        { type: 'separator' },
        { label: 'Speed: Normal', accelerator: 'CmdOrCtrl+1', click: () => send('speed1') },
        { label: 'Speed: Fast', accelerator: 'CmdOrCtrl+2', click: () => send('speed2') },
        { label: 'Speed: Faster', accelerator: 'CmdOrCtrl+3', click: () => send('speed3') },
        { label: 'Speed: Fastest', accelerator: 'CmdOrCtrl+4', click: () => send('speed4') },
        { type: 'separator' },
        { label: 'Advance 1 Day', accelerator: 'CmdOrCtrl+Shift+D', click: () => send('advanceDay') },
        { label: 'Advance 1 Week', accelerator: 'CmdOrCtrl+Shift+W', click: () => send('advanceWeek') },
        { label: 'Advance 1 Month', accelerator: 'CmdOrCtrl+Shift+N', click: () => send('advanceMonth') },
        { label: 'Advance 1 Year', accelerator: 'CmdOrCtrl+Shift+Y', click: () => send('advanceYear') },
      ],
    },
    {
      label: 'Go',
      submenu: [
        ['My Life', 'life', 'CmdOrCtrl+Alt+1'], ['Character', 'character', 'CmdOrCtrl+Alt+2'], ['Family', 'family', 'CmdOrCtrl+Alt+3'],
        ['Relationships', 'relationships', 'CmdOrCtrl+Alt+4'], ['Career', 'career', 'CmdOrCtrl+Alt+5'], ['Education', 'education', 'CmdOrCtrl+Alt+6'],
        ['Finances', 'finances', 'CmdOrCtrl+Alt+7'], ['Properties', 'properties', 'CmdOrCtrl+Alt+8'], ['Vehicles', 'vehicles', 'CmdOrCtrl+Alt+9'],
        ['World Map', 'world', ''], ['Activities', 'activities', ''],
      ].map(([label, id, acc]) => ({ label, accelerator: acc || undefined, click: () => send(`go:${id}`) })),
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' },
        ...(devUrl || !app.isPackaged ? [{ type: 'separator' as const }, { role: 'reload' as const }, { role: 'toggleDevTools' as const }] : []),
      ],
    },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, ...(isMac ? [{ type: 'separator' as const }, { role: 'front' as const }] : [{ role: 'close' as const }])] },
    { label: 'Help', submenu: [{ label: 'Keyboard Shortcuts', accelerator: 'CmdOrCtrl+/', click: () => send('shortcuts') }, { label: 'How to Play', click: () => send('help') }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerIpc() {
  const safe = <T>(fn: () => T) => { try { return { ok: true, value: fn() }; } catch (err) { return { ok: false, error: String((err as Error).message ?? err) }; } };
  ipcMain.handle('saves:list', () => safe(() => saves.list()));
  ipcMain.handle('saves:write', (_e, slot: string, meta: SaveMeta, json: string) => safe(() => saves.write(slot, meta, json)));
  ipcMain.handle('saves:read', (_e, slot: string) => safe(() => saves.read(slot)));
  ipcMain.handle('saves:delete', (_e, slot: string) => safe(() => saves.delete(slot)));
  ipcMain.handle('saves:backups', (_e, slot: string) => safe(() => saves.backups(slot)));
  ipcMain.handle('saves:restore', (_e, slot: string, file: string) => safe(() => saves.restoreBackup(slot, file)));
  ipcMain.handle('settings:get', () => settings.get());
  ipcMain.handle('settings:set', (_e, patch: Record<string, unknown>) => settings.set(patch));
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, dataPath: app.getPath('userData'), dark: nativeTheme.shouldUseDarkColors }));
  ipcMain.on('app:close-ready', () => { readyToClose = true; win?.close(); });
  ipcMain.on('app:quit', () => { app.quit(); });
}

app.whenReady().then(() => {
  const root = app.getPath('userData');
  saves = new SaveManager(root);
  settings = new SettingsStore(root);
  registerIpc();
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) { readyToClose = false; createWindow(); } });
});

app.on('window-all-closed', () => { if (!isMac) app.quit(); });
