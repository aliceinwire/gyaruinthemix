import { event } from './event.js';
import atlas from '../happy/sprites.json' with { type: 'json' };
import { createCanvas } from '../happy/canvas.js';
import { crewMotion, drawCockpitCrew, soundtrackBeat } from '../happy/crew.js';
import {
  drawChainBurst,
  drawDriveLights,
  drawTrafficBrakes,
  drawImpactLights,
} from '../happy/vehicle-lights.js';
import { NAV, PLAYER_Z, clamp } from '../happy/route.js';
import { random } from '../happy/traffic.js';
import { rivalFrames } from '../happy/rival-art.js';
import { objects, worldAt, goal } from './course.js';

const art = '/game/art/';
async function bitmap(name) {
  const img = new Image();
  img.src = art + name + '.png';
  await img.decode();
  return img;
}

export async function loadArt() {
  const [sheet, miki] = await Promise.all([
    bitmap('sprites'),
    bitmap('miki-roadster'),
  ]);
  function extract(frame) {
    const { x, y, width: w, height: h } = frame;
    const image = createCanvas(w, h);
    image.getContext('2d').drawImage(sheet, x, y, w, h, 0, 0, w, h);
    return frame.anchorX === undefined ? image : { ...frame, image };
  }
  const sprites = { rival: rivalFrames({ miki }) };
  for (const name of [
    'occupants',
    'cars',
    'traffic',
    'blocks',
    'shinjuku',
    'roadside',
    'tropical',
  ])
    sprites[name] = atlas[name].map(extract);
  return sprites;
}

function fade(ctx, y1, y2, colors) {
  const g = ctx.createLinearGradient(0, y1, 0, y2);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function glow(ctx, x, y, r, color) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function sunset(w, h) {
  const tile = createCanvas(w, h);
  const g = tile.getContext('2d'),
    roll = random(175);
  g.fillStyle = fade(g, 0, h, [
    '#10072d',
    '#372077',
    '#893191',
    '#ec4486',
    '#ff9f58',
  ]);
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * 0.19; i++) {
    g.fillStyle = i % 4 ? '#ffcbc9a8' : '#fbf5ff';
    g.fillRect(Math.floor(roll() * w), Math.floor(roll() * h * 0.62), 1, 1);
  }
  const cy = h * 0.73,
    r = h * 0.32;
  glow(g, w / 2, cy, r * 2.4, '#ff8827');
  for (let i = 0; i < 26; i++) {
    const x = roll() * w,
      y = h * (0.22 + 0.5 * roll());
    for (let j = 0; j < 8; j++) {
      g.fillStyle = j === 0 ? '#ff9b9580' : '#f95ba752';
      g.fillRect(
        Math.floor(x + roll() * 53),
        Math.floor(y + roll() * 12),
        Math.round(6 + roll() * 47),
        Math.ceil(roll() * 2),
      );
    }
  }
  g.fillStyle = fade(g, cy - r, cy + r, ['#fffea7', '#ffaf53', '#ff5482']);
  for (let row = Math.ceil(-r); row < r; row++) {
    const half = Math.round(Math.sqrt(r * r - row * row));
    if (row >= 0 && row % 6 < 1 + Math.floor(row / 12)) continue;
    g.fillRect(w / 2 - half, Math.floor(cy + row), 2 * half, 1);
  }
  for (let layer = 0; layer < 3; layer++) {
    for (let x = 0; x < w; ) {
      const width = Math.floor(roll() * 14) + 7;
      const edge = Math.min(1, Math.abs(x - w * 0.5) / (0.29 * w));
      const height =
        h * (0.04 + edge * 0.48 * roll() + roll() * 0.15) * (1 - layer * 0.17);
      const top = Math.floor(h - height);
      g.fillStyle = ['#ae387c', '#672770', '#301857'][layer];
      g.fillRect(x, top, width, h - top);
      g.fillRect(x + 1, top - 3, width - 5, 4);
      if (roll() < 0.4) {
        g.fillRect(x + width - 5, top - 11, 1, 11);
        g.fillStyle = '#ff7e8d';
        g.fillRect(x + width - 5, top - 12, 1, 2);
      }
      for (let y = top + 3; y < h; y += 4)
        for (let a = x + 2; a < x + width - 1; a += 4) {
          g.fillStyle = roll() > 0.36 ? '#ffc191' : '#c767a1';
          if (roll() > 0.47) g.fillRect(a, y, 2, 2);
        }
      x += width + 1;
    }
  }
  return tile;
}
function heartSprite() {
  const tile = createCanvas(19, 17);
  const g = tile.getContext('2d');
  const shades = {
    x: '#780d5c',
    w: '#fff8dd',
    p: '#ff3883',
    r: '#d61267',
    s: '#ff91b4',
  };
  const pattern = [
    '  xxxx    ',
    ' xwwwwx   ',
    'xwsssswx  ',
    'xwswwsswx ',
    'xwswwpsswx',
    'xwspppppsw',
    'xwpppppppp',
    'xwrppppppp',
    ' xwrpppppp',
    '  xwrppppp',
    '   xwrpppp',
    '    xwrppp',
    '     xwrpp',
    '      xwrp',
    '       xwr',
    '        xw',
    '         x',
  ];
  pattern.forEach((row, y) =>
    [...row].forEach((v, x) => {
      if (!shades[v]) return;
      g.fillStyle = shades[v];
      g.fillRect(x, y, 1, 1);
      g.fillStyle =
        y > 5 && x < 5 && v === 'w'
          ? '#ff83b5'
          : v === 'w' && x > 2 && y > 2 && y < 6
            ? '#ff8dcb'
            : shades[v];
      g.fillRect(18 - x, y, 1, 1);
    }),
  );
  return tile;
}

