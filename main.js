'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  clipboard,
  Menu,
  Tray,
  nativeImage,
  shell
} = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { Store, DEFAULTS } = require('./src/store');
const { parseMany } = require('./src/uri');
const { fetchSubscription } = require('./src/subscription');
const { SingBoxManager, resolveCorePath } = require('./src/singbox');
const { SystemProxy } = require('./src/system-proxy');
const { validate } = require('./src/preferences');
const coreInstaller = require('./src/core-install');
const systemProxy = new SystemProxy();
const { tcpPing, pingGroup } = require('./src/ping');
const { tr } = require('./src/i18n');

let win = null;
let store = null;
let manager = null;
let tray = null;
let quitting = false;
let reconnectTimer = null;
let stopped = false;
let tasks = Promise.resolve();
function enqueue(job) {
  tasks = tasks.then(job, job);
  return tasks;
}
const connect = () => enqueue(connectNow);
const disconnect = () => enqueue(disconnectNow);
const legacyFile = path.join(app.getPath('appData'), 'flux', 'flux.json');
const profileDir = path.join(app.getPath('appData'), 'Flux Next');
app.setPath('userData', profileDir);
app.setPath('sessionData', profileDir);
const coreDir = path.join(profileDir, 'core', coreInstaller.version);
let installing = false;
const portable = !!process.env.PORTABLE_EXECUTABLE_FILE;
const locked = () => state.status !== 'disconnected';
const blocked = () => ({ ok: false, error: tr(lang(), 'err.disconnectFirst') });
const canImport = () =>
  !store.data.imported && !store.servers.length && !store.subscriptions.length && fs.existsSync(legacyFile);

const state = {
  status: 'disconnected',
  startedAt: null,
  error: null,
  totals: { up: 0, down: 0 }
};

function baseDir() {
  return app.isPackaged ? process.resourcesPath : __dirname;
}

function lang() {
  return store?.settings?.language || 'ru';
}

function showWindow() {
  if (!win) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function applyLaunchSettings() {
  if (!store || !app.isPackaged || portable) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(store.settings.launchAtLogin),
      name: 'Flux Next',
      args: ['--autostart']
    });
  } catch {
    /* unsupported platform */
  }
}

function trayMenu() {
  return Menu.buildFromTemplate([
    { label: tr(lang(), 'tray.show'), click: showWindow },
    { label: tr(lang(), 'tray.connect'), click: () => connect() },
    { label: tr(lang(), 'tray.disconnect'), click: () => disconnect() },
    { type: 'separator' },
    {
      label: tr(lang(), 'tray.quit'),
      click: () => {
        quitting = true;
        app.quit();
      }
    }
  ]);
}

function destroyTray() {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

function setupTray() {
  if (!store?.settings.closeToTray) {
    destroyTray();
    return;
  }
  if (!tray) {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'flux.ico'));
    tray = new Tray(icon);
    tray.on('click', showWindow);
  }
  tray.setToolTip(tr(lang(), 'tray.tooltip'));
  tray.setContextMenu(trayMenu());
}

let versionCache;
function coreVersion() {
  const key = coreInfo().path;
  if (!versionCache || versionCache.key !== key) versionCache = { key, value: readCoreVersion() };
  return versionCache.value;
}
function readCoreVersion() {
  return new Promise((resolve) => {
    const binPath = coreInfo().path;
    if (!binPath || !fs.existsSync(binPath)) {
      resolve('');
      return;
    }
    execFile(binPath, ['version'], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
      if (error) {
        resolve('');
        return;
      }
      resolve(
        String(stdout || '')
          .split(/\r?\n/)[0]
          .trim()
      );
    });
  });
}

