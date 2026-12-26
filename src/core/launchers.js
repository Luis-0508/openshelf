'use strict';
// Every scanner returns games: { id, launcher, title, dir, exe, args, startDir, icon?, art? }
// `exe` + `args` is what Steam starts. `art` carries store ids or URLs for the artwork lookup.
const fs = require('node:fs');
const path = require('node:path');
const { normPath } = require('./text');
const { systemExe } = require('./registry');

const LAUNCHERS = {
  epic: 'Epic Games', gog: 'GOG', ea: 'EA app', ubisoft: 'Ubisoft Connect', battlenet: 'Battle.net',
  xbox: 'Xbox', rockstar: 'Rockstar Games', riot: 'Riot Games', amazon: 'Amazon Games', itch: 'itch.io',
};

// Official pages. OpenShelf only opens them; downloading and signing in stay with the user.
const DOWNLOADS = {
  epic: 'https://store.epicgames.com/de/download', gog: 'https://www.gog.com/galaxy', ea: 'https://www.ea.com/de/ea-app',
  ubisoft: 'https://www.ubisoft.com/de-de/ubisoft-connect/download', battlenet: 'https://download.battle.net/de-de/desktop',
  xbox: 'https://www.xbox.com/de-DE/apps/xbox-app-for-pc', rockstar: 'https://www.rockstargames.com/rockstar-games-launcher',
  riot: 'https://www.riotgames.com/de', amazon: 'https://gaming.amazon.com/amazon-games-app', itch: 'https://itch.io/app',
};

const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const firstExe = (command) => (command || '').match(/^\s*"([^"]+\.exe)"|^\s*(.+?\.exe)/i)?.slice(1).find(Boolean) || null;
const iconPath = (value) => (value || '').replace(/^"|"$/g, '').replace(/",?-?\d*$|,-?\d+$/, '');

/** Joins a path from launcher metadata and rejects anything that leaves the game folder. */
function within(dir, rel) {
  const full = path.resolve(dir, String(rel || '').replace(/^[\\/]+/, ''));
  return normPath(full).startsWith(normPath(dir) + '\\') ? full : null;
}

function epic(sys, env) {
  const data = path.join(env.programData, 'Epic', 'EpicGamesLauncher', 'Data');
  const dir = sys.epicData && isDir(path.join(sys.epicData, 'Manifests')) ? path.join(sys.epicData, 'Manifests') : path.join(data, 'Manifests');
  if (!isDir(dir)) return [];
  const launcher = firstExe(sys.handlers?.epic);
  const images = epicImages(path.join(path.dirname(dir), 'Catalog', 'catcache.bin'));
  const games = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.item'))) {
    let m;
    try { m = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8').replace(/^\uFEFF/, '')); } catch { continue; }
    const cats = m.AppCategories || [];
    const isAddon = m.MainGameAppName && m.AppName !== m.MainGameAppName;
    const isApp = !cats.length || cats.includes('games') || cats.includes('applications');
    const isEngine = cats.some((c) => /^(engines|plugins|digitalextras)/.test(c));
    if (isAddon || !isApp || isEngine || m.bIsIncompleteInstall || !m.LaunchExecutable || !isDir(m.InstallLocation)) continue;
    const exe = within(m.InstallLocation, m.LaunchExecutable);
    const key = [m.CatalogNamespace, m.CatalogItemId, m.AppName].filter(Boolean).map(encodeURIComponent).join('%3A');
    // Going through the launcher signs the player in; many Epic games refuse a direct start.
    const viaLauncher = launcher && isFile(launcher);
    if (!viaLauncher && !(exe && isFile(exe))) continue;
    games.push({
      id: `epic:${m.AppName}`, title: m.DisplayName, dir: m.InstallLocation, icon: exe,
      exe: viaLauncher ? launcher : exe,
      args: viaLauncher ? `"com.epicgames.launcher://apps/${key}?action=launch&silent=true"` : m.LaunchCommand || '',
      startDir: viaLauncher ? path.dirname(launcher) : path.dirname(exe),
      art: { urls: images.get(m.CatalogItemId) },
    });
  }
  return games;
}

function epicImages(file) {
  const map = new Map();
  try {
    for (const item of JSON.parse(Buffer.from(fs.readFileSync(file, 'utf8'), 'base64').toString('utf8'))) {
      const by = Object.fromEntries((item.keyImages || []).map((i) => [i.type, i.url]));
      map.set(item.id, { portrait: by.DieselGameBoxTall, banner: by.DieselGameBox, hero: by.DieselGameBox, logo: by.DieselGameBoxLogo });
    }
  } catch { /* The cache is optional; Steam artwork covers most games. */ }
  return map;
}

function gog(sys) {
  return (sys.gog || [])
    .filter((g) => !g.dependsOn && isFile(g.exe))
    .map((g) => ({
      id: `gog:${g.gameID || g.key}`, title: g.gameName, dir: g.path || path.dirname(g.exe), icon: g.exe,
      exe: g.exe, args: g.launchParam || '', startDir: isDir(g.workingDir) ? g.workingDir : path.dirname(g.exe),
      art: { gogId: g.gameID || g.key },
    }));
}

function ea(sys) {
  const games = [];
  for (const u of sys.uninstall || []) {
    if (!/EAInstaller|__Installer|\\Cleanup\.exe/i.test(u.uninstall) || !isDir(u.location)) continue;
    let xml = '';
    try { xml = fs.readFileSync(path.join(u.location, '__Installer', 'installerdata.xml'), 'utf8'); } catch { /* fall back to DisplayIcon */ }
    const exes = [...xml.matchAll(/<launcher\b[\s\S]*?<\/launcher>/g)]
      .filter(([block]) => !/<trial>\s*(1|true)\s*<\/trial>/i.test(block))
      .map(([block]) => block.match(/<filePath>([^<]+)<\/filePath>/)?.[1].replace(/^\[[^\]]*\]/, '').replace(/&amp;/g, '&'))
      .filter((f) => f && !/trial/i.test(f))
      .map((f) => within(u.location, f));
    const exe = [...exes, iconPath(u.icon)].find((f) => f && /\.exe$/i.test(f) && isFile(f));
    if (!exe) continue;
    const contentId = xml.match(/<contentID>([^<]+)</)?.[1];
    games.push({ id: `ea:${contentId || normPath(u.location)}`, title: u.name, dir: u.location, icon: exe, exe, args: '', startDir: path.dirname(exe) });
  }
  return games;
}

