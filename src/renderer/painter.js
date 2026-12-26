'use strict';
const FONT = '600 {}px "Segoe UI Variable Display", "Segoe UI", sans-serif';
const load = (src) => new Promise((resolve) => {
  if (!src) return resolve(null);
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

function lines(ctx, text, max) {
  const out = [''];
  for (const word of text.split(/\s+/)) {
    const next = `${out.at(-1)} ${word}`.trim();
    if (ctx.measureText(next).width <= max || !out.at(-1)) out[out.length - 1] = next;
    else out.push(word);
  }
  return out;
}

// Called from the main process.
// eslint-disable-next-line no-unused-vars
async function paint({ slot, title, width: w, height: h, image, logo, icon }) {
  const [img, mark, ico] = await Promise.all([load(image), load(logo), load(icon)]);
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(0, 0, w, h);
  if (img) {
    const s = Math.max(w / img.width, h / img.height);
    ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
  }
  if (slot === 'hero') return canvas.toDataURL('image/png'); // Steam puts the title on top itself.

  const pad = w * 0.09;
  if (img && mark) {
    const s = Math.min((w * (slot === 'portrait' ? 0.8 : 0.45)) / mark.width, (h * 0.5) / mark.height);
    ctx.drawImage(mark, pad, h - pad * 0.7 - mark.height * s, mark.width * s, mark.height * s);
    return canvas.toDataURL('image/png');
  }
  let size = slot === 'portrait' ? 80 : 72;
  let rows;
  do {
    ctx.font = FONT.replace('{}', size);
    rows = lines(ctx, title, w - pad * 2);
    size -= 4;
  } while (size > 28 && (rows.length > (slot === 'portrait' ? 5 : 3) || rows.some((r) => ctx.measureText(r).width > w - pad * 2)));
  const lead = (size + 4) * 1.15;
  const block = rows.length * lead + pad * 1.4;
  if (img) {
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(0, h - block, w, block);
  } else if (ico) {
    const side = w * (slot === 'portrait' ? 0.24 : 0.12);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(ico, pad, pad, side, side);
  }
  ctx.fillStyle = '#f3f3f3';
  ctx.textBaseline = 'top';
  rows.forEach((r, i) => ctx.fillText(r, pad, h - block + pad * 0.5 + i * lead));
  return canvas.toDataURL('image/png');
}
