import { Path2D } from './canvas.js';

/** Small, perspective-correct surface buffer for the 320px driving view. */
export function createDepthRaster(width = 320, top = 32, bottom = 282) {
  const height = bottom - top;
  const depth = new Float32Array(width * height);
  const colors = new Uint8Array(depth.length);
  const rowDepth = new Float32Array(height);
  let terrain = [],
    minimum = Infinity,
    maximum = 0;
  const clipCache = new Map();
  function clear(rows = []) {
    terrain = rows;
    depth.fill(Infinity);
    colors.fill(0);
    rowDepth.fill(Infinity);
    minimum = Infinity;
    maximum = 0;
    clipCache.clear();
  }
  const edge = (a, b, x, y) =>
    (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
  function triangle(a, b, c, material) {
    const area = edge(a, b, c.x, c.y);
    if (!Number.isFinite(area) || Math.abs(area) < 1e-7) return;
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))),
      x1 = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x, c.x))),
      y0 = Math.max(top, Math.floor(Math.min(a.y, b.y, c.y))),
      y1 = Math.min(bottom - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    const ia = 1 / a.z,
      ib = 1 / b.z,
      ic = 1 / c.z;
    if (![ia, ib, ic].every((v) => Number.isFinite(v) && v > 0)) return;
    for (let y = y0; y <= y1; y++) {
      const row = (y - top) * width,
        ground = terrain[y]?.z ?? Infinity;
      for (let x = x0; x <= x1; x++) {
        const wa = edge(b, c, x + 0.5, y + 0.5) / area,
          wb = edge(c, a, x + 0.5, y + 0.5) / area,
          wc = 1 - wa - wb;
        if (wa < -1e-8 || wb < -1e-8 || wc < -1e-8) continue;
        const inverse = wa * ia + wb * ib + wc * ic,
          z = 1 / inverse,
          i = row + x;
        if (z >= depth[i] || z > ground + 0.02) continue;
        const color =
          typeof material === 'function'
            ? material(
                (wa * (a.u || 0) * ia +
                  wb * (b.u || 0) * ib +
                  wc * (c.u || 0) * ic) /
                  inverse,
                (wa * (a.v || 0) * ia +
                  wb * (b.v || 0) * ib +
                  wc * (c.v || 0) * ic) /
                  inverse,
              )
            : material;
        colors[i] = color + 1;
        depth[i] = z;
        rowDepth[y - top] = Math.min(rowDepth[y - top], z);
        minimum = Math.min(minimum, z);
        maximum = Math.max(maximum, z);
      }
    }
  }
  function face(points, material) {
    for (let i = 1; i < points.length - 1; i++)
      triangle(points[0], points[i], points[i + 1], material);
  }
  function clip(ctx, z, bounds) {
    if (z <= minimum) return true;
    z = Math.min(z, maximum + 1);
    if (!bounds && clipCache.has(z)) {
      const path = clipCache.get(z);
      if (path) ctx.clip(path, 'evenodd');
      return true;
    }
    const x0 = Math.max(0, Math.floor(bounds?.x ?? 0)),
      x1 = Math.min(width, Math.ceil(bounds ? bounds.x + bounds.w : width)),
      y0 = Math.max(top, Math.floor(bounds?.y ?? top)),
      y1 = Math.min(bottom, Math.ceil(bounds ? bounds.y + bounds.h : bottom));
    if (x0 >= x1 || y0 >= y1) return false;
    let path,
      covered = 0;
    const active = new Map();
    const finish = (span) => {
      if (!path) {
        path = new Path2D();
        path.rect(0, top, width, height);
      }
      path.rect(span.lo, span.y, span.hi - span.lo, span.end - span.y);
    };
    for (let y = y0; y < y1; y++) {
      const row = (y - top) * width;
      if (rowDepth[y - top] < z)
        for (let x = x0; x < x1; ) {
          if (depth[row + x] >= z) {
            x++;
            continue;
          }
          const lo = x;
          while (x < x1 && depth[row + x] < z) x++;
          const key = lo * (width + 1) + x,
            previous = active.get(key);
          if (previous) previous.end = y + 1;
          else active.set(key, { lo, hi: x, y, end: y + 1 });
          covered += x - lo;
        }
      for (const [key, span] of active)
        if (span.end !== y + 1) {
          finish(span);
          active.delete(key);
        }
    }
    for (const span of active.values()) finish(span);
    if (bounds && covered === (x1 - x0) * (y1 - y0)) return false;
    if (!bounds) clipCache.set(z, path);
    if (path) ctx.clip(path, 'evenodd');
    return true;
  }
  clear();
  return { width, top, height, colors, depth, rowDepth, clear, face, clip };
}
