'use strict';
// Renders the README images from the demo with the installed Microsoft Edge: npm run screenshots
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = path.join(__dirname, '..');
const out = (name) => path.join(root, 'docs', 'images', `${name}.png`);
(async () => {
  execFileSync(process.execPath, [path.join(__dirname, 'build.js')], { stdio: 'inherit' });
  const browser = await chromium.launch({ channel: 'msedge' });
  const url = `${pathToFileURL(path.join(root, 'site', 'index.html'))}?shot`;
  const shoot = async (name, { scheme = 'light', width = 1180, height = 760, query = '', act = async () => {} }) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5, colorScheme: scheme });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url + query);
    await page.waitForSelector('.item');
    await act(page);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: out(name) });
    if (errors.length) throw new Error(`${name}: ${errors.join(', ')}`);
    await page.close();
  };
  const open = (title) => (page) => page.locator('.item', { hasText: title }).first().click();
  await Promise.all([
    shoot('app-light', { act: open('Nine Quiet Suns') }),
    shoot('app-dark', { scheme: 'dark', act: open('Nine Quiet Suns') }),
    shoot('duplicate', { act: async (p) => { await p.locator('.item', { hasText: 'Signal Orchard' }).last().click(); } }),
    shoot('launchers', { query: '&done', act: (p) => p.locator('#open-launchers').click() }),
    shoot('social-preview', { width: 1280, height: 640, query: '&done', act: open('The Paper Fjord') }),
  ]);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
