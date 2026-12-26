'use strict';
const { normTitle, normPath, isInside } = require('./text');
const { LAUNCHERS } = require('./launchers');

const signature = (exe, args) => `${normPath(exe)}|${(args || '').trim().toLowerCase()}`;

/**
 * Decides per game what happens. Status:
 *  new       will be added
 *  added     already a shortcut in Steam
 *  steam     the same game is installed through Steam
 *  duplicate the same game comes from another launcher first
 *  removed   was added once and then deleted in Steam by the user
 *  ignored   excluded by the user
 */
function plan({ games, shortcuts, steam, remembered = {}, overrides = {} }) {
  const byId = new Set(shortcuts.map((s) => s.appid));
  const bySignature = new Map(shortcuts.map((s) => [signature(s.exe, s.args), s.appid]));
  const byTitle = new Map(shortcuts.map((s) => [normTitle(s.title), s.appid]));
  const steamTitles = new Set(steam.games.map((g) => normTitle(g.title)));
  const claimed = new Map();
  // Deleting a game in Steam must not pull in the copy from another launcher.
  const deleted = new Set(games.filter((g) => remembered[g.id] && !byId.has(remembered[g.id])).map((g) => normTitle(g.title)));

  return games.map((game) => {
    const title = normTitle(game.title);
    const result = (status, reason = '', appid = 0) => {
      if ((status === 'new' || status === 'added') && !claimed.has(title)) claimed.set(title, game);
      return { game, status, reason, appid };
    };
    if (byId.has(remembered[game.id])) return result('added', '', remembered[game.id]);
    const target = signature(game.exe, game.args);
    if (bySignature.has(target)) return result('added', '', bySignature.get(target));
    if (overrides[game.id] === 'ignore') return result('ignored', 'Von dir ausgeschlossen');
    if (overrides[game.id] === 'force') return result('new', 'Von dir ausgewählt');
    if (remembered[game.id] || deleted.has(title)) return result('removed', 'Du hast es in Steam gelöscht');
    if (steam.libraries.some((dir) => isInside(game.dir, dir))) return result('steam', 'Liegt in deiner Steam-Bibliothek');
    if (steamTitles.has(title)) return result('steam', 'Ist über Steam installiert');
    if (claimed.has(title)) return result('duplicate', `Kommt schon von ${LAUNCHERS[claimed.get(title).launcher]}`);
    if (byTitle.has(title)) return result('added', 'Eintrag gab es schon in Steam', byTitle.get(title));
    return result('new');
  });
}

module.exports = { plan };
