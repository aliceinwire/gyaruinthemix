import { createCanvas } from './canvas.js';
import { paintDoor } from './car-door-art.js';
import { finishes, badgeInk } from './rival-finish.js';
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

const inks = {
  ...Object.fromEntries(
    Object.entries(finishes).map(([id, finish]) => [id, badgeInk(finish)]),
  ),
  miki: {
    w: PEARL,
    p: '#ffb6bf',
    h: '#ff547e',
    r: '#d41255',
    g: '#ffcc36',
    b: '#ff841a',
    l: '#74f4cb',
    t: '#119676',
    d: '#0b4051',
  },
  aya: {
    w: '#fffef2',
    i: '#a2ffeb',
    m: '#48cecc',
    b: '#284986',
    n: '#132251',
    k: '#0a0c2c',
  },
  rin: {
    w: '#fffbd3',
    p: '#fff195',
    g: '#ffbd29',
    o: '#dc7015',
    b: '#893125',
    r: '#4b1532',
    k: '#1c102b',
  },
};

// The rear quarter panel remains visible when the crew park.
const fender = {
  ...Object.fromEntries(
    Object.entries(finishes).map(([id, finish]) => [
      id,
      finish.badge.slice(1, 6),
    ]),
  ),
  miki: ['  wp  g', 'wphrgww', ' phgbpp', ' wh hp ', 'wp  pw '],
  aya: ['    wwnn', 'wwnnwwkk', 'iikkbbii', 'kkmmnni ', '  ii    '],
  rin: ['    rwp rg', '   kwg kwg', '  kwg kwg ', ' kwg kwg  ', ' pg rg    '],
};

// Pixel rows follow the folded metal, with transparent gaps for the
// factory reflections. Render them once when building a cached variant.
function detail(rect, colors, pattern, x, y, direction = 1) {
  pattern.forEach((line, row) => {
    for (let i = 0; i < line.length; i++) {
      const color = colors[line[i]];
      if (color) rect(color, x + direction * i, y + row);
    }
  });
}

const hibiscus = [
  '    www    ',
  ' ww wppgww ',
  ' wpphpgppw ',
  '  phrgbhp  ',
  '  wphrrpw  ',
  ' wpph hppw ',
  '  ww   ww  ',
];

function rearPaint(rect, livery, cx, y, pose) {
  if (livery === 'stock') return;
  const turn = pose === 1 ? -1 : pose === 2 ? 1 : 0;
  if (turn)
    detail(rect, inks[livery], fender[livery], turn < 0 ? 6 : 49, y - 6, -turn);
  if (finishes[livery]) {
    detail(rect, inks[livery], finishes[livery].badge, cx - 4, y - 3);
  } else if (livery === 'miki') {
    for (const side of [-1, 1]) {
      detail(
        rect,
        inks[livery],
        ['   tll', '  lttd', '  dd h', 'tthhpw', 'dltd'],
        cx + side * 4,
        y - 1,
        side,
      );
      const x = cx + side * (turn ? 13 : 17);
      rect('#ff6595', x - 3, y - 2, 7);
      rect(PEARL, x, y - 3, 1, 3);
      rect(PEARL, x - 1, y - 2, 3);
    }
    detail(rect, inks[livery], hibiscus, cx - 5, y - 3);
  } else if (livery === 'aya') {
    // The fold travels up the flag from the left lamp to the right.
    for (let i = 0; i < 9; i++) {
      const x = cx - 9 + 2 * i;
      const top = y - (i < 5 ? 0 : 1);
      rect('#1dbec8', x, top - 1, 2);
      const column = i % 2 ? 'nkwi' : 'wwnk';
      for (let row = 0; row < 4; row++)
        rect(inks.aya[column[row]], x, top + row, 2);
    }
  } else {
    // Twin gold bands bend over the deck, break at the vent, then catch
    // the light again below the lamps. Foreshorten them on a turn.
    const bands = [
      'opg',
      'pgo',
      'wwp',
      'boo',
      'pgo',
      'wpg',
      'wgo',
      'pgo',
      'owg',
      'bgb',
    ];
    for (const side of [-1, 1]) {
      for (const [i, band] of bands.entries()) {
        const x = cx + side * 4 + turn * Math.max(0, 2 - Math.floor(i / 2));
        const top = y + i - 4;
        rect(inks.rin.r, x - 2, top, 5);
        detail(rect, inks[livery], [band], x - 1, top);
        if (i < 3) rect(GOLD, x + side * 3, top);
      }
    }
  }
}

function sidePaint(rect, livery, parked) {
  if (livery === 'stock') return;
  detail(rect, inks[livery], fender[livery], 8, parked ? 23 : 6);
}

function metal(trim) {
  return { k: INK, d: '#463150', s: '#9c84a1', t: trim, w: PEARL };
}

