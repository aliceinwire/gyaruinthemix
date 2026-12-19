import { createCanvas } from './canvas.js';
import { sceneryNoise } from './building-layout.js';

const ink = '#221133',
  shade = '#443355',
  steel = '#72909f',
  light = '#d8d2b6';
const ice = '#8fc8bd',
  white = '#eeeecc',
  gold = '#ffcc88',
  red = '#aa5544';

// Paint on the game's integer grid, retaining a one-pixel outline at street scale.
function sprite(w, h, draw) {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  function box(color, x, y, width = 1, height = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  }
  function frame(color, x, y, w, h) {
    box(ink, x, y, w, h);
    box(color, x + 1, y + 1, w - 2, h - 2);
  }
  draw(box, frame, ctx);
  return c;
}

function glazing(box, x, y, count, pitch, h, seed) {
  box(ink, x, y, count * pitch + 1, h + 2);
  for (let i = 0; i < count; i++) {
    const left = x + 1 + i * pitch;
    const lit = sceneryNoise(seed + i) > 0.68;
    box(lit ? '#dd9977' : '#273f58', left, y + 1, pitch - 1, h);
    box(lit ? gold : '#4a667a', left, y + 2, pitch - 2, h - 2);
    box(lit ? white : ice, left, y + 2, pitch - 2);
    for (let j = 0; j < pitch - 3; j++)
      box(lit ? '#ffeeaa' : steel, left + j, y + h - 1 - j, 1, 2);
    box(shade, left, y + h - 2, pitch - 1);
  }
}

function containers(box, frame, x, y, colors) {
  for (const [i, color] of colors.entries()) {
    const top = y - i * 15;
    frame(color, x, top, 36, 16);
    box(light, x + 1, top + 1, 34);
    for (let j = 3; j < 34; j += 3) box(shade, x + j, top + 3, 1, 11);
    box(white, x + 3, top + 4, 6, 3);
    box(ink, x + 26, top + 1, 1, 14);
    box(light, x + 28, top + 3, 1, 10);
    box(light, x + 33, top + 3, 1, 10);
  }
}

function warehouse(sawtooth, text) {
  return sprite(104, 75, (b, frame, ctx) => {
    const trim = sawtooth ? '#2c6579' : red;
    frame(steel, 8, 9, 4, 17);
    frame('#998899', 84, 6, 6, 23);
    b(red, 85, 9, 4, 4);
    b(white, 85, 7, 4, 2);
    frame(light, 2, 23, 100, 52);
    for (let x = 2; x <= 101; x++) {
      const rise = sawtooth ? (x - 2) % 25 : 50 - Math.abs(52 - x);
      const y = 22 - Math.floor(rise * (sawtooth ? 0.76 : 0.38));
      b(ink, x, y, 1, 25 - y);
      if (x > 2 && x < 101) b(x % 3 ? light : '#998899', x, y + 2, 1, 68 - y);
      b(ink, x, y, 1, 5);
      b(trim, x, y + 1, 1, 3);
      if (sawtooth && rise > 13) b('#4a667a', x, y + 5, 1, 23 - y - 5);
    }
    b(trim, 3, 24, 98, 3);
    glazing(b, 5, 28, 15, 6, 6, 72);
    b(shade, 3, 67, 98, 7);
    for (const x of [7, 39]) {
      frame(shade, x, 42, 28, 32);
      const shutter = x === 7 ? 8 : sawtooth ? 23 : 14;
      for (let j = 0; j < shutter; j += 2) b(steel, x + 1, 43 + j, 26);
      b(ink, x + 1, 44 + shutter, 26, 29 - shutter);
      b(gold, x + 8, 44 + shutter, 12);
      for (let j = 0; j < 2; j++) {
        const p = x + j * 26;
        for (let i = 0; i < 4; i++) b(gold, p, 59 + 4 * i, 2, 2);
      }
      b(light, x + 3, 72, 22);
    }
    frame(trim, 3, 38, 68, 5);
    b(white, 4, 39, 66);
    frame(trim, 73, 39, 25, 12);
    text(ctx, sawtooth ? 'B12' : 'A03', 77, 41);
    frame(steel, 80, 52, 14, 22);
    glazing(b, 81, 54, 2, 5, 6, 29);
    b(white, 82, 65, 2);
    containers(b, frame, sawtooth ? 68 : 0, 59, [sawtooth ? red : '#2c6579']);
  });
}

