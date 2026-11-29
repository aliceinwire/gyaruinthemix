const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
function mergeIntervals(intervals) {
  const out = [];
  for (const p of intervals.slice().sort((a, b) => a.left - b.left)) {
    const last = out.at(-1);
    if (last && p.left <= last.right + 0.01)
      last.right = Math.max(last.right, p.right);
    else out.push({ left: p.left, right: p.right });
  }
  return out;
}
function section(row, fork, offset) {
  const main = {
      id: 'main',
      left: row.center - row.half,
      right: row.center + row.half,
      center: row.center,
      half: row.half,
    },
    roads = [main];
  if (fork) {
    const center = row.center + offset;
    roads.push({
      id: 'branch',
      left: center - row.half * 0.68,
      right: center + row.half * 0.68,
      center,
      half: row.half * 0.68,
    });
  }
  const union = mergeIntervals(roads),
    overlap =
      roads.length > 1 &&
      Math.max(roads[0].left, roads[1].left) <
        Math.min(roads[0].right, roads[1].right);
  return {
    roads,
    union,
    overlap,
    exposed(x, owner, pad = 0) {
      return !roads.some(
        (r) => r.id !== owner && x > r.left - pad && x < r.right + pad,
      );
    },
  };
}
const cache = new WeakMap();
function prepare(points) {
  if (cache.has(points)) return cache.get(points);
  const segments = [];
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1],
      dx = b.x - a.x,
      dz = b.z - a.z,
      l2 = dx * dx + dz * dz;
    if (l2 < 1e-8) continue;
    const l = Math.sqrt(l2),
      w = Math.max(a.half, b.half);
    segments.push({
      a,
      b,
      dx,
      dz,
      l2,
      l,
      nx: dz / l,
      nz: -dx / l,
      minX: Math.min(a.x, b.x) - w,
      maxX: Math.max(a.x, b.x) + w,
      minZ: Math.min(a.z, b.z) - w,
      maxZ: Math.max(a.z, b.z) + w,
    });
    minX = Math.min(minX, a.x - w, b.x - w);
    maxX = Math.max(maxX, a.x + w, b.x + w);
    minZ = Math.min(minZ, a.z - w, b.z - w);
    maxZ = Math.max(maxZ, a.z + w, b.z + w);
  }
  const value = { points, segments, minX, maxX, minZ, maxZ };
  cache.set(points, value);
  return value;
}
function road(id, points, shift = 0) {
  return { id, shape: prepare(points), shift };
}
function contains(road, x, z, pad = 0) {
  z -= road.shift;
  const s = road.shape;
  if (
    x < s.minX - pad ||
    x > s.maxX + pad ||
    z < s.minZ - pad ||
    z > s.maxZ + pad
  )
    return false;
  for (const q of s.segments) {
    if (
      x < q.minX - pad ||
      x > q.maxX + pad ||
      z < q.minZ - pad ||
      z > q.maxZ + pad
    )
      continue;
    const u = clamp(((x - q.a.x) * q.dx + (z - q.a.z) * q.dz) / q.l2),
      xx = q.a.x + u * q.dx,
      zz = q.a.z + u * q.dz,
      w = q.a.half + (q.b.half - q.a.half) * u + pad;
    if ((x - xx) ** 2 + (z - zz) ** 2 < w * w) return true;
  }
  return false;
}
function covered(roads, owner, x, z, pad = 0.35) {
  return roads.some((r) => r.id !== owner && contains(r, x, z, pad));
}
function markingPieces(roads, owner, segment, lane, width) {
  const out = [],
    q = segment,
    steps = Math.max(1, Math.ceil(q.l / 2));
  for (let i = 0; i < steps; i++) {
    const u0 = i / steps,
      u1 = (i + 1) / steps,
      um = (u0 + u1) / 2,
      at = (u) => {
        const half = q.a.half + (q.b.half - q.a.half) * u;
        return {
          x: q.a.x + q.dx * u + q.nx * half * lane,
          z: q.a.z + owner.shift + q.dz * u + q.nz * half * lane,
        };
      },
      a = at(u0),
      b = at(u1),
      p = at(um);
    if (covered(roads, owner.id, p.x, p.z, width)) continue;
    out.push([a, b]);
  }
  return out;
}
export {
  mergeIntervals,
  section,
  road,
  prepare,
  contains,
  covered,
  markingPieces,
};
