'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { scan, clients, LAUNCHERS } = require('./launchers');
const steam = require('./steam');
const collections = require('./collections');
const { plan } = require('./plan');

const DEFAULTS = { auto: true, restartSteam: false, autostart: true, account: '', disabled: [] };

/** Scans, plans, loads artwork and writes to Steam. All system access comes in through `sys`. */
class Engine extends EventEmitter {
  constructor({ dataDir, sys, artwork }) {
    super();
    Object.assign(this, { dataDir, sys, artwork });
    this.stateFile = path.join(dataDir, 'state.json');
    const saved = this.load();
    this.settings = { ...DEFAULTS, ...saved.settings };
    this.overrides = saved.overrides || {};
    this.remembered = saved.remembered || {};
    this.filed = saved.filed || {}; // account -> { key, appids } already put into the category
    this.unfiled = [];
    this.categoryError = '';
    this.phase = 'idle';
    this.error = '';
    this.scanErrors = [];
    this.clients = {};
    this.items = [];
    this.accounts = [];
    this.steamOpen = false;
    this.lastScan = 0;
    this.queue = Promise.resolve();
  }

  load() {
    let text;
    try { text = fs.readFileSync(this.stateFile, 'utf8'); } catch { return {}; }
    try { return JSON.parse(text); } catch {
      fs.renameSync(this.stateFile, `${this.stateFile}.broken-${Date.now()}`);
      return {};
    }
  }