function freightYard() {
  return sprite(106, 77, (b, frame) => {
    for (const x of [17, 77]) {
      frame(steel, x, 12, 7, 63);
      b(light, x + 1, 13, 2, 60);
    }
    frame(red, 4, 3, 97, 10);
    for (let x = 6; x < 99; x += 2) b(gold, x, 5 + Math.abs((x % 12) - 6), 2);
    frame(red, 68, 1, 19, 17);
    glazing(b, 69, 5, 3, 5, 7, 8);
    for (const x of [36, 58]) b(ink, x, 13, 1, 16);
    frame(gold, 32, 28, 32, 5);
    containers(b, frame, 31, 33, ['#2c6579']);
    containers(b, frame, 0, 61, [red, '#cc7755']);
    containers(b, frame, 69, 61, ['#2c6579', red, '#aa4488']);
    containers(b, frame, 34, 61, ['#773344']);
  });
}

function fence() {
  return sprite(80, 23, (b, frame) => {
    for (let x = 0; x < 80; x++) {
      for (let y = 3; y < 19; y++)
        if ((x + y) % 6 === 0 || (x - y) % 6 === 0) b('#4a667a', x, y);
    }
    for (let x = 0; x < 80; x += 19) frame(steel, x, 0, 4, 22);
    frame(light, 0, 1, 80, 3);
    frame(steel, 0, 18, 80, 5);
    frame(gold, 23, 6, 12, 9);
    b(ink, 28, 8, 2, 3);
    b(ink, 28, 12, 2);
  });
}

function tankFarm() {
  return sprite(106, 96, (b, frame) => {
    frame(steel, 74, 0, 9, 88);
    for (let j = 1; j < 58; j += 14) {
      b(red, 75, j, 7, 7);
      b(light, 75, j + 7, 7, 7);
    }
    for (const x of [3, 37, 71]) {
      const y = x === 37 ? 13 : 33;
      frame(steel, x, y + 7, 32, 86 - y);
      b(light, x + 4, y + 8, 20, 84 - y);
      b(white, x + 8, y + 9, 4, 82 - y);
      for (let i = 1; i < 31; i++) {
        const top = y + Math.floor(Math.abs(i - 16) / 2);
        b(ink, x + i, top, 1, y + 10 - top);
        if (top < y + 7)
          b(i < 17 ? white : steel, x + i, top + 2, 1, y + 7 - top);
      }
      for (let j = y + 16; j < 86; j += 11) {
        b('#4a667a', x + 1, j, 30);
        b(white, x + 4, j + 1, 17);
      }
      b(shade, x + 23, y + 6, 1, 84 - y);
      b(shade, x + 28, y + 6, 1, 84 - y);
      for (let j = y + 7; j < 89; j += 4) b(shade, x + 24, j, 4);
      frame(shade, x, 85, 32, 11);
      b(gold, x + 4, 88, 8, 3);
    }
    frame(shade, 0, 67, 106, 7);
    b(steel, 1, 68, 104, 3);
    for (let x = 7; x < 105; x += 23) b(red, x, 68, 4, 5);
  });
}

function snow(b, x, y, width) {
  b(steel, x, y + 2, width, 3);
  b(white, x, y, width, 3);
  for (let j = 2; j < width - 5; j += 7) {
    const h = Math.floor(sceneryNoise(x + j + y) * 4);
    b(white, x + j, y - h, 5, h + 2);
    b(ice, x + j + 1, y + 3, 2, 1 + (h % 2));
  }
}

