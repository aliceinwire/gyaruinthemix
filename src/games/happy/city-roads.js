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

export function drawStreetRow(ctx, row, cross, street, palette, bridge) {
  if (bridge) return;
  const p = row.scale,
    world = row.world,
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
