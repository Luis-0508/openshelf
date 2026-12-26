'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { T, parseBinary, serializeBinary, parseText, field } = require('../src/core/vdf');
const { normTitle, baseTitle, isInside } = require('../src/core/text');
const { LAUNCHERS, DOWNLOADS, clients, scan, blizzardInstalls, within } = require('../src/core/launchers');
const steam = require('../src/core/steam');
const { plan } = require('../src/core/plan');
const { imageType } = require('../src/core/artwork');
const { fakePc, write } = require('./helpers');

const NAMES = { epic: 'Epic Games', gog: 'GOG' };

test('binary VDF round-trips every field type byte for byte', () => {
  const raw = serializeBinary([{ type: T.MAP, key: 'shortcuts', value: [{ type: T.MAP, key: '0', value: [
    { type: T.INT32, key: 'appid', value: -5 }, { type: T.STRING, key: 'AppName', value: 'Größe ™ 日本' },
    { type: T.UINT64, key: 'x', value: Buffer.alloc(8, 7) }, { type: T.FLOAT, key: 'f', value: Buffer.alloc(4, 1) }, { type: T.MAP, key: 'tags', value: [] }] }] }]);
  assert.deepEqual(serializeBinary(parseBinary(raw)), raw);
  assert.equal(field(parseBinary(raw)[0].value[0].value, 'appname'), 'Größe ™ 日本');
  assert.throws(() => parseBinary(raw.subarray(0, 40)));
});

test('text VDF handles escapes, comments and nesting', () => {
  const v = parseText('// c\n"LibraryFolders" { "0" { "path" "D:\\\\Steam" } }');
  assert.equal(v.libraryfolders['0'].path, 'D:\\Steam');
});

test('titles compare across spelling but not across sequels or editions', () => {
  assert.equal(normTitle('Titanfall™ 2'), normTitle('TITANFALL® II'));
  assert.equal(normTitle("Assassin's Creed: Valhalla"), normTitle('Assassin’s Creed Valhalla'));
  assert.notEqual(normTitle('Portal'), normTitle('Portal 2'));
  assert.notEqual(normTitle('Skyrim'), normTitle('Skyrim Special Edition'));
  assert.equal(baseTitle('Control Ultimate Edition'), 'control');
});

test('paths cannot leave the game folder', () => {
  assert.equal(within('C:\\g', '..\\evil.exe'), null);
  assert.equal(within('C:\\g', 'bin/a.exe'), 'C:\\g\\bin\\a.exe');
  assert.ok(!isInside('C:\\Steam2\\x', 'C:\\Steam'));
});

test('Battle.net product.db is read', () => {
  const f = (n, b) => Buffer.concat([Buffer.from([n * 8 + 2, b.length]), b]);
  const db = f(1, Buffer.concat([f(1, Buffer.from('diablo3')), f(2, Buffer.from('d3')), f(3, f(1, Buffer.from('C:/D3')))]));
  assert.deepEqual(blizzardInstalls(db), [{ uid: 'diablo3', dir: 'C:\\D3' }]);
});

test('image type is taken from content', () => {
  assert.equal(imageType(Buffer.from('<html>not an image')), null);
  assert.equal(imageType(Buffer.from([0xff, 0xd8, 0xff, 0])), '.jpg');
});

test('scanner skips add-ons, engine content and unfinished installs, and isolates failures', (t) => {
  const pc = fakePc();
  t.after(pc.clean);
  pc.epic('Alan Wake');
  pc.epic('Alan Wake DLC', { MainGameAppName: 'AlanWake' });
  pc.epic('UE Plugin', { AppCategories: ['plugins'] });
  pc.epic('Half Done', { bIsIncompleteInstall: true });
  write(path.join(pc.root, 'pd', 'Battle.net', 'Agent', 'product.db'), Buffer.from([0x0a, 0xff]));
  pc.system.gog = [pc.gog('1', 'Gothic'), pc.gog('2', 'Gothic Soundtrack', { dependsOn: '1' })];
  const { games, errors } = scan(pc.system, { env: pc.env });
  assert.deepEqual(games.map((g) => g.title), ['Alan Wake', 'Gothic']);
  assert.match(games[0].args, /ns%3Aid%3AAlanWake\?action=launch/);
  assert.deepEqual(errors.map((e) => e.launcher), ['battlenet']);
  assert.deepEqual(scan(pc.system, { env: pc.env, disabled: ['epic', 'battlenet'] }).games.map((g) => g.title), ['Gothic']);
});

test('installed launchers are found, missing ones are not', (t) => {
  const pc = fakePc();
  t.after(pc.clean);
  assert.deepEqual(Object.keys(clients(pc.system, pc.env)), ['epic']);
  write(path.join(pc.root, 'Galaxy', 'GalaxyClient.exe'), '');
  write(path.join(pc.root, 'riot.exe'), '');
  write(path.join(pc.root, 'pd', 'Riot Games', 'RiotClientInstalls.json'), JSON.stringify({ rc_live: path.join(pc.root, 'riot.exe') }));
  pc.system.clients = { gog: path.join(pc.root, 'Galaxy'), ea: path.join(pc.root, 'gone.exe'), xbox: 'Fam_1' };
  const found = clients(pc.system, pc.env);
  assert.deepEqual(Object.keys(found).sort(), ['epic', 'gog', 'riot', 'xbox']);
  assert.deepEqual(found.xbox.args, ['shell:AppsFolder\\Fam_1!Microsoft.Xbox.App']);
  assert.deepEqual(Object.keys(DOWNLOADS), Object.keys(LAUNCHERS));
});