function ubisoft(sys) {
  const launcher = firstExe(sys.handlers?.ubisoft);
  if (!launcher || !isFile(launcher)) return [];
  const byId = new Map((sys.uninstall || []).filter((u) => /^Uplay Install \d+$/i.test(u.key)).map((u) => [u.key.match(/\d+/)[0], u]));
  return (sys.ubisoft || [])
    .filter((g) => isDir(g.InstallDir) && fs.readdirSync(g.InstallDir).length)
    .map((g) => ({
      id: `ubisoft:${g.key}`, title: byId.get(g.key)?.name || path.basename(g.InstallDir.replace(/[\\/]+$/, '')), dir: g.InstallDir,
      icon: iconPath(byId.get(g.key)?.icon), exe: launcher, args: `"uplay://launch/${g.key}/0"`, startDir: path.dirname(launcher),
    }));
}

// uid in product.db -> [launch code, title]
const BLIZZARD = {
  wow: ['WoW', 'World of Warcraft'], wow_classic: ['WoWC', 'World of Warcraft Classic'], s1: ['S1', 'StarCraft'], s2: ['S2', 'StarCraft II'],
  diablo3: ['D3', 'Diablo III'], fenris: ['Fen', 'Diablo IV'], osi: ['OSI', 'Diablo II: Resurrected'], anbs: ['ANBS', 'Diablo Immortal'],
  hs_beta: ['WTCG', 'Hearthstone'], hero: ['Hero', 'Heroes of the Storm'], heroes: ['Hero', 'Heroes of the Storm'], prometheus: ['Pro', 'Overwatch 2'],
  w3: ['W3', 'Warcraft III: Reforged'], w1r: ['W1R', 'Warcraft I: Remastered'], w2r: ['W2R', 'Warcraft II: Remastered'], gryphon: ['GRY', 'Warcraft Rumble'],
  rtro: ['RTRO', 'Blizzard Arcade Collection'], viper: ['VIPR', 'Call of Duty: Black Ops 4'], odin: ['ODIN', 'Call of Duty: Modern Warfare'],
  lazarus: ['LAZR', 'Call of Duty: Modern Warfare 2 Campaign Remastered'], zeus: ['ZEUS', 'Call of Duty: Black Ops Cold War'],
  fore: ['FORE', 'Call of Duty: Vanguard'], auks: ['AUKS', 'Call of Duty'], wlby: ['WLBY', 'Crash Bandicoot 4: It’s About Time'],
};

