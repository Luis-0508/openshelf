'use strict';
// Renders assets/app-icon.svg to PNG: npx electron scripts/make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assets = path.join(__dirname, '..', 'assets');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  const svg = fs.readFileSync(path.join(assets, 'app-icon.svg')).toString('base64');
  const url = await win.webContents.executeJavaScript(`new Promise(r=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(i,0,0,256,256);r(c.toDataURL())};i.src='data:image/svg+xml;base64,${svg}'})`);
  fs.writeFileSync(path.join(assets, 'app-icon.png'), Buffer.from(url.split(',')[1], 'base64'));
  app.quit();
});
