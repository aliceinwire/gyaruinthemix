import { createCanvas } from './canvas.js';
import { EXHAUSTS, REAR_LAMPS, rebuildColor } from './vehicle-lights.js';

const INK = '#110022';
const PEARL = '#fff4da';
const GOLD = '#ffcc66';
const PINK = '#ff55aa';
const TEAL = '#2ba6aa';

function repaint(source, draw) {
  const sprite = createCanvas(source.width, source.height);
  const ctx = sprite.getContext('2d');
  ctx.drawImage(source, 0, 0);
  draw((color, x, y, width = 1, height = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  });
  return sprite;
}

function checkers(rect, x, y, columns) {
  for (let i = 0; i < columns; i++) {
    rect(i % 2 ? TEAL : PEARL, x + i * 2, y, 2, 2);
    rect(i % 2 ? PEARL : TEAL, x + i * 2, y + 2, 2, 2);
  }
}

// The same motif wraps from the doors to the centre panel between the lamps.
function decals(rect, livery, x, y, side) {
  if (livery === 'miki') {
    const petals = [
      '  www  ',
      'w ppp w',
      'wpppppw',
      ' ppgpp ',
      'wwpppww',
      'wpp ppw',
      ' w   w ',
    ];
    const colors = { w: PEARL, p: PINK, g: GOLD };
    for (const offset of side ? [-10, 0, 10] : [-5, 5]) {
      petals.forEach((line, row) => {
        for (let i = 0; i < line.length; i++)
          if (line[i] !== ' ')
            rect(colors[line[i]], x + offset - 3 + i, y - 3 + row);
      });
    }
  } else if (livery === 'aya') {
    const columns = side ? 14 : 8;
    rect('#21485c', x - columns - 1, y - 3, columns * 2 + 2, 6);
    checkers(rect, x - columns, y - 2, columns);
  } else if (livery === 'rin') {
    for (const dx of [-5, 1]) {
      for (let row = 0; row < 8; row++) {
        const left = x + dx + (side ? 2 - Math.floor(row / 2) : 0);
        rect(INK, left - 1, y - 4 + row, 6);
        rect(GOLD, left, y - 4 + row, 3);
        rect(PEARL, left, y - 4 + row);
      }
    }
  }
}

function rear(rect, pose, sprint, tier, trim, livery) {
  const [left, right] = REAR_LAMPS[pose];
  const cx = Math.floor((left.x + left.w + right.x) / 2);
  const y = left.y;
  decals(rect, livery, cx, y + 2, false);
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
  // Carry a smaller version on the rear quarter, clear of both crew members.
  if (livery === 'miki') {
    rect(PEARL, 2, 11 + dy, 5, 2);
    rect(PINK, 3, 10 + dy, 3, 4);
    rect(GOLD, 4, 11 + dy, 1, 2);
  } else if (livery === 'aya') {
    checkers(rect, 2, 10 + dy, 3);
  } else if (livery === 'rin') {
    rect(INK, 2, 10 + dy, 5, 4);
    rect(GOLD, 3, 10 + dy, 1, 4);
    rect(GOLD, 5, 10 + dy, 1, 4);
  }
  if (!parked) decals(rect, livery, 36, 15, true);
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
  const w = sprint ? 19 : 14;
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
        repaint(sprite, (rect) =>
          profile(rect, sprint, tier, trim, livery, parked),
        );
      variants.set(key, {
        cars: base.cars.map((sprite, pose) =>
          pose === 3
            ? side(sprite, true)
            : repaint(sprite, (rect) =>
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
