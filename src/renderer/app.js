'use strict';
const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => Object.assign(document.createElement(tag), { className: className || '', textContent: text ?? '' });
const image = (className, art) => Object.assign(el('img', className), { alt: '', src: art.url });
const count = (n) => (n === 1 ? '1 Spiel' : `${n} Spiele`);

const STATUS = { new: 'Wird hinzugefügt', added: 'In Steam', steam: 'Schon als Steam-Spiel vorhanden', duplicate: 'Doppelt', removed: 'Entfernt', ignored: 'Ausgeschlossen' };
const GROUPS = [['Neu', (i) => i.status === 'new'], ['In Steam', (i) => i.status === 'added'], ['Nicht übernommen', (i) => !['new', 'added'].includes(i.status)]];
const SOURCES = { steam: 'Steam-Shop', steamgriddb: 'SteamGridDB', store: 'Shop des Launchers', drawn: 'von OpenShelf erstellt' };
const ACTIONS = { new: ['Nicht hinzufügen', 'ignore'], ignored: ['Wieder zulassen', null], removed: ['Erneut hinzufügen', 'force'], duplicate: ['Trotzdem hinzufügen', 'force'], steam: ['Trotzdem hinzufügen', 'force'] };

let state = null;
let selected = null;
let view = 'game'; // game, settings or launchers
let paneOpen = false; // narrow windows show one pane at a time
let listKey = '';
let artKey = '';
let launcherKey = '';

function summary() {
  const { phase, error, steamOpen, settings, items, unfiled, category, categoryError } = state;
  const fresh = items.filter((i) => i.status === 'new').length;
  const added = items.filter((i) => i.status === 'added').length;
  const wait = settings.auto ? 'sobald du Steam schließt' : 'nach einem Neustart von Steam';
  if (error) return ['Das hat nicht geklappt', error];
  if (phase === 'writing') return ['Steam wird aktualisiert', steamOpen ? 'Steam startet dafür kurz neu.' : ''];
  if (phase === 'scanning' && !items.length) return ['Spiele werden gesucht', ''];
  if (fresh && phase === 'artwork') return [fresh === 1 ? '1 neues Spiel' : `${fresh} neue Spiele`, 'Bilder werden geladen.'];
  if (fresh) return [fresh === 1 ? '1 neues Spiel' : `${fresh} neue Spiele`, steamOpen ? `${fresh === 1 ? 'Kommt' : 'Kommen'} dazu, ${wait}.` : `Bereit für „${category}“.`];
  if (unfiled) return ['Fast fertig', `${count(unfiled)} ${unfiled === 1 ? 'kommt' : 'kommen'} in „${category}“, ${wait}.`];
  if (categoryError) return ['Alles in Steam', categoryError];
  if (added) return ['Alles in Steam', items.some((i) => i.filed) ? `${count(added)} in „${category}“` : count(added)];
  return ['Keine neuen Spiele', ''];
}

function renderSummary() {
  const [head, sub] = summary();
  if ($('headline').textContent !== head) $('headline').textContent = head;
  if ($('subline').textContent !== sub) $('subline').textContent = sub;
  const busy = state.phase !== 'idle';
  document.body.classList.toggle('busy', busy);
  document.body.classList.toggle('failed', Boolean(state.error || state.categoryError));
  $('refresh').disabled = busy;
  const waiting = state.items.some((i) => i.status === 'new') || state.unfiled > 0;
  $('primary').hidden = !waiting || (!state.steamOpen && state.settings.auto && !state.error);
  $('primary').disabled = busy;
  $('primary').textContent = state.steamOpen ? 'Steam jetzt neu starten' : 'Jetzt hinzufügen';
}

const grouped = () => GROUPS.map(([name, test]) => [name, state.items.filter(test).sort((a, b) => a.title.localeCompare(b.title, 'de'))]).filter(([, items]) => items.length);

