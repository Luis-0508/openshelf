'use strict';
const path = require('node:path');

const ROMAN = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };

/** Comparable title: ignores case, trademark signs, punctuation, accents and roman numerals. */
function normTitle(title) {
  const words = String(title)
    .replace(/\((tm|r|c)\)|[™®©]/gi, ' ')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map((w, i) => (i > 0 && ROMAN[w]) || w);
  return words.join(' ').replace(/ (standard edition|windows edition|for windows)$/, '');
}

/** Drops edition suffixes. Only for finding artwork, never for deciding what counts as a duplicate. */
function baseTitle(title) {
  return normTitle(title).replace(
    / (((digital )?deluxe|ultimate|definitive|complete|gold|premium|enhanced|special|legendary|game of the year|goty)( edition)?|edition)$/,
    '',
  );
}

const normPath = (p) =>
  path.win32.normalize(String(p || '').replace(/^"|"$/g, '')).replace(/\\+$/, '').toLowerCase();

const isInside = (child, parent) => {
  const c = normPath(child);
  const p = normPath(parent);
  return c === p || c.startsWith(p + '\\');
};

module.exports = { normTitle, baseTitle, normPath, isInside };
