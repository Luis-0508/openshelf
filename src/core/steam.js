'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { T, parseBinary, serializeBinary, parseText, field } = require('./vdf');
const { normPath } = require('./text');

const STEAM_ID_BASE = 76561197960265728n;
const readText = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

/** Steam accounts that have used this PC, most recent first. */
function accounts(steamDir) {
  const users = parseText(readText(path.join(steamDir, 'config', 'loginusers.vdf'))).users || {};
  return Object.entries(users)
    .filter(([id]) => /^\d{17}$/.test(id))
    .map(([id, u]) => ({ id: String(BigInt(id) - STEAM_ID_BASE), name: u.personaname || u.accountname || id, recent: u.mostrecent === '1', time: Number(u.timestamp) || 0 }))
    .sort((a, b) => b.recent - a.recent || b.time - a.time);
}

/** Games Steam itself has installed, across all library folders. */
function installedGames(steamDir) {
  const folders = parseText(readText(path.join(steamDir, 'steamapps', 'libraryfolders.vdf'))).libraryfolders || {};
  const roots = [...new Set([steamDir, ...Object.values(folders).map((f) => f?.path).filter(Boolean)].map(normPath))];
  const games = [];
  for (const root of roots) {
    let files = [];
    try { files = fs.readdirSync(path.join(root, 'steamapps')).filter((f) => /^appmanifest_\d+\.acf$/.test(f)); } catch { continue; }
    for (const file of files) {
      const app = parseText(readText(path.join(root, 'steamapps', file))).appstate;
      if (app?.name) games.push({ title: app.name, dir: path.join(root, 'steamapps', 'common', app.installdir || '') });
    }
  }
  return { games, libraries: roots.map((r) => path.join(r, 'steamapps', 'common')) };
}

const configDir = (steamDir, account) => path.join(steamDir, 'userdata', account, 'config');
const quote = (s) => `"${s}"`;

function readShortcuts(steamDir, account) {
  const file = path.join(configDir(steamDir, account), 'shortcuts.vdf');
  if (!fs.existsSync(file)) return { file, raw: null, root: [{ type: T.MAP, key: 'shortcuts', value: [] }], list: [] };
  const raw = fs.readFileSync(file);
  const root = parseBinary(raw);
  const map = root.find((f) => f.key.toLowerCase() === 'shortcuts');
  // Refuse to touch a file we cannot reproduce byte for byte.
  if (!map || !serializeBinary(root).equals(raw)) throw new Error('shortcuts.vdf hat ein unbekanntes Format und wurde nicht verändert.');
  const list = map.value.filter((f) => f.type === T.MAP).map(({ value: s }) => ({
    appid: (field(s, 'appid') ?? 0) >>> 0, title: field(s, 'AppName') || '', exe: field(s, 'Exe') || '', args: field(s, 'LaunchOptions') || '',
  }));
  return { file, raw, root, list };
}

/** Steam's own scheme for non-Steam ids: CRC32 of target and name, top bit set. */
function shortcutId(game, taken = new Set()) {
  for (let salt = ''; ; salt += ' ') {
    const id = (zlib.crc32(quote(game.exe) + game.title + game.args + salt) | 0x80000000) >>> 0;
    if (!taken.has(id)) return id;
  }
}

function toEntry(game, appid, icon, launcherName) {
  const str = (key, value) => ({ type: T.STRING, key, value });
  const int = (key, value) => ({ type: T.INT32, key, value });
  return [
    int('appid', appid | 0), str('AppName', game.title), str('Exe', quote(game.exe)), str('StartDir', quote(game.startDir)), str('icon', icon || ''),
    str('ShortcutPath', ''), str('LaunchOptions', game.args || ''), int('IsHidden', 0), int('AllowDesktopConfig', 1), int('AllowOverlay', 1),
    int('OpenVR', 0), int('Devkit', 0), str('DevkitGameID', ''), int('DevkitOverrideAppID', 0), int('LastPlayTime', 0), str('FlatpakAppID', ''),
    { type: T.MAP, key: 'tags', value: [str('0', launcherName)] },
  ];
}

const GRID = { portrait: 'p', banner: '', hero: '_hero', logo: '_logo' };

/** Copies artwork into Steam's grid folder. Images that already exist for this id are kept. */
function copyArtwork(gridDir, appid, art) {
  fs.mkdirSync(gridDir, { recursive: true });
  for (const [slot, suffix] of Object.entries(GRID)) {
    const src = art?.[slot]?.file;
    if (!src || ['.png', '.jpg'].some((e) => fs.existsSync(path.join(gridDir, `${appid}${suffix}${e}`)))) continue;
    fs.copyFileSync(src, path.join(gridDir, `${appid}${suffix}${path.extname(src)}`));
  }
}

/** Swaps covers OpenShelf drew itself for better ones found later. Images chosen by the user are not touched. */
function replaceDrawn(steamDir, account, appid, art, drawnDir) {
  const gridDir = path.join(configDir(steamDir, account), 'grid');
  for (const [slot, suffix] of Object.entries(GRID)) {
    if (!art?.[slot]) continue;
    const current = path.join(gridDir, `${appid}${suffix}.png`);
    if (!fs.existsSync(current)) continue;
    const bytes = fs.readFileSync(current);
    const drawnByUs = fs.readdirSync(drawnDir).filter((f) => /^drawn\d*-/.test(f) && f.endsWith(`-${slot}.png`)).some((f) => fs.readFileSync(path.join(drawnDir, f)).equals(bytes));
    if (!drawnByUs || fs.readFileSync(art[slot].file).equals(bytes)) continue;
    fs.rmSync(current);
    copyArtwork(gridDir, appid, { [slot]: art[slot] });
  }
}

function backup(raw, dir, account, kind = 'shortcuts', ext = 'vdf') {
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.writeFileSync(path.join(dir, `${kind}-${account}-${stamp}.${ext}`), raw);
  const mine = fs.readdirSync(dir).filter((f) => f.startsWith(`${kind}-${account}-`)).sort();
  for (const old of mine.slice(0, -10)) fs.unlinkSync(path.join(dir, old));
}

/** Appends games to shortcuts.vdf. Steam must be closed, because it rewrites this file on exit. */
function addShortcuts({ steamDir, account, items, backupDir, launcherNames }) {
  const { file, raw, root, list } = readShortcuts(steamDir, account);
  const entries = root.find((f) => f.key.toLowerCase() === 'shortcuts').value;
  const taken = new Set(list.map((s) => s.appid));
  let next = entries.reduce((max, e) => Math.max(max, Number(e.key) || 0), -1) + 1;
  const added = {};
  const gridDir = path.join(path.dirname(file), 'grid');
  for (const { game, art } of items) {
    const appid = shortcutId(game, taken);
    taken.add(appid);
    copyArtwork(gridDir, appid, art);
    const icon = game.icon && fs.existsSync(game.icon) ? game.icon : '';
    entries.push({ type: T.MAP, key: String(next++), value: toEntry(game, appid, icon, launcherNames[game.launcher] || '') });
    added[game.id] = appid;
  }
  if (raw) backup(raw, backupDir, account);
  const tmp = `${file}.openshelf.tmp`;
  fs.writeFileSync(tmp, serializeBinary(root));
  fs.renameSync(tmp, file);
  return added;
}

module.exports = { accounts, installedGames, readShortcuts, addShortcuts, replaceDrawn, backup, shortcutId, configDir };
