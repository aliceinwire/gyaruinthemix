import {
  SCENES,
  END,
  JAPAN_SCENES,
  sceneAt,
  sceneForStage,
} from './itinerary.js';
import { localRoad } from './road-atlas.js';
import { sampleRoad, projectRoad } from './mapped-road.js';
import { cityProfile } from './city-profiles.js';
import * as dep0 from './navigation.js';
import * as dep1 from './boat.js';
import dep2 from './timing.json' with { type: 'json' };
const timing = dep2;
const NAV = dep0,
  BOAT = dep1;
const RATE = 96 / timing.period,
  PLAYER_Z = (22 * 176) / (268 - 105);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, t) => {
  const q = clamp((t - a) / (b - a));
  return q * q * (3 - 2 * q);
};
const mix = (a, b, t) => a + (b - a) * t;
function distanceAt(t) {
  const raw = (v) => {
    const b = (v - timing.offset) / timing.period,
      b0 = -timing.offset / timing.period;
    return (
      96 *
      (v / timing.period +
        0.032 * (Math.sin(Math.PI * 2 * b) - Math.sin(Math.PI * 2 * b0)))
    );
  };
  if (t <= 708) return raw(t);
  const u = clamp(t - 708, 0, 4);
  return raw(708) + RATE * (u - (u * u) / 8);
}
const atTime = sceneAt;
function profileAtTime(t, choices) {
  t = clamp(t, 0, END);
  const scene = atTime(t, choices);
  let from = scene,
    to = scene,
    v = 0;
  if (!choices?.japan && scene.index > 0 && t < scene.start + 2) {
    from = sceneForStage(scene.index - 1, choices);
    to = scene;
    v = smooth(scene.start - 2, scene.start + 2, t);
  } else if (
    !choices?.japan &&
    scene.index < SCENES.length - 1 &&
    t > scene.end - 2
  ) {
    to = sceneForStage(scene.index + 1, choices);
    v = smooth(scene.end - 2, scene.end + 2, t);
  }
  return {
    scene,
    from,
    to,
    mix: v,
    grade: mix(from.grade, to.grade, v),
    urban: mix(from.urban, to.urban, v),
    width: mix(from.width, to.width, v),
    shore: mix(from.shore, to.shore, v),
  };
}
const profileAt = (w, choices) => profileAtTime(w / RATE, choices);
NAV.configure(distanceAt, PLAYER_Z);
function course(scene, start, end, times) {
  const [lon, lat] = scene.points[0];
  const eastScale = Math.cos((lat * Math.PI) / 180);
  let length = 0;
  const path = scene.points.map(([x, y], i, points) => {
    if (i)
      length += Math.hypot(
        (x - points[i - 1][0]) * eastScale,
        y - points[i - 1][1],
      );
    return { east: (x - lon) * eastScale, north: y - lat, length };
  });
  const scale = (end - start) / length;
  const stations = path.map((p, i) => ({
    east: p.east * scale,
    north: p.north * scale,
    world: start + (times ? times[i] * RATE : p.length * scale),
  }));
  const position = sampleRoad(stations, start, start, end);
  return {
    stations: stations.map((p) => p.world),
    lateral: (travel, z) =>
      projectRoad(position, travel + PLAYER_Z, travel + z, z),
  };
}

// A compressed highway can contain several hairpins in one screenful.
// Average projected headings across adjacent camera positions so a tight
// bend cannot flip the camera as the car passes the apex.
export function drivingCourse(points, start, end, times) {
  const { lateral } = course({ points }, start, end, times);
  const depths = [8, PLAYER_Z, 48, 96, 192, 384, 768, 1500, 3000, 6000];
  const step = 24;
  const count = Math.ceil((end - start) / step);
  const radius = 13;
  const rows = depths.map((z) => {
    const sums = [0];
    for (let i = -radius; i <= count + radius; i++) {
      sums.push(sums.at(-1) + lateral(start - PLAYER_Z + i * step, z));
    }
    return Array.from(
      { length: count + 1 },
      (_, i) => (sums[i + radius * 2 + 1] - sums[i]) / (radius * 2 + 1),
    );
  });
  return (travel, z) => {
    const n = clamp((travel + PLAYER_Z - start) / step, 0, count);
    const i = Math.min(count - 1, Math.floor(n));
    const at = (row) => mix(row[i], row[i + 1], n - i);
    let j = 1;
    while (j < depths.length - 1 && depths[j] < z) j++;
    return mix(
      at(rows[j - 1]),
      at(rows[j]),
      clamp((z - depths[j - 1]) / (depths[j] - depths[j - 1])),
    );
  };
}

