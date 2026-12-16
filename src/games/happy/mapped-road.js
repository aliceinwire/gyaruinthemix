export function sampleRoad(vertices, start, split, end) {
  // Equal-distance samples keep road projection constant-time per scanline.
  const spacing = 24;
  const forkIndex = Math.ceil((split - start) / spacing);
  const first = split - forkIndex * spacing;
  const count = Math.ceil((end - first) / spacing);
  const raw = [];
  let segment = 0;
  for (let i = 0; i <= count; i++) {
    const w = first + i * spacing;
    while (segment < vertices.length - 2 && vertices[segment + 1].world < w)
      segment++;
    const a = vertices[segment],
      b = vertices[segment + 1];
    const u = (w - a.world) / (b.world - a.world);
    raw.push([
      a.east + (b.east - a.east) * u,
      a.north + (b.north - a.north) * u,
    ]);
  }
  // Round surveyed corners over a few pixels of travel for the chase camera.
  const path = raw.map((p, i) => {
    const radius = Math.min(3, i, count - i, Math.abs(i - forkIndex));
    return p.map(
      (v, axis) => (raw[i - radius][axis] + 2 * v + raw[i + radius][axis]) / 4,
    );
  });
  function position(world, axis) {
    const index = (world - first) / spacing;
    const i = Math.max(0, Math.min(count - 1, Math.floor(index)));
    return path[i][axis] + (path[i + 1][axis] - path[i][axis]) * (index - i);
  }
  return position;
}

export function projectRoad(p, here, ahead, z) {
  // Follow the road heading behind the car to smooth sharp turns.
  const east = p(here, 0) - p(here - 192, 0);
  const north = p(here, 1) - p(here - 192, 1);
  const across =
    (p(ahead, 0) - p(here, 0)) * north - (p(ahead, 1) - p(here, 1)) * east;
  // Exaggerate the actual bearing changes for the 320px arcade view.
  return (
    145 * Math.tanh((110 * across) / ((Math.hypot(east, north) || 1) * z * 145))
  );
}
