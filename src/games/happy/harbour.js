import * as dep0 from './ports.js';
const P = dep0;
const point = (x, z, y = 0) => ({ x, z, y });
const SIZE = { length: 9, depth: 8, height: 5 };
function containersAt(view) {
  const out = [];
  function row(x, z, dir, quay) {
    for (let i = 0; i < 3; i++)
      out.push({
        type: 'container',
        x: x + dir * i * 10,
        z,
        dir,
        colour: i % 2 ? 10 : 18,
        quay,
      });
  }
  for (const x of [-100, 95]) {
    row(x, view.originShift - 49, 1, {
      x: -450,
      right: 450,
      z: view.originShift - 65,
      far: view.originShift - 35,
    });
    row(x, view.shore + 6, 1, {
      x: -500,
      right: 500,
      z: view.shore,
      far: view.shore + 25,
    });
    if (!view.voyage && view.leg.destination === 'NAHA') {
      const x0 = P.NAHA_OFFSET.x,
        z0 = view.shore - 143 + P.NAHA_OFFSET.z;
      row(x0 - x, z0 + 49, -1, {
        x: x0 - 450,
        right: x0 + 450,
        z: view.shore,
        far: view.shore + 30,
      });
    }
  }
  return out;
}
function geometry(o) {
  const d = o.dir || 1,
    x = o.x,
    z = o.z,
    w = SIZE.length * d,
    l = SIZE.depth * d,
    h = SIZE.height;
  const floor = [
      point(x, z),
      point(x + w, z),
      point(x + w, z + l),
      point(x, z + l),
    ],
    roof = floor.map((p) => ({ ...p, y: h }));
  return {
    floor,
    roof,
    corners: [...floor, ...roof],
    centre: point(x + w / 2, z + l / 2, h / 2),
  };
}
function bounds(o, view) {
  const points = geometry(o)
    .corners.map((p) => P.project(p, view))
    .filter(Boolean);
  if (!points.length) return null;
  const x = Math.min(...points.map((p) => p.x)),
    y = Math.min(...points.map((p) => p.y)),
    right = Math.max(...points.map((p) => p.x)),
    bottom = Math.max(...points.map((p) => p.y));
  return { x: x - 2, y: y - 2, w: right - x + 4, h: bottom - y + 4 };
}
function createHarbour(ctx, palette) {
  function polygon(points, c, view) {
    const p = P.polygon(points, view);
    if (p.length < 3) return;
    ctx.fillStyle = palette[c];
    ctx.beginPath();
    p.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)));
    ctx.closePath();
    ctx.fill();
  }
  function line(a, b, c, view, width = 1) {
    const p = P.project(a, view),
      q = P.project(b, view);
    if (!p || !q) return;
    ctx.strokeStyle = palette[c];
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  function draw(o, view) {
    const g = geometry(o),
      d = o.dir || 1;
    polygon(
      g.floor.map((p) => ({ ...p, x: p.x + 0.6, z: p.z + 0.7 })),
      6,
      view,
    );
    const faces = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        a = g.floor[i],
        b = g.floor[j],
        cx = (a.x + b.x) / 2,
        cz = (a.z + b.z) / 2,
        nx = b.z - a.z,
        nz = a.x - b.x;
      if ((view.cam.x - cx) * nx + (view.cam.z - cz) * nz <= 0) continue;
      const corners = [a, b, g.roof[j], g.roof[i]],
        depth =
          corners.reduce((sum, p) => sum + P.cameraPoint(p, view).z, 0) / 4;
      faces.push({ a, b, corners, depth, index: i });
    }
    faces.sort((a, b) => b.depth - a.depth);
    for (const face of faces) {
      polygon(face.corners, face.index % 2 ? 4 : o.colour, view);
      const count = Math.round(
        Math.hypot(face.b.x - face.a.x, face.b.z - face.a.z),
      );
      for (let k = 1; k < count; k += 2) {
        const u = k / count,
          x = P.mix(face.a.x, face.b.x, u),
          z = P.mix(face.a.z, face.b.z, u);
        line(
          point(x, z, 0.45),
          point(x, z, SIZE.height - 0.45),
          face.index % 2 ? 5 : o.colour === 10 ? 9 : 20,
          view,
          Math.max(0.5, (P.project(point(x, z), view)?.scale || 1) * 0.13),
        );
      }
      line({ ...face.a, y: 0.3 }, { ...face.b, y: 0.3 }, 4, view);
      line(
        { ...face.a, y: SIZE.height - 0.3 },
        { ...face.b, y: SIZE.height - 0.3 },
        7,
        view,
      );
    }
    polygon(g.roof, o.colour === 10 ? 10 : 19, view);
    for (let k = 1; k < 8; k += 2)
      line(
        point(o.x + d * 0.5, o.z + d * k, SIZE.height + 0.01),
        point(o.x + d * 8.5, o.z + d * k, SIZE.height + 0.01),
        o.colour === 10 ? 15 : 17,
        view,
        0.6,
      );
  }
  return { draw };
}
export { SIZE, containersAt, geometry, bounds, createHarbour };
