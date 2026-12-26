'use strict';
const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const SIZES = { portrait: [600, 900], banner: [920, 430], hero: [1920, 620] };

/** Draws covers for games without store artwork, in a hidden sandboxed page. */
function createPainter() {
  let ready = null;
  const page = () => {
    ready ||= (async () => {
      const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
      win.on('closed', () => { ready = null; });
      await win.loadFile(path.join(__dirname, 'renderer', 'painter.html'));
      return win;
    })();
    return ready;
  };
  const dataUrl = (file) => `data:image/${path.extname(file) === '.png' ? 'png' : 'jpeg'};base64,${fs.readFileSync(file).toString('base64')}`;

  async function iconUrl(file) {
    try {
      if (/\.png$/i.test(file)) return nativeImage.createFromPath(file).toDataURL();
      return (await app.getFileIcon(file, { size: 'large' })).toDataURL();
    } catch { return null; }
  }

  return async ({ slot, title, image, logo, icon }) => {
    const [width, height] = SIZES[slot];
    const job = { slot, title, width, height, image: image ? dataUrl(image) : null, logo: logo ? dataUrl(logo) : null, icon: icon ? await iconUrl(icon) : null };
    const win = await page();
    const url = await win.webContents.executeJavaScript(`paint(${JSON.stringify(job)})`);
    return Buffer.from(url.split(',')[1], 'base64');
  };
}

module.exports = { createPainter };
