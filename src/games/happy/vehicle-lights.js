import { finishes } from './rival-finish.js';
import * as canvasApi from './canvas.js';
const { createCanvas } = canvasApi;
const REAR_LAMPS = [
  [
    { x: 7, y: 18, w: 8, h: 4 },
    { x: 42, y: 18, w: 8, h: 4 },
  ],
  [
    { x: 18, y: 16, w: 8, h: 3 },
    { x: 47, y: 16, w: 7, h: 3 },
  ],
  [
    { x: 4, y: 17, w: 8, h: 3 },
    { x: 33, y: 17, w: 8, h: 3 },
  ],
];
function signalOn(t) {
  return Math.floor(t * 3) % 2 === 0;
}
function createVehicleLights(ctx, palette, sprites) {
  const masks = sprites.slice(0, 3).map((sprite, pose) => {
    const canvas = createCanvas(sprite.width, sprite.height),
      g = canvas.getContext('2d');
    g.drawImage(sprite, 0, 0);
    const rgba = g.getImageData(0, 0, sprite.width, sprite.height).data;
    return REAR_LAMPS[pose].map((rect) => {
      const image = createCanvas(sprite.width, sprite.height),
        paint = image.getContext('2d');
      for (let y = rect.y; y < rect.y + rect.h; y++)
        for (let x = rect.x; x < rect.x + rect.w; x++) {
          const i = (y * sprite.width + x) * 4,
            r = rgba[i],
            green = rgba[i + 1],
            b = rgba[i + 2];
          if (
            rgba[i + 3] < 96 ||
            r <= 100 ||
            green <= 30 ||
            green <= b * 0.85 ||
            r <= green * 1.05
          )
            continue;
          const core =
            x > rect.x + rect.w * 0.25 &&
            x < rect.x + rect.w * 0.75 &&
            y > rect.y;
          paint.fillStyle = palette[core ? 29 : 28];
          paint.fillRect(x, y, 1, 1);
        }
      return image;
    });
  });
  function draw(pose, side, t, box) {
    if (!side || !signalOn(t) || box.w <= 0 || box.h <= 0) return false;
    const image = masks[pose]?.[side < 0 ? 0 : 1];
    if (!image) return false;
    ctx.drawImage(
      image,
      Math.round(box.x),
      Math.round(box.y),
      Math.max(1, Math.round(box.w)),
      Math.max(1, Math.round(box.h)),
    );
    return true;
  }
  return { draw };
}
export { REAR_LAMPS, signalOn, createVehicleLights };

const REBUILD_COLORS = {
  roadster: [null, '#ff55aa', '#aa78ff', '#ffcc66'],
  sprint: [null, '#54dfcf', '#779bff', '#ffcc66'],
  comet: [null, '#d4ff47', '#a889ff', '#ffcc66'],
};

export function rebuildColor(id, generation) {
  return REBUILD_COLORS[id][Math.min(3, generation)] ?? null;
}

// The same stepped pool of light sits under the car in the garage and on the road.
export function drawUnderglow(ctx, x, y, width, color) {
  if (!color) return;
  const alpha = ctx.globalAlpha;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha * 0.32;
  ctx.fillRect(x - width / 2, y - 1, width, 2);
  ctx.fillRect(x - width / 2 + 5, y - 2, width - 10, 4);
  ctx.fillRect(x - width / 2 + 13, y - 3, width - 26, 6);
  ctx.globalAlpha = alpha * 0.68;
  ctx.fillRect(x - width / 2 + 10, y - 1, width - 20, 2);
  ctx.globalAlpha = alpha;
  ctx.fillRect(x - width / 2 + 16, y - 1, width - 32, 1);
}