async function appInfo() {
  return {
    version: app.getVersion(),
    electron: process.versions.electron,
    core: await coreVersion()
  };
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function coreInfo() {
  const custom = store?.settings?.corePath;
  const devPath = app.isPackaged ? '' : resolveCorePath(baseDir());
  const binPath =
    custom || (devPath && fs.existsSync(devPath) ? devPath : path.join(coreDir, 'sing-box.exe'));
  return { path: binPath, found: require('node:fs').existsSync(binPath) };
}

function subscriptionOptions() {
  const settings = store.settings;
  const options = {
    userAgent: settings.userAgent || 'Flux-Next/0.5',
    timeout: Math.max(5, Number(settings.subscriptionTimeout) || 15) * 1000,
    lang: settings.language || 'ru'
  };
  if (!settings.hwidEnabled) return options;
  const deviceOs =
    process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux';
  return {
    ...options,
    hwid: settings.hwid,
    deviceOs,
    osVersion: os.release(),
    deviceModel: 'Desktop'
  };
}

function publicState() {
  return {
    status: state.status,
    startedAt: state.startedAt,
    error: state.error,
    totals: state.totals,
    selectedId: store.selectedId
  };
}

async function connectNow() {
  if (quitting || locked()) return publicState();
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const server = store.selected;
  if (!server) {
    state.error = tr(lang(), 'err.noServer');
    send('vpn:state', publicState());
    return publicState();
  }

  state.status = 'connecting';
  state.error = null;
  send('vpn:state', publicState());

  try {
    await manager.start(server, {
      listenPort: store.settings.listenPort,
      clashPort: store.settings.clashPort,
      logLevel: store.settings.logLevel,
      proxyMode: store.settings.proxyMode,
      bypassLan: store.settings.bypassLan,
      allowLan: store.settings.allowLan,
      ipv6: store.settings.ipv6,
      dnsRemote: store.settings.dnsRemote,
      dnsStrategy: store.settings.dnsStrategy,
      lang: lang()
    });
    if (store.settings.systemProxy && process.platform === 'win32') {
      await systemProxy.enable(store.settings.listenPort, lang());
    }
    if (!manager.running) throw Error(tr(lang(), 'log.coreExit', { code: '—', signal: '—' }));
    state.status = 'connected';
    state.startedAt = Date.now();
    state.totals = { up: 0, down: 0 };
    send('vpn:state', publicState());
  } catch (error) {
    await manager.stop();
    await restoreProxy();
    state.status = 'disconnected';
    state.error = error.message;
    send('vpn:log', { line: `[error] ${error.message}`, level: 'error' });
    send('vpn:state', publicState());
  }
  return publicState();
}

async function restoreProxy() {
  try {
    await systemProxy.restore();
  } catch (error) {
    state.error = error.message;
    send('vpn:log', { line: error.message, level: 'error' });
  }
}

async function disconnectNow() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (state.status === 'disconnected') {
    await restoreProxy();
    return publicState();
  }
  state.error = null;
  state.status = 'disconnecting';
  send('vpn:state', publicState());
  await manager.stop();
  await restoreProxy();
  state.status = 'disconnected';
  state.startedAt = null;
  send('vpn:state', publicState());
  return publicState();
}

