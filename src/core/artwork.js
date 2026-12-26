'use strict';
// Finds portrait, banner, hero and logo. Order: Steam store, SteamGridDB (optional key), the game's own store.
// Whatever is still missing is drawn locally by the injected `draw` function.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { normTitle, baseTitle } = require('./text');

const SLOTS = ['portrait', 'banner', 'hero', 'logo'];
// Raise the number when the drawn style changes; covers in an older style are then redrawn and swapped in Steam.
const DRAWN = 'drawn2-';
const MAX_BYTES = 20 * 1024 * 1024;
const RETRY_AFTER = 7 * 24 * 3600 * 1000;

async function get(url, options = {}) {
  if (!/^https:\/\//i.test(url)) throw new Error('only https is allowed');
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return res;
}
const json = async (url, options) => (await get(url, options)).json();

function imageType(buf) {
  if (buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47) return '.png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  return null;
}

async function steamArt(title) {
  const wanted = [normTitle(title), baseTitle(title)];
  for (const term of new Set([title.replace(/[™®©]/g, ''), baseTitle(title)])) {
    const { items = [] } = await json(`https://store.steampowered.com/api/storesearch/?${new URLSearchParams({ term, l: 'english', cc: 'US' })}`);
    // Exact titles only: a wrong cover is worse than a drawn one.
    const hit = items.find((i) => i.type === 'app' && normTitle(i.name) === wanted[0]) || items.find((i) => i.type === 'app' && baseTitle(i.name) === wanted[1]);
    if (!hit) continue;
    const input = JSON.stringify({ ids: [{ appid: hit.id }], context: { language: 'english', country_code: 'US' }, data_request: { include_assets: true } });
    const data = await json(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?${new URLSearchParams({ input_json: input })}`);
    const a = data.response?.store_items?.[0]?.assets;
    if (!a?.asset_url_format) return {};
    const url = (name) => name && `https://shared.akamai.steamstatic.com/store_item_assets/${a.asset_url_format.replace('${FILENAME}', name)}`;
    return {
      portrait: [url(a.library_capsule_2x), url(a.library_capsule)], banner: [url(a.header)], hero: [url(a.library_hero_2x), url(a.library_hero)],
      logo: [`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${hit.id}/logo.png`],
    };
  }
  return {};
}

async function gridDbArt(title, key) {
  const api = (p) => json(`https://www.steamgriddb.com/api/v2/${p}`, { headers: { Authorization: `Bearer ${key}` } });
  const found = await api(`search/autocomplete/${encodeURIComponent(title)}`);
  const hit = found.data?.find((g) => normTitle(g.name) === normTitle(title)) || found.data?.find((g) => baseTitle(g.name) === baseTitle(title));
  if (!hit) return {};
  const mimes = 'types=static&nsfw=false&humor=false&mimes=image/png,image/jpeg';
  const first = async (p) => { try { return (await api(p)).data?.slice(0, 2).map((d) => d.url); } catch { return []; } };
  const [portrait, banner, hero, logo] = await Promise.all([
    first(`grids/game/${hit.id}?dimensions=600x900&${mimes}`), first(`grids/game/${hit.id}?dimensions=920x430,460x215&${mimes}`),
    first(`heroes/game/${hit.id}?${mimes}`), first(`logos/game/${hit.id}?types=static&nsfw=false&humor=false&mimes=image/png`),
  ]);
  return { portrait, banner, hero, logo };
}

async function storeArt({ art = {} }) {
  if (art.urls) return Object.fromEntries(Object.entries(art.urls).map(([k, v]) => [k, [v]]));
  if (art.gogId) {
    const { _links: l = {} } = await json(`https://api.gog.com/v2/games/${encodeURIComponent(art.gogId)}?locale=en-US`);
    const hero = l.galaxyBackgroundImage?.href || l.backgroundImage?.href;
    return { portrait: [l.boxArtImage?.href], hero: [hero], logo: [l.logo?.href] };
  }
  if (art.storeId) {
    const data = await json(`https://displaycatalog.mp.microsoft.com/v7.0/products?${new URLSearchParams({ bigIds: art.storeId, market: 'US', languages: 'en-US' })}`);
    const images = data.Products?.[0]?.LocalizedProperties?.[0]?.Images || [];
    const pick = (purpose, w) => {
      const uri = images.find((i) => i.ImagePurpose === purpose)?.Uri;
      return uri && `${uri.startsWith('//') ? 'https:' : ''}${uri}?w=${w}&q=90&format=jpg`;
    };
    return { portrait: [pick('Poster', 600)], banner: [pick('TitledHeroArt', 920)], hero: [pick('SuperHeroArt', 1920)] };
  }
  return {};
}

class Artwork {
  constructor({ dir, draw, getKey = () => '' }) {
    Object.assign(this, { dir, draw, getKey });
  }

  folder(id) {
    return path.join(this.dir, crypto.createHash('sha1').update(id).digest('hex').slice(0, 16));
  }

  cached(id) {
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(this.folder(id), 'meta.json'), 'utf8'));
      const slots = {};
      for (const slot of SLOTS) {
        const s = meta.slots[slot];
        if (s) slots[slot] = { file: path.join(this.folder(id), s.name), source: s.source };
        if (s && !fs.existsSync(slots[slot].file)) return null;
      }
      return { slots, time: meta.time, usedKey: meta.usedKey };
    } catch {
      return null;
    }
  }

  async fetch(game) {
    const key = this.getKey();
    const old = this.cached(game.id);
    if (old) {
      const complete = SLOTS.every((s) => s === 'logo' || (old.slots[s] && old.slots[s].source !== 'drawn'));
      const outdated = Object.values(old.slots).some((s) => s.source === 'drawn' && !path.basename(s.file).startsWith(DRAWN));
      if (complete || (!outdated && Date.now() - old.time < RETRY_AFTER && old.usedKey === Boolean(key))) return old.slots;
    }
    const dir = this.folder(game.id);
    fs.mkdirSync(dir, { recursive: true });
    const slots = {};
    const save = (slot, buf, ext, source) => {
      const name = `${source === 'drawn' ? DRAWN : ''}${slot}${ext}`;
      fs.writeFileSync(path.join(dir, name), buf);
      slots[slot] = { file: path.join(dir, name), source };
    };
    const sources = [['steam', () => steamArt(game.title)], ...(key ? [['steamgriddb', () => gridDbArt(game.title, key)]] : []), ['store', () => storeArt(game)]];
    let offline = false;
    for (const [source, find] of sources) {
      if (SLOTS.every((s) => slots[s])) break;
      let urls = {};
      try { urls = await find(); } catch (err) { if (!err.status) offline = true; }
      await Promise.all(SLOTS.filter((s) => !slots[s]).map(async (slot) => {
        for (const url of (urls[slot] || []).filter(Boolean)) {
          try {
            const buf = Buffer.from(await (await get(url)).arrayBuffer());
            const ext = imageType(buf);
            if (ext && buf.length <= MAX_BYTES) return save(slot, buf, ext, source);
          } catch { /* try the next candidate */ }
        }
      }));
    }
    for (const slot of ['portrait', 'banner', 'hero']) {
      if (slots[slot]) continue;
      const real = (s) => (slots[s] && slots[s].source !== 'drawn' ? slots[s].file : null);
      const base = real('hero') || real('banner') || real('portrait');
      const kept = path.join(dir, `${DRAWN}${slot}.png`);
      // Steam may hold a copy of this exact file; it is recognised later by its bytes.
      const png = fs.existsSync(kept) ? fs.readFileSync(kept) : await this.draw({ slot, title: game.title, image: base, logo: real('logo'), icon: game.icon });
      if (png) save(slot, png, '.png', 'drawn');
    }
    // After a network error, retry on the next scan instead of keeping drawn covers for a week.
    const meta = { time: offline ? 0 : Date.now(), usedKey: Boolean(key), slots: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, { name: path.basename(v.file), source: v.source }])) };
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
    return slots;
  }
}

module.exports = { Artwork, imageType, SLOTS };
