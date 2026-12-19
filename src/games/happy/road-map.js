// North is up. Preserve the aspect ratio of the measured road, including
// switchbacks and stretches that double back through the same city.
const maps = new WeakMap();
function mapFor(link) {
  if (maps.has(link)) return maps.get(link);
  const xs = link.points.map((p) => p[0]),
    ys = link.points.map((p) => p[1]);
  const west = Math.min(...xs),
    east = Math.max(...xs);
  const south = Math.min(...ys),
    north = Math.max(...ys);
  const aspect = Math.cos(((south + north) * Math.PI) / 360);
  const scale = Math.min(72 / ((east - west) * aspect), 36 / (north - south));
  const pixel = (lon, lat) => [
    Math.round(50 + (lon - (east + west) / 2) * scale * aspect),
    Math.round(62 + ((south + north) / 2 - lat) * scale),
  ];
  const map = { pixel, path: link.points.map((p) => pixel(...p)) };
  maps.set(link, map);
  return map;
}

export function drawRoadMap(ctx, link, position) {
  const { pixel, path } = mapFor(link);
  const here = pixel(position.lon, position.lat);
  const ink = '#231837';
  function rect(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  rect('#19132adb', 6, 39, 89, 47);
  rect('#19132adb', 8, 37, 85, 2);
  rect('#19132adb', 8, 86, 85, 2);
  for (let x = 14; x < 95; x += 10)
    for (let y = 42; y < 86; y += 10) rect('#8272a0', x, y, 1, 1);
  rect('#ff74ad', 9, 37, 23, 1);
  rect('#64f5dc', 70, 87, 22, 1);
  const line = ([x, y], [a, b], color) => {
    const n = Math.max(1, Math.abs(a - x), Math.abs(b - y));
    for (let i = 0; i <= n; i++)
      rect(
        color,
        Math.round(x + ((a - x) * i) / n) - 1,
        Math.round(y + ((b - y) * i) / n) - 1,
        2,
        2,
      );
  };
  for (let i = path.length - 1; i > position.index + 1; i--)
    line(path[i], path[i - 1], '#68f9e3');
  line(path[position.index + 1], here, '#68f9e3');
  for (let i = 1; i <= position.index; i++)
    line(path[i - 1], path[i], '#ff70a1');
  line(path[position.index], here, '#ff70a1');
  const [x, y] = path.at(-1);
  rect(ink, x - 3, y - 4, 7, 8);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      if ((i + j) % 2 === 0)
        rect('#fffcdb', x - 3 + i * 2, y - 3 + j * 2, 2, 2);
  const [a, b] = here;
  rect(ink, a - 4, b - 2, 9, 5);
  rect(ink, a - 2, b - 4, 5, 9);
  rect('#fff4ce', a - 3, b - 1, 7, 3);
  rect('#fff4ce', a - 1, b - 3, 3, 7);
  rect('#ffab33', a - 1, b - 1, 3, 3);
}
