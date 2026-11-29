function facing(center, forward, camera = { x: 0, z: 0 }) {
  const dx = center.x - camera.x,
    dz = center.z - camera.z,
    l = Math.hypot(dx, dz) || 1;
  return (dx * forward.x + dz * forward.z) / l;
}
function corners(center, forward, width, height) {
  const n = { x: forward.z, z: -forward.x };
  return [
    {
      x: center.x - (n.x * width) / 2,
      z: center.z - (n.z * width) / 2,
      y: center.y + height / 2,
    },
    {
      x: center.x + (n.x * width) / 2,
      z: center.z + (n.z * width) / 2,
      y: center.y + height / 2,
    },
    {
      x: center.x + (n.x * width) / 2,
      z: center.z + (n.z * width) / 2,
      y: center.y - height / 2,
    },
    {
      x: center.x - (n.x * width) / 2,
      z: center.z - (n.z * width) / 2,
      y: center.y - height / 2,
    },
  ];
}
function texture(ctx, img, p) {
  if (
    p.length !== 4 ||
    p.some((v) => !v || !Number.isFinite(v.x) || !Number.isFinite(v.y))
  )
    return;
  const w = img.width,
    h = img.height,
    triangles = [
      [
        [0, 0],
        [w, 0],
        [w, h],
      ],
      [
        [0, 0],
        [w, h],
        [0, h],
      ],
    ],
    indices = [
      [0, 1, 2],
      [0, 2, 3],
    ];
  for (let j = 0; j < 2; j++) {
    const s = triangles[j],
      d = indices[j].map((i) => p[i]),
      [a, b, c] = s,
      det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (!det) continue;
    const ax =
        ((d[1].x - d[0].x) * (c[1] - a[1]) -
          (d[2].x - d[0].x) * (b[1] - a[1])) /
        det,
      cx =
        ((b[0] - a[0]) * (d[2].x - d[0].x) -
          (c[0] - a[0]) * (d[1].x - d[0].x)) /
        det;
    const ay =
        ((d[1].y - d[0].y) * (c[1] - a[1]) -
          (d[2].y - d[0].y) * (b[1] - a[1])) /
        det,
      cy =
        ((b[0] - a[0]) * (d[2].y - d[0].y) -
          (c[0] - a[0]) * (d[1].y - d[0].y)) /
        det;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(d[0].x, d[0].y);
    ctx.lineTo(d[1].x, d[1].y);
    ctx.lineTo(d[2].x, d[2].y);
    ctx.closePath();
    ctx.clip();
    ctx.transform(
      ax,
      ay,
      cx,
      cy,
      d[0].x - ax * a[0] - cx * a[1],
      d[0].y - ay * a[0] - cy * a[1],
    );
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }
}
function draw(
  ctx,
  img,
  world,
  forward,
  project,
  palette,
  camera = { x: 0, z: 0 },
) {
  const projected = world.map(project);
  if (projected.some((p) => !p || p.z < 3)) return;
  const centre = {
      x: world.reduce((a, p) => a + p.x, 0) / 4,
      z: world.reduce((a, p) => a + p.z, 0) / 4,
    },
    front = facing(centre, forward, camera);
  if (Math.abs(front) < 0.035) return;
  if (front > 0) texture(ctx, img, projected);
  else {
    ctx.fillStyle = palette[7];
    ctx.beginPath();
    ctx.moveTo(projected[0].x, projected[0].y);
    for (const p of projected.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette[4];
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(projected[0].x, projected[0].y);
    ctx.lineTo(projected[2].x, projected[2].y);
    ctx.moveTo(projected[1].x, projected[1].y);
    ctx.lineTo(projected[3].x, projected[3].y);
    ctx.stroke();
  }
}
export { facing, corners, texture, draw };
