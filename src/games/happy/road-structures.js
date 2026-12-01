import * as R from './route.js';

export function structureSpan(o, m) {
  const length =
    o.length ??
    (o.type === 'retaining'
      ? 25
      : o.kind === 'guard' || o.type === 'forkRail'
        ? 39
        : 31);
  return {
    near: Math.max(8, o.z - length / 2, (o.start ?? -Infinity) - m.travel),
    far: Math.min(o.z + length / 2, (o.stop ?? Infinity) - m.travel),
  };
}

export const KANMON_TOWERS = [1 / 6, 5 / 6];
export function ayumiArchHeight(u) {
  return 26 + 240 * Math.sin(Math.PI * R.clamp(u));
}
export function suspensionCableHeight(u) {
  const [a, b] = KANMON_TOWERS;
  if (u < a) return 110 + 750 * (u / a) ** 0.7;
  if (u > b) return 110 + 750 * ((1 - u) / (1 - b)) ** 0.7;
  return 90 + 770 * ((u - 0.5) / (0.5 - a)) ** 2;
}

export function createRoadStructures(ctx, palette) {
  const poly = (points, color) => {
    ctx.fillStyle = palette[color];
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  };
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = palette[color];
    ctx.fillRect(
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h)),
    );
  };
  const line = (a, b, color, width = 1) => {
    ctx.strokeStyle = palette[color];
    ctx.lineWidth = Math.max(1, width);
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  };
  function ayumi(o, m) {
    const { near, far } = structureSpan(o, m);
    if (far <= near) return;
    const a = R.point(near, m),
      b = R.point(far, m),
      height = (world) =>
        ayumiArchHeight((world - o.start) / (o.stop - o.start));
    for (const side of [-1, 1]) {
      const x = (p) => p.center + side * (p.half + 18 * p.scale),
        beam = (h0, h1, thickness, color) =>
          poly(
            [
              [x(a), a.y - h0 * a.scale],
              [x(b), b.y - h1 * b.scale],
              [x(b), b.y - h1 * b.scale + Math.max(1, thickness * b.scale)],
              [x(a), a.y - h0 * a.scale + Math.max(1, thickness * a.scale)],
            ],
            color,
          ),
        ah = height(a.world),
        bh = height(b.world);
      beam(ah, bh, 10, 23);
      beam(ah, bh, 6, 24);
      beam(ah, bh, 2, 25);
      beam(25, 25, 7, 24);
      beam(25, 25, 2, 25);
      beam(-3, -3, 14, 23);
      beam(-3, -3, 3, 24);
      const spacing = (o.stop - o.start) / 12;
      for (
        let k = Math.max(1, Math.ceil((a.world - o.start) / spacing));
        k < 12;
        k++
      ) {
        const world = o.start + k * spacing;
        if (world >= b.world) break;
        const p = R.point(world - m.travel, m),
          top = p.y - (height(world) - 9) * p.scale;
        line([x(p), top], [x(p), p.y - 25 * p.scale], 7, 2 * p.scale);
        rect(
          x(p) - 2 * p.scale,
          p.y - 28 * p.scale,
          4 * p.scale,
          5 * p.scale,
          28,
        );
      }
    }
  }
  function tower(o, m) {
    const p = R.point(o.z, m),
      s = p.scale,
      h = 860 * s,
      w = 14 * s,
      left = p.center - p.half - 16 * s,
      right = p.center + p.half + 16 * s,
      top = p.y - h;
    for (const x of [left, right]) {
      rect(x - w / 2 - 4 * s, p.y - 5 * s, w + 8 * s, 14 * s, 7);
      rect(x - w / 2, top, w, h, 8);
      rect(x - w / 2, top, 3 * s, h, 9);
      rect(x + w / 2 - 3 * s, top, 3 * s, h, 6);
      for (let y = top + 80 * s; y < p.y - 15 * s; y += 100 * s)
        rect(x - w / 2, y, w, 2 * s, 7);
    }
    for (const level of [12, 280, 540]) {
      const y = top + level * s;
      poly(
        [
          [left - w / 2, y],
          [right + w / 2, y],
          [right + w / 2, y + 13 * s],
          [left - w / 2, y + 13 * s],
        ],
        8,
      );
      line([left, y], [right, y], 9, 2 * s);
      rect(left, y + 11 * s, right - left, 3 * s, 6);
    }
    for (const [a, b] of [
      [30, 265],
      [300, 525],
    ]) {
      line([left + w / 2, top + a * s], [right - w / 2, top + b * s], 8, 4 * s);
      line([right - w / 2, top + a * s], [left + w / 2, top + b * s], 8, 4 * s);
    }
    rect(left - 3 * s, top - 5 * s, 6 * s, 5 * s, 28);
    rect(right - 3 * s, top - 5 * s, 6 * s, 5 * s, 28);
  }
  function pier(o, m) {
    const p = R.point(o.z, m),
      s = p.scale,
      base = p.y + (R.heightAt(o.world) - R.baseHeightAt(o.world) + 160) * s,
      width = p.half + 17 * s;
    rect(p.center - width, p.y + 5 * s, width * 2, 16 * s, 24);
    rect(p.center - width, p.y + 5 * s, width * 2, 3 * s, 28);
    rect(p.center - width * 0.85, p.y + 22 * s, width * 1.7, 10 * s, 8);
    for (const side of [-1, 1]) {
      const x = p.center + side * p.half * 0.6;
      rect(x - 8 * s, p.y + 29 * s, 16 * s, base - p.y - 29 * s, 7);
      rect(x - 8 * s, p.y + 29 * s, 4 * s, base - p.y - 29 * s, 8);
      rect(x - 13 * s, base - 5 * s, 26 * s, 5 * s, 6);
    }
  }
  function retaining(o, m) {
    if (m.routeChoices?.hakone === 1) return;
    const { near, far } = structureSpan(o, m);
    if (far <= near) return;
    const a = R.point(near, m),
      b = R.point(far, m),
      ax = a.center + a.half + 31 * a.scale,
      bx = b.center + b.half + 31 * b.scale,
      h = 66;
    poly(
      [
        [ax, a.y],
        [ax, a.y - h * a.scale],
        [bx, b.y - h * b.scale],
        [bx, b.y],
      ],
      4,
    );
    for (let level = 0; level < h; level += 11) {
      line(
        [ax, a.y - level * a.scale],
        [bx, b.y - level * b.scale],
        7,
        Math.min(a.scale, b.scale),
      );
      const shift = (Math.floor(o.world / 25) + level) % 2 ? 0.66 : 0.33,
        x = ax + (bx - ax) * shift,
        y = a.y + (b.y - a.y) * shift,
        s = a.scale + (b.scale - a.scale) * shift;
      line([x, y - level * s], [x, y - (level + 11) * s], 2, s);
    }
    line(
      [ax, a.y - h * a.scale],
      [bx, b.y - h * b.scale],
      8,
      2 * Math.min(a.scale, b.scale),
    );
  }
  return { tower, pier, retaining, ayumi };
}
