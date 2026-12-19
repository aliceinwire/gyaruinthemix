import { cityProfile, mixColor } from './city-profiles.js';

const cache = new Map();
export function streetMaterial(profile) {
  const step = Math.round(profile.mix * 32),
    key = `${profile.from.name}/${profile.to.name}/${step}`;
  if (!cache.has(key)) {
    const a = cityProfile(profile.from.name),
      b = cityProfile(profile.to.name),
      u = step / 32,
      result = {
        ...a,
        walk: a.walk + (b.walk - a.walk) * u,
        dash: a.dash + (b.dash - a.dash) * u,
        gap: a.gap + (b.gap - a.gap) * u,
      };
    for (const key of Object.keys(a.colors))
      result[key] = mixColor(a.colors[key], b.colors[key], u);
    result.asphaltAlt = result.asphalt;
    result.grain = mixColor(a.colors.asphalt, '#697381', 0.18);
    cache.set(key, result);
  }
  return cache.get(key);
}

// A scanline is measured outwards from the curb. Keep drainage channels,
// ploughed snow and loading aprons on their own side of the edge stripe.
function regionalWalk(ctx, row, road, street, world) {
  const { scale, y } = row;
  if (scale < 0.075) return;
  for (const side of [-1, 1]) {
    if (street.verge === 'CHIBA' && side === 1) continue;
    const edge = side < 0 ? road.left : road.right;
    const strip = (start, width, color) => {
      const x = Math.round(edge + side * start * scale);
      const far = Math.round(edge + side * (start + width) * scale);
      if (x === far) return;
      ctx.fillStyle = color;
      ctx.fillRect(Math.min(x, far), y, Math.abs(x - far), 1);
    };
    const phase = world + (side === 1 ? 26 : 0);
    if (street.verge === 'CHIBA') {
      const bay = phase % 156;
      strip(7, 4, bay < 21 && Math.floor(bay) % 3 ? '#3d4250' : '#59616a');
      strip(30, 3, '#a1ada6');
      if (bay > 30 && bay < 105) {
        strip(33, 136, '#78828a');
        if (bay < 33 || bay > 102) strip(33, 136, '#d8d2b6');
        strip(40, 13, '#59616a');
        strip(40, Math.min(13, Math.max(0, (bay % 26) - 7)), '#d8be91');
      }
    } else if (street.verge === 'SAPPORO') {
      const depth =
        8 + Math.round(3 * Math.sin(phase / 8) + 2 * Math.sin(phase / 3));
      strip(4, depth + 4, '#4a667a');
      strip(4, depth + 1, '#8fc8bd');
      strip(4, depth, '#eeeecc');
      strip(39, 14 + depth, '#eeeecc');
      strip(53 + depth, depth, '#a1ada6');
      if (phase % 41 < 15) strip(42, 9, '#d8d2b6');
    } else {
      strip(8, 3, '#614c48');
      strip(24, 5, phase % 10 < 2 ? '#b4916c' : '#d8be91');
      strip(45, 8, '#614c48');
      strip(53, 45, phase % 104 < 62 ? '#608b61' : '#876a58');
      if (phase % 104 < 62) strip(53, 4, '#82a465');
    }
  }
}