test('plan explains every kind of duplicate', () => {
  const g = (id, title, dir = 'C:\\g\\' + id, exe = dir + '\\a.exe') => ({ id, launcher: id.split(':')[0], title, dir, exe, args: '' });
  const games = [g('epic:a', 'Control'), g('gog:a', 'CONTROL™'), g('gog:b', 'Half-Life 2'), g('gog:c', 'Sims', 'D:\\Lib\\steamapps\\common\\Sims'),
    g('gog:d', 'Manual'), g('gog:e', 'Same Exe'), g('gog:f', 'Deleted'), g('gog:g', 'Nope'), g('gog:h', 'Forced'), g('gog:i', 'Renamed')];
  const shortcuts = [{ appid: 1, title: 'manual', exe: '"x.exe"', args: '' }, { appid: 2, title: 'Other', exe: '"c:\\G\\gog:e\\a.exe"', args: '' }, { appid: 9, title: 'My name', exe: 'q', args: '' }];
  const result = plan({ games, shortcuts, steam: { games: [{ title: 'Half-Life® II' }], libraries: ['D:\\Lib\\steamapps\\common'] }, remembered: { 'gog:f': 77, 'gog:i': 9 }, overrides: { 'gog:g': 'ignore', 'gog:h': 'force' } });
  assert.deepEqual(result.map((r) => r.status), ['new', 'duplicate', 'steam', 'steam', 'added', 'added', 'removed', 'ignored', 'new', 'added']);
});

test('adding keeps existing shortcuts and artwork, backs up, and is idempotent', (t) => {
  const pc = fakePc();
  t.after(pc.clean);
  const config = steam.configDir(pc.steamDir, '1');
  const old = { type: T.MAP, key: '0', value: [{ type: T.INT32, key: 'appid', value: 42 }, { type: T.STRING, key: 'AppName', value: 'Emulator' }, { type: T.UINT64, key: 'future', value: Buffer.alloc(8, 3) }] };
  const before = serializeBinary([{ type: T.MAP, key: 'shortcuts', value: [old] }]);
  write(path.join(config, 'shortcuts.vdf'), before);
  pc.epic('Alan Wake');
  const { games } = scan(pc.system, { env: pc.env });
  const img = path.join(pc.root, 'p.jpg');
  write(img, 'new');
  const id = steam.shortcutId(games[0]);
  write(path.join(config, 'grid', `${id}_hero.png`), 'mine');
  const backupDir = path.join(pc.root, 'backups');
  const added = steam.addShortcuts({ steamDir: pc.steamDir, account: '1', items: [{ game: games[0], art: { portrait: { file: img }, hero: { file: img } } }], backupDir, launcherNames: NAMES });
  assert.equal(added['epic:AlanWake'], id);
  const root = parseBinary(fs.readFileSync(path.join(config, 'shortcuts.vdf')));
  assert.deepEqual(root[0].value[0], old);
  assert.equal(root[0].value[1].key, '1');
  assert.deepEqual(fs.readFileSync(path.join(backupDir, fs.readdirSync(backupDir)[0])), before);
  assert.deepEqual(fs.readdirSync(path.join(config, 'grid')).sort(), [`${id}_hero.png`, `${id}p.jpg`].sort());
  const { list } = steam.readShortcuts(pc.steamDir, '1');
  assert.equal(plan({ games, shortcuts: list, steam: steam.installedGames(pc.steamDir) })[0].status, 'added');
});

test('drawn covers give way to real ones, user images stay', (t) => {
  const pc = fakePc();
  t.after(pc.clean);
  const grid = path.join(steam.configDir(pc.steamDir, '1'), 'grid');
  const cache = path.join(pc.root, 'cache');
  for (const slot of ['portrait', 'hero']) write(path.join(cache, `drawn-${slot}.png`), 'drawn');
  write(path.join(cache, 'real.jpg'), 'real');
  write(path.join(grid, '7p.png'), 'drawn');
  write(path.join(grid, '7_hero.png'), 'chosen by user');
  const real = { file: path.join(cache, 'real.jpg'), source: 'steam' };
  steam.replaceDrawn(pc.steamDir, '1', 7, { portrait: real, hero: real }, cache);
  assert.deepEqual(fs.readdirSync(grid).sort(), ['7_hero.png', '7p.jpg']);
  write(path.join(grid, '8p.png'), 'drawn');
  write(path.join(cache, 'drawn2-portrait.png'), 'newer style');
  steam.replaceDrawn(pc.steamDir, '1', 8, { portrait: { file: path.join(cache, 'drawn2-portrait.png'), source: 'drawn' } }, cache);
  assert.equal(fs.readFileSync(path.join(grid, '8p.png'), 'utf8'), 'newer style');
});

test('a shortcuts file with an unknown format is never overwritten', (t) => {
  const pc = fakePc();
  t.after(pc.clean);
  const file = path.join(steam.configDir(pc.steamDir, '1'), 'shortcuts.vdf');
  write(file, Buffer.concat([serializeBinary([{ type: T.MAP, key: 'shortcuts', value: [] }]), Buffer.from('extra')]));
  assert.throws(() => steam.readShortcuts(pc.steamDir, '1'), /unbekanntes Format/);
});