// Street-front blocks have a recessed entrance, a shaded return and a roofline
// that remains legible a few pixels above the horizon.
function block(floors, wall, trim, shop, text, winter = false) {
  const h = 47 + floors * 16;
  return sprite(88, h, (b, frame, ctx) => {
    const base = h - 29;
    frame(shade, 6, 16, 79, h - 16);
    frame(wall, 3, 13, 65, h - 13);
    frame(wall, 43, 4, 17, 10);
    frame(steel, 9, 7, 23, 8);
    for (let i = 9; i < 14; i += 2) b(shade, 11, i, 19);
    frame(shade, 1, 12, 68, 5);
    b(light, 2, 13, 66);
    b(steel, 69, 17, 14, 2);
    if (winter) {
      snow(b, 1, 10, 68);
      snow(b, 69, 15, 16);
    } else {
      b(ink, 48, 0, 1, 5);
      b(ink, 44, 1, 9);
    }
    for (let j = 0; j < floors; j++) {
      const y = 18 + j * 16;
      for (let x = 6; x < 65; x += 4) b('#876a58', x, y + 12, 2);
      glazing(b, 6, y + 1, shop ? 7 : 10, shop ? 8 : 6, 9, j * 19 + floors);
      glazing(b, 69, y + 3, 3, 5, 8, j * 17);
      b(light, 5, y + 13, 61);
      b(shade, 5, y + 14, 61, 2);
      b(steel, 68, y + 14, 16);
      if (!shop) continue;
      if (j % 2 === 0 && !winter) {
        for (let k = 7; k < 62; k += 6) b(ink, k, y + 8, 1, 6);
        b(ink, 6, y + 8, 57);
        b(trim, 6, y + 12, 57, 2);
      }
      if (winter) snow(b, 6, y + 12, 59);
    }
    if (!shop) {
      glazing(b, 6, base, 10, 6, 25, 91);
      frame(shade, 21, base + 6, 30, 23);
      glazing(b, 23, base + 8, 4, 6, 18, 9);
      frame(trim, 13, base + 3, 45, 6);
      b(light, 14, base + 4, 43);
    } else {
      frame(ink, 4, base, 63, 29);
      glazing(b, 6, base + 8, 5, 7, 18, 53);
      glazing(b, 44, base + 7, 2, 9, 20, 67);
      b(gold, 47, h - 11, 2);
      b(light, 6, h - 6, 35, 2);
      for (let j = 0; j < 4; j++) {
        b(j % 2 ? gold : red, 9 + 8 * j, h - 11, 5, 4);
        b(white, 10 + 8 * j, h - 13, 2, 2);
      }
      frame(trim, 0, base - 3, 68, 12);
      for (let j = 1; j < 67; j += 6) {
        b(winter ? steel : white, j, base - 2, 3, 7);
        b(trim, j, base + 6, 5, 4);
        b(shade, j, base + 10, 5);
      }
      frame(trim, 12, base - 6, 43, 12);
      text(ctx, shop, 34 - 3 * shop.length, base - 4);
      if (winter) snow(b, 0, base - 8, 69);
      frame(shade, 67, base + 4, 15, 25);
      b(gold, 69, base + 6, 11, 8);
      for (let x = 70; x < 80; x += 3) b(red, x, base + 8, 2, 5);
      b(white, 75, base + 17, 4, 2);
      b(ink, 70, base + 23, 9, 3);
    }
    if (winter) {
      snow(b, 0, h - 5, 23);
      snow(b, 63, h - 6, 25);
    } else if (shop) {
      for (const x of [3, 32]) {
        frame(red, x, h - 6, 10, 6);
        for (let i = 0; i < 8; i++) {
          b('#315747', x + i, h - 10 + (i % 3), 3, 5);
          b(i % 3 ? '#82a465' : gold, x + i, h - 11 + (i % 3), 2, 2);
        }
      }
    }
  });
}

function corner() {
  return sprite(91, 110, (b, frame) => {
    frame(shade, 10, 10, 76, 100);
    frame('#876a58', 4, 13, 56, 97);
    frame(red, 16, 4, 6, 10);
    frame(steel, 43, 2, 22, 9);
    frame('#273f58', 47, 9, 26, 101);
    for (let i = 0; i < 5; i++) {
      const y = 17 + 14 * i;
      glazing(b, 7, y, 5, 7, 8, 41 + i * 7);
      glazing(b, 74, y - 2, 2, 5, 8, 14 + i * 3);
      glazing(b, 49, y - 5, 3, 7, 11, i * 15);
      b(light, 7, y + 10, 36);
      b(ice, 48, y + 8, 24);
      b('#b4916c', 5, y + 11, 41);
    }
    glazing(b, 6, 88, 5, 7, 17, 57);
    glazing(b, 49, 86, 3, 7, 21, 93);
    frame(red, 1, 81, 88, 8);
    b(gold, 2, 87, 86);
    for (const x of [2, 44, 71]) {
      const width = x === 2 ? 42 : x === 44 ? 27 : 18;
      snow(b, x, x === 2 ? 11 : x === 44 ? 7 : 9, width);
      snow(b, x, 79, width);
    }
    snow(b, 1, 104, 43);
    snow(b, 70, 105, 20);
  });
}

function marker() {
  return sprite(13, 68, (b, frame) => {
    frame(steel, 5, 0, 4, 68);
    for (let i = 0; i < 8; i++) b(i % 2 ? white : red, 6, 5 + 7 * i, 2, 7);
    frame(red, 3, 2, 8, 17);
    for (let i = 0; i < 7; i++) b(red, i, 18 + i, 13 - 2 * i);
    b(white, 5, 4, 2, 11);
    snow(b, 0, 63, 13);
  });
}

export function regionalSprites(text) {
  return {
    wharf: warehouse(false, text),
    depot: warehouse(true, text),
    crane: freightYard(),
    silos: tankFarm(),
    fence: fence(),
    quayOffice: block(2, steel, '#2c6579', null, text),
    portTower: block(5, light, '#4a667a', null, text),
    tea: block(2, '#d8be91', '#315747', 'TEA', text),
    books: block(3, '#b4916c', '#773344', 'BOOKS', text),
    bakery: block(1, '#eebb99', '#aa4488', 'BAKERY', text),
    avenue: block(5, '#b88ba8', '#773344', null, text),
    corner: corner(),
    brick: block(2, red, '#773344', 'CAFE', text, true),
    north: block(4, '#998899', '#2c6579', 'NORTH', text, true),
    glass: block(6, steel, '#273f58', null, text, true),
    marker: marker(),
  };
}
