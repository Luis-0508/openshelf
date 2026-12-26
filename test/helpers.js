'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };

/** A fake Steam plus Epic, GOG and EA installs in a temporary folder. */
function fakePc() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'openshelf-'));
  const steamDir = path.join(root, 'steam');
  write(path.join(steamDir, 'steam.exe'), '');
  write(path.join(steamDir, 'config', 'loginusers.vdf'), '"users"{"76561197960265729"{"PersonaName" "Test" "MostRecent" "1" "Timestamp" "2"}"76561197960265730"{"PersonaName" "Alt" "MostRecent" "0" "Timestamp" "1"}}');
  write(path.join(steamDir, 'steamapps', 'appmanifest_10.acf'), '"AppState"{"appid" "10" "name" "Half-Life™ II" "installdir" "HL2"}');
  fs.mkdirSync(path.join(steamDir, 'userdata', '1', 'config'), { recursive: true });
  const cloud = path.join(steamDir, 'userdata', '1', 'config', 'cloudstorage');
  write(path.join(cloud, 'cloud-storage-namespace-1.json'), JSON.stringify([['user-collections.uc-own', { key: 'user-collections.uc-own', timestamp: 1, value: '{"id":"uc-own","name":"Koop","added":[10],"removed":[]}', version: '7' }]]));
  write(path.join(cloud, 'cloud-storage-namespace-1.modified.json'), '[]');
  write(path.join(cloud, 'cloud-storage-namespaces.json'), '[[1,"9"]]');
  const launcher = path.join(root, 'EpicGamesLauncher.exe');
  write(launcher, '');
  const epic = (name, extra = {}) => {
    const dir = path.join(root, 'epic', name.replace(/\W/g, ''));
    write(path.join(dir, 'game.exe'), '');
    write(path.join(root, 'pd', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests', `${name.replace(/\W/g, '')}.item`), JSON.stringify({
      DisplayName: name, AppName: name.replace(/\W/g, ''), InstallLocation: dir, LaunchExecutable: 'game.exe', CatalogNamespace: 'ns', CatalogItemId: 'id', AppCategories: ['public', 'games'], ...extra }));
  };
  const gog = (id, name, extra = {}) => {
    const exe = path.join(root, 'gog', id, 'game.exe');
    write(exe, '');
    return { key: id, gameID: id, gameName: name, path: path.dirname(exe), exe, ...extra };
  };
  const system = { uninstall: [], appx: [], ubisoft: [], gog: [], handlers: { epic: `"${launcher}" %1` } };
  return { root, steamDir, system, epic, gog, env: { ProgramData: path.join(root, 'pd'), LOCALAPPDATA: root, APPDATA: root }, clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}

module.exports = { fakePc, write };