function goalArch(size) {
  const height = Math.round(size * 0.56);
  const g = createCanvas(size, height).getContext('2d');
  g.fillStyle = '#170d34';
  g.fillRect(0, 0, size, 0.173 * size);
  for (const x of [0, size - 18]) {
    g.fillRect(x, 0, 18, height);
    for (let i = 0; i < height; i += 8) {
      g.fillStyle = i % 16 ? '#73ebf9' : '#fd4a9d';
      g.fillRect(x + 4, i, 10, 5);
    }
  }
  g.textAlign = 'center';
  g.font = 'italic 900 ' + Math.round(0.081 * size) + 'px sans-serif';
  g.fillStyle = '#ffdc33';
  g.fillText(event.venue, size / 2, 0.118 * size);
  for (let x = 20; x < size - 20; x += 10) {
    for (const y of [3, Math.round(0.15 * size)]) {
      g.fillStyle = x % 20 ? '#fff' : '#fa3186';
      g.fillRect(x, y, 9, 5);
    }
  }
  return g.canvas;
}

const lens = 90;
function street(ctx, base, sky, w, h, travel, lane, offset) {
  const color = fade(ctx, sky, h, ['#301857', '#562870', '#26164f', '#171337']);
  ctx.fillStyle = color;
  ctx.fillRect(0, sky, w, h - sky);
  for (let row = sky + 1; row < h; row++) {
    const scale = (row - sky) / (base - sky);
    const depth = lens * (1 / scale - 1);
    const world = travel + depth;
    const cx = w / 2 + offset(depth, scale);
    const width = lane * scale,
      side = width * 1.5;
    const x0 = Math.round(cx - side),
      x1 = Math.round(cx + side);
    const mark = (x, s, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x), row, Math.max(1, Math.round(s)), 1);
    };
    const flicker = Math.floor(world / 15) % 2;
    mark(x0, x1 - x0, flicker ? '#271942' : '#2e1c49');
    for (const dir of [-1, 1]) {
      const edge = dir === 1 ? x1 : x0;
      mark(
        edge - width * 0.06,
        width * 0.12,
        Math.floor(world / 33) % 2 ? '#ffd8d5' : '#ff387e',
      );
      mark(edge - dir * width * 0.13, width * 0.03, '#ffb88d');
      mark(
        edge + dir * width * 0.16,
        width * 0.03,
        dir > 0 ? '#ff398b' : '#55e7fa',
      );
      if (Math.floor(world / 52) % 2)
        mark(cx + dir * 0.5 * width - 0.025 * width, 0.05 * width, '#ffe3db');
      for (const d of [0.36, 0.63, 1.31]) {
        const l = d === 1.31 ? 0.047 : 0.031;
        mark(cx + dir * width * d, l * width, '#71438855');
      }
      const salt = Math.sin(world * 4.732 + dir);
      if (salt > -0.24) {
        mark(
          cx + dir * width * (1.15 + salt * 0.2),
          width * (0.04 + Math.abs(salt * 0.06)),
          dir > 0 ? '#ec3c8666' : '#683ad988',
        );
        mark(
          cx + dir * width * (0.22 + salt * 0.18),
          width * (0.04 + Math.abs(salt * 0.07)),
          '#ff819326',
        );
      }
    }
    if (travel + depth >= goal - 24 && travel + depth <= goal) {
      for (let i = 0; i < 18; i++)
        mark(
          x0 + (i * width) / 6,
          width / 6 + 0.75,
          (i + Math.floor((goal - world) / 8)) % 2 ? '#fffafd' : '#150c25',
        );
    }
  }
  ctx.fillStyle = fade(ctx, sky, sky + (base - sky) * 0.28, [
    '#ee549840',
    '#ee4c8400',
  ]);
  ctx.fillRect(0, sky, w, (base - sky) * 0.28);
}

