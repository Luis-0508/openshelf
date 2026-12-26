'use strict';
// Used by e2e.cjs: this PC's real launchers plus sample games, against a fake Steam folder.
const fs = require('node:fs');
const path = require('node:path');
const { readSystem } = require('../src/core/registry');
const { fakePc } = require('./helpers');

const pc = fakePc();
for (const title of ['Control Ultimate Edition', 'Hades II', 'Fortnite', 'Alan Wake 2', 'Rocket League']) pc.epic(title);
const gog = [pc.gog('1207664643', 'The Witcher 3: Wild Hunt'), pc.gog('1423049311', 'Cyberpunk 2077'), pc.gog('5', 'Hades 2')];
const flag = path.join(pc.root, 'steam-open');
fs.writeFileSync(flag, '');
fs.writeFileSync(process.env.OPENSHELF_ROOT_FILE, pc.root);

module.exports = {
  opened: (target) => fs.appendFileSync(path.join(pc.root, 'opened.txt'), `${target}\n`),
  userData: path.join(pc.root, 'data'),
  sys: {
    env: pc.env,
    readSystem: async () => { const real = await readSystem(); return { ...real, gog, handlers: { ...real.handlers, ...pc.system.handlers } }; },
    steamDir: async () => pc.steamDir,
    isSteamOpen: async () => fs.existsSync(flag),
    isGameRunning: async () => false,
    stopSteam: async () => fs.rmSync(flag),
    startSteam: () => fs.writeFileSync(flag, ''),
  },
};
