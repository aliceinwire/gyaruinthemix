import { createCanvas } from './canvas.js';
import { paintPanels } from './car-paint.js';
import { EXHAUSTS, REAR_LAMPS, rebuildColor } from './vehicle-lights.js';

const INK = '#110022';
const PEARL = '#fff4da';
const GOLD = '#ffcc66';

function repaint(source, pose, id, livery, draw) {
  const sprite = createCanvas(source.width, source.height);
  const ctx = sprite.getContext('2d');
  ctx.drawImage(source, 0, 0);
  if (livery !== 'stock') paintPanels(ctx, pose, id, livery);
  draw((color, x, y, width = 1, height = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  });
  return sprite;
}

const petals = [
  '    www    ',
  '   wpppw   ',
  'ww wpprw gg',
  'wpppprrgwww',
  ' wppprgpprw',
  '  rrgggrrw ',
  ' wprrpprw  ',
  'wpppw wppw ',
  ' www   www ',
];
const bud = [
  '  ww   ',
  'w ppw g',
  'wprpgww',
  ' rggppw',
  'wprrpw ',
  'ww wppw',
  '    ww ',
];
function flower(rect, x, y, pattern) {
  const colors = { w: PEARL, p: '#ff6f9a', r: '#941048', g: GOLD };
  pattern.forEach((line, row) => {
    for (let i = 0; i < line.length; i++)
      if (line[i] !== ' ') rect(colors[line[i]], x + i, y + row);
  });
}

function checkers(rect, x, y, columns, size) {
  for (let row = 0; row < size * 2; row++) {
    const left = x - (size === 3 && row >= size ? 1 : 0);
    for (let i = 0; i < columns; i++) {
      const dark = (i + Math.floor(row / size)) % 2;
      const shade = row === size * 2 - 1;
      rect(
        dark ? (shade ? INK : '#162750') : shade ? '#73dace' : PEARL,
        left + i * size,
        y + row,
        size,
      );
    }
  }
}

// The rear panel narrows on turns. Keep each design inside the lamp cutouts
// and repeat its leading edge on the fender facing the camera.
function rearPaint(rect, livery, cx, y, pose) {
  const turn = pose === 1 ? -1 : pose === 2 ? 1 : 0;
  if (livery === 'miki') {
    for (const side of [-1, 1]) {
      rect('#98104c', cx + (side < 0 ? -9 : 3), y, 7, 3);
      rect('#ff8fac', cx + (side < 0 ? -9 : 3), y + 1, 7);
      rect(GOLD, cx + side * 7, y, 1, 3);
    }
    flower(rect, cx - 3, y - 2, bud);
    if (turn) flower(rect, turn < 0 ? 8 : 41, y - 4, bud);
  } else if (livery === 'aya') {
    rect('#162750', cx - 8, y - 2, 16);
    checkers(rect, cx - 8, y - 1, 8, 2);
    rect('#39cfae', cx - 8, y + 3, 16);
    if (turn) checkers(rect, turn < 0 ? 10 : 42, y - 3, 3, 2);
  } else if (livery === 'rin') {
    for (let row = 0; row < 9; row++) {
      const left = cx - 6 + turn * Math.floor((8 - row) / 3);
      rect(INK, left, y - 5 + row, 12);
      rect('#ffb524', left + 2, y - 5 + row, 3);
      rect('#ffb524', left + 7, y - 5 + row, 3);
      rect(PEARL, left + 2, y - 5 + row);
      rect(PEARL, left + 7, y - 5 + row);
    }
    if (turn) rect(INK, turn < 0 ? 9 : 42, y - 3, 5, 2);
  }
}

function sidePaint(rect, livery, parked) {
  const dy = parked ? 18 : 0;
  if (livery === 'miki') {
    flower(rect, 9, 6 + dy, bud);
    if (parked) return;
    rect('#b61352', 21, 14, 31, 2);
    rect(PEARL, 22, 14, 29);
    flower(rect, 22, 12, bud);
    flower(rect, 30, 10, petals);
    flower(rect, 43, 11, bud);
  } else if (livery === 'aya') {
    checkers(rect, 10, 8 + dy, 4, 2);
    if (parked) return;
    rect(INK, 24, 11, 30);
    checkers(rect, 24, 12, 10, 3);
    rect('#5eead5', 21, 18, 29);
  } else if (livery === 'rin') {
    rect(INK, 9, 8 + dy, 9, 4);
    rect(GOLD, 11, 8 + dy, 2, 4);
    rect(PEARL, 15, 8 + dy, 1, 4);
    if (parked) return;
    rect(INK, 21, 12, 31, 5);
    rect(GOLD, 21, 13, 31);
    rect(PEARL, 21, 15, 31);
    for (let row = 0; row < 9; row++) {
      const x = 38 - row;
      rect(INK, x, 10 + row, 10);
      rect(GOLD, x + 2, 10 + row, 2);
      rect(PEARL, x + 6, 10 + row, 2);
    }
  }
}

