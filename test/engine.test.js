'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { Engine } = require('../src/core/engine');
const steam = require('../src/core/steam');
const { serializeBinary, T } = require('../src/core/vdf');
const { fakePc, write } = require('./helpers');

function setup(t, { open = false, game = false } = {}) {
  const pc = fakePc();
  t.after(pc.clean);
  pc.epic('Alan Wake');
  pc.system.gog = [pc.gog('1', 'ALAN WAKE'), pc.gog('2', 'Gothic')];
  const pcState = { open, game, log: [] };
  const sys = {
    env: pc.env, readSystem: async () => pc.system, steamDir: async () => pc.steamDir, isSteamOpen: async () => pcState.open, isGameRunning: async () => pcState.game,
    stopSteam: async () => { pcState.log.push('stop'); pcState.open = false; }, startSteam: () => { pcState.log.push('start'); pcState.open = true; },
  };
  const make = () => new Engine({ dataDir: path.join(pc.root, 'data'), sys, artwork: { fetch: async () => ({}), cached: () => null, folder: () => pc.root } });
  const titles = () => steam.readShortcuts(pc.steamDir, '1').list.map((s) => s.title);
  return { pc, pcState, make, titles };
}

test('adds everything once, also after a restart of the app', async (t) => {
  const { make, titles } = setup(t);
  const engine = make();
  await engine.refresh();
  assert.equal(engine.error, '');
  assert.deepEqual(titles(), ['Alan Wake', 'Gothic']);
  await engine.refresh();
  await make().refresh();
  assert.deepEqual(titles(), ['Alan Wake', 'Gothic']);
});

test('waits for Steam to close, then adds on its own', async (t) => {
  const { make, titles, pcState } = setup(t, { open: true });
  const engine = make();
  let waiting = 0;
  engine.on('waiting', (n) => { waiting = n; });
  await engine.refresh();
  assert.equal(waiting, 2);
  assert.deepEqual(titles(), []);
  await engine.tick();
  assert.deepEqual(titles(), []);
  pcState.open = false;
  await engine.tick();
  assert.deepEqual(titles(), ['Alan Wake', 'Gothic']);
  assert.deepEqual(pcState.log, []);
});

test('restarts Steam on request, but never during a game', async (t) => {
  const { make, titles, pcState } = setup(t, { open: true, game: true });
  const engine = make();
  await engine.refresh();
  await engine.add({ restart: true });
  assert.match(engine.error, /läuft ein Spiel/);
  assert.deepEqual(pcState.log, []);
  pcState.game = false;
  await engine.add({ restart: true });
  assert.deepEqual(pcState.log, ['stop', 'start']);
  assert.equal(titles().length, 2);
});

test('a game deleted in Steam stays deleted until it is requested again', async (t) => {
  const { pc, make, titles } = setup(t);
  const engine = make();
  await engine.refresh();
  write(path.join(steam.configDir(pc.steamDir, '1'), 'shortcuts.vdf'), serializeBinary([{ type: T.MAP, key: 'shortcuts', value: [] }]));
  await engine.refresh();
  assert.deepEqual(titles(), []);
  await engine.override('gog:2', 'force');
  assert.deepEqual(titles(), ['Gothic']);
  assert.equal(engine.overrides['gog:2'], undefined);
});

test('manual mode and exclusions are respected', async (t) => {
  const { make, titles } = setup(t);
  const engine = make();
  engine.configure({ auto: false, disabled: 'bad', account: 5 });
  assert.deepEqual(engine.settings.disabled, []);
  await engine.refresh();
  assert.deepEqual(titles(), []);
  await engine.override('epic:AlanWake', 'ignore');
  await engine.add();
  assert.deepEqual(titles(), ['ALAN WAKE', 'Gothic']);
});
