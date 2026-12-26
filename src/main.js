'use strict';
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, nativeImage, nativeTheme, net, protocol, safeStorage, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { readSystem, steamValue, isProcessRunning } = require('./core/registry');
const { LAUNCHERS, DOWNLOADS } = require('./core/launchers');
const { Engine } = require('./core/engine');
const { NAME: CATEGORY } = require('./core/collections');
const { Artwork, SLOTS } = require('./core/artwork');
const { createPainter } = require('./painter');

const RESCAN_MS = 5 * 60 * 1000;
const TICK_MS = 5000;
const ICON = path.join(__dirname, '..', 'assets', 'app-icon.png');
const INDEX = path.join(__dirname, 'renderer', 'index.html');

// Tests replace the real Steam and registry with a fixture. Never available in packaged builds.
const fixture = !app.isPackaged && process.env.OPENSHELF_FIXTURE ? require(path.resolve(process.env.OPENSHELF_FIXTURE)) : null;
if (fixture) app.setPath('userData', fixture.userData);

protocol.registerSchemesAsPrivileged([{ scheme: 'art', privileges: { secure: true } }]);
app.setAppUserModelId('io.github.luis-0508.openshelf');

let win = null;
let tray = null;
let engine = null;
let artwork = null;
let quitting = false;
let announced = '';
const keyFile = () => path.join(app.getPath('userData'), 'steamgriddb.key');

function readKey() {
  try { return safeStorage.decryptString(fs.readFileSync(keyFile())); } catch { return ''; }
}

function saveKey(key) {
  if (!key) fs.rmSync(keyFile(), { force: true });
  else if (!safeStorage.isEncryptionAvailable()) throw new Error('Der Schlüssel kann auf diesem PC nicht sicher gespeichert werden.');
  else fs.writeFileSync(keyFile(), safeStorage.encryptString(key));
}

const realSystem = {
  env: process.env,
  readSystem,
  steamDir: async () => {
    const dir = await steamValue('SteamPath');
    return dir && fs.existsSync(path.join(dir, 'steam.exe')) ? path.normalize(dir) : null;
  },
  isSteamOpen: () => isProcessRunning('steam.exe'),
  isGameRunning: async () => Boolean(await steamValue('RunningAppID')),
  async stopSteam(dir) {
    spawn(path.join(dir, 'steam.exe'), ['-shutdown'], { detached: true, stdio: 'ignore' }).unref();
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (!(await isProcessRunning('steam.exe'))) return;
    }
    throw new Error('Steam ließ sich nicht schließen. Schließ es selbst, dann geht es automatisch weiter.');
  },
  startSteam: (dir) => spawn(path.join(dir, 'steam.exe'), [], { detached: true, stdio: 'ignore' }).unref(),
};

function view() {
  return {
    phase: engine.phase, error: engine.error, steamOpen: engine.steamOpen, lastScan: engine.lastScan, version: app.getVersion(),
    settings: engine.settings, hasKey: fs.existsSync(keyFile()), launchers: LAUNCHERS, installed: Object.keys(engine.clients), scanErrors: engine.scanErrors, category: CATEGORY, categoryError: engine.categoryError, unfiled: engine.unfiled.length,
    accounts: engine.accounts.map(({ id, name }) => ({ id, name })), account: engine.account,
    items: engine.items.map(({ game, status, reason, art, appid }) => ({
      id: game.id, title: game.title, launcher: game.launcher, status, reason, filed: status === 'added' && !engine.unfiled.includes(appid) && !engine.categoryError, target: `${game.exe} ${game.args}`.trim(),
      art: Object.fromEntries(Object.entries(art || {}).map(([slot, a]) => [slot, { source: a.source, url: `art://game/${encodeURIComponent(game.id)}/${slot}?v=${fileTime(a.file)}` }])),
    })),
  };
}

const fileTime = (f) => { try { return Math.round(fs.statSync(f).mtimeMs); } catch { return 0; } };

let pushTimer = null;
function push() {
  pushTimer ||= setTimeout(() => {
    pushTimer = null;
    if (win && !win.isDestroyed()) win.webContents.send('state', view());
    tray?.setToolTip(engine.pending.length ? `OpenShelf: ${count(engine.pending.length)} bereit` : 'OpenShelf');
  }, 60);
}

const count = (n) => (n === 1 ? '1 Spiel' : `${n} Spiele`);

function notify(title, body) {
  if (fixture || !Notification.isSupported() || (win?.isVisible() && win.isFocused())) return;
  const n = new Notification({ title, body, icon: ICON });
  n.on('click', show);
  n.show();
}

