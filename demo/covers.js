'use strict';
// Original cover art for the fictional demo games. Every motif is drawn around a centre point, so one
// description yields the portrait, the banner and the wide background.

const circle = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const poly = (points, fill) => `<polygon points="${points}" fill="${fill}"/>`;
const ring = (x, y, r, stroke, width) => circle(x, y, r, 'none', `stroke="${stroke}" stroke-width="${width}"`);
const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');

// Coordinates run from -300..300 around the centre; backgrounds extend to +-1000 to fill wide formats.
const GAMES = [
  { title: 'Nine Quiet Suns', launcher: 'epic', bg: '#2b1b3d', ink: '#ffe3c2',
    art: () => times(9, (i) => circle(0, -190 + i * 34, 150 - i * 15, ['#5b2a5e', '#8c3563', '#bd4760', '#e0655a', '#f08a57', '#f6ab63', '#fac67d', '#fde0a4', '#fff6dc'][i])) },
  { title: 'Moth Harbour', launcher: 'gog', bg: '#12343b', ink: '#f3ead7',
    art: () => circle(0, -120, 120, '#f0d58c') + poly('0,-150 -210,-250 -170,-60 0,-70', '#e9dcc3') + poly('0,-150 210,-250 170,-60 0,-70', '#d9c6a2') + poly('0,-90 -130,-50 -90,60 0,-10', '#c9a877') + poly('0,-90 130,-50 90,60 0,-10', '#b58f5e') + `<rect x="-9" y="-170" width="18" height="180" rx="9" fill="#3b2b20"/>` + times(4, (i) => `<rect x="-1000" y="${110 + i * 26}" width="2000" height="${5 + i * 3}" fill="#1f5560"/>`) },
  { title: 'Low Orbit Laundry', launcher: 'itch', bg: '#f3b6a0', ink: '#30223f',
    art: () => `<rect x="-150" y="-250" width="300" height="320" rx="28" fill="#fff4ea"/>` + circle(0, -70, 112, '#30223f') + circle(0, -70, 92, '#5fa8b8') + circle(-24, -86, 44, '#f6d36b') + `<ellipse cx="-24" cy="-86" rx="78" ry="15" fill="none" stroke="#fff4ea" stroke-width="9" transform="rotate(-18 -24 -86)"/>` + circle(-108, -214, 12, '#e2624b') + circle(-72, -214, 12, '#30223f') },
  { title: 'The Paper Fjord', launcher: 'gog', bg: '#dfe7e6', ink: '#19324a',
    art: () => circle(110, -190, 46, '#e8644a') + poly('-1000,120 -520,-60 -330,20 -150,-210 30,20 210,-110 420,40 700,-90 1000,120', '#9db9c2') + poly('-1000,140 -400,0 -230,70 -60,-90 110,60 280,-20 560,90 1000,0 1000,140', '#5d8799') + poly('-1000,170 -260,70 -90,120 60,40 240,120 1000,60 1000,400 -1000,400', '#2c5a73') + poly('-40,150 40,150 22,176 -22,176', '#fff') + poly('-2,146 -2,84 34,140', '#fff') },
  { title: 'Signal Orchard', launcher: 'epic', bg: '#1f3d2b', ink: '#f7f0d8',
    art: () => times(25, (i) => { const x = -160 + (i % 5) * 80; const y = -250 + Math.floor(i / 5) * 80; const hot = [3, 11, 12, 18].includes(i); return circle(x, y, hot ? 32 : 25, hot ? '#f2643d' : '#4c8a56') + (hot ? ring(x, y, 40, '#f7c9a9', 3) : ''); }) },
  { title: 'Kettle & Crow', launcher: 'ubisoft', bg: '#e7c35a', ink: '#20202a',
    art: () => `<path d="M-130 40 Q-150 -130 0 -140 Q150 -130 130 40 Z" fill="#b8402f"/><path d="M-90 -110 Q0 -260 90 -110" fill="none" stroke="#20202a" stroke-width="18"/><path d="M120 -40 L215 -110 L190 -20 L128 20 Z" fill="#b8402f"/>` + poly('-60,-150 40,-260 70,-190 120,-196 74,-160 30,-140', '#20202a') + circle(52, -212, 6, '#e7c35a') + `<rect x="-160" y="40" width="320" height="16" rx="8" fill="#20202a"/>` },
  { title: 'Brass Meridian', launcher: 'ea', bg: '#18233f', ink: '#f2ddae',
    art: () => ring(0, -90, 170, '#c9963f', 10) + ring(0, -90, 132, '#6f5a3a', 4) + times(24, (i) => `<rect x="-3" y="-252" width="6" height="${i % 6 ? 14 : 30}" fill="#f2ddae" transform="rotate(${i * 15} 0 -90)"/>`) + poly('0,-215 26,-90 0,35 -26,-90', '#c9963f') + poly('0,-215 26,-90 -26,-90', '#e8644a') + circle(0, -90, 11, '#18233f') },
  { title: 'Rook Garden', launcher: 'xbox', bg: '#6e8b74', ink: '#fbf7ec',
    art: () => times(36, (i) => ((i + Math.floor(i / 6)) % 2 ? `<rect x="${-240 + (i % 6) * 80}" y="${-60 + Math.floor(i / 6) * 40}" width="80" height="40" fill="#5b7862"/>` : '')) + `<path d="M-80 90 L-60 -110 L-90 -130 L-90 -210 L-50 -210 L-50 -180 L-20 -180 L-20 -210 L20 -210 L20 -180 L50 -180 L50 -210 L90 -210 L90 -130 L60 -110 L80 90 Z" fill="#fbf7ec"/><path d="M0 -110 L60 -110 L80 90 L0 90 Z" fill="#d9d2bd"/>` + circle(150, 60, 34, '#d9734e') + circle(-160, 74, 24, '#eec25c') },
];

const escape = (s) => s.replace(/&/g, '&amp;');
const FONT = 'font-family="Segoe UI Variable Display, Segoe UI, system-ui, sans-serif" font-weight="600"';

function svg(game, slot) {
  const [w, h] = { portrait: [600, 900], banner: [920, 430], hero: [1920, 620] }[slot];
  const frame = { portrait: [300, 440, 1.35], banner: [650, 280, 0.95], hero: [1330, 420, 1.35] }[slot];
  const art = `<g transform="translate(${frame[0]} ${frame[1]}) scale(${frame[2]})">${game.art()}</g>`;
  const lines = game.title.split(' ').reduce((out, word) => { const last = out.at(-1); if (last && `${last} ${word}`.length <= (slot === 'banner' ? 10 : 12)) out[out.length - 1] = `${last} ${word}`; else out.push(word); return out; }, []);
  const size = slot === 'portrait' ? 78 : 64;
  const start = slot === 'portrait' ? h - 60 - (lines.length - 1) * size * 1.08 : h / 2 + size * 0.35 - ((lines.length - 1) * size * 1.08) / 2;
  const base = slot === 'portrait' ? `<rect y="${start - size - 24}" width="600" height="900" fill="${game.bg}"/>` : '';
  const text = slot === 'hero' ? '' : base + lines.map((l, i) => `<text x="48" y="${start + i * size * 1.08}" fill="${game.ink}" font-size="${size}" ${FONT}>${escape(l)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${game.bg}"/>${art}${text}</svg>`;
}

const slug = (title) => title.toLowerCase().replace(/[^a-z]+/g, '-');

module.exports = { GAMES, svg, slug };