function rear(rect, pose, sprint, tier, trim, livery) {
  const [left, right] = REAR_LAMPS[pose];
  const cx = Math.floor((left.x + left.w + right.x) / 2);
  const y = left.y;
  rearPaint(rect, livery, cx, y, pose);
  if (!tier) return;

  const chrome = metal(trim);
  const bumper = y + left.h + 1;
  const tips = EXHAUSTS[pose];
  for (const [sign, tip] of [
    [1, tips.left],
    [-1, tips.right],
  ]) {
    // Step the lip up at the corners. Keep the painted centre panel.
    const x = sign > 0 ? left.x : right.x + right.w - 1;
    detail(
      rect,
      chrome,
      ['wtt', ' dttttwwwtttts', '   kkkdddddddk'],
      x,
      bumper - 1,
      sign,
    );
    detail(
      rect,
      chrome,
      [' kdddk ', 'kswwttk', 'kwkkksk', 'ktkkkdk', ' dsssd '],
      tip - 3,
      tips.y - 2,
    );
    if (tier === 3) {
      detail(
        rect,
        chrome,
        ['ds ks', 'kt kt', 'kd kd', ' k'],
        cx + 3 * sign,
        bumper + 2,
        sign,
      );
    }
  }
  if (tier < 2) return;

  // Swept end plates and a thin reflected edge on a dark wing.
  const top = y - 7;
  const start = left.x - (pose ? 2 : 4);
  const end = right.x + right.w + (pose ? 1 : 3);
  rect(INK, start + 1, top, end - start - 2, 2);
  rect(chrome.d, start + 3, top, end - start - 6);
  rect(trim, cx - 6, top, sprint ? 12 : 7);
  rect(PEARL, cx - 6, top, 3);
  for (const sign of [-1, 1]) {
    const tip = sign < 0 ? start : end - 1;
    const mount = sign < 0 ? left.x + 2 : right.x + 3;
    detail(rect, chrome, ['kwwwtttt', 'ktdkkkk', ' sdk'], tip, top, -sign);
    detail(rect, chrome, ['sk', 'dk', ' kd'], mount, top + 2, -sign);
    if (tier === 3) detail(rect, chrome, ['wt', 'td', 'k'], tip, top, -sign);
  }
  if (sprint) rect(chrome.s, cx - 3, top + 1, 6);
}

const wheel = [
  '  swwws  ',
  ' wttttts ',
  'stkkwkktt',
  'wkwktktkd',
  'wkktwtkks',
  'skktttkkd',
  'stktkktkt',
  ' dtssstd ',
  '  dddsd  ',
];

function profile(rect, sprint, tier, trim, livery, parked) {
  const dy = parked ? 18 : 0;
  sidePaint(rect, livery, parked);
  if (!tier) return;
  const chrome = metal(trim);
  for (const x of [13, parked ? 59 : 60])
    detail(rect, chrome, wheel, x - 4, 13 + dy);
  if (!parked) {
    rect(INK, 20, 21, 33);
    rect(trim, 21, 20, 10);
    rect(PEARL, 22, 20, 4);
    rect(trim, 37, 20, 15);
    rect(chrome.d, 31, 20, 6);
  }
  if (tier < 2) return;
  const w = sprint ? 18 : 14;
  rect(INK, 1, 3 + dy, w - 1, 2);
  rect(chrome.d, 2, 3 + dy, w - 3);
  detail(
    rect,
    chrome,
    ['dwwtttt', ' tdk', '  kk sk', '     dk', '      k'],
    0,
    3 + dy,
  );
  detail(rect, chrome, [' ttwwts', 'kkkkk'], 68, 19 + dy);
  if (tier === 3) detail(rect, chrome, ['kwwt', 'ktdk', ' kd'], 0, 2 + dy);
}

// Cache on first use. Stock sprites and the shared indicator masks stay intact.
export function createCarArt(bodies) {
  const variants = new Map();
  return ({ id = 'roadster', generation = 0, livery = 'stock' } = {}) => {
    const trim = rebuildColor(id, generation);
    const tier = trim ? Math.min(3, generation) : 0;
    if (!Object.hasOwn(inks, livery)) livery = 'stock';
    const base = bodies[id];
    if (!trim && livery === 'stock') return base;
    const key = id + '.' + tier + '.' + livery;
    if (!variants.has(key)) {
      const sprint = id === 'sprint';
      const side = (sprite, parked) =>
        repaint(sprite, parked ? 3 : 4, id, livery, (rect) =>
          profile(rect, sprint, tier, trim, livery, parked),
        );
      const sideCar = side(base.sideCar, false);
      variants.set(key, {
        cars: base.cars.map((sprite, pose) =>
          pose === 3
            ? side(sprite, true)
            : repaint(sprite, pose, id, livery, (rect) =>
                rear(rect, pose, sprint, tier, trim, livery),
              ),
        ),
        sideCar,
        closeup: livery === 'stock' ? null : paintDoor(sideCar, livery),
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