function show() {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    return;
  }
  win = new BrowserWindow({
    width: 1100, height: 760, minWidth: 420, minHeight: 520, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#242424' : '#ffffff', icon: ICON, title: 'OpenShelf',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.once('ready-to-show', () => win.show());
  // Coming back from installing a launcher or game should show it without waiting for the timer.
  win.on('focus', () => { if (engine.phase === 'idle' && Date.now() - engine.lastScan > 30000) engine.refresh(); });
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
  });
  win.on('closed', () => { win = null; });
  win.loadFile(INDEX);
}

function applyAutostart() {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: engine.settings.autostart, path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: ['--hidden'] });
}

function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('forbidden');
    return fn(...args);
  });
}

function registerIpc() {
  handle('state', view);
  handle('refresh', () => void engine.refresh());
  handle('add', (restart) => void engine.add({ restart: restart === true }));
  handle('override', (id, value) => {
    if (!engine.items.some((i) => i.game.id === id) || ![null, 'ignore', 'force'].includes(value)) throw new Error('invalid');
    engine.override(id, value);
  });
  handle('configure', (patch) => {
    if (!patch || typeof patch !== 'object') throw new Error('invalid');
    engine.configure(patch);
    if ('autostart' in patch) applyAutostart();
    if ('account' in patch || 'disabled' in patch || patch.auto === true) engine.refresh();
  });
  handle('set-key', (key) => {
    if (typeof key !== 'string' || !/^[\w-]{0,128}$/.test(key.trim())) throw new Error('Der Schlüssel enthält ungültige Zeichen.');
    saveKey(key.trim());
    push();
    engine.refresh();
  });
  handle('open-launcher', (id) => {
    const client = Object.hasOwn(engine.clients, id) && engine.clients[id];
    if (!client) throw new Error('invalid');
    if (fixture) return fixture.opened(client.exe);
    spawn(client.exe, client.args, { cwd: path.dirname(client.exe), detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  });
  handle('download-launcher', (id) => {
    if (!Object.hasOwn(DOWNLOADS, id)) throw new Error('invalid');
    return fixture ? fixture.opened(DOWNLOADS[id]) : shell.openExternal(DOWNLOADS[id]);
  });
  handle('open-backups', () => {
    const dir = path.join(app.getPath('userData'), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    return shell.openPath(dir);
  });
  handle('open-key-page', () => shell.openExternal('https://www.steamgriddb.com/profile/preferences/api'));
}

// A different version started by hand takes over from the running one, so updates never show the old window.
const self = { version: app.getVersion(), exe: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath };
if (!app.requestSingleInstanceLock(self)) app.quit();
else {
  app.on('second-instance', (_e, _argv, _cwd, other) => {
    if (!app.isPackaged || !other?.exe || other.version === self.version || engine?.phase === 'writing') return show();
    app.releaseSingleInstanceLock();
    spawn(other.exe, [], { detached: true, stdio: 'ignore' }).unref();
    app.quit();
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => {});
  app.whenReady().then(() => {
    const dataDir = app.getPath('userData');
    const draw = createPainter();
    artwork = fixture?.artwork?.({ dir: path.join(dataDir, 'art'), draw }) || new Artwork({ dir: path.join(dataDir, 'art'), draw, getKey: readKey });
    engine = new Engine({ dataDir, sys: fixture?.sys || realSystem, artwork });

    protocol.handle('art', (request) => {
      const [, id, slot] = new URL(request.url).pathname.split('/');
      const file = SLOTS.includes(slot) && artwork.cached(decodeURIComponent(id))?.slots[slot]?.file;
      return file ? net.fetch(pathToFileURL(file).toString()) : new Response('', { status: 404 });
    });

    engine.on('change', push);
    engine.on('added', (titles) => {
      announced = '';
      notify(`${count(titles.length)} in Steam`, titles.slice(0, 4).join(', ') + (titles.length > 4 ? ' und mehr' : ''));
    });
    engine.on('waiting', (n) => {
      const ids = engine.pending.map((i) => i.game.id).join();
      if (ids !== announced) notify(`${count(n)} bereit`, 'Sobald du Steam schließt, kommen sie dazu.');
      announced = ids;
    });

    registerIpc();
    tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
    tray.setToolTip('OpenShelf');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'OpenShelf öffnen', click: show },
      { label: 'Jetzt nach Spielen suchen', click: () => engine.refresh() },
      { type: 'separator' },
      { label: 'Beenden', click: () => app.quit() },
    ]));
    tray.on('click', show);
    applyAutostart();
    if (!process.argv.includes('--hidden')) show();
    engine.refresh();
    setInterval(() => { if (engine.phase === 'idle') engine.refresh(); }, RESCAN_MS);
    setInterval(() => engine.tick().catch(() => {}), fixture ? 300 : TICK_MS);
  });
}
