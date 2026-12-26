'use strict';
// Browser stand-in for the Electron bridge (src/preload.js). The page itself is the real renderer.
(() => {
  const params = new URLSearchParams(location.search);
  const games = window.DEMO_GAMES;
  const launchers = { epic: 'Epic Games', gog: 'GOG', ea: 'EA app', ubisoft: 'Ubisoft Connect', battlenet: 'Battle.net', xbox: 'Xbox', rockstar: 'Rockstar Games', riot: 'Riot Games', amazon: 'Amazon Games', itch: 'itch.io' };
  const art = (slug) => Object.fromEntries(['portrait', 'banner', 'hero'].map((slot) => [slot, { source: 'store', url: `covers/${slug}-${slot}.svg` }]));
  const item = (g, status, reason = '', launcher = g.launcher) => ({
    id: `${launcher}:${g.slug}`, title: g.title, launcher, status, reason, filed: status === 'added', target: `C:\\Games\\${g.title}\\game.exe`, art: art(g.slug),
  });
  const fresh = ['nine-quiet-suns', 'moth-harbour'];
  const all = games.map((g) => item(g, fresh.includes(g.slug) && !params.has('done') ? 'new' : 'added'));
  const by = (slug) => games.find((g) => g.slug === slug);
  all.push(item(by('signal-orchard'), 'duplicate', 'Kommt schon von Epic Games', 'gog'), item(by('rook-garden'), 'duplicate', 'Kommt schon von Xbox', 'epic'));

  const state = {
    phase: 'idle', error: '', steamOpen: true, lastScan: Date.now(), version: 'Demo', hasKey: false, launchers, installed: ['epic', 'gog', 'ea', 'ubisoft', 'battlenet', 'itch'],
    scanErrors: [], category: 'Externe Spiele', categoryError: '', unfiled: 0, accounts: [{ id: '1', name: 'Demo' }], account: '1',
    settings: { auto: true, restartSteam: false, autostart: true, account: '', disabled: [] }, items: all,
  };
  let listener = () => {};
  const visible = () => ({ ...state, items: all.filter((i) => !state.settings.disabled.includes(i.launcher)) });
  const push = (patch = {}) => { Object.assign(state, patch); listener(structuredClone(visible())); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const note = document.createElement('p');
  note.className = 'demo-note';
  note.setAttribute('role', 'status');
  const say = (text) => {
    note.textContent = `${text} `;
    note.append(Object.assign(document.createElement('a'), { href: 'https://github.com/Luis-0508/openshelf', textContent: 'OpenShelf auf GitHub' }));
  };
  say('Demo mit erfundenen Spielen.');
  if (!params.has('shot')) addEventListener('DOMContentLoaded', () => document.body.append(note));

  window.shelf = {
    state: async () => structuredClone(visible()),
    onState: (fn) => { listener = fn; },
    refresh: async () => { push({ phase: 'scanning' }); await wait(900); push({ phase: 'idle', lastScan: Date.now() }); },
    add: async () => {
      push({ phase: 'writing' });
      await wait(1600);
      for (const i of all) if (i.status === 'new') Object.assign(i, { status: 'added', filed: true, reason: '' });
      push({ phase: 'idle' });
    },
    override: async (id, value) => {
      const i = all.find((x) => x.id === id);
      Object.assign(i, value === 'ignore' ? { status: 'ignored', reason: 'Von dir ausgeschlossen' } : { status: 'new', reason: '' });
      push();
    },
    configure: async (patch) => { Object.assign(state.settings, patch); push(); },
    setKey: async (key) => push({ hasKey: Boolean(key) }),
    openBackups: async () => say('Die echte App öffnet jetzt den Ordner mit den Sicherungen.'),
    openLauncher: async (id) => say(`Die echte App startet jetzt ${launchers[id]}.`),
    downloadLauncher: async (id) => say(`Die echte App öffnet jetzt die offizielle Seite von ${launchers[id]}.`),
    openKeyPage: async () => { window.open('https://www.steamgriddb.com/profile/preferences/api', '_blank', 'noopener'); },
  };
})();