export function drawDriveLights(ctx, run, x, y, wet) {
  const { id, generation } = run.build;
  const burst = run.duel?.burst > 0;
  const braking = run.brakingTime > 0;
  const boost = !braking && (run.boosting || burst || run.chain?.active);
  const glow = rebuildColor(id, generation);
  const color = glow || REBUILD_COLORS[id][1];
  drawUnderglow(ctx, x, y + 1, 62, boost ? color : glow);
  if (!braking && (!boost || run.chain?.active)) return;

  const alpha = ctx.globalAlpha;
  for (const side of [-1, 1]) {
    const tail = x + side * (braking ? 18 : 13);
    if (braking) {
      ctx.fillStyle = '#ff415b';
      ctx.globalAlpha = alpha * (0.33 + 0.4 * wet);
      ctx.fillRect(tail - 4, y + 1, 8, 2);
      if (wet > 0.5) ctx.fillRect(tail - 2, y + 4, 4, 3);
    } else {
      const length = run.reducedMotion ? 4 : burst ? 14 : 10;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha * 0.64;
      ctx.fillRect(tail - 3, y - 1, 7, Math.ceil(length / 2));
      ctx.fillRect(tail - 2, y, 5, Math.ceil(length * 0.7));
      ctx.globalAlpha = alpha;
      ctx.fillRect(tail - 1, y, 3, length - 2);
      ctx.fillRect(tail, y, 1, length);
      ctx.fillStyle = '#fff3d7';
      ctx.fillRect(tail - 1, y, 3, Math.ceil(length / 3));
      ctx.fillRect(tail, y, 1, Math.ceil(length / 2));
    }
  }
  ctx.globalAlpha = alpha;
}

// Centres of the two exhaust tips in each rear sprite, including turns.
export const EXHAUSTS = [
  { left: 15, right: 41, y: 27 },
  { left: 26, right: 46, y: 23 },
  { left: 11, right: 31, y: 24 },
];

// Draw after the body so both flames start at the pipes. All trails end
// above the radio display, even when the cockpit bounces with the beat.
export function drawChainBurst(ctx, run, pose, left, top, ground) {
  if (!run.chain?.active || run.brakingTime > 0) return;
  const pipes = EXHAUSTS[pose];
  const y = top + pipes.y;
  const phase = Math.floor(run.elapsed * 14);
  const tint = rebuildColor(run.build.id, 1);
  const alpha = ctx.globalAlpha;
  for (const side of [-1, 1]) {
    const x = left + (side < 0 ? pipes.left : pipes.right);
    const length = run.reducedMotion
      ? 5
      : ground - y + 10 + Math.round(2 * Math.sin(phase + side));
    ctx.fillStyle = tint;
    ctx.globalAlpha = alpha * 0.62;
    ctx.fillRect(x - 3, y + 1, 7, Math.ceil(length * 0.5));
    ctx.globalAlpha = alpha;
    ctx.fillRect(x - 2, y, 5, Math.ceil(length * 0.7));
    ctx.fillRect(x - 1, y + 1, 3, Math.ceil(length * 0.8));
    ctx.fillRect(x, y + 1, 1, length - 1);
    ctx.fillStyle = '#ffcc66';
    ctx.fillRect(x - 1, y, 3, Math.ceil(length * 0.55));
    ctx.fillRect(x, y, 1, Math.ceil(length * 0.85));
    ctx.fillStyle = '#fff4da';
    ctx.fillRect(x, y, 1, Math.ceil(length * 0.45));
    if (run.reducedMotion) continue;

    const track = x + side * 9;
    ctx.fillStyle = tint;
    ctx.globalAlpha = alpha * 0.55;
    for (let i = 0; i < 7; i++)
      ctx.fillRect(track + side * i - 2, ground + i * 2, 5, 2);
    ctx.globalAlpha = alpha;
    const step = (phase + (side < 0 ? 4 : 0)) % 8;
    const sx = track + side * (4 + Math.floor(step / 2));
    ctx.fillStyle = '#ffeeaa';
    ctx.fillRect(sx, ground + step, 1, 5);
    ctx.fillRect(sx - 2, ground + step + 2, 5, 1);
  }
}

export function drawBrakeLights(ctx, pose, left, top) {
  for (const lamp of REAR_LAMPS[pose]) {
    const x = left + lamp.x,
      y = top + lamp.y;
    ctx.fillStyle = '#ff304c';
    ctx.fillRect(x, y, lamp.w, lamp.h);
    ctx.fillStyle = '#ffcc99';
    ctx.fillRect(x + 1, y + 1, lamp.w - 2, 1);
  }
}