const courses = new WeakMap();
export function japanCourse(scene) {
  if (courses.has(scene)) return courses.get(scene);
  const start = distanceAt(scene.start) + PLAYER_Z,
    end = distanceAt(scene.end) + PLAYER_Z;
  const { lateral, stations } = course(scene, start, end);
  const at = (f) => start + (end - start) * f;
  const deck = scene.bridge &&
    scene.bridgeSpan && {
      start: at(scene.bridgeSpan[0]),
      end: at(scene.bridgeSpan[1]),
      kind: scene.bridge,
    };
  const bridgeAt = (w) =>
    deck && w >= deck.start && w <= deck.end ? deck : null;
  const height = (w) => {
    const u = clamp((w - start) / (end - start));
    const limit = scene.grade * (scene.type === 'mountain' ? 0.57 : 0.28);
    const elevation =
      limit * Math.sin(u * Math.PI * 3) * Math.sin(u * Math.PI) ** 2;
    if (!bridgeAt(w)) return elevation;
    return (
      elevation +
      Math.min(95, (deck.end - deck.start) * 0.04) *
        Math.sin((Math.PI * (w - deck.start)) / (deck.end - deck.start)) ** 2
    );
  };

  const result = { start, end, lateral, height, bridgeAt, deck, stations };
  courses.set(scene, result);
  return result;
}

// Use the same chapter before and after a bend, including the last pixels
// of the beat-synced approach to the next city.
function courseAt(world, choices) {
  const chapters = JAPAN_SCENES[choices.japan];
  const scene = chapters.find((s) => world < distanceAt(s.end) + PLAYER_Z);
  return japanCourse(scene ?? chapters.at(-1));
}

export function bridgeRange(scene) {
  if (scene.bridgeSpan) return japanCourse(scene).deck;
  const crossing = NAV.cityRoads.get(scene.name)?.bridge;
  if (crossing) return crossing;
  const stop = ['river', 'arch'].includes(scene.bridge)
    ? Math.min(scene.end - 3, scene.start + 6.5)
    : scene.end - 3;
  return { start: distanceAt(scene.start + 4), end: distanceAt(stop) };
}
const bridgeStyles = {
  UJI: 'uji',
  ATSUGI: 'ayumi',
  HAMAMATSU: 'hamanako',
  SHIMONOSEKI: 'kanmon',
};
function bridgeAt(w, choices) {
  if (choices?.japan) return courseAt(w, choices).bridgeAt(w);
  const s = atTime(w / RATE, choices);
  if (!s.bridge) return null;
  const { start, end } = bridgeRange(s);
  if (w < start || w > end) return null;
  return {
    scene: s,
    kind: s.bridge,
    name: NAV.cityRoads.get(s.name)?.bridge?.name,
    style: bridgeStyles[s.name] ?? 'river',
    start,
    end,
    u: (w - start) / (end - start),
    height:
      (s.name === 'UJI' ? 35 : s.name === 'HAMAMATSU' ? 160 : 480) *
      smooth(start, start + 650, w) *
      (1 - smooth(end - 650, end, w)),
  };
}
function baseHeight(w) {
  const p = profileAt(w),
    finish = 1 - smooth(distanceAt(627), distanceAt(630), w);
  return (
    p.grade *
    (0.66 * Math.sin((w * Math.PI * 2) / 4500) +
      0.25 * Math.sin((w * Math.PI * 2) / 2150 + 0.8)) *
    finish
  );
}
const STEP = 8,
  MAX_WORLD = distanceAt(END) + 11000,
  heights = new Float64Array(Math.ceil(MAX_WORLD / STEP) + 3),
  baseHeights = new Float64Array(heights.length);