function rear(rect, pose, sprint, tier, trim, livery) {
  const [left, right] = REAR_LAMPS[pose];
  const cx = Math.floor((left.x + left.w + right.x) / 2);
  const y = left.y;
  rearPaint(rect, livery, cx, y, pose);
  if (!tier) return;

  // Dual polished exhausts and a coloured lip below the brake lamps.
  const bumper = y + left.h + 1;
  rect(INK, left.x, bumper, right.x + right.w - left.x, 2);
  rect(trim, left.x + 1, bumper, right.x + right.w - left.x - 2);
  const tips = EXHAUSTS[pose];
  for (const tip of [tips.left, tips.right]) {
    rect(INK, tip - 3, tips.y - 2, 7, 5);
    rect(trim, tip - 2, tips.y - 1, 5, 3);
    rect(PEARL, tip - 2, tips.y - 1, 4);
    rect(INK, tip - 1, tips.y, 3, 2);
  }
  if (tier < 2) return;

  // Keep the wing below the cockpit cut line in every steering pose.
  const top = y - 7;
  const start = left.x - (pose === 0 ? 4 : 2);
  const end = right.x + right.w + (pose === 0 ? 3 : 1);
  rect(INK, start, top, end - start, 3);
  rect(trim, start + 1, top, end - start - 2, sprint ? 1 : 2);
  rect(PEARL, start + 3, top, 7);
  rect(PEARL, end - 8, top, 3);
  for (const dx of [-1, 1]) {
    const tip = dx < 0 ? start : end - 3;
    const mount = dx < 0 ? left.x + 2 : right.x + 3;
    rect(INK, mount, top + 2, 2, 3);
    rect(PEARL, mount, top + 2, 1, 2);
    rect(trim, tip, top + 1, 3, sprint ? 3 : 2);
    if (tier === 3) {
      // Gold end plates and matching diffuser fins.
      rect(INK, tip, top, 3, 1);
      rect(PEARL, tip + 1, top, 2);
      rect(trim, cx + dx * 4, bumper + 2, 1, 4);
      rect(trim, cx + dx * 6, bumper + 2, 1, 3);
    }
  }
  if (sprint) rect(PEARL, cx - 3, top, 6, 2);
}

function profile(rect, sprint, tier, trim, livery, parked) {
  // The parked pose has both crew members in front of the doors.
  const dy = parked ? 18 : 0;
  sidePaint(rect, livery, parked);
  if (!tier) return;
  for (const x of [13, parked ? 59 : 60]) {
    rect(INK, x - 3, 14 + dy, 7, 7);
    rect(trim, x - 2, 14 + dy, 5, 7);
    rect(trim, x - 3, 15 + dy, 7, 5);
    rect(INK, x - 2, 15 + dy, 5, 5);
    rect(PEARL, x - 1, 14 + dy, 3);
    rect(trim, x, 15 + dy, 1, 2);
    for (const dx of [-1, 1]) {
      rect(trim, x + dx * 2, 16 + dy);
      rect(trim, x + dx, 17 + dy, 1, 2);
      rect(trim, x + dx * 2, 19 + dy);
    }
    rect(PEARL, x, 17 + dy);
  }
  if (!parked) {
    rect(INK, 20, 19, 33, 2);
    rect(trim, 21, 19, 31);
  }
  if (tier < 2) return;
  const w = sprint ? (parked ? 18 : 19) : 14;
  rect(INK, 5, 4 + dy, 2, 5);
  rect(INK, 0, 3 + dy, w, 3);
  rect(trim, 1, 3 + dy, w - 2);
  rect(trim, 68, 19 + dy, 7);
  if (tier === 3) {
    rect(trim, 0, 2 + dy, 4, 4);
    rect(PEARL, 1, 2 + dy, 3);
    rect(INK, 67, 20 + dy, 9);
    rect(PEARL, 70, 19 + dy, 4);
  }
}

// Cache on first use. Stock sprites and the shared indicator masks stay intact.
export function createCarArt(bodies) {
  const variants = new Map();
  return ({ id = 'roadster', generation = 0, livery = 'stock' } = {}) => {
    const trim = rebuildColor(id, generation);
    const tier = trim ? Math.min(3, generation) : 0;
    if (!['miki', 'aya', 'rin'].includes(livery)) livery = 'stock';
    const base = bodies[id];
    if (!trim && livery === 'stock') return base;
    const key = id + '.' + tier + '.' + livery;
    if (!variants.has(key)) {
      const sprint = id === 'sprint';
      const side = (sprite, parked) =>
        repaint(sprite, parked ? 3 : 4, id, livery, (rect) =>
          profile(rect, sprint, tier, trim, livery, parked),
        );
      variants.set(key, {
        cars: base.cars.map((sprite, pose) =>
          pose === 3
            ? side(sprite, true)
            : repaint(sprite, pose, id, livery, (rect) =>
                rear(rect, pose, sprint, tier, trim, livery),
              ),
        ),
        sideCar: side(base.sideCar, false),
      });
    }
    return variants.get(key);
  };
}

// Mirrored gold wings and a heart in the car's first underglow colour.
const crownHalf = [
  '             ##',
  '            #ww',
  '      ##    #wg',
  '     #ww#  #wgg',
  '     #wgg##gggs',
  '######ggggggs##',
  '#wwwwg#gggs##hh',
  ' #gggg#wgs#whhh',
  '  ###sg#gs#hhhh',
  '   #wwg#ggs#hhh',
  '    #gg#sggs#hh',
  '     ###ssssg##',
  '       #wwwwwww',
  '       #ggghggg',
  '       #sssssss',
  '        #######',
];

export function drawCrown(ctx, id, x, y, size = 1) {
  const palette = {
    '#': INK,
    w: PEARL,
    g: GOLD,
    s: '#bc582d',
    h: rebuildColor(id, 1),
  };
  for (const [row, pixels] of crownHalf.entries()) {
    for (let i = 0; i < pixels.length; i++) {
      if (pixels[i] === ' ') continue;
      ctx.fillStyle = palette[pixels[i]];
      ctx.fillRect(x + i * size, y + row * size, size, size);
      if (i < 14) ctx.fillRect(x + (28 - i) * size, y + row * size, size, size);
    }
  }
}