function renderList() {
  const groups = grouped();
  const key = JSON.stringify(groups.map(([name, items]) => [name, items.map((i) => [i.id, i.art.portrait?.url])]));
  if (key !== listKey) {
    listKey = key;
    const focused = document.activeElement?.dataset?.id;
    $('list').replaceChildren(...groups.flatMap(([name, items]) => {
      const ul = el('ul');
      ul.append(...items.map((item) => {
        const li = el('li');
        const button = el('button', 'item');
        button.dataset.id = item.id;
        button.title = item.title;
        button.onclick = () => select(item.id);
        const thumb = el('span', 'thumb');
        if (item.art.portrait) thumb.append(image('', item.art.portrait));
        const text = el('span');
        text.append(el('b', '', item.title), el('small', '', state.launchers[item.launcher]));
        button.append(thumb, text);
        li.append(button);
        return li;
      }));
      return [el('h3', '', `${name} (${items.length})`), ul];
    }));
    if (focused) $('list').querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus();
  }
  for (const b of $('list').querySelectorAll('.item')) b.setAttribute('aria-current', String(view === 'game' && b.dataset.id === selected));
}

function renderGame(item) {
  const key = JSON.stringify([item.id, item.art]);
  if (key !== artKey) {
    artKey = key;
    const { hero, banner, portrait, logo } = item.art;
    // A drawn background is a plain surface: useful in Steam, only noise here.
    const back = [hero, banner].find((a) => a && a.source !== 'drawn');
    $('hero').hidden = !back;
    $('hero').replaceChildren(...(back ? [image('bg', back)] : []), ...(logo ? [image('logo', logo)] : []));
    $('g-art').replaceChildren(...(portrait ? [image('portrait', portrait)] : []), ...(banner ? [image('banner', banner)] : []));
  }
  $('g-title').textContent = item.title;
  $('g-status').textContent = item.reason ? `${STATUS[item.status]}. ${item.reason}.` : STATUS[item.status];
  $('g-launcher').textContent = state.launchers[item.launcher];
  $('g-category').textContent = item.filed || item.status === 'new' ? state.category : item.status === 'added' ? `${state.category} (steht noch aus)` : 'Keine';
  $('g-source').textContent = [...new Set(Object.values(item.art).map((a) => SOURCES[a.source]))].join(', ') || 'Noch keine';
  $('g-target').textContent = item.target;
  const action = ACTIONS[item.status];
  $('g-action').hidden = !action;
  if (action) {
    $('g-action').textContent = action[0];
    $('g-action').onclick = () => window.shelf.override(item.id, action[1]);
  }
}

function launcherRows() {
  return Object.entries(state.launchers).map(([id, name]) => {
    const games = state.items.filter((i) => i.launcher === id).length;
    const installed = state.installed.includes(id);
    const off = state.settings.disabled.includes(id);
    const failed = state.scanErrors.some((e) => e.launcher === id);
    let note = games ? count(games) : 'Keine Spiele installiert';
    if (failed) note = 'Die Spieleliste ist nicht lesbar. Starte den Launcher einmal und such dann neu.';
    else if (off) note = 'Neue Spiele werden nicht übernommen. Was schon in Steam ist, bleibt dort.';
    else if (!installed && games) note = `${count(games)}, der Launcher selbst ist nicht installiert`;
    else if (!installed) note = '';
    return { id, name, note, installed, group: off ? 'Nicht verknüpft' : installed || games ? 'Verknüpft' : 'Nicht installiert' };
  });
}

function setLinked(id, linked) {
  const disabled = state.settings.disabled.filter((l) => l !== id);
  window.shelf.configure({ disabled: linked ? disabled : [...disabled, id] });
}

function renderLaunchers() {
  const rows = launcherRows();
  const linked = rows.filter((r) => r.group === 'Verknüpft').length;
  $('launcher-count').textContent = state.lastScan ? `${linked} verknüpft` : '';
  const key = JSON.stringify(rows);
  if (key === launcherKey) return;
  launcherKey = key;
  const focused = document.activeElement?.closest?.('#launcher-groups .row')?.dataset.id;
  $('launcher-groups').replaceChildren(...['Verknüpft', 'Nicht verknüpft', 'Nicht installiert'].flatMap((group) => {
    const own = rows.filter((r) => r.group === group);
    if (!own.length) return [];
    return [el('h3', '', group), ...own.map((r) => {
      const row = el('div', 'row');
      row.dataset.id = r.id;
      const text = el('span', '', r.name);
      if (r.note) text.append(el('small', '', r.note));
      const buttons = el('div', 'buttons');
      const add = (label, run) => {
        const b = el('button', 'button', label);
        b.setAttribute('aria-label', `${r.name}: ${label}`);
        b.onclick = run;
        buttons.append(b);
      };
      if (group === 'Nicht verknüpft') add('Verknüpfen', () => setLinked(r.id, true));
      if (group === 'Verknüpft') add('Trennen', () => setLinked(r.id, false));
      if (r.installed) add('Öffnen', () => window.shelf.openLauncher(r.id));
      else add('Herunterladen', () => window.shelf.downloadLauncher(r.id));
      row.append(text, buttons);
      return row;
    })];
  }));
  if (focused) $('launcher-groups').querySelector(`[data-id="${focused}"] button`)?.focus();
}