/** Yields [fieldNumber, Buffer] for the length-delimited fields of a protobuf message. */
function* protoFields(buf) {
  let pos = 0;
  const varint = () => {
    let value = 0;
    for (let mult = 1; pos < buf.length; mult *= 128) {
      const b = buf[pos++];
      value += (b & 127) * mult;
      if (b < 128) return value;
    }
    throw new Error('truncated protobuf');
  };
  while (pos < buf.length) {
    const tag = varint();
    const wire = tag & 7;
    if (wire === 0) varint();
    else if (wire === 1) pos += 8;
    else if (wire === 5) pos += 4;
    else if (wire === 2) {
      const len = varint();
      if (pos + len > buf.length) throw new Error('truncated protobuf');
      yield [Math.floor(tag / 8), buf.subarray(pos, pos + len)];
      pos += len;
    } else throw new Error(`unknown protobuf wire type ${wire}`);
  }
}

function blizzardInstalls(buf) {
  const installs = [];
  for (const [n, body] of protoFields(buf)) {
    if (n !== 1) continue;
    const entry = {};
    for (const [k, v] of protoFields(body)) {
      if (k === 1) entry.uid = v.toString('utf8');
      if (k === 3) for (const [s, p] of protoFields(v)) if (s === 1) entry.dir = path.win32.normalize(p.toString('utf8'));
    }
    if (entry.uid && entry.dir) installs.push(entry);
  }
  return installs;
}

function battlenet(sys, env) {
  const db = path.join(env.programData, 'Battle.net', 'Agent', 'product.db');
  if (!isFile(db)) return [];
  const installs = blizzardInstalls(fs.readFileSync(db));
  const client = [installs.find((i) => i.uid === 'battle.net' || i.uid === 'bna')?.dir, path.dirname(firstExe(sys.handlers?.battlenet) || '.')]
    .filter(Boolean).map((d) => path.join(d, 'Battle.net.exe')).find(isFile);
  if (!client) return [];
  return installs
    .filter((i) => BLIZZARD[i.uid] && isDir(i.dir))
    .map((i) => {
      const [code, title] = BLIZZARD[i.uid];
      const icon = (sys.uninstall || []).find((u) => u.uninstall.includes(`--uid=${i.uid} `))?.icon;
      return { id: `battlenet:${i.uid}`, title, dir: i.dir, icon: iconPath(icon), exe: client, args: `--exec="launch ${code}"`, startDir: path.dirname(client) };
    });
}

function xbox(sys) {
  const explorer = systemExe('explorer.exe');
  return (sys.appx || [])
    .filter((a) => a.name && !a.name.startsWith('ms-resource:'))
    .map((a) => ({
      id: `xbox:${a.family}`, title: a.name, dir: a.location, exe: explorer, args: `shell:AppsFolder\\${a.aumid}`,
      startDir: path.dirname(explorer), art: { storeId: a.storeId }, icon: a.logo ? path.join(a.location, a.logo) : null,
    }));
}

const ROCKSTAR_EXE = { gta5: 'PlayGTAV.exe', gta5_gen9: 'PlayGTAV.exe', rdr2: 'RDR2.exe', gta4: 'GTAIV.exe', lanoire: 'LANoire.exe', bully: 'Bully.exe' };
function rockstar(sys) {
  const games = [];
  for (const u of sys.uninstall || []) {
    const id = u.uninstall.match(/Launcher\.exe"?\s.*-uninstall=(\w+)/i)?.[1];
    if (!id || !isDir(u.location)) continue;
    const exe = [ROCKSTAR_EXE[id] && path.join(u.location, ROCKSTAR_EXE[id]), iconPath(u.icon)].find((f) => f && /\.exe$/i.test(f) && isFile(f));
    if (exe) games.push({ id: `rockstar:${id}`, title: u.name, dir: u.location, icon: exe, exe, args: '', startDir: path.dirname(exe) });
  }
  return games;
}

function riot(sys) {
  const games = [];
  for (const u of sys.uninstall || []) {
    const product = u.uninstall.match(/--uninstall-product=(\w+)/)?.[1];
    const patchline = u.uninstall.match(/--uninstall-patchline=(\w+)/)?.[1] || 'live';
    const client = firstExe(u.uninstall);
    if (!product || !client || !isFile(client)) continue;
    games.push({
      id: `riot:${product}:${patchline}`, title: u.name, dir: u.location || path.dirname(client), icon: iconPath(u.icon),
      exe: client, args: `--launch-product=${product} --launch-patchline=${patchline}`, startDir: path.dirname(client),
    });
  }
  return games;
}

function query(file, sql) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  try { return db.prepare(sql).all(); } finally { db.close(); }
}

