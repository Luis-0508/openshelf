'use strict';
// Steam library categories ("collections"). Steam keeps them in config/cloudstorage:
//   cloud-storage-namespace-1.json           [[key, {key, timestamp, value, version, ...}], ...]
//   cloud-storage-namespace-1.modified.json  keys changed locally that Steam still has to upload
// `value` is JSON text: {id, name, added: [appid], removed: [appid]}.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const NAME = 'Externe Spiele';
const PREFIX = 'user-collections.';

const files = (configDir) => {
  const at = (name) => path.join(configDir, 'cloudstorage', name);
  return { main: at('cloud-storage-namespace-1.json'), modified: at('cloud-storage-namespace-1.modified.json'), versions: at('cloud-storage-namespaces.json') };
};

function readList(file) {
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(list)) throw new Error(`${path.basename(file)} is not a list`);
  return list;
}

const parseValue = (entry) => {
  if (!entry || entry.is_deleted || !entry.value) return null;
  try { return JSON.parse(entry.value); } catch { return null; }
};

/** Our category: by its remembered key first, so renaming it in Steam is fine, then by name. Dynamic ones are skipped. */
function find(entries, key) {
  const usable = ([k, entry]) => {
    const value = k.startsWith(PREFIX) && parseValue(entry);
    return value && !value.filterSpec ? { key: k, entry, value } : null;
  };
  const own = entries.find(([k]) => k === key);
  if (own && usable(own)) return usable(own);
  return entries.map(usable).find((c) => c?.value.name === NAME) || null;
}

/** ready: Steam has set up its category file. deleted: the user removed our category. */
function status(configDir, key) {
  const { main } = files(configDir);
  if (!fs.existsSync(main)) return { ready: false, deleted: false, key: null, appids: null };
  const entries = readList(main);
  const found = find(entries, key);
  return {
    ready: true, deleted: !found && Boolean(entries.find(([k]) => k === key)?.[1].is_deleted),
    key: found?.key || null, appids: found ? (found.value.added || []).map((id) => id >>> 0) : null,
  };
}

function replaceFile(file, data) {
  const tmp = `${file}.openshelf.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

/** Puts shortcuts into the category and creates it if needed. Steam must be closed. Returns the category's key. */
function add({ configDir, key, appids, backup }) {
  const { main, modified, versions } = files(configDir);
  const entries = readList(main);
  // Read before anything is written, so an unreadable upload list stops the change.
  const pending = fs.existsSync(modified) ? readList(modified) : [];
  let found = find(entries, key);
  if (!found) {
    const id = `uc-${crypto.randomBytes(9).toString('base64url').replace(/[-_]/g, 'x')}`;
    let version = '0';
    try { version = String(readList(versions).find(([n]) => n === 1)?.[1] ?? '0'); } catch { /* a new account has none */ }
    const entry = { key: PREFIX + id, timestamp: 0, value: '', version, conflictResolutionMethod: 'custom', strMethodId: 'union-collections' };
    entries.push([entry.key, entry]);
    found = { key: entry.key, entry, value: { id, name: NAME, added: [], removed: [] } };
  }
  const { entry, value } = found;
  value.added = [...new Set([...(value.added || []), ...appids])];
  value.removed = (value.removed || []).filter((id) => !appids.includes(id >>> 0));
  entry.value = JSON.stringify(value);
  entry.timestamp = Math.floor(Date.now() / 1000);
  backup(fs.readFileSync(main));
  replaceFile(main, entries);
  if (!pending.includes(found.key)) replaceFile(modified, [...pending, found.key]);
  return found.key;
}

module.exports = { NAME, status, add };