export function drawStreetRow(
  ctx,
  row,
  cross,
  street,
  palette,
  bridge,
  localWorld = row.world,
) {
  if (bridge) return;
  const p = row.scale,
    world = street.verge ? localWorld : row.world,
    type = street.treatment,
    stone = [
      'castle',
      'whitewall',
      'riverstone',
      'stone-tram',
      'basalt-tram',
      'coral',
      'quayside',
    ].includes(type),
    brick = [
      'brick',
      'retroport',
      'portstone',
      'pottery',
      'posttown',
      'historic',
      'settlement',
      'brewery',
      'merchant',
    ].includes(type),
    channel = ['channel', 'canal', 'canal-tram', 'onsen'].includes(type),
    harbor = ['harbor', 'industrial', 'straits'].includes(type),
    tram = type.includes('tram'),
    walk = street.walk * p;
  for (const road of cross.union) {
    const left = road.left,
      right = road.right;
    ctx.fillStyle = stone ? palette[37] : brick ? palette[59] : palette[35];
    if (p > 0.035 && world % street.tileSpacing < 1.8) {
      ctx.fillRect(
        Math.round(left - walk - 2 * p),
        row.y,
        Math.max(1, Math.round(walk)),
        1,
      );
      ctx.fillRect(
        Math.round(right + 2 * p),
        row.y,
        Math.max(1, Math.round(walk)),
        1,
      );
    }
    if (street.verge) regionalWalk(ctx, row, road, street, world);
    if (p > 0.06 && (stone || brick)) {
      const period = street.tileSpacing * p,
        shift = (Math.floor(world / street.tileSpacing) % 2) * period * 0.5;
      for (const side of [-1, 1]) {
        const edge = side < 0 ? left - walk : right;
        for (let x = edge + shift; x < edge + walk; x += Math.max(3, period))
          ctx.fillRect(Math.round(x), row.y, 1, 1);
      }
    }
    if (channel) {
      ctx.fillStyle = street.water;
      ctx.fillRect(
        Math.round(left - walk - 8 * p),
        row.y,
        Math.max(1, Math.round(6 * p)),
        1,
      );
      if (world % 45 < 9) {
        ctx.fillStyle = palette[52];
        ctx.fillRect(
          Math.round(left - walk - 7 * p),
          row.y,
          Math.max(1, Math.round(3 * p)),
          1,
        );
      }
      ctx.fillStyle = palette[35];
      ctx.fillRect(
        Math.round(left - walk - 10 * p),
        row.y,
        Math.max(1, Math.round(2 * p)),
        1,
      );
    }
    if (tram) {
      const x = left - walk - 24 * p,
        width = 17 * p;
      ctx.fillStyle = palette[35];
      ctx.fillRect(Math.round(x), row.y, Math.max(1, Math.round(width)), 1);
      if (world % 13 < 3) {
        ctx.fillStyle = palette[58];
        ctx.fillRect(Math.round(x), row.y, Math.max(1, Math.round(width)), 1);
      }
      ctx.fillStyle = palette[37];
      for (const offset of [3, 13])
        ctx.fillRect(
          Math.round(x + offset * p),
          row.y,
          Math.max(1, Math.round(p)),
          1,
        );
    }
    if (type === 'cycle' || type === 'garden') {
      ctx.fillStyle = type === 'cycle' ? palette[49] : palette[42];
      ctx.fillRect(
        Math.round(left - walk - 8 * p),
        row.y,
        Math.max(1, Math.round(7 * p)),
        1,
      );
    }
    if (harbor) {
      ctx.fillStyle = palette[Math.floor(world / 22) % 2 ? 28 : 34];
      ctx.fillRect(
        Math.round(left - 3 * p),
        row.y,
        Math.max(1, Math.round(3 * p)),
        1,
      );
      ctx.fillRect(Math.round(right), row.y, Math.max(1, Math.round(3 * p)), 1);
    }
    if (type === 'avenue' && world % 70 < 46) {
      ctx.fillStyle = street.edge;
      for (const edge of [left + 12 * p, right - 13 * p])
        ctx.fillRect(Math.round(edge), row.y, Math.max(1, Math.round(p)), 1);
    }
    if (type === 'tea-terrace') {
      const leaf = world % 46 < 6;
      ctx.fillStyle = leaf ? '#789454' : '#426846';
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const edge = side < 0 ? left - walk : right + walk;
          const x = edge + side * (18 + i * 25) * p;
          ctx.fillRect(Math.round(x), row.y, Math.max(1, Math.round(8 * p)), 1);
        }
    }
    if (type === 'seawall' || type === 'quayside') {
      ctx.fillStyle = type === 'seawall' ? '#a6a39a' : '#877d72';
      ctx.fillRect(
        Math.round(left - walk - 7 * p),
        row.y,
        Math.max(1, Math.round(7 * p)),
        1,
      );
      if (world % 32 < 5) {
        ctx.fillStyle = type === 'seawall' ? street.edge : palette[28];
        ctx.fillRect(
          Math.round(left - walk - 5 * p),
          row.y,
          Math.max(1, Math.round(3 * p)),
          1,
        );
      }
    }
    if (type === 'merchant') {
      ctx.fillStyle = world % 23 < 3 ? palette[37] : street.water;
      for (const x of [left - walk, right + walk - 3 * p])
        ctx.fillRect(Math.round(x), row.y, Math.max(1, Math.round(3 * p)), 1);
    }
    if (type === 'mountain' && world % 62 < 24) {
      ctx.fillStyle = palette[28];
      for (const side of [-1, 1])
        ctx.fillRect(
          Math.round(side < 0 ? left + 5 * p : right - 7 * p),
          row.y,
          Math.max(1, Math.round(2 * p)),
          1,
        );
    }
    if (type === 'pottery' && world % 40 < 10) {
      ctx.fillStyle = palette[50];
      ctx.fillRect(
        Math.round(right + 6 * p),
        row.y,
        Math.max(1, Math.round(8 * p)),
        1,
      );
    }
    if (p > 0.08 && Math.floor(world / 3) % 7 === 0) {
      ctx.fillStyle = street.grain;
      const cell = Math.floor(world / 3),
        t = ((Math.imul(cell, 374761393) >>> 0) % 997) / 997;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(Math.round(left + (right - left) * t), row.y, 1, 1);
      ctx.globalAlpha = 1;
    }
  }
}