function amazon(sys, env) {
  const db = path.join(env.localAppData, 'Amazon Games', 'Data', 'Games', 'Sql', 'GameInstallInfo.sqlite');
  if (!isFile(db)) return [];
  const explorer = systemExe('explorer.exe');
  return query(db, 'SELECT Id, ProductTitle, InstallDirectory FROM DbSet WHERE Installed = 1')
    .filter((g) => isDir(g.InstallDirectory))
    .map((g) => ({ id: `amazon:${g.Id}`, title: g.ProductTitle, dir: g.InstallDirectory, exe: explorer, args: `"amazon-games://play/${g.Id}"`, startDir: path.dirname(explorer) }));
}

function itch(sys, env) {
  const db = path.join(env.appData, 'itch', 'db', 'butler.db');
  if (!isFile(db)) return [];
  const rows = query(db, `SELECT c.id, c.verdict, g.title, g.cover_url AS cover FROM caves c JOIN games g ON g.id = c.game_id`);
  const games = [];
  for (const row of rows) {
    let v;
    try { v = JSON.parse(row.verdict); } catch { continue; }
    const candidate = v?.candidates?.find((c) => c.flavor === 'windows');
    const exe = candidate && within(v.basePath, candidate.path);
    if (exe && isFile(exe)) games.push({ id: `itch:${row.id}`, title: row.title, dir: v.basePath, icon: exe, exe, args: '', startDir: path.dirname(exe), art: { urls: { banner: row.cover } } });
  }
  return games;
}

/** Installed launcher programs: { id: { exe, args } }. */
function clients(sys, env = process.env) {
  const local = env.LOCALAPPDATA || '';
  const found = {
    epic: firstExe(sys.handlers?.epic), ubisoft: firstExe(sys.handlers?.ubisoft), battlenet: firstExe(sys.handlers?.battlenet), rockstar: firstExe(sys.handlers?.rockstar),
    ea: sys.clients?.ea, gog: sys.clients?.gog && path.join(sys.clients.gog, sys.clients.gogExe || 'GalaxyClient.exe'),
    amazon: path.join(local, 'Amazon Games', 'App', 'Amazon Games.exe'), itch: path.join(local, 'itch', 'itch-setup.exe'),
  };
  try {
    const riotClients = JSON.parse(fs.readFileSync(path.join(env.ProgramData || 'C:\\ProgramData', 'Riot Games', 'RiotClientInstalls.json'), 'utf8'));
    found.riot = riotClients.rc_live || riotClients.rc_default;
  } catch { /* not installed */ }
  const args = { itch: ['--prefer-launch', '--appname', 'itch'] };
  const result = {};
  for (const [id, exe] of Object.entries(found)) if (exe && isFile(exe)) result[id] = { exe: path.normalize(exe), args: args[id] || [] };
  if (sys.clients?.xbox) result.xbox = { exe: systemExe('explorer.exe'), args: [`shell:AppsFolder\\${sys.clients.xbox}!Microsoft.Xbox.App`] };
  return result;
}

const SCANNERS = { epic, gog, ea, ubisoft, battlenet, xbox, rockstar, riot, amazon, itch };

/** Runs all enabled scanners. One broken launcher never hides the others. */
function scan(sys, { env = process.env, disabled = [] } = {}) {
  const dirs = { programData: env.ProgramData || 'C:\\ProgramData', localAppData: env.LOCALAPPDATA || '', appData: env.APPDATA || '' };
  const games = new Map();
  const errors = [];
  for (const [launcher, scanner] of Object.entries(SCANNERS)) {
    if (disabled.includes(launcher)) continue;
    try {
      for (const g of scanner(sys, dirs)) if (g.title && !games.has(g.id)) games.set(g.id, { ...g, title: g.title.trim(), launcher });
    } catch (err) {
      errors.push({ launcher, message: err.message });
    }
  }
  return { games: [...games.values()], errors };
}

module.exports = { LAUNCHERS, DOWNLOADS, clients, scan, blizzardInstalls, firstExe, within };
