import { createCanvas, Path2D } from './canvas.js';
import { doorMotif } from './car-door-art.js';
import { RIVALS } from './rival-roster.js';
import { rebuildColor } from './vehicle-lights.js';

export const PHOTO_SIZE = 1280;

// Key the backdrop and the pockets of white between curls and legs.
// A global white key would also erase the tops, hair highlights and shoes.
function crewSprite(image) {
  const { width, height } = image;
  const sprite = createCanvas(width, height);
  const g = sprite.getContext('2d');
  g.drawImage(image, 0, 0);
  const frame = g.getImageData(0, 0, width, height);
  const pixels = frame.data;
  const stack = new Uint32Array(width * height);
  let count = 0;
  function visit(i) {
    const offset = i * 4;
    if (!pixels[offset + 3]) return;
    const r = pixels[offset],
      b = pixels[offset + 2];
    if (Math.min(r, pixels[offset + 1], b) < 225 || Math.abs(r - b) > 18)
      return;
    pixels[offset + 3] = 0;
    stack[count++] = i;
  }
  for (const [x, y] of [
    [0, 0],
    [358, 705],
    [365, 975],
    [887, 942],
    [704, 390],
    [712, 276],
    [706, 314],
    [711, 143],
    [839, 66],
    [720, 375],
    [706, 354],
    [968, 130],
    [480, 225],
    [466, 118],
  ])
    visit(y * width + x);
  while (count) {
    const i = stack[--count];
    if (i % width) visit(i - 1);
    if ((i + 1) % width) visit(i + 1);
    visit(i - width);
    visit(i + width);
  }
  // Soften the pale fringe left by the white JPEG matte at the silhouette.
  for (let p = 3; p < pixels.length; p += 4) {
    if (
      !pixels[p] ||
      (pixels[p - 4] &&
        pixels[p + 4] &&
        pixels[p - 4 * width] &&
        pixels[p + 4 * width])
    )
      continue;
    const white = Math.min(pixels[p - 3], pixels[p - 2], pixels[p - 1]);
    if (white > 135) pixels[p] = Math.max(1, 255 - 2 * (white - 135));
  }
  g.putImageData(frame, 0, 0);
  // Resample once, including when the album is playing at display refresh rate.
  const size = 848;
  const crew = createCanvas(size, size);
  const ctx = crew.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sprite, 0, 0, size, size);
  return crew;
}

const ink = '#170e29';
const pearl = '#ffefd9';
const stock = { roadster: '#f81d80', sprint: '#17d5c2', comet: '#954fff' };

