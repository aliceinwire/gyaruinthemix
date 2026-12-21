import { crossings, roadKey, roads, roadLine } from './road-atlas.js';
import { nextRoad } from './drive-network.js';
import { sceneForStage } from './itinerary.js';

const cache = new WeakMap();
const clamp = (u) => Math.max(0, Math.min(1, u));

// Only crossings without a road connection use the ship. Both approaches
// are part of the road network, including the short drive off the pier.
export const ports = {
  ...crossings,
  north: ['AOMORI', 'HAKODATE'],
  south: ['HAKODATE', 'AOMORI'],
  motobu: ['KAGOSHIMA', 'MOTOBU'],
  ishigaki: ['NAHA', 'ISHIGAKI'],
};
const arrivals = new Map(
  Object.entries(crossings).map(([id, [from, to]]) => [from + '>' + to, id]),
);
export function crossingLabel(type, t) {
  const route = crossings[type];
  return route
    ? route[2] + ' → ' + route[3] + ' · ' + t('jpFerry')
    : t('jpCrossing_' + type);
}

function measure(data, scene, next, crossing, inbound) {
  const points = roadLine(data).slice();
  const length = [0];
  const east = Math.cos((points[0][1] * Math.PI) / 180);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [a, b] = points[i - 1];
    length.push(length[i - 1] + Math.hypot((x - a) * east, y - b));
  }
  // Keep even short bridges playable when the countryside is compressed.
  // Road geometry, bridge decks, signs and the map use the same scale.
  const base = Math.max(
    3,
    Math.min(25, Math.ceil(1.5 * Math.sqrt(data.meters / 1000))),
  );
  const timeAt = (meters) => {
    let time = (base * meters) / data.meters;
    for (const [a, b] of data.bridges ?? [])
      time += 1.25 * clamp((meters - a) / (b - a));
    return time;
  };
  // Add the ends of decks as exact samples even when the map represents
  // the entire crossing as one long straight segment.
  for (const [start, end] of data.bridges ?? []) {
    for (const meters of [start, end]) {
      const d = (length.at(-1) * meters) / data.meters;
      const i = length.findIndex((value) => value >= d);
      if (length[i] === d) continue;
      const u = (d - length[i - 1]) / (length[i] - length[i - 1]);
      const p = points[i - 1].map((v, k) => v + (points[i][k] - v) * u);
      points.splice(i, 0, p);
      length.splice(i, 0, d);
    }
  }
  const times = length.map((d) => timeAt((d / length.at(-1)) * data.meters));
  const seconds = times.at(-1);
  const start = inbound ? scene.start : scene.end;
  const destination = crossing ? 'PORT' : next.name;
  return {
    ...data,
    points,
    length,
    seconds,
    times,
    timeAt,
    next,
    crossing,
    inbound,
    start,
    destination,
  };
}

function arrival(run, scene) {
  const path = run.drive?.path;
  if (path === 'hokkaido' && scene.name === 'HAKODATE') return 'north';
  if (path === 'morioka' && scene.name === 'AOMORI') return 'south';
  if (path === 'okinawa' && scene.name === 'NAGO') return 'motobu';
  if (path === 'okinawa' && scene.name === 'ISHIGAKI') return 'ishigaki';
  return arrivals.get(run.drive?.rows?.at(-1)?.name + '>' + scene.name);
}

export function roadLink(run, scene, t = run?.progress) {
  if (!run || !scene || run.trial || scene.index !== run.checkpoint) return;
  let key,
    next = scene,
    crossing;
  const inbound = t < scene.start + 1 && arrival(run, scene);
  if (inbound) {
    const pier = crossings[inbound]
      ? inbound + '_IN'
      : ports[inbound][1] + '_PORT';
    key = pier + '>' + roadKey(scene);
  } else {
    if (
      t < scene.end - 2 ||
      (run.japan && !run.drive && scene.index === run.japan.length - 1)
    )
      return;
    const target = nextRoad(run);
    if (!target) return;
    crossing = target.crossing;
    next = sceneForStage(
      target.index,
      target.region
        ? { japan: target.region }
        : run.routeChoices.japan
          ? {}
          : run.routeChoices,
    );
    const pier =
      crossing &&
      (crossings[crossing] ? crossing + '_OUT' : ports[crossing][0] + '_PORT');
    key = roadKey(scene) + '>' + (pier || roadKey(next));
  }
  const data = roads[key];
  if (!data) return;
  if (!cache.has(data))
    cache.set(data, measure(data, scene, next, crossing, inbound));
  return cache.get(data);
}

// Insert driving time after the lane locks. Keep the stage clock monotonic
// for saves, events and music. The inverse advances by actual vehicle speed.
const windowStart = (link) => link.start - (link.inbound ? 0 : 0.9);
export function roadTime(t, link) {
  return link ? t + link.seconds * clamp((t - windowStart(link)) / 0.8) : t;
}
export function stageTime(clock, link) {
  return link
    ? clock -
        link.seconds * clamp((clock - windowStart(link)) / (0.8 + link.seconds))
    : clock;
}

export function roadPosition(link, t) {
  if (!link) return;
  const time = roadTime(t, link) - link.start;
  if (time < 0 || time > link.seconds) return;
  const { points, length, times, meters, signs, destination } = link;
  let a = 0,
    b = points.length - 1;
  while (b - a > 1) {
    const mid = (a + b) >> 1;
    if (times[mid] <= time) a = mid;
    else b = mid;
  }
  const u = (time - times[a]) / (times[b] - times[a]);
  const fraction = (length[a] + (length[b] - length[a]) * u) / length.at(-1);
  const [lon, lat] = points[a].map(
    (value, axis) => value + (points[b][axis] - value) * u,
  );
  const remaining = (1 - fraction) * meters;
  const ref = signs.findLast(([at]) => at <= meters - remaining)?.[1] || '';
  const km = (Math.ceil(remaining / 100) / 10).toFixed(1);
  const place = link.places?.find(
    ([start, end]) => fraction * meters >= start && fraction * meters < end,
  )?.[2];
  const label =
    (place ? place + ' ' : '') +
    (ref ? ref + ' / ' : '') +
    destination +
    ' ' +
    km +
    ' KM';
  return { fraction, lon, lat, remaining, index: a, label };
}