for (let i = 0; i < heights.length; i++) {
  const w = i * STEP,
    b = baseHeight(w),
    bridge = bridgeAt(w);
  baseHeights[i] = b;
  heights[i] =
    bridge?.style === 'hamanako'
      ? mix(
          b,
          mix(baseHeight(bridge.start), baseHeight(bridge.end), bridge.u) +
            100 * Math.sin(Math.PI * bridge.u),
          smooth(bridge.start, bridge.start + 240, w) *
            (1 - smooth(bridge.end - 240, bridge.end, w)),
        )
      : b + (bridge ? bridge.height : 0);
}
function sample(array, w) {
  w = Math.max(0, w) / STEP;
  const i = Math.min(array.length - 2, Math.floor(w)),
    f = clamp(w - i);
  return mix(array[i], array[i + 1], f);
}
function roadRelief(w, scene) {
  if (!scene?.rise) return 0;
  const phase = Math.PI * clamp((w / RATE - scene.start) / scene.duration);
  return scene.rise * Math.sin(phase) ** 2;
}
const baseHeightAt = (w, choices) =>
  choices?.japan
    ? courseAt(w, choices).height(w)
    : sample(baseHeights, w) +
      roadRelief(w, choices && atTime(w / RATE, choices));
function heightAt(w, choices) {
  if (choices?.japan) return courseAt(w, choices).height(w);
  const scene = choices && atTime(w / RATE, choices);
  // Two branches may both cross rivers, but their decks need not coincide.
  if (scene && scene !== SCENES[scene.index])
    return (
      sample(baseHeights, w) +
      roadRelief(w, scene) +
      (bridgeAt(w, choices)?.height ?? 0)
    );
  return sample(heights, w) + roadRelief(w, scene);
}
function shipAt(t) {
  return BOAT.state(t).weight;
}
const streets = new WeakMap();
function street(scene) {
  if (streets.has(scene)) return streets.get(scene);
  const points = localRoad(scene.name);
  if (!points) return;
  const start =
    distanceAt(
      Math.max(
        scene.start,
        scene.name === 'ISHIGAKI' ? 704 : scene.name === 'NAHA' ? 675 : 0,
      ),
    ) + PLAYER_Z;
  const end =
    distanceAt(
      Math.min(
        scene.end,
        scene.name === 'KAGOSHIMA' ? 630 : scene.name === 'NAHA' ? 678 : END,
      ),
    ) + PLAYER_Z;
  const road = { start, end, lateral: drivingCourse(points, start, end) };
  streets.set(scene, road);
  return road;
}
function lateralAt(travel, z, choices) {
  if (choices?.japan)
    return courseAt(travel + PLAYER_Z, choices).lateral(travel, z);
  const { start, end, lateral } = NAV.tokyoRoads;
  const here = travel + PLAYER_Z;
  if (here > start && here < end) {
    const weight =
      smooth(start, start + RATE, here) * (1 - smooth(end - RATE, end, here));
    const mapped = lateral(travel, z, choices);
    return weight === 1
      ? mapped
      : mix(arcadeLateral(travel, z, choices), mapped, weight);
  }
  const scene = sceneAt(here / RATE, choices);
  const road = NAV.cityRoads.get(scene.name) ?? street(scene);
  if (road && here >= road.start && here <= road.end) {
    const weight =
      smooth(road.start, road.start + RATE, here) *
      (1 - smooth(road.end - RATE, road.end, here));
    const mapped =
      road.lateral(travel, z) +
      (streets.has(scene) ? NAV.turnOffset(travel, z, choices) : 0);
    return weight === 1
      ? mapped
      : mix(arcadeLateral(travel, z, choices), mapped, weight);
  }
  return arcadeLateral(travel, z, choices);
}
function arcadeLateral(travel, z, choices) {
  const anchor = travel + PLAYER_Z,
    w = travel + z;
  const centre = (x) => {
    const scene = atTime(x / RATE, choices),
      u = clamp((x / RATE - scene.start) / scene.duration);
    const street = cityProfile(scene.name),
      local = street.bend * Math.sin(u * Math.PI * street.waves);
    return (
      22000 * Math.sin(x / 2200) +
      5300 * Math.sin(x / 850 + 0.4) +
      local * Math.sin(Math.PI * u) ** 2
    );
  };
  const heading = (centre(anchor + 1) - centre(anchor - 1)) / 2;
  const raw =
    ((centre(w) - centre(anchor) - heading * (z - PLAYER_Z)) * 22) / z;
  const factor = 1 + (0.3 * profileAt(travel).grade) / 1450;
  const finish =
    (1 - smooth(distanceAt(704), distanceAt(712), travel)) *
    (1 - smooth(distanceAt(627), distanceAt(630), travel));
  return (
    (145 * Math.tanh((raw * factor) / 145) +
      NAV.turnOffset(travel, z, choices)) *
    finish
  );
}
function camera(travel, bend, choices) {
  const slope =
    (heightAt(travel + 35, choices) - heightAt(travel - 35, choices)) / 70;
  let horizon = 105 + clamp(slope * 11, -25, 25),
    camHeight =
      heightAt(travel + PLAYER_Z, choices) + ((268 - horizon) * PLAYER_Z) / 22;
  const minHeight = heightAt(travel, choices) + 105;
  if (camHeight < minHeight) {
    camHeight = minHeight;
    horizon =
      268 -
      ((camHeight - heightAt(travel + PLAYER_Z, choices)) * 22) / PLAYER_Z;
  }
  return { horizon: clamp(horizon, 43, 151), camHeight, bend, slope };
}
function point(z, m, outside = false) {
  const scale = 22 / z,
    world = m.travel + z,
    p = m.japan || m.entering ? m.profile : profileAt(world, m.routeChoices),
    height = m.japan
      ? m.japan.height(world)
      : outside
        ? baseHeightAt(world, m.routeChoices)
        : heightAt(world, m.routeChoices);
  return {
    z,
    world,
    p: scale,
    scale,
    city: p.urban,
    profile: p,
    center:
      160 +
      (m.japan
        ? m.japan.lateral(m.travel, z)
        : lateralAt(m.travel, z, m.routeChoices)) -
      (m.cameraOffset || 0),
    half: p.width * scale,
    y: m.horizon + (m.camHeight - height) * scale,
  };
}
function roadFrame(z, m) {
  const p = point(z, m),
    d = Math.max(1, z * 0.008),
    a = point(Math.max(3, z - d), m),
    b = point(z + d, m),
    x = (p.center - 160) / p.scale,
    slope =
      ((b.center - 160) / b.scale - (a.center - 160) / a.scale) / (b.z - a.z),
    len = Math.hypot(slope, 1);
  return {
    p,
    x,
    z,
    y: m.japan
      ? m.japan.height(m.travel + z)
      : heightAt(m.travel + z, m.routeChoices),
    forward: { x: slope / len, z: 1 / len },
  };
}
function geometry(m) {
  const nodes = [];
  for (let i = 0; i < 400; i++) nodes.push(point(8 / (1 - i / 400), m));
  for (const z of [4000, 6000, 8000]) nodes.push(point(z, m));
  let roadClip = 282,
    landClip = 282;
  for (const n of nodes) {
    n.clipRoad = roadClip;
    n.clipLand = landClip;
    roadClip = Math.min(roadClip, n.y);
    const bridge = m.japan
      ? m.japan.bridgeAt(n.world)
      : bridgeAt(n.world, m.routeChoices);
    if (!bridge) landClip = Math.min(landClip, n.y);
  }
  const rows = new Array(282);
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i],
      b = nodes[i + 1];
    if (b.y >= a.y) continue;
    const top = Math.max(32, Math.ceil(b.y)),
      bottom = Math.min(281, Math.floor(a.y), Math.floor(a.clipRoad));
    for (let y = top; y <= bottom; y++)
      if (!rows[y]) {
        const q = clamp((y - b.y) / (a.y - b.y)),
          inv = mix(1 / b.z, 1 / a.z, q),
          z = 1 / inv,
          p =
            m.japan || m.entering
              ? m.profile
              : profileAt(m.travel + z, m.routeChoices);
        rows[y] = {
          y,
          z,
          world: m.travel + z,
          p: 22 / z,
          scale: 22 / z,
          center: mix(b.center, a.center, q),
          half: mix(b.half, a.half, q),
          profile: p,
          city: p.urban,
        };
      }
  }
  function clipAt(z, outside = false) {
    let lo = 0,
      hi = nodes.length - 1;
    while (lo < hi) {
      const i = Math.ceil((lo + hi) / 2);
      if (nodes[i].z <= z) lo = i;
      else hi = i - 1;
    }
    return outside ? nodes[lo].clipLand : nodes[lo].clipRoad;
  }
  return { nodes, rows, clipAt, minY: Math.min(...nodes.map((n) => n.y)) };
}
export {
  SCENES,
  RATE,
  PLAYER_Z,
  END,
  clamp,
  smooth,
  mix,
  distanceAt,
  atTime,
  profileAtTime,
  profileAt,
  bridgeAt,
  heightAt,
  baseHeightAt,
  shipAt,
  lateralAt,
  camera,
  point,
  geometry,
  roadFrame,
  NAV,
  BOAT,
};