function roadster(g, art, run, x, y, width, beat, time) {
  const idx = run.velocity > 0.35 ? 2 : run.velocity < -0.35 ? 1 : 0;
  const car = art.cars[idx],
    cut = Math.round(car.height * 0.3);
  const top = -car.height,
    scale = width / car.width;
  const pulse = (0.5 + 0.5 * Math.cos(beat * Math.PI * 2)) ** 3;
  const crew = crewMotion(
    { musicTime: time, bass: 0.8, percussion: 0.4, pulse },
    run,
  );
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.scale(scale, scale);
  glow(g, 0, 0, 38, run.chain.active ? '#ffe944dc' : '#ff248eaf');
  g.fillStyle = '#130720cc';
  g.fillRect(-25, -3, 50, 5);
  drawDriveLights(g, run, 0, 0, 1);
  g.drawImage(car, -28, top);
  drawCockpitCrew(
    g,
    art.occupants,
    crew,
    idx === 1 ? 2 : idx === 2 ? -2 : 0,
    top + cut + 3,
  );
  g.drawImage(
    car,
    0,
    cut,
    car.width,
    car.height - cut,
    -28,
    top + cut,
    car.width,
    car.height - cut,
  );
  drawChainBurst(g, run, idx, -28, top, 0);
  g.restore();
}

