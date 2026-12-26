'use strict';
// Drives the real Electron app. Needs internet for the artwork. Screenshots go to .impeccable/review.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright-core');
const steam = require('../src/core/steam');

const shots = path.join(__dirname, '..', '.impeccable', 'review');
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const rootFile = path.join(os.tmpdir(), `openshelf-root-${process.pid}`);
  const app = await _electron.launch({ args: ['.'], cwd: path.join(__dirname, '..'), env: { ...process.env, OPENSHELF_FIXTURE: path.join(__dirname, 'fixture.js'), OPENSHELF_ROOT_FILE: rootFile } });
  let root;
  try {
    const isMain = (p) => p.url().endsWith('index.html');
    let page = app.windows().find(isMain);
    while (!page) { await new Promise((r) => setTimeout(r, 100)); page = app.windows().find(isMain); }
    page.setDefaultTimeout(8000);
    await page.waitForSelector('#list');
    root = fs.readFileSync(rootFile, 'utf8');
    const steamDir = path.join(root, 'steam');
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const size = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => { const x = BrowserWindow.getAllWindows().find((b) => b.webContents.getURL().endsWith('index.html')); x.setContentSize(w, h); }, [w, h]);
    const shot = (name) => page.screenshot({ path: path.join(shots, `${name}.png`) });
    const theme = (colorScheme) => page.emulateMedia({ colorScheme });
    await theme('light');
    await size(1180, 780);
    await page.waitForFunction(() => document.querySelector('#headline').textContent.includes('neue Spiele') && !document.body.classList.contains('busy'), null, { timeout: 50000 });
    await page.waitForTimeout(400);
    await shot('waiting');
    assert.equal(steam.readShortcuts(steamDir, '1').list.length, 0, 'nothing is written while Steam is open');

    await page.locator('.item', { hasText: 'Hades 2' }).click();
    assert.match(await page.locator('#g-status').textContent(), /Doppelt\. Kommt schon von Epic Games/);
    await page.locator('.item', { hasText: 'The Witcher 3' }).click();
    await page.keyboard.press('ArrowDown');
    assert.notEqual(await page.locator('#g-title').textContent(), 'The Witcher 3: Wild Hunt');
    await page.keyboard.press('ArrowUp');
    await theme('dark');
    await page.waitForTimeout(400);
    await shot('detail');

    await page.locator('#primary').click();
    await page.waitForFunction(() => document.querySelector('#headline').textContent === 'Alles in Steam');
    await page.locator('.item', { hasText: 'Cyberpunk' }).click();
    await page.waitForTimeout(500);
    await shot('done');
    await theme('light');
    await page.locator('.item', { hasText: 'Fortnite' }).click();
    await page.waitForTimeout(400);
    await shot('drawn');
    const { list } = steam.readShortcuts(steamDir, '1');
    const cloud = JSON.parse(fs.readFileSync(path.join(steam.configDir(steamDir, '1'), 'cloudstorage', 'cloud-storage-namespace-1.json'), 'utf8'));
    const category = cloud.map(([, e]) => JSON.parse(e.value)).filter((c) => c.name === 'Externe Spiele');
    assert.equal(category.length, 1);
    assert.deepEqual([...category[0].added].sort(), list.map((x) => x.appid).sort());
    const titles = list.map((s) => s.title);
    assert.equal(new Set(titles).size, titles.length);
    assert.ok(titles.includes('Hades II') && !titles.includes('Hades 2'));
    const grid = fs.readdirSync(path.join(steam.configDir(steamDir, '1'), 'grid'));
    for (const s of list) for (const suffix of ['p', '', '_hero']) assert.ok(grid.some((f) => f.replace(/\.\w+$/, '') === `${s.appid}${suffix}`), `${s.title}: ${suffix || 'banner'} missing`);
    assert.ok(fs.existsSync(path.join(root, 'steam-open')), 'Steam was started again');
    for (const s of list) console.log(s.title, '|', await page.evaluate(async (t) => { const i = (await window.shelf.state()).items.find((x) => x.title === t); return Object.entries(i.art).map(([k, v]) => `${k}:${v.source}`).join(' '); }, s.title));

    await page.locator('#refresh').click();
    await page.waitForFunction(() => !document.body.classList.contains('busy'));
    assert.equal(steam.readShortcuts(steamDir, '1').list.length, list.length, 'second run adds nothing');

    await page.locator('#open-settings').click();
    await shot('settings');
    await page.locator('.settings footer').scrollIntoViewIfNeeded();
    await shot('about');
    await page.locator('#key').fill('bad key!');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.waitForFunction(() => document.querySelector('#key-note').textContent.includes('ungültige'));
    await page.locator('#open-launchers').click();
    const row = (id) => page.locator(`#launcher-groups [data-id="${id}"]`);
    await page.waitForFunction(() => !document.body.classList.contains('busy'));
    await row('epic').getByRole('button', { name: 'Trennen' }).click();
    await row('epic').getByRole('button', { name: 'Verknüpfen' }).waitFor();
    await page.waitForFunction(() => !document.body.classList.contains('busy') && !document.querySelector('.item[title="Fortnite"]'));
    await page.waitForTimeout(200);
    await shot('launchers');
    assert.equal(steam.readShortcuts(steamDir, '1').list.length, list.length, 'unlinking keeps the shortcuts');
    await row('epic').getByRole('button', { name: 'Verknüpfen' }).click();
    await page.waitForSelector('.item[title="Fortnite"]');
    await row('epic').getByRole('button', { name: 'Öffnen' }).click();
    await row('itch').getByRole('button', { name: 'Herunterladen' }).click();
    await page.waitForTimeout(200);
    const opened = fs.readFileSync(path.join(root, 'opened.txt'), 'utf8');
    assert.match(opened, /EpicGamesLauncher\.exe\nhttps:\/\/itch\.io\/app/);
    await size(430, 860);
    await page.waitForTimeout(200);
    await shot('narrow-launchers');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no overflow in the launcher pane');
    await page.keyboard.press('Escape');
    await size(430, 860);
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
    await shot('narrow');
    await page.locator('.item', { hasText: 'Titanfall' }).click();
    await page.waitForTimeout(300);
    await shot('narrow-game');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no overflow in the game pane');
    assert.deepEqual(errors, []);
    console.log('e2e ok');
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    if (root) await new Promise((r) => setTimeout(r, 500)).then(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
    fs.rmSync(rootFile, { force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