// Rear lamp centres as fractions of each traffic sprite's width and height.
const CONTACT_LAMPS = {
  ...Object.fromEntries(
    Object.entries(finishes).map(([id, style]) => [id, style.lamps]),
  ),
  0: [0.15, 0.6],
  1: [0.16, 0.55],
  2: [0.17, 0.6],
  3: [0.13, 0.55],
  4: [0.21, 0.58],
  5: [0.14, 0.83],
  miki: [0.2, 0.68],
  aya: [0.13, 0.57],
  rin: [0.22, 0.68],
};

// A steady indicator shows the gap the driver is taking. Sprint jets scale
// with the rear sprite and stay on the exhausts as the car pulls away.
export function drawRivalSkill(ctx, rival, signal, width, height, reduced) {
  if (width < 12) return;
  if (signal) {
    const [u, v] = CONTACT_LAMPS[rival.id];
    const x = Math.round(signal * (0.5 - u) * width);
    const y = Math.round((v - 0.5) * height);
    const radius = Math.max(1, Math.round(width * 0.05));
    ctx.fillStyle = '#ff911b';
    ctx.fillRect(x - radius, y - 1, radius * 2 + 1, 3);
    ctx.fillStyle = '#fff9ad';
    ctx.fillRect(x - radius + 1, y, radius * 2 - 1, 1);
  } else if (rival.sprint) {
    const scale = width / rival.width;
    const offset = Math.round(width / 2 - 10 * scale);
    const y = Math.round(height / 2 - 5 * scale);
    const length = Math.max(2, Math.round(scale * (reduced ? 4 : 11)));
    const radius = Math.max(1, Math.round(scale * 2));
    for (const x of [-offset, offset]) {
      ctx.fillStyle = rival.color;
      ctx.fillRect(x - radius, y, radius * 2 + 1, Math.ceil(length * 0.6));
      ctx.fillRect(x, y, 1, length);
      ctx.fillStyle = '#fff7be';
      ctx.fillRect(x - radius + 1, y, radius * 2 - 1, Math.ceil(length * 0.45));
    }
  }
}

export function drawImpactLights(ctx, model, width, height) {
  if (width < 12) return;
  const [u, v] = CONTACT_LAMPS[model];
  const offset = Math.round((0.5 - u) * width);
  const y = Math.round((v - 0.5) * height);
  const radius = Math.max(1, Math.round(width * 0.05));
  for (const x of [-offset, offset]) {
    ctx.fillStyle = '#ff304c';
    ctx.fillRect(x - radius, y - 1, radius * 2 + 1, 3);
    ctx.fillStyle = '#ffcc99';
    ctx.fillRect(x - radius + 1, y, radius * 2 - 1, 1);
  }
}

// Steady red brake lamps follow the individual tail clusters. A collision
// takes precedence and uses the brighter, short-lived contact flash.
export function drawTrafficBrakes(ctx, model, width, height) {
  if (width < 10) return;
  const [u, v] = CONTACT_LAMPS[model];
  const at = (ratio) => Math.round((ratio - 0.5) * width);
  const y = Math.round((v - 0.5) * height);
  function lamp(x, y, w, h) {
    const left = x - Math.floor(w / 2);
    const top = y - Math.floor(h / 2);
    ctx.fillStyle = '#ff143c';
    ctx.fillRect(left, top, w, h);
    if (w >= 3 || h >= 3) {
      ctx.fillStyle = '#ff9894';
      ctx.fillRect(left + (w > 2 ? 1 : 0), y, Math.max(1, w - 2), 1);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * at(u);
    if (model === 'miki' && width >= 22) {
      const size = Math.round(width * 0.078);
      for (const offset of [-1, 1])
        lamp(x + offset * Math.round(width * 0.06), y, size, size);
    } else if (model === 'aya') {
      lamp(
        x,
        y,
        Math.max(1, Math.round(width * 0.07)),
        Math.max(2, Math.round(height * 0.17)),
      );
    } else {
      const w = Math.round(width * (model === 'rin' ? 0.24 : 0.13));
      lamp(x, y, w, Math.max(1, Math.round(height * 0.06)));
    }
  }
}