function renderSettings() {
  for (const box of document.querySelectorAll('[data-setting]')) box.checked = state.settings[box.dataset.setting];
  const select = $('account');
  if (select.dataset.key !== JSON.stringify(state.accounts)) {
    select.dataset.key = JSON.stringify(state.accounts);
    select.replaceChildren(...state.accounts.map((a) => Object.assign(el('option', '', a.name), { value: a.id })));
  }
  if (state.account) select.value = state.account;
  $('key').placeholder = state.hasKey ? 'Gespeichert. Leer speichern entfernt ihn' : '';
  $('version').textContent = state.version;
}

function render() {
  if (!state) return;
  if (!state.items.some((i) => i.id === selected)) selected = grouped()[0]?.[1][0].id ?? null;
  const item = state.items.find((i) => i.id === selected);
  renderSummary();
  renderList();
  if (item) renderGame(item);
  renderSettings();
  renderLaunchers();
  $('settings').hidden = view !== 'settings';
  $('launchers').hidden = view !== 'launchers';
  $('game').hidden = view !== 'game' || !item;
  $('empty').hidden = view !== 'game' || Boolean(item) || state.phase !== 'idle';
  $('open-settings').setAttribute('aria-pressed', String(view === 'settings'));
  $('open-launchers').setAttribute('aria-pressed', String(view === 'launchers'));
  document.body.classList.toggle('open', paneOpen);
}

function select(id) {
  selected = id;
  view = 'game';
  paneOpen = true;
  render();
  $('pane').scrollTop = 0;
}

function toggle(name) {
  view = view === name ? 'game' : name;
  paneOpen = view !== 'game';
  render();
  $('pane').scrollTop = 0;
}

function back() {
  const from = view;
  view = 'game';
  paneOpen = false;
  render();
  (from === 'game' ? $('list').querySelector(`[data-id="${CSS.escape(selected)}"]`) : $(`open-${from}`))?.focus();
}

$('primary').onclick = () => window.shelf.add(state.steamOpen);
$('refresh').onclick = () => window.shelf.refresh();
$('open-settings').onclick = () => toggle('settings');
$('open-launchers').onclick = () => toggle('launchers');
$('back').onclick = back;
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (view !== 'game' || paneOpen)) back();
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && document.activeElement?.classList.contains('item')) {
    e.preventDefault();
    const all = [...$('list').querySelectorAll('.item')];
    const next = all[all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (!next) return;
    next.focus();
    if (innerWidth > 760) select(next.dataset.id);
  }
});
for (const box of document.querySelectorAll('[data-setting]')) box.onchange = () => window.shelf.configure({ [box.dataset.setting]: box.checked });
$('account').onchange = (e) => window.shelf.configure({ account: e.target.value });
$('backups').onclick = () => window.shelf.openBackups();
$('key-page').onclick = () => window.shelf.openKeyPage();
$('key-form').onsubmit = async (e) => {
  e.preventDefault();
  const value = $('key').value;
  try {
    await window.shelf.setKey(value);
    $('key').value = '';
    $('key-note').textContent = value.trim() ? 'Gespeichert. Fehlende Bilder werden jetzt gesucht.' : 'Schlüssel entfernt.';
  } catch (err) {
    $('key-note').textContent = err.message.replace(/^.*Error: /, '');
  }
};

window.shelf.onState((s) => { state = s; render(); });
window.shelf.state().then((s) => { state = s; render(); });
