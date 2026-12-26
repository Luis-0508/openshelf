'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Engine } = require('../src/core/engine');
const steam = require('../src/core/steam');
const { fakePc } = require('./helpers');

function setup(t) {
  const pc = fakePc();
  t.after(pc.clean);
  pc.epic('Alan Wake');
  pc.system.gog = [pc.gog('2', 'Gothic')];
  const dir = path.join(steam.configDir(pc.steamDir, '1'), 'cloudstorage');
  const main = path.join(dir, 'cloud-storage-namespace-1.json');
  const state = { open: false };
  const engine = () => new Engine({
    dataDir: path.join(pc.root, 'data'), artwork: { fetch: async () => ({}), cached: () => null, folder: () => pc.root },
    sys: { env: pc.env, readSystem: async () => pc.system, steamDir: async () => pc.steamDir, isSteamOpen: async () => state.open, isGameRunning: async () => false },
  });
  const read = () => JSON.parse(fs.readFileSync(main, 'utf8'));
  const category = () => read().filter(([, e]) => !e.is_deleted).map(([key, e]) => ({ key, entry: e, ...JSON.parse(e.value) })).filter((c) => c.name === 'Externe Spiele');
  const appids = () => steam.readShortcuts(pc.steamDir, '1').list.map((s) => s.appid);
  return { pc, dir, main, state, engine, read, category, appids };
}

test('all games land in one new category; other categories stay as they are', async (t) => {
  const { pc, dir, engine, read, category, appids } = setup(t);
  const before = read()[0];
  await engine().refresh();
  assert.equal(category().length, 1);
  assert.deepEqual(category()[0].added, appids());
  assert.equal(category()[0].entry.version, '9');
  assert.deepEqual(read()[0], before);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'cloud-storage-namespace-1.modified.json'), 'utf8')), [category()[0].key]);
  assert.ok(fs.readdirSync(path.join(pc.root, 'data', 'backups')).some((f) => f.startsWith('collections-1-')));
  pc.system.gog.push(pc.gog('3', 'Risen'));
  await engine().refresh();
  assert.equal(category().length, 1);
  assert.deepEqual(category()[0].added, appids());
});

test('games added before this feature are filed once Steam closes', async (t) => {
  const { main, state, engine, category, appids } = setup(t);
  const saved = fs.readFileSync(main);
  fs.rmSync(main);
  await engine().refresh();
  assert.equal(appids().length, 2);
  fs.writeFileSync(main, saved);
  state.open = true;
  const e = engine();
  await e.refresh();
  assert.equal(e.unfiled.length, 2);
  assert.equal(category().length, 0);
  state.open = false;
  await e.tick();
  assert.deepEqual(category()[0].added, appids());
});

test('taking a game out, renaming or deleting the category in Steam is respected', async (t) => {
  const { main, engine, read, category } = setup(t);
  await engine().refresh();
  const edit = (fn) => { const list = read(); fn(list.find(([, e]) => e.value.includes('Externe'))[1]); fs.writeFileSync(main, JSON.stringify(list)); };
  edit((e) => { const v = JSON.parse(e.value); v.added.pop(); e.value = JSON.stringify(v); });
  await engine().refresh();
  assert.equal(category()[0].added.length, 1);
  edit((e) => { e.is_deleted = true; });
  await engine().refresh();
  assert.equal(category().length, 0);
});

test('a category that vanished without being deleted is created again', async (t) => {
  const { main, engine, read, category } = setup(t);
  await engine().refresh();
  fs.writeFileSync(main, JSON.stringify(read().slice(0, 1)));
  await engine().refresh();
  assert.equal(category()[0].added.length, 2);
});

test('an unreadable category file is left alone and does not block adding games', async (t) => {
  const { main, engine, appids } = setup(t);
  fs.writeFileSync(main, '{broken');
  const e = engine();
  await e.refresh();
  assert.equal(appids().length, 2);
  assert.match(e.categoryError, /nicht lesbar/);
  assert.equal(fs.readFileSync(main, 'utf8'), '{broken');
});
