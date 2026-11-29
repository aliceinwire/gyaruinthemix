import * as dep0 from './ports.js';
const P = dep0;
const { smooth, mix } = P;
const hash = (n) => {
  const a = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return a - Math.floor(a);
};
const point = (x, z, y = 0) => ({ x, z, y });
const samples = Array.from({ length: 281 }, (_, i) => -3100 + (i * 2200) / 280);
const sand = Array.from({ length: 1250 }, (_, i) => {
  const x = -1790 + hash(i * 3) * 470,
    z = P.beachShoreAt(x) + 2 + hash(i * 3 + 1) * 52;
  return { x, z, size: 0.12 + hash(i * 3 + 2) * 0.48, kind: i % 17, seed: i };
});
const shells = Array.from({ length: 32 }, (_, i) => {
  const x = -1650 + hash(12000 + i * 3) * 220;
  return {
    x,
    z: P.beachShoreAt(x) + 4 + hash(12001 + i * 3) * 23,
    kind: i % 4,
  };
});
const sea = Array.from({ length: 920 }, (_, i) => ({
  x: -2400 + hash(18000 + i * 3) * 1750,
  z: -650 + hash(18001 + i * 3) * 745,
  size: 2 + hash(18002 + i * 3) * 9,
  seed: i,
}));
const stars = Array.from({ length: 24 }, (_, i) => ({
  azimuth: (hash(21000 + i * 2) - 0.5) * 2.1,
  elevation: 0.57 + hash(21001 + i * 2) * 0.5,
  seed: i,
}));
function shoreline(offset = 0, t = 0) {
  return samples.map((x) =>
    point(x, P.beachShoreAt(x) + offset + Math.sin(x * 0.17 + t * 1.1) * 0.14),
  );
}
function createBeach(ctx, palette) {
  let view, m, shift;
  const rgb = (i) =>
    [1, 3, 5].map((n) => parseInt(palette[i].slice(n, n + 2), 16));
  function tint(a, b, u) {
    const p = rgb(a),
      q = rgb(b);
    return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], u))).join(',')})`;
  }
  function fill(points, c, alpha = 1) {
    const screen = P.polygon(
      points.map((p) => ({ ...p, z: p.z + shift })),
      view,
    );
    if (screen.length < 3) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = typeof c === 'number' ? palette[c] : c;
    ctx.beginPath();
    screen.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  function strip(a, b, c, alpha = 1, t = 0) {
    fill([...shoreline(a, t), ...shoreline(b, t).reverse()], c, alpha);
  }
  function dot(x, y, w, h, c, alpha = 1) {
    if (x < -12 || x > 332 || y < 104 || y > 284) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = palette[c];
    ctx.fillRect(
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h)),
    );
    ctx.globalAlpha = 1;
  }
  function project(p) {
    return P.project({ ...p, z: p.z + shift }, view);
  }
  function begin(v, motion) {
    view = v;
    m = motion;
    shift = view.shore - 143;
  }
  function water(v, motion) {
    begin(v, motion);
    const twilight = m.weather.twilight,
      dusk = view.ending ? smooth(704, 717, m.t) * twilight * 0.75 : 0,
      deep = rgb(10).map((v, i) => mix(v, rgb(13)[i], dusk));
    const shallows = (c, u) =>
      `rgb(${deep.map((v, i) => Math.round(mix(v, rgb(c)[i], u))).join(',')})`;
    strip(-30, -10, shallows(14, 0.18));
    strip(-10, -4, shallows(15, 0.3));
    strip(-4, 0, tint(10, 14, twilight * 0.5));
    for (const s of sea) {
      const p = project(point(s.x, s.z + Math.sin(m.t * 0.7 + s.seed) * 0.3));
      if (!p || p.scale < 0.08 || p.scale > 4 || s.z > P.beachShoreAt(s.x) - 3)
        continue;
      const glint = 0.22 + 0.18 * Math.sin(m.t * 0.9 + s.seed * 2.3) ** 2;
      dot(
        p.x,
        p.y,
        Math.min(8, s.size * p.scale),
        1,
        s.seed % 4 === 0 ? 10 : s.seed % 3 === 0 ? 15 : 14,
        glint,
      );
    }
    for (let k = 0; k < 5; k++) {
      const cycle = (m.t * 0.18 + k / 5) % 1,
        offset = -2 - 20 * cycle,
        width = 0.35 + 0.2 * (1 - cycle),
        alpha = 0.5 + 0.4 * (1 - cycle);
      strip(offset, offset + width, k % 2 ? 15 : 9, alpha, m.t + k * 7);
      for (let i = 0; i < 48; i++) {
        const x = -1790 + i * 11 + Math.sin(i * 19) * 3,
          z =
            P.beachShoreAt(x) +
            offset +
            Math.sin(x * 0.17 + (m.t + k * 7) * 1.1) * 0.14,
          p = project(point(x, z));
        if (p && p.scale > 0.5 && hash(i + k * 81) > 0.35)
          dot(
            p.x,
            p.y,
            Math.min(8, p.scale * (0.4 + hash(i + 251) * 2)),
            1,
            k % 2 ? 10 : 9,
            alpha * 0.85,
          );
      }
    }
    if (view.ending) {
      const mask = P.polygon(
        [
          point(-3100, -10000 + shift),
          point(-900, -10000 + shift),
          ...shoreline(-0.8)
            .reverse()
            .map((p) => ({ ...p, z: p.z + shift })),
        ],
        view,
      );
      ctx.save();
      ctx.beginPath();
      mask.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.clip();
      for (let y = 109; y < 220; y += 2) {
        const width = 1 + (y - 105) * 0.35,
          cx = 160 + Math.sin(m.t * 0.6 + y * 0.37) * 2,
          parts = 2 + Math.floor((y - 105) / 17);
        for (let k = 0; k < parts; k++) {
          const q = hash(y * 53 + k * 37),
            x = cx + (q - 0.5) * width,
            w = (0.5 + hash(y * 13 + k) * 2.5) * Math.min(2, (y - 104) / 22);
          dot(
            x,
            y,
            w,
            1,
            (k + y) % 7 === 0 ? 29 : (k + y) % 3 === 0 ? 27 : 20,
            0.4 + 0.3 * Math.sin(m.t * 0.8 + k + y) ** 2,
          );
        }
      }
      ctx.restore();
    }
  }
  function land(v, motion) {
    begin(v, motion);
    fill([...shoreline(0), point(-900, 180), point(-3100, 180)], 27);
    strip(-0.05, 1.2, tint(26, 25, m.weather.twilight * 0.2));
    strip(1.2, 2.8, tint(27, 26, 0.42));
    const wash = Math.sin(m.t * 1.6) * 0.46 + 0.28;
    strip(-0.25 + wash, 0.32 + wash, 9, 0.95, m.t * 0.8);
    strip(0.35 + wash, 0.5 + wash, 28, 0.5, m.t * 0.8);
  }
  function ground(v, motion) {
    begin(v, motion);
    for (const s of sand) {
      const p = project(s);
      if (!p || p.scale < 0.55 || p.y < 106 || p.y > 284) continue;
      const size = Math.min(2.5, s.size * p.scale),
        c = s.kind === 0 ? 9 : s.kind < 5 ? 26 : s.kind < 9 ? 28 : 27;
      dot(
        p.x,
        p.y,
        size * 1.6,
        Math.max(0.4, size * 0.23),
        c,
        s.kind < 9 ? 0.65 : 0.45,
      );
    }
    for (let row = 0; row < 8; row++) {
      const offset = 4 + row * 3.6;
      for (let i = 0; i < 58; i++) {
        if (hash(31000 + i + row * 100) < 0.35) continue;
        const x = -1770 + i * 8,
          z = P.beachShoreAt(x) + offset + Math.sin(x * 0.063 + row) * 0.24,
          p = project(point(x, z));
        if (p && p.scale > 0.8)
          dot(
            p.x,
            p.y,
            Math.min(9, p.scale * (1 + hash(i + row * 70))),
            0.15 * p.scale,
            row % 2 ? 26 : 28,
            0.35,
          );
      }
    }
    for (const s of shells) {
      const p = project(s);
      if (!p || p.scale < 1.1) continue;
      const q = Math.min(1.7, p.scale * 0.55),
        x = Math.round(p.x),
        y = Math.round(p.y);
      if (s.kind === 0) {
        dot(x - q, y, 3 * q, q, 26);
        dot(x, y - q, q, 3 * q, 26);
        dot(x + q, y - q, q, q, 28);
      } else {
        dot(x - q, y, 3 * q, q, s.kind === 1 ? 9 : 28);
        dot(x, y - q, q, q, 9);
        dot(x, y + q, 2 * q, q, 26);
      }
    }
    if (view.ending) {
      const car = view.car;
      for (const side of [-1, 1])
        for (let i = 0; i < 14; i++) {
          const x = car.x + 16 + i * 1.25,
            z = car.z + side * 2.2;
          if (x > -1509) continue;
          fill(
            [
              point(x, z),
              point(x + 0.55, z),
              point(x + 0.55, z + 0.22),
              point(x, z + 0.22),
            ],
            26,
            0.35,
          );
        }
      for (const a of view.ending.actors)
        if (a.walk > 0) {
          const start = P.BEACH.exitX[a.who],
            end = P.BEACH.poseX[a.who];
          for (let i = 0; i < 7; i++) {
            const u = i / 7;
            if (u > a.walk) continue;
            const x = car.x + mix(start, end, u),
              z =
                car.z +
                0.5 +
                Math.sin(u * Math.PI) * 0.7 +
                (i % 2 ? -0.4 : 0.4);
            fill(
              [
                point(x - 0.17, z - 0.35),
                point(x + 0.17, z - 0.35),
                point(x + 0.2, z + 0.35),
                point(x - 0.2, z + 0.35),
              ],
              26,
              0.55,
            );
          }
        }
    }
  }
  function sky(v, motion) {
    begin(v, motion);
    if (!view.ending) return;
    const light = smooth(0.32, 0.9, m.weather.twilight),
      turn = view.cam.yaw + Math.PI;
    if (light <= 0) return;
    for (const s of stars) {
      const angle = s.azimuth - turn;
      if (Math.abs(angle) > 1.1) continue;
      const x = Math.round(160 + Math.tan(angle) * 96),
        y = Math.round(104 - s.elevation * 64),
        twinkle = 0.55 + 0.45 * Math.sin(m.t * 0.85 + s.seed * 2.7) ** 2;
      if (x < 1 || x > 318 || y < 34 || y > 66) continue;
      const under = ctx.getImageData(x, y, 1, 1).data;
      if (under[0] + under[1] + under[2] > 360) continue;
      ctx.globalAlpha = light * twinkle;
      ctx.fillStyle = palette[s.seed % 3 ? 9 : 10];
      ctx.fillRect(x, y, 1, 1);
      if (s.seed % 11 === 0) {
        ctx.globalAlpha = light * 0.45;
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
      }
      ctx.globalAlpha = 1;
    }
  }
  function lantern(o, v, motion) {
    begin(v, motion);
    const p = P.project(o, view);
    if (!p) return;
    const q = p.scale,
      base = p.y,
      top = base - 9 * q,
      cx = p.x;
    const polygon = (a, c) => {
      ctx.fillStyle = palette[c];
      ctx.beginPath();
      a.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = palette[4];
    ctx.fillRect(
      Math.round(cx - 0.65 * q),
      Math.round(top + 4 * q),
      Math.max(1, Math.round(q * 1.3)),
      Math.round(5 * q),
    );
    polygon(
      [
        [cx - 2.1 * q, top + 3 * q],
        [cx + 2.1 * q, top + 3 * q],
        [cx + 1.45 * q, top],
        [cx - 1.45 * q, top],
      ],
      28,
    );
    ctx.fillStyle = palette[29];
    ctx.fillRect(
      Math.round(cx - 0.45 * q),
      Math.round(top + 0.6 * q),
      Math.max(1, Math.round(q * 0.9)),
      Math.max(1, Math.round(q * 1.8)),
    );
    polygon(
      [
        [cx - 2.8 * q, top],
        [cx + 2.8 * q, top],
        [cx, top - 1.6 * q],
      ],
      4,
    );
    polygon(
      [
        [cx - 2 * q, base],
        [cx + 2 * q, base],
        [cx + 1.4 * q, base - q],
        [cx - 1.4 * q, base - q],
      ],
      6,
    );
    ctx.globalAlpha = 0.1 + 0.1 * m.weather.twilight;
    ctx.fillStyle = palette[28];
    ctx.beginPath();
    ctx.ellipse(cx, base, 5 * q, 1.5 * q, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  return { water, land, ground, sky, lantern };
}
export { createBeach, shoreline, sand, shells, sea, stars };