export function makeScene(canvas, art) {
  const ctx = canvas.getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  });
  const heart = heartSprite(),
    arch = goalArch(360);
  const towers = [
    ...art.blocks,
    ...art.shinjuku.slice(0, 2),
    ...art.roadside.slice(0, 2),
  ];
  const neon = ['#fb277f', '#ffe658', '#41f0ec'];
  let bg, base, sky, lane, w, h;
  function resize() {
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    h = Math.max(320, Math.round(Math.min(780, 330 / aspect)));
    w = Math.round(h * aspect);
    canvas.width = w;
    canvas.height = h;
    base = Math.round(0.81 * h);
    sky = Math.round(h * (aspect < 1 ? 0.43 : 0.36));
    lane = Math.min(0.335 * w, h * 0.49);
    bg = sunset(w + 160, sky);
    ctx.imageSmoothingEnabled = false;
  }
  function draw(run, time) {
    const world = worldAt(run),
      travel = world - PLAYER_Z;
    const bend = (z) =>
      NAV.tokyoRoads.lateral(travel, z + PLAYER_Z, run.routeChoices);
    const offset = (z, scale) =>
      (bend(Math.max(0, z)) * lane) / 135 -
      run.cameraLane * scale * lane * 0.18;
    const beat = soundtrackBeat(time);
    ctx.drawImage(bg, Math.round(-80 + bend(750) * 0.27), 0);
    street(ctx, base, sky, w, h, world, lane, offset);
    function at(z, column) {
      const scale = lens / (lens + z);
      const s = lane * scale;
      return {
        x: Math.round(w / 2 + offset(z, scale) + s * column),
        y: Math.round(sky + (base - sky) * scale),
        s,
      };
    }
    function sprite(img, point, width, align = 0.5) {
      const cols = Math.max(1, Math.round(width));
      const rows = Math.round((cols * img.height) / img.width);
      ctx.drawImage(
        img,
        Math.round(point.x - cols * align),
        point.y - rows,
        cols,
        rows,
      );
    }

    // Painter's order, with a separate sidewalk and road surface.
    for (
      let i = Math.floor((world + 2050) / 58);
      i >= Math.ceil((world - 48) / 58);
      i--
    ) {
      const z = i * 58 - world;
      for (const side of [-1, 1]) {
        const n = i * 3 + (side + 1);
        const p = at(z, side * 2.23);
        if (p.x < -p.s * 2 || p.x > w + 2 * p.s) continue;
        const image = towers[n % towers.length];
        const width = p.s * (1.52 + 0.14 * (n % 3));
        const align = side < 0 ? 0.8 : 0.2;
        ctx.globalAlpha = clamp((2050 - z) / 960);
        sprite(image, p, width, align);
        if (i % 3 !== 1) {
          const panelX = Math.round(p.x + side * width * 0.13),
            panelY = Math.round(p.y - width * 0.88);
          const block = Math.max(1, Math.round(width * 0.05));
          ctx.fillStyle = '#211339';
          ctx.fillRect(panelX, panelY, block * 3, block * 12);
          ctx.fillStyle = neon[i % 3];
          ctx.fillRect(panelX + 1, panelY + 1, block * 3 - 2, block * 12 - 2);
          ctx.fillStyle = '#fff7cf';
          for (let k = 1; k <= 4; k++)
            ctx.fillRect(panelX + block, panelY + 2 * block * k, block, block);
        }
        const q = at(z, side * 1.78);
        if (i % 4 === 0) sprite(art.tropical[0], q, q.s * 0.97);
        else if (i % 2 === 0) {
          const lamp = art.roadside[2],
            size = q.s * 0.78;
          ctx.save();
          ctx.translate(q.x, q.y);
          ctx.scale(-side, 1);
          sprite(lamp, { x: 0, y: 0 }, size, 0.15);
          glow(ctx, size * 0.63, -size * 1.33, size * 0.28, '#ffb15ae6');
          ctx.restore();
        } else sprite(art.roadside[i % 3 === 0 ? 4 : 5], q, q.s * 0.65);
      }
    }
    ctx.globalAlpha = 1;
    if (goal - world < 1100) {
      const p = at(Math.max(0, goal - world), 0);
      ctx.globalAlpha = clamp((1100 - goal + world) / 350);
      sprite(arch, p, p.s * 3.5);
      ctx.globalAlpha = 1;
    }
    for (const o of objects(run)) {
      const p = at(o.z - PLAYER_Z, o.lane);
      const { x, y, s } = p;
      if (o.player) {
        roadster(ctx, art, run, x, y, s * 0.62, beat, time);
      } else if (o.heart) {
        const size = Math.max(9, s * 0.36);
        const bob = run.reducedMotion
          ? 0
          : Math.sin(Math.PI * beat) * s * 0.028;
        glow(ctx, x, y - s * 0.12, s * 0.24, '#ff3b8ce8');
        ctx.fillStyle = '#ffc286b5';
        ctx.fillRect(x - s * 0.14, y, s * 0.28, 2);
        sprite(heart, { x, y: Math.round(y - s * 0.14 + bob) }, size);
      } else {
        const car = o.rival
          ? art.rival(o.rival.id, o.sway)
          : art.traffic[o.kind];
        const cols = (s * (o.rival?.width ?? car.width)) / 100;
        const rows = (cols * car.height) / car.width;
        ctx.save();
        ctx.globalAlpha = (o.opacity ?? 1) * clamp((1480 - o.z) / 400);
        ctx.fillStyle = '#100522ad';
        ctx.fillRect(x - cols / 2, y - 1, cols, Math.max(2, cols * 0.07));
        sprite(car, p, cols);
        ctx.translate(x, y - rows / 2);
        if (o.impact > 0 || o.contactSide != null)
          drawImpactLights(ctx, o.rival?.id ?? o.kind, cols, rows);
        else if (o.braking)
          drawTrafficBrakes(ctx, o.rival?.id ?? o.kind, cols, rows);
        ctx.restore();
      }
    }
    if (!run.reducedMotion && run.chain.active) {
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4,
          dist = (i * 0.211 + run.elapsed * 1.3) % 1;
        const dx = w * 0.6 * Math.cos(a),
          dy = h * 0.65 * Math.sin(a);
        ctx.strokeStyle = i % 2 ? '#ffce6599' : '#ff86c9a6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(
          w / 2 + dx * (0.55 + dist * 0.5),
          sky + dy * (0.55 + dist * 0.5),
        );
        ctx.lineTo(
          w / 2 + dx * (0.62 + dist * 0.5),
          sky + dy * (0.62 + dist * 0.5),
        );
        ctx.stroke();
      }
    }
    if (run.collision > 0.1) {
      const shade = ctx.createLinearGradient(0, 0, w, 0);
      shade.addColorStop(0, '#ff3154aa');
      shade.addColorStop(0.3, '#ff315400');
      shade.addColorStop(0.7, '#ff315400');
      shade.addColorStop(1, '#ff3154aa');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    }
  }
  return { draw, resize };
}
