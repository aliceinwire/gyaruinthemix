import * as dep0 from './navigation.js';
import * as canvasApi from './canvas.js';
const { Path2D } = canvasApi;
const N = dep0;
function createRoadOcclusion(m) {
  const cache = new Map(),
    forks = m.japan ? [] : N.around(m.travel, m.routeChoices),
    rows = m.geometry.rows;
  function mask(depth, precise = false) {
    const key = precise
        ? `exact:${depth}`
        : Math.floor(Math.log2(Math.max(8, depth)) * 4),
      z = precise ? depth : 2 ** (key / 4);
    if (cache.has(key)) return cache.get(key);
    const path = new Path2D();
    path.rect(0, 32, 320, 250);
    let left = [],
      right = [];
    function finish() {
      if (!left.length) return;
      path.moveTo(left[0][0], left[0][1]);
      for (const p of left) path.lineTo(...p);
      for (const p of right.reverse()) path.lineTo(...p);
      path.closePath();
      left = [];
      right = [];
    }
    for (let y = 32; y < 282; y++) {
      const r = rows[y];
      if (!r || r.z >= z) {
        finish();
        continue;
      }
      let a = r.center - r.half - 2 * r.scale,
        b = r.center + r.half + 2 * r.scale;
      const f = N.forkAt(r.world, forks);
      if (f) {
        const c =
            r.center + N.branchOffset(f, r.world, r.scale, m.routeChoices),
          half = r.half;
        a = Math.min(a, c - half);
        b = Math.max(b, c + half);
      }
      a = Math.max(-2, Math.floor(a));
      b = Math.min(322, Math.ceil(b));
      if (a >= b) {
        finish();
        continue;
      }
      left.push([a, y], [a, y + 1]);
      right.push([b, y], [b, y + 1]);
    }
    finish();
    cache.set(key, path);
    return path;
  }
  return {
    clip(ctx, depth, bounds, precise = false) {
      if (bounds) {
        let hit = false;
        for (
          let y = Math.max(32, Math.floor(bounds.y));
          y <= Math.min(281, Math.ceil(bounds.y + bounds.h));
          y++
        ) {
          const r = rows[y];
          if (!r || r.z >= depth) continue;
          let a = r.center - r.half,
            b = r.center + r.half;
          const f = N.forkAt(r.world, forks);
          if (f) {
            const c =
              r.center + N.branchOffset(f, r.world, r.scale, m.routeChoices);
            a = Math.min(a, c - r.half);
            b = Math.max(b, c + r.half);
          }
          if (bounds.x < b && bounds.x + bounds.w > a) {
            hit = true;
            break;
          }
        }
        if (!hit) return;
      }
      ctx.clip(mask(depth, precise), 'evenodd');
    },
    mask,
  };
}
export { createRoadOcclusion };