function registerIpc() {
  ipcMain.handle('app:bootstrap', async () => ({
    servers: store.servers,
    subscriptions: store.subscriptions,
    settings: store.settings,
    state: publicState(),
    core: coreInfo(),
    info: { version: app.getVersion(), electron: process.versions.electron, core: '' },
    legacy: canImport(),
    canLaunch: app.isPackaged && !portable,
    platform: process.platform
  }));

  ipcMain.handle('window:action', (_event, action) => {
    if (!win) return;
    if (action === 'min') win.minimize();
    if (action === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
    if (action === 'close') win.close();
  });
  ipcMain.handle('profile:import', () => {
    if (locked() || !canImport()) return { ok: false };
    try {
      store.importLegacy(legacyFile);
      setupTray();
      return {
        ok: true,
        servers: store.servers,
        subscriptions: store.subscriptions,
        settings: store.settings,
        state: publicState()
      };
    } catch {
      return { ok: false };
    }
  });
  ipcMain.handle('servers:star', (_event, id) => store.toggleFavorite(id));
  ipcMain.handle('servers:add', (_event, text) => {
    const { parsed, failed } = parseMany(text, lang());
    const added = store.addServers(parsed);
    send('vpn:state', publicState());
    return { added, failed, servers: store.servers };
  });

  ipcMain.handle('sub:add', async (_event, payload) => {
    const url = typeof payload === 'string' ? payload : payload?.url;
    const name = typeof payload === 'object' ? payload?.name : '';
    try {
      const { servers, failed } = await fetchSubscription(url, subscriptionOptions());
      if (
        locked() &&
        store.subscriptions.some((s) => s.url === url.trim() && s.id === store.selected?.subscriptionId)
      )
        return blocked();
      const { subscription, added } = store.addSubscription(url.trim(), name, servers);
      send('vpn:state', publicState());
      return {
        ok: true,
        subscription,
        added: added.length,
        failed,
        servers: store.servers,
        subscriptions: store.subscriptions
      };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('sub:refresh', async (_event, id) => {
    const subscription = store.subscriptions.find((item) => item.id === id);
    if (!subscription) return { ok: false, error: tr(lang(), 'err.subNotFound') };
    try {
      const { servers, failed } = await fetchSubscription(subscription.url, subscriptionOptions());
      if (locked() && store.selected?.subscriptionId === id) return blocked();
      if (!store.subscriptions.includes(subscription))
        return { ok: false, error: tr(lang(), 'err.subNotFound') };
      const result = store.refreshSubscription(id, servers);
      send('vpn:state', publicState());
      return {
        ok: true,
        subscription: result.subscription,
        added: result.added.length,
        failed,
        servers: store.servers,
        subscriptions: store.subscriptions
      };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('sub:remove', (_event, id) => {
    if (locked() && store.selected?.subscriptionId === id) return blocked();
    store.removeSubscription(id);
    send('vpn:state', publicState());
    return { ok: true, servers: store.servers, subscriptions: store.subscriptions };
  });

  ipcMain.handle('servers:remove', (_event, id) => {
    if (store.selectedId === id && state.status !== 'disconnected') {
      return { ok: false, error: tr(lang(), 'err.disconnectFirst') };
    }
    store.removeServer(id);
    send('vpn:state', publicState());
    return { ok: true, servers: store.servers };
  });

  ipcMain.handle('servers:select', (_event, id) => {
    if (state.status !== 'disconnected') {
      return { ok: false, error: tr(lang(), 'err.disconnectFirst') };
    }
    const ok = store.selectServer(id);
    send('vpn:state', publicState());
    return { ok };
  });

  ipcMain.handle('ping:server', async (_event, id) => {
    const server = store.servers.find((item) => item.id === id);
    if (!server) return null;
    return tcpPing(server.server, server.port);
  });

  ipcMain.handle('ping:all', () => pingGroup([...store.servers]));
  ipcMain.handle('ping:subscription', (_event, id) =>
    pingGroup(store.servers.filter((s) => s.subscriptionId === id))
  );
  ipcMain.handle('settings:set', (_event, patch) => {
    let clean;
    try {
      clean = validate(patch, store.settings, DEFAULTS.settings, locked());
    } catch (error) {
      return { error: error.message };
    }
    const settings = store.updateSettings(clean);
    if ('launchAtLogin' in clean) applyLaunchSettings();
    if ('closeToTray' in clean) setupTray();
    if ('language' in clean) setupTray();
    if (!settings.autoReconnect) clearTimeout(reconnectTimer);
    return settings;
  });

  ipcMain.handle('settings:reset', () => {
    if (locked()) return blocked();
    const hwid = store.settings.hwid;
    const settings = store.updateSettings({ ...DEFAULTS.settings, hwid });
    manager.binPath = coreInfo().path;
    applyLaunchSettings();
    setupTray();
    return { settings, core: coreInfo() };
  });

  ipcMain.handle('hwid:regen', () => {
    const hwid = require('node:crypto').randomUUID();
    store.updateSettings({ hwid });
    return store.settings;
  });

  ipcMain.handle('clipboard:write', (_event, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  ipcMain.handle('app:info', () => appInfo());

  ipcMain.handle('app:open-data', () => shell.openPath(app.getPath('userData')));

  ipcMain.handle('core:install', async () => {
    if (locked() || installing || coreInfo().found) return null;
    installing = true;
    try {
      const binPath = await coreInstaller.install(coreDir, (url, options) =>
        require('electron').net.fetch(url, options)
      );
      if (locked() || (coreInfo().found && coreInfo().path !== binPath)) return null;
      if (store.settings.corePath) store.updateSettings({ corePath: '' });
      versionCache = null;
      manager.binPath = binPath;
      return coreInfo();
    } catch {
      return null;
    } finally {
      installing = false;
    }
  });

  ipcMain.handle('core:select', async () => {
    if (locked()) return null;
    const result = await dialog.showOpenDialog(win, {
      title: tr(lang(), 'dialog.selectCore'),
      filters: [{ name: 'sing-box', extensions: ['exe'] }],
      properties: ['openFile']
    });
    if (locked() || result.canceled || !result.filePaths[0]) return null;
    const binPath = result.filePaths[0];
    store.updateSettings({ corePath: binPath });
    manager.binPath = binPath;
    return { path: binPath, found: true };
  });

  ipcMain.handle('clipboard:read', () => clipboard.readText());

  ipcMain.handle('vpn:connect', () => connect());
  ipcMain.handle('vpn:disconnect', () => disconnect());
}

function createWindow() {
  win = new BrowserWindow({
    width: 1140,
    height: 769,
    minWidth: 890,
    minHeight: 640,
    frame: false,
    backgroundColor: '#101118',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, 'assets', 'flux.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      offscreen: !app.isPackaged && process.argv.includes('--test-offscreen'),
      sandbox: true
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    const startHidden = process.argv.includes('--autostart') && store?.settings?.startMinimized;
    if (!startHidden) win.show();
    else if (!tray) {
      win.showInactive();
      win.minimize();
    }
  });

  win.on('close', (event) => {
    if (!quitting && store?.settings?.closeToTray) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    win = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showWindow();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    if (process.platform === 'win32') app.setAppUserModelId('app.flux.next');
    try {
      store = new Store(app.getPath('userData'));
    } catch {
      dialog.showErrorBox(
        'Flux Next',
        'Не удалось открыть профиль. Ваши данные сохранены без изменений.\n' + profileDir
      );
      app.quit();
      return;
    }
    setupTray();
    manager = new SingBoxManager({
      binPath: coreInfo().path,
      workDir: app.getPath('userData')
    });

    // Keep private network identifiers out of the visible diagnostics.
    manager.on('log', (line, level) => {
      const clean = line.replace(/gateway_mac\s+[^\s,]+/gi, 'gateway_mac ***');
      send('vpn:log', { line: clean, level });
    });
    manager.on('traffic', (traffic) => {
      state.totals.up += traffic.up;
      state.totals.down += traffic.down;
      send('vpn:traffic', { ...traffic, totals: state.totals });
    });
    manager.on('exit', ({ code, signal }) => {
      if (state.status !== 'connected') return;
      enqueue(async () => {
        if (state.status !== 'connected' || manager.running) return;
        state.error = tr(lang(), 'log.coreExit', { code, signal });
        send('vpn:log', { line: state.error, level: 'error' });
        await restoreProxy();
        state.status = 'disconnected';
        state.startedAt = null;
        send('vpn:state', publicState());
        if (store.settings.autoReconnect && !quitting) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            if (!locked() && !quitting) connect();
          }, 3000);
        }
      });
    });

    registerIpc();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else showWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !store?.settings?.closeToTray) app.quit();
  });

  app.on('before-quit', (event) => {
    if (stopped || !manager) return;
    event.preventDefault();
    quitting = true;
    clearTimeout(reconnectTimer);
    disconnect().finally(() => {
      stopped = true;
      destroyTray();
      app.quit();
    });
  });
}