  save() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmp = `${this.stateFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ settings: this.settings, overrides: this.overrides, remembered: this.remembered, filed: this.filed }, null, 2));
    fs.renameSync(tmp, this.stateFile);
  }

  get account() {
    return this.accounts.find((a) => a.id === this.settings.account)?.id || this.accounts[0]?.id;
  }

  get pending() {
    return this.items.filter((i) => i.status === 'new');
  }

  set(patch) {
    Object.assign(this, patch);
    this.emit('change');
  }

  /** Jobs run strictly one after another; a failed job reports its error and frees the queue. */
  run(job) {
    this.queue = this.queue.then(job).catch((err) => this.set({ phase: 'idle', error: err.message }));
    return this.queue;
  }

  refresh() {
    return this.run(async () => {
      this.set({ phase: 'scanning', error: '' });
      const [system, steamDir, steamOpen] = await Promise.all([this.sys.readSystem(), this.sys.steamDir(), this.sys.isSteamOpen()]);
      if (!steamDir) throw new Error('Steam wurde auf diesem PC nicht gefunden.');
      this.clients = clients(system, this.sys.env);
      this.steamDir = steamDir;
      this.steamOpen = steamOpen;
      this.accounts = steam.accounts(steamDir);
      if (!this.account) throw new Error('Melde dich einmal in Steam an, dann kann OpenShelf loslegen.');
      const { games, errors } = scan(system, { env: this.sys.env, disabled: this.settings.disabled });
      this.games = games;
      this.scanErrors = errors;
      this.replan();
      this.set({ phase: 'artwork' });
      const todo = [...this.items].sort((a, b) => (b.status === 'new') - (a.status === 'new'));
      const worker = async () => {
        for (let item; (item = todo.shift()); ) {
          item.art = await this.artwork.fetch(item.game);
          const appid = this.remembered[this.account]?.[item.game.id];
          if (appid && item.status === 'added') steam.replaceDrawn(this.steamDir, this.account, appid, item.art, this.artwork.folder(item.game.id));
          this.emit('change');
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      this.set({ phase: 'idle', lastScan: Date.now() });
      if (this.settings.auto) await this.write({ restart: this.settings.restartSteam, quiet: true });
    });
  }

  replan() {
    const { list } = steam.readShortcuts(this.steamDir, this.account);
    const art = new Map(this.items.map((i) => [i.game.id, i.art]));
    this.items = plan({
      games: this.games, shortcuts: list, steam: steam.installedGames(this.steamDir),
      remembered: this.remembered[this.account], overrides: this.overrides,
    }).map((i) => ({ ...i, art: art.get(i.game.id) || this.artwork.cached(i.game.id)?.slots }));
    this.planCategory();
  }

  /** Each game is filed once. Taking it out of the category or deleting the category in Steam is respected. */
  planCategory() {
    this.unfiled = [];
    this.categoryError = '';
    const mine = this.filed[this.account] || { key: null, appids: [] };
    try {
      const now = collections.status(steam.configDir(this.steamDir, this.account), mine.key);
      const lost = !now.appids && !now.deleted; // never reached Steam's cloud: file everything again
      const done = new Set([...(lost ? [] : mine.appids), ...(now.appids || [])]);
      this.filed[this.account] = { key: now.key || mine.key, appids: [...done] };
      if (now.ready) this.unfiled = [...new Set(this.items.filter((i) => i.status === 'added' && i.appid && !done.has(i.appid)).map((i) => i.appid))];
    } catch {
      this.categoryError = `Die Steam-Kategorien sind nicht lesbar. „${collections.NAME}“ wurde nicht geändert.`;
    }
  }

  file() {
    if (!this.unfiled.length) return;
    const account = this.account;
    const key = collections.add({
      configDir: steam.configDir(this.steamDir, account), key: this.filed[account].key, appids: this.unfiled,
      backup: (raw) => steam.backup(raw, path.join(this.dataDir, 'backups'), account, 'collections', 'json'),
    });
    this.filed[account] = { key, appids: [...this.filed[account].appids, ...this.unfiled] };
    this.save();
    this.planCategory();
  }

  add(options) {
    return this.run(() => this.write(options));
  }

  /** Called on a short timer while games are waiting for Steam to close. */
  async tick() {
    if (!(this.pending.length || this.unfiled.length) || this.phase !== 'idle') return;
    const open = await this.sys.isSteamOpen();
    if (open !== this.steamOpen) this.set({ steamOpen: open });
    if (!open && this.settings.auto) await this.add({ quiet: true });
  }

  waiting() {
    if (this.pending.length) this.emit('waiting', this.pending.length);
  }

  async write({ restart = false, quiet = false } = {}) {
    if (!this.pending.length && !this.unfiled.length) return;
    let open = await this.sys.isSteamOpen();
    this.set({ steamOpen: open });
    if (open && !restart) return void this.waiting();
    if (open && (await this.sys.isGameRunning())) {
      if (quiet) return void this.waiting();
      throw new Error('Gerade läuft ein Spiel über Steam. Beende es und versuch es noch einmal.');
    }
    const restarted = open;
    this.set({ phase: 'writing', error: '' });
    try {
      if (open) await this.sys.stopSteam(this.steamDir);
      this.replan(); // Steam may have saved changes while closing.
      const items = this.pending;
      for (const i of items) i.art ||= await this.artwork.fetch(i.game);
      if (await this.sys.isSteamOpen()) return void this.set({ phase: 'idle', steamOpen: true });
      if (items.length) {
        const account = this.account;
        const added = steam.addShortcuts({ steamDir: this.steamDir, account, items, backupDir: path.join(this.dataDir, 'backups'), launcherNames: LAUNCHERS });
        this.remembered[account] = { ...this.remembered[account], ...added };
        for (const id of Object.keys(added)) if (this.overrides[id] === 'force') delete this.overrides[id];
        this.save();
        this.replan();
      }
      this.file();
      this.set({ phase: 'idle', steamOpen: false });
      if (items.length) this.emit('added', items.map((i) => i.game.title));
    } finally {
      if (restarted) this.sys.startSteam(this.steamDir);
    }
  }

  override(id, value) {
    return this.run(async () => {
      if (value) this.overrides[id] = value;
      else delete this.overrides[id];
      this.save();
      this.replan();
      this.emit('change');
      if (this.settings.auto && value !== 'ignore') await this.write({ quiet: true });
    });
  }

  configure(patch) {
    for (const key of Object.keys(DEFAULTS)) {
      const v = patch[key];
      if (v === undefined || typeof v !== typeof DEFAULTS[key] || Array.isArray(v) !== Array.isArray(DEFAULTS[key])) continue;
      this.settings[key] = key === 'disabled' ? v.filter((l) => l in LAUNCHERS) : v;
    }
    this.save();
    this.emit('change');
  }
}

module.exports = { Engine };
