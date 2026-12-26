'use strict';
// Read-only: prints what OpenShelf would do on this PC.
const { readSystem, steamValue } = require('../src/core/registry');
const { scan } = require('../src/core/launchers');
const steam = require('../src/core/steam');
const { plan } = require('../src/core/plan');

(async () => {
  const [sys, steamDir] = await Promise.all([readSystem(), steamValue('SteamPath')]);
  const { games, errors } = scan(sys);
  const account = steam.accounts(steamDir)[0];
  const result = plan({ games, shortcuts: account ? steam.readShortcuts(steamDir, account.id).list : [], steam: steam.installedGames(steamDir) });
  for (const { game, status, reason } of result) console.log(`${status.padEnd(10)} ${game.launcher.padEnd(10)} ${game.title}${reason ? `  (${reason})` : ''}\n           ${game.exe} ${game.args}`);
  for (const e of errors) console.log(`ERROR ${e.launcher}: ${e.message}`);
})();
