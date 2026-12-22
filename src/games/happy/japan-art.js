import { drawCrown } from './car-evolution.js';
// Three sky bands, a reflection colour and the position of the sun or moon.
const skies = {
  hokkaido: ['#263863', '#8fa3cb', '#ffcdaf', '#67889e', 206],
  tohoku: ['#191b49', '#705183', '#ec9079', '#3a456c', 71],
  kanto: ['#151139', '#4e3273', '#de6090', '#262456', 147],
  chubu: ['#242447', '#706390', '#ffad91', '#533e61', 83],
  kansai: ['#120f29', '#47245f', '#fb4985', '#511f56', 161],
  chugoku: ['#5a3377', '#db6581', '#ffc782', '#895878', 250],
  shikoku: ['#4e3784', '#e58793', '#ffcf79', '#646287', 222],
  kyushu: ['#160f37', '#392960', '#a7598a', '#2c2459', 138],
  okinawa: ['#6a3c86', '#ee6f84', '#fbcf77', '#457992', 174],
  tokyo: ['#170c2e', '#48256a', '#993276', '#281646', 236],
};
// The two objective finishes share the view, but bring different guests and keepsakes.
const moments = {
  hokkaido: ['replay', 'pit'],
  tohoku: ['team', 'trophy'],
  kanto: ['champion', 'cover'],
  chubu: ['garage', 'chase'],
  kansai: ['party', 'portraits'],
  chugoku: ['invitation', 'echo'],
  shikoku: ['team', 'pit'],
  kyushu: ['champion', 'custom'],
  okinawa: ['friends', 'snapshots'],
};

const ink = '#1c1029',
  pink = '#ff75bb',
  gold = '#ffd678',
  cream = '#fff1bf',
  mint = '#70ecde';

// The atlas runs in chapter order, three stickers per chapter, then Tokyo.
const regions = Object.keys(skies);
export function drawSouvenir(ctx, sheet, region, goal, x, y, size) {
  const cell = regions.indexOf(region) * 3 + goal;
  ctx.drawImage(
    sheet,
    (cell % 4) * 64,
    Math.floor(cell / 4) * 64,
    64,
    64,
    x,
    y,
    size,
    size,
  );
}