// Draw the parked profile at print resolution. The door carries the same
// finish or project panel as the fitted car in the garage.
function parkedCar(
  body,
  { id = 'roadster', generation = 0, livery, project } = {},
) {
  const canvas = createCanvas(800, 272);
  const g = canvas.getContext('2d');
  g.scale(4, 4);
  g.lineJoin = 'round';
  const accent =
    rebuildColor(id, generation) || (id === 'comet' ? '#edfe48' : '#ffc481');
  const paint = RIVALS.find((r) => r.id === livery)?.color || stock[id];
  function gradient(top, bottom, colors) {
    const fill = g.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, i) =>
      fill.addColorStop(i / (colors.length - 1), color),
    );
    return fill;
  }
  function path(d, color, outline = ink, width = 1) {
    const p = new Path2D(d);
    if (color) {
      g.fillStyle = color;
      g.fill(p);
    }
    if (outline) {
      g.lineWidth = width;
      g.strokeStyle = outline;
      g.stroke(p);
    }
  }
  const chrome = gradient(32, 61, [
    pearl,
    '#a3a3c9',
    '#453454',
    '#efe9ff',
    '#9484aa',
  ]);
  const panel = gradient(17, 55, [
    pearl,
    paint,
    '#ffdfd9',
    paint,
    paint,
    '#622352',
    ink,
    paint,
  ]);
  const glass = gradient(4, 25, ['#fff0cf', '#bd7dab', '#452c60', '#1e183a']);
  // Roll hoops, seats, steering wheel, and a raked windscreen.
  path(
    'M42 22 L45 13 Q52 3 64 10 L74 23 M64 22 L67 11 Q75 6 80 11 L87 24',
    ink,
    '#7e5a79',
    1.6,
  );
  path(
    'M47 21 L49 14 Q53 10 60 13 L65 21 M70 21 L71 14 Q76 11 79 15 L83 21',
    '#402341',
  );
  path('M54 23 L52 11 Q52 6 62 8 L68 21 L101 22 L109 12 L114 16 L110 24', ink);
  path('M99 4 Q118 3 145 24 L122 24 Z', glass);
  path('M97 4 L105 4 L132 24 L124 24 Z', chrome);
  path('M114 7 L135 22 M101 5 L125 22', null, pearl, 0.85);
  if (id === 'comet' || generation >= 2 || project?.stage === 2)
    path('M12 19 L12 12 L4 10 L3 7 L39 9 L38 12 L21 13 L25 20Z', paint);
  path(
    'M8 21 Q30 13 57 18 L88 22 L127 22 Q160 20 185 30 L196 38 L197 51 L191 56 L19 56 L5 49 L6 35 Z',
    panel,
    ink,
    1.7,
  );
  path(
    'M7 23 Q24 18 51 20 L90 24 L148 23 L190 34 Q167 27 131 27 L55 25Z',
    '#fff5df96',
    null,
  );
  path('M6 25 L24 24 L17 31 L6 32 Z', '#8b1552');
  path('M7 26 L20 26 L17 28 L7 29Z', '#ff6c46', null);
  path('M169 29 Q185 29 194 38 L186 38Z', pearl);
  path('M179 46 L196 43 L192 51 L177 52Z', ink);
  path(
    'M5 48 L23 49 L24 55 L8 53 M50 49 L145 47 L147 56 L48 56 Z M175 54 L198 51 L198 55 L174 57Z',
    ink,
  );
  path('M50 50 L140 47 L130 53 L53 54Z', paint, null);
  path('M53 54 L142 52 M179 54 L197 53', null, accent, 1);
  path('M56 22 L64 48 L129 46 L136 23', null, '#40183a', 0.6);
  if (body.closeup || project) {
    g.save();
    g.clip(new Path2D('M56 25 L63 48 L129 46 L136 25 Z'));
    if (project) g.drawImage(body.sideCar, 21, 10, 31, 10, 56, 25, 80, 23);
    else {
      const motif = doorMotif(livery);
      // Continuous petal curves, with pixel-aligned stripes on the other finishes.
      const scale = livery === 'miki' ? 3 : 1;
      g.translate(56, 25);
      g.scale(80 / (93 * scale), 23 / (30 * scale));
      for (let y = 0; y < 30 * scale; y++)
        for (let x = 0; x < 93 * scale; x++) {
          const color = motif(x / scale, y / scale);
          if (!color) continue;
          g.fillStyle = color;
          g.fillRect(x, y, 1.1, 1.1);
        }
    }
    g.restore();
  }
  path('M62 26 L73 26 L71 28 L62 28Z', pearl, '#521c3c', 0.55);
  path('M126 24 L116 21 Q113 17 118 17 L126 18 L129 23 Z', paint);
  path('M63 47 L130 45 L135 34', null, '#ffe1cf96', 0.7);
  for (const x of [35, 159]) {
    g.save();
    g.translate(x, 47);
    function circle(radius, color) {
      g.beginPath();
      g.arc(0, 0, radius, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    }
    circle(18.5, ink);
    circle(16.8, '#302338');
    circle(15.6, '#120e1e');
    circle(13, gradient(-13, 13, [pearl, '#a498cc', '#524068', '#ddd3fa']));
    circle(11, ink);
    for (let i = 0; i < 5; i++) {
      path(
        'M-2 0 L-4 -11 L0 -12 L3 -1 Z',
        id === 'comet' ? accent : '#f9ebff',
        '#8d7a9c',
        0.7,
      );
      path('M1 -2 L-1 -11 L1 -11 L3 -1Z', '#594267', null);
      g.rotate((Math.PI * 2) / 5);
    }
    circle(4, ink);
    circle(2.8, accent);
    circle(1.45, ink);
    g.restore();
  }
  return canvas;
}

export function prepareArrival(image) {
  const crew = crewSprite(image);
  let previous, car;
  return {
    crew,
    model(body, build) {
      if (body !== previous) {
        car = parkedCar(body, build);
        previous = body;
      }
      return car;
    },
    fallback(ctx, body, build) {
      const car = this.model(body, build);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      for (const [x, y, w] of [
        [102, 265, 98],
        [210, 294, 28],
        [273, 294, 29],
      ]) {
        ctx.fillStyle = '#120922ac';
        ctx.beginPath();
        ctx.ellipse(x, y, w, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.drawImage(car, 3, 200, 200, 68);
      ctx.drawImage(crew, 149, 113, 183, 183);
      ctx.restore();
    },
  };
}