// Use road depth so the haze follows the hills and leaves the shoulders clear.
export function drawRoadHaze(ctx, row, cross, fog, haze) {
  if (row.scale >= 0.68) return;
  const distance = 1 - row.scale / 0.68;
  const level = Math.round(
    (0.66 + fog * 0.6) * distance * distance * (haze.length - 1),
  );
  if (!level) return;
  ctx.fillStyle = haze[level];
  for (const { left, right } of cross.union)
    ctx.fillRect(
      Math.round(left),
      row.y,
      Math.round(right) - Math.round(left),
      1,
    );
}

// Broken reflections sit inside each curb. The gaps follow the asphalt instead
// of flickering each frame, and painted markings stay on top.
export function drawWetRoad(ctx, row, cross, wet, color) {
  if (wet <= 0.3 || cross.overlap || row.scale < 0.08) return;
  const p = row.scale;
  const width = Math.max(1, Math.round(12 * p));
  ctx.fillStyle = color;
  ctx.globalAlpha = wet * 0.26;
  for (const road of cross.roads) {
    const offset = Math.round(8 * p);
    if (row.world % 78 < 49)
      ctx.fillRect(Math.round(road.left) + offset, row.y, width, 1);
    if (row.world % 64 < 43)
      ctx.fillRect(Math.round(road.right) - offset - width, row.y, width, 1);
  }
  ctx.globalAlpha = 1;
}

// Pixel swells get wider towards the camera. Keep highlights between the banks.
export function drawWaterRow(ctx, row, water, start, end, phase) {
  if (end <= start) return;
  const { y, scale } = row;
  ctx.fillStyle = water;
  ctx.fillRect(start, y, end - start, 1);
  const band = (y * 13 + Math.floor(y / 6)) % 19;
  if (band < 5) {
    ctx.fillStyle = '#213660';
    ctx.globalAlpha = 0.27;
    ctx.fillRect(start, y, end - start, 1);
  }
  const spacing = 38 + (y % 7) * 7;
  const drift = (y * 97 + phase) % spacing;
  ctx.globalAlpha = band < 5 ? 0.28 : 0.42;
  ctx.fillStyle = band < 5 ? '#62dae2' : '#dcfff4';
  const width = 1 + Math.round(Math.min(1, scale) * ((band % 7) + 5));
  for (let x = start + drift; x < end; x += spacing) {
    ctx.fillRect(x, y, Math.min(width, end - x), 1);
  }
  ctx.globalAlpha = 1;
}