export function drawJapanEnding(
  ctx,
  assets,
  region,
  goal,
  elapsed = 0,
  reduced = false,
  sideCar = assets.sideCar,
  crownedCar,
  drawArrival,
) {
  const t = reduced ? 3 : elapsed;
  const moment = region === 'tokyo' ? 'home' : moments[region][goal - 1];
  let seed = 121;
  function scatter(limit) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * limit) / 4294967296);
  }
  const [top, mid, low, water, sun] = skies[region];
  const night = ['kyushu', 'kanto', 'kansai', 'tokyo'].includes(region);
  const { round, sin, cos, PI } = Math;
  function box(color, x, y, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(round(x), round(y), round(w), round(h));
  }
  function sprite(s, x, y, w = s.width, h = s.height) {
    ctx.drawImage(s, round(x), round(y), round(w), round(h));
  }
  function bands(y, h, start, end) {
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, start);
    grad.addColorStop(1, end);
    box(grad, 0, y, 320, h);
  }
  function disc(color, x, y, r) {
    for (let i = -r; i <= r; i++) {
      const v = round(Math.sqrt(r * r - i * i));
      box(color, x - v, y + i, v * 2 + 1);
    }
  }
  function sparkle(x, y, color, size) {
    box(color, x - size, y, 2 * size + 1);
    box(color, x, y - size, 1, 2 * size + 1);
    box(cream, x, y);
  }
  // Window patterns and the shoreline stay fixed as waves and lights move.
  function skyline(y, seed, height, lit) {
    for (let i = 0, x = 0; x < 320; i++) {
      const w = 6 + (((i + seed) * 37) % 10),
        h = 5 + (((i + seed) * 47) % height);
      box(lit ? ink : '#62385e', x, y - h, w, h);
      box(lit ? '#533668' : '#915272', x, y - h, 2, h);
      if (i % 3 === 0) {
        box(ink, x + 3, y - h - 4, 1, 4);
        box(pink, x + 3, y - h - 4);
      }
      for (let k = 4; k < h; k += 4)
        for (let j = 3; j < w - 1; j += 3) {
          if ((j * 3 + k * 5 + i) % 7 < 3)
            box(lit ? [mint, pink, gold][i % 3] : '#ffbb90', x + j, y - k, 2);
        }
      x += w;
    }
  }
  function pagoda(x, y, count) {
    for (let i = 0; i < count; i++) {
      const w = 21 - i * 3,
        b = y - 11 * i;
      box(ink, x - w + 4, b - 10, 2 * w - 8, 10);
      box('#e8b783', x - w + 5, b - 9, 2 * w - 10, 8);
      for (let j = 8; j < 2 * w - 8; j += 5)
        box('#452240', x - w + j, b - 8, 2, 5);
      for (let j = 0; j < 6; j++)
        box(
          j === 4 ? '#9a7b93' : ink,
          x - w + j * 2,
          b - j - 9,
          2 * (w - j * 2),
        );
      for (const side of [-1, 1]) box(ink, x + w * side - 1, b - 12, 2, 3);
    }
  }
  function ferry(x, y) {
    box(ink, x, y - 7, 73, 6);
    box('#f4c39a', x + 2, y - 11, 66, 6);
    box('#fa5791', x + 1, y - 4, 69, 2);
    box(cream, x + 10, y - 17, 52, 7);
    box(ink, x + 36, y - 24, 9, 7);
    box(pink, x + 36, y - 23, 9, 3);
    box(cream, x + 15, y - 24, 1, 8);
    box(gold, x + 15, y - 24, 6, 3);
    for (let k = 0; k < 9; k++) box('#492547', x + 14 + 5 * k, y - 15, 3, 3);
    for (let k = 0; k < 5; k++) box(cream, x + 72 + k * 5, y + (k % 3), 4);
  }
  function wheel(x, y) {
    for (let i = 0; i < 256; i++) {
      const a = (PI * 2 * i) / 256;
      box('#94598f', x + 34 * cos(a), y + 34 * sin(a), 2, 2);
    }
    for (let i = 0; i < 40; i++) {
      const a = (PI * 2 * i) / 40 + t * 0.045;
      for (let j = i % 4 ? 33 : 0; j <= 36; j++)
        box('#814577', x + j * cos(a), y + j * sin(a), 2, 2);
      box(
        [mint, cream, pink, gold][i % 4],
        x + 35 * cos(a),
        y + 35 * sin(a),
        3,
        3,
      );
      box('#c34589', x - i * 0.35, y + i, 2);
      box('#c34589', x + i * 0.35, y + i, 2);
    }
    disc(cream, x, y, 3);
  }
  function tower(x) {
    for (let j = 0; j < 114; j++) {
      const w = round(1 + 18 * (j / 114) ** 3);
      for (const side of [-1, 1]) {
        box('#f6655c', x + side * w, 34 + j, 3);
        box(cream, x + side * w, 34 + j);
      }
      if (j % 6 === 0) box(gold, x - w, 34 + j, w * 2);
    }
    for (const [y, w] of [
      [79, 5],
      [111, 12],
    ]) {
      box(ink, x - w, y, w * 2, 7);
      box(gold, x - w, y + 1, w * 2, 3);
    }
    sparkle(x, 34, pink, 3);
  }
  function fireworks(x, y, color, delay) {
    const u = ((t + delay) % 4) / 4;
    if (u > 0.8) return;
    const distance = 43 * (1 - (1 - u) ** 3);
    for (let i = 0; i < 23; i++) {
      const a = (i * 2 * PI) / 23;
      for (let k = 0; k < 4; k++) {
        const r = distance * (1 - k / 16);
        box(
          k === 0 ? cream : color,
          x + r * cos(a),
          y + r * sin(a) + 25 * u * u - k * u,
        );
      }
    }
  }
  function van() {
    box(ink, 19, 142, 92, 61);
    box('#bc4e81', 21, 144, 88, 52);
    box(ink, 24, 147, 82, 42);
    box(mint, 25, 148, 80, 40);
    for (const x of [22, 95]) {
      box(ink, x, 192, 12, 12);
      box(gold, x + 1, 193, 10, 3);
      box('#eb236e', x + 1, 197, 10, 2);
    }
    if (moment === 'replay') {
      box('#373869', 25, 170, 80, 18);
      box(gold, 26, 182, 33);
      box(gold, 81, 182, 23);
      const u = (t * 0.6) % 1;
      sprite(sideCar, 26 + u * 47, 171 - 17 * sin(PI * u), 32, 10);
      return;
    }
    box(cream, 58, 152, 14, 30);
    box(cream, 50, 160, 30, 14);
    for (const x of [124, 150]) {
      box(ink, x - 2, 189, 7, 15);
      box(ink, x + 6, 189, 7, 15);
      box(ink, x - 4, 173, 19, 21);
      box(x === 124 ? '#4bbfcf' : pink, x - 3, 175, 17, 18);
      box(gold, x - 3, 180, 17, 3);
      box(ink, x - 2, 162, 16, 14);
      box('#eda876', x, 164, 12, 12);
      box(ink, x - 1, 163, 14, 6);
      box(cream, x - 2, 162, 16, 4);
      box(pink, x - 3, 167, 18, 2);
      box(ink, x + 1, 170, 2, 2);
      box(ink, x + 9, 170, 2, 2);
      box(ink, x + 3, 173, 6);
      box(ink, x, 185, 11, 2);
      box(cream, x + 3, 185, 3, 2);
      box(ink, x - 5, 178, 2, 11);
      box(ink, x + 13, 178, 2, 11);
      box(cream, x - 5, 188, 4, 4);
      box(cream, x + 11, 188, 4, 4);
    }
  }
  function pennants() {
    for (let x = 0; x < 320; x++) {
      const y = 14 + 16 * sin((x * PI) / 320);
      box(ink, x, y);
      const h = 7 - Math.abs(9 - (x % 18));
      if (h > 0)
        box([mint, pink, gold][Math.floor(x / 18) % 3], x, y + 1, 1, h * 2);
    }
  }
  function trophy() {
    const x = 85;
    box(ink, x - 14, 197, 28, 6);
    box(gold, x - 8, 198, 16, 3);
    box(gold, x - 3, 185, 6, 12);
    for (const k of [-1, 1]) {
      box(gold, x + k * 17 - 1, 168, 3, 11);
      box(gold, x + k * 12 - 5, 167, 10, 3);
      box(gold, x + k * 12 - 5, 178, 10, 2);
    }
    for (let i = 0; i < 23; i++) {
      const w = round(4 + 9 * Math.cos(i * 0.065));
      box('#dc8342', x - w, 163 + i, 2 * w);
      box(gold, x - w, 163 + i, 1.6 * w);
      box(cream, x - w + 2, 163 + i, 2);
    }
    box(cream, x - 15, 162, 30, 3);
    sparkle(x + 12, 163, cream, round(4 + sin(t * 4)));
  }
  function hearts() {
    for (let i = 0; i < 3; i++) {
      const x = 48 + i * 54,
        y = 145 - i * 12 + 3 * sin(t * 2 + i);
      for (const side of [-1, 1]) disc(gold, x + side * 5, y, 6);
      for (let j = 0; j < 12; j++) box(gold, x - 11 + j, y + j, 23 - j * 2);
      box(cream, x - 7, y - 3, 3, 3);
      sparkle(x + 14, y - 9, cream, 3);
      for (let k = 0; k < 6; k++)
        box(gold, x - 10 + scatter(8), 162 + k * 4, 14 - k * 2);
    }
  }
  function photos() {
    const group = moment === 'portraits',
      number = group ? 3 : 4;
    box(ink, 0, 23, 320, 2);
    for (let i = 0; i < number; i++) {
      const x = (320 - number * 62) / 2 + 62 * i,
        y = 19 + (i % 2) * 4;
      box(ink, x, y + 1, 55, 49);
      box(cream, x, y, 55, 48);
      box([mid, ink, low, water][i], x + 3, y + 4, 49, 36);
      if (group)
        sprite(
          assets.rivalCars[['miki', 'aya', 'rin'][i]],
          x + 9,
          y + 8,
          37,
          31,
        );
      else {
        sprite(
          [
            assets.terrain[0],
            assets.blocks[1],
            assets.terrain[2],
            assets.tropical[1],
          ][i],
          x + 5,
          y + 7,
          45,
          25,
        );
        sprite(sideCar, x + 9, y + 26, 36, 12);
      }
      box('#ea9858', x + 25, 13, 5, 13);
    }
  }
  function keepsake() {
    box(ink, 11, 249, 72, 60);
    box(cream, 12, 248, 72, 59);
    box(mid, 16, 253, 64, 45);
    disc(gold, 32, 267, 11);
    if (moment === 'invitation') {
      sprite(assets.terrain[2], 16, 268, 64, 16);
      box(water, 16, 282, 64, 16);
      for (let i = 0; i < 7; i++)
        box(cream, scatter(48) + 18, scatter(14) + 282, 7);
      box(pink, 67, 255, 10, 12);
      box(cream, 69, 257, 6, 8);
    } else {
      box(pink, 16, 252, 64, 8);
      for (let x = 20; x < 69; x += 10) box(cream, x, 254, 6, 4);
      for (const i of [0, 3])
        sprite(assets.deckWalkFront[i], 47 + i * 4, 262, 11, 32);
      sprite(sideCar, 17, 277, 61, 20);
    }
    box(ink, 19, 301, 20, 2);
    box(pink, 42, 301, 12, 2);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 320, 320);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  bands(0, 90, top, mid);
  bands(90, 65, mid, low);
  for (let i = 0; i < 98; i++) {
    const n = sin(t + i * 9) > 0.92;
    sparkle(
      scatter(320),
      7 + scatter(77),
      i % 2 ? cream : '#ccb0ca',
      n && i % 3 === 0 ? 1 : 0,
    );
  }
  const sy = night ? 46 : 101;
  disc('#fff0ab22', sun, sy, night ? 22 : 43);
  disc(cream, sun, sy, night ? 13 : 29);
  if (night) disc(mid, sun + 4, sy - 3, 11);
  for (let i = 0; i < 32; i++)
    box('#ffb09240', scatter(310), 91 + scatter(50), 4 + scatter(46), 2);
  ctx.globalAlpha = night ? 0.18 : 0.45;
  for (let i = 0; i < 3; i++)
    sprite(
      assets.clouds[i % 2 ? 2 : 0],
      -24 + i * 127 + 5 * sin(t * 0.095 + i),
      30 + i * 21,
      98,
      40,
    );
  ctx.globalAlpha = 1;
  bands(150, 51, low, water);
  for (let i = 0; i < 230; i++) {
    const y = 152 + scatter(44);
    const x = scatter(320) + 3 * sin(i + t);
    box(
      Math.abs(x - sun) < (y - 145) / 2
        ? cream
        : i % 2
          ? '#ffffff3b'
          : '#42295b66',
      x,
      y,
      3 + (i % 10),
    );
  }
  switch (region) {
    case 'hokkaido':
      sprite(assets.terrain[0], -18, 94, 356, 60);
      for (const [x, y, size] of [
        [31, 92, 25],
        [88, 115, 14],
        [116, 125, 10],
      ]) {
        box(ink, x, y, 3, 154 - y);
        box(cream, x, y, 1, 154 - y);
        for (let i = 0; i < 3; i++) {
          const a = t * 0.3 + (2 * PI * i) / 3;
          for (let k = 1; k < size; k++)
            box(
              cream,
              x + k * sin(a),
              y + k * cos(a),
              2,
              k < size * 0.7 ? 2 : 1,
            );
        }
      }
      sprite(assets.nature[4], -37, 133, 97, 71);
      sprite(assets.nature[4], 268, 149, 88, 54);
      break;
    case 'tohoku':
      skyline(151, 2, 20, false);
      for (let i = 0; i < 84; i++) {
        const w = round(i * 0.38);
        box('#352446', 212 - w, 66 + i, 2 * w);
        if (i % 6 < 3) box('#7e7eac', 212 - w + 2, 66 + i, 2 * w - 4);
        box(cream, 212 - w, 66 + i, 2);
        box(mint, 212 + w, 66 + i, 2);
      }
      ferry(98 + 6 * cos(t * 0.24), 173);
      break;
    case 'kanto':
      skyline(150, 7, 55, false);
      for (let i = 0; i < 105; i++) {
        const w = round(13 + 5 * Math.abs(sin(i * 0.026)));
        box('#32224e', 55 - w, 47 + i, w * 2);
        if (i % 4 < 2) box('#d985ac', 55 - w + 2, 47 + i, w * 2 - 4);
      }
      for (const x of [43, 54, 65]) box(ink, x, 42, 4, 109);
      wheel(232, 95);
      skyline(151, 1, 19, true);
      break;
    case 'chubu':
      skyline(150, 6, 31, false);
      for (let i = 0; i < 195; i++) {
        const h = round(17 * ((i - 97) / 97) ** 2);
        box(ink, 62 + i, 71 - h, 1, 8);
        box(gold, 62 + i, 72 - h, 1, 2);
      }
      for (const x of [99, 221]) {
        for (let j = 0; j < 77; j++) {
          const w = 20 - 10 * sin((j / 77) * PI);
          box('#842d41', x - w, 76 + j, 2 * w);
          for (let i = 0; i < 7; i++)
            box(gold, x + w * sin(j * 0.039 + i * 0.89), 76 + j, 2);
        }
      }
      bands(154, 42, '#a6778c', '#524264');
      for (let i = 0; i < 80; i++)
        box('#dcbb8a80', 80 + scatter(170), 155 + scatter(39), 4 + scatter(9));
      sprite(assets.nature[2], -43, 50, 130, 144);
      break;
    case 'kansai':
      skyline(150, 9, 66, true);
      for (let i = 0; i < 6; i++) {
        const right = i > 2;
        const x = right ? 199 + (i - 3) * 46 : i * 42 - 10;
        sprite(
          assets.blocks[i % 4],
          x,
          35 + (i % 3) * 15,
          48,
          116 - (i % 3) * 15,
        );
        box(ink, x + 12, 49 + (i % 3) * 15, 17, 62);
        box([pink, gold, mint][i % 3], x + 13, 50 + (i % 3) * 15, 15, 59);
        for (let k = 0; k < 4; k++) {
          const cy = 58 + (i % 3) * 15 + k * 13;
          box(ink, x + 16, cy, 9, 2);
          box(ink, x + 17 + ((i + k) % 5), cy - 4, 2, 9);
          box(ink, x + 17, cy - 3, 6);
          box(ink, x + 18, cy + 3, 6);
        }
      }
      for (let x = 0; x < 320; x++)
        box(ink, x, 30 + 26 * sin((x * PI) / 308), 1, 2);
      for (let i = 0; i < 15; i++) {
        const x = 7 + 22 * i,
          y = round(30 + 26 * sin((i * PI) / 14));

        box(ink, x - 5, y + 3, 10, 14);
        box('#e24860', x - 6, y + 5, 12, 10);
        box(cream, x - 3, y + 5, 3, 9);
      }
      break;
    case 'chugoku':
    case 'kyushu':
      for (let x = 0; x < 320; x += 3) {
        const h = round(
          (night ? Math.abs(172 - x) * 0.37 : 60 - x * 0.18) +
            5 * sin(x * 0.08) +
            9 * cos(x * 0.039) +
            18,
        );
        box('#493052', x, 154 - h, 3, h);
        for (let j = 5; j < h - 3; j += 5)
          if (scatter(8) < 3)
            box(
              night ? ((j + x) % 2 ? cream : gold) : '#d7876f',
              x,
              154 - j,
              2,
            );
      }
      skyline(154, 3, 14, night);
      if (night) ferry(170 + 6 * sin(t * 0.2), 169);
      else {
        box('#493052', 51, 94, 47, 20);
        pagoda(74, 96, 3);
        sprite(assets.nature[0], -32, 53, 103, 132);
      }
      break;
    case 'shikoku':
      sprite(assets.terrain[2], 2, 106, 328, 48);
      sprite(assets.terrain[1], -120, 102, 269, 54);
      box('#38243a', 46, 114, 36, 15);
      box('#38243a', 84, 129, 36, 9);
      pagoda(64, 121, 4);
      pagoda(103, 132, 2);
      ferry(180 + 7 * sin(t * 0.3), 166);
      break;
    case 'okinawa':
      sprite(assets.terrain[2], -74, 122, 276, 29);
      sprite(assets.tropical[0], -38, 39, 147, 168);
      sprite(assets.tropical[1], 223, 70, 141, 136);
      break;
    case 'tokyo':
      skyline(151, 11, 45, false);
      tower(155);
      skyline(151, 7, 23, true);
      fireworks(63, 73, pink, 2);
      fireworks(246, 75, mint, 0);
      fireworks(104, 42, gold, 1);
      break;
  }
  // The overlook and the parking lights reflect the same palette as the sky.
  bands(196, 124, '#4b3458', ink);
  for (let x = 0; x < 320; x += 32) box(ink, x, 174, 4, 24);
  box(ink, 0, 175, 320, 3);
  box(low, 0, 176, 320);
  box(ink, 0, 194, 320, 5);
  box(low, 0, 194, 320);
  for (let i = 0; i < 320; i++)
    box(
      i % 3 ? '#ffffff15' : '#ff65943b',
      scatter(320),
      200 + scatter(121),
      scatter(16) + 1,
    );
  if (moment === 'pit' || moment === 'replay') van();
  if (moment === 'echo') hearts();
  if (moment === 'snapshots' || moment === 'portraits') photos();
  if (['trophy', 'champion'].includes(moment)) trophy();
  if (['party', 'home'].includes(moment)) pennants();
  if (moment === 'garage') {
    box(ink, 18, 142, 178, 62);
    box('#885176', 22, 145, 170, 55);
    for (let i = 0; i < 8; i++) box('#442a49', 22, 149 + 5 * i, 170);
    box(mint, 23, 146, 168, 2);
    for (const x of [28, 110]) {
      box(cream, x, 152, 76, 42);
      box(x === 28 ? mid : water, x + 3, 155, 70, 31);
      sprite(x === 28 ? assets.sideCar : sideCar, x + 5, 162, 66, 21);
      box(pink, x + 32, 149, 12, 6);
    }
  }
  let cars = [];
  if (moment === 'team') cars = ['miki', 'aya'];
  if (moment === 'champion') cars = ['rin'];
  if (moment === 'chase') cars = ['aya'];
  if (['home', 'party', 'friends', 'portraits'].includes(moment))
    cars = ['miki', 'aya', 'rin'];
  cars.forEach((id, i) => {
    const x = cars.length === 1 ? 126 : 9 + i * 69;
    box(ink, x, 202, 66, 4);
    sprite(assets.rivalCars[id], x, 152, 66, 53);
  });
  if (drawArrival) drawArrival();
  else {
    box(ink, 15, 259, 229, 13);
    box('#f069a75e', 29, 268, 185, 3);
    sprite(sideCar, 12, 196, 228, 72);
    for (const [index, x] of [
      [0, 215],
      [3, 257],
    ]) {
      const actor = assets.deckWalkFront[index];
      box(ink, x - 2, 284, 49, 7);
      sprite(actor, x, 288 - actor.height * 3, 45, actor.height * 3);
    }
  }
  if (moment === 'cover' || moment === 'invitation') keepsake();
  if (moment === 'custom' && !drawArrival) {
    for (let i = 0; i < 8; i++)
      sparkle(
        26 + i * 25,
        219 + 10 * sin(i * 11),
        cream,
        round(3 + sin(t * 2 + i) * 2),
      );
    box(ink, 87, 231, 54, 14);
    for (let i = 0; i < 18; i++) {
      box(cream, 87 + 3 * i, 231 + (i % 2) * 4, 3, 4);
      box(pink, 87 + 3 * i, 239, 3, 5);
    }
  }
  if (region === 'hokkaido') {
    if (!goal)
      for (const x of [64, 80]) {
        box(ink, x, 187, 11, 16);
        box(x === 64 ? pink : mint, x + 1, 188, 9, 13);
        box(cream, x + 1, 188, 9, 2);
        box(cream, x + 3, 193, 4, 5);
        for (let j = 0; j < 11; j++)
          box('#fff3e88a', x + 5 + sin(t * 3 + j * 0.6) * 2, 184 - j, 2);
      }
    for (let i = 0; i < 80; i++)
      box(
        '#fff3e8a0',
        ((i * 53) % 320) + 5 * sin(t + i),
        (i * 37 + t * (4 + (i % 6))) % 320,
        (i % 2) + 1,
      );
  }
  // Leave the door, guests and the two paper keepsakes clear.
  const left = moment === 'cover' || moment === 'invitation' ? 88 : 8;
  drawSouvenir(ctx, assets.souvenirs, region, goal, left, 267, 50);
  if (crownedCar) drawCrown(ctx, crownedCar, 252, 10, 2);
  ctx.restore();
}
