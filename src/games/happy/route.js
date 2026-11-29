import * as dep0 from './navigation.js';
import * as dep1 from './boat.js';
import dep2 from './timing.json' with { type: 'json' };
const timing = dep2;
const NAV = dep0,
  BOAT = dep1;
const RATE = 96 / timing.period,
  END = 718,
  PLAYER_Z = (22 * 176) / (268 - 105);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, t) => {
  const q = clamp((t - a) / (b - a));
  return q * q * (3 - 2 * q);
};
const mix = (a, b, t) => a + (b - a) * t;
const data = [
  ['NAKANO', 'local', 130, 0.5, null, 0, 'hills'],
  ['SHINJUKU', 'city', 190, 1, null, 0, 'hills'],
  ['YOKOHAMA', 'city', 210, 0.9, 'flyover', 0, 'hills'],
  ['ODAWARA', 'coast', 430, 0.25, null, 1, 'hills'],
  ['HAKONE', 'mountain', 1450, 0.05, null, 0, 'mountains'],
  ['MISHIMA', 'country', 640, 0.2, null, 0, 'mountains'],
  ['SHIZUOKA', 'coast', 260, 0.55, 'river', 1, 'mountains'],
  ['HAMAMATSU', 'country', 310, 0.2, 'viaduct', 1, 'hills'],
  ['TOYOHASHI', 'country', 690, 0.1, null, 0, 'hills'],
  ['NAGOYA', 'city', 230, 1, 'flyover', 0, 'hills'],
  ['KYOTO', 'traditional', 340, 0.35, 'river', 0, 'hills'],
  ['OSAKA', 'city', 230, 1, 'flyover', 0, 'hills'],
  ['KOBE', 'coast', 380, 0.75, 'flyover', 0, 'hills'],
  ['HIMEJI', 'traditional', 410, 0.25, null, 0, 'hills'],
  ['OKAYAMA', 'country', 490, 0.25, 'river', 0, 'hills'],
  ['HIROSHIMA', 'city', 280, 0.8, 'river', 1, 'hills'],
  ['IWAKUNI', 'country', 720, 0.15, 'arch', 0, 'mountains'],
  ['SHIMONOSEKI', 'coast', 310, 0.5, 'suspension', 1, 'bay'],
  ['KITAKYUSHU', 'city', 260, 0.8, 'flyover', 1, 'bay'],
  ['FUKUOKA', 'city', 240, 0.85, null, 0, 'hills'],
  ['KUMAMOTO', 'country', 800, 0.3, null, 0, 'mountains'],
  ['KAGOSHIMA', 'coast', 510, 0.4, null, 1, 'bay'],
  ['NAHA', 'tropical', 140, 0.4, null, 1, 'islands'],
  ['ISHIGAKI', 'tropical', 100, 0.08, null, 1, 'islands'],
];
const SCENES = data.map((s, i) => ({
  index: i,
  start: i * 30,
  end: Math.min(END, (i + 1) * 30),
  name: s[0],
  type: s[1],
  grade: s[2],
  urban: s[3],
  bridge: s[4],
  shore: s[5],
  landscape: s[6],
  width: s[1] === 'mountain' ? 132 : s[1] === 'city' ? 150 : 140,
}));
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
function atTime(t) {
  return SCENES[clamp(Math.floor(t / 30), 0, SCENES.length - 1)];
}
function profileAtTime(t) {
  t = clamp(t, 0, END);
  const scene = atTime(t);
  let from = scene,
    to = scene,
    v = 0;
  if (scene.index > 0 && t < scene.start + 2) {
    from = SCENES[scene.index - 1];
    to = scene;
    v = smooth(scene.start - 2, scene.start + 2, t);
  } else if (scene.index < 23 && t > scene.end - 2) {
    to = SCENES[scene.index + 1];
    v = smooth(scene.end - 2, scene.end + 2, t);
  }
  const inland = 1 - smooth(77, 80, t) * (1 - smooth(91, 96, t));
  return {
    scene,
    from,
    to,
    mix: v,
    grade: mix(from.grade, to.grade, v),
    urban: mix(from.urban, to.urban, v),
    width: mix(from.width, to.width, v),
    shore: mix(from.shore, to.shore, v) * inland,
  };
}
const profileAt = (w) => profileAtTime(w / RATE);
function bridgeAt(w) {
  const s = atTime(w / RATE);
  if (!s.bridge) return null;
  const start = distanceAt(s.start + 4),
    end = distanceAt(s.name === 'YOKOHAMA' ? 78 : s.end - 3);
  if (w < start || w > end) return null;
  return {
    scene: s,
    kind: s.bridge,
    start,
    end,
    u: (w - start) / (end - start),
    height:
      480 * smooth(start, start + 650, w) * (1 - smooth(end - 650, end, w)),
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
  heights[i] = b + (bridge ? bridge.height : 0);
}
function sample(array, w) {
  w = Math.max(0, w) / STEP;
  const i = Math.min(array.length - 2, Math.floor(w)),
    f = clamp(w - i);
  return mix(array[i], array[i + 1], f);
}
const heightAt = (w) => sample(heights, w),
  baseHeightAt = (w) => sample(baseHeights, w);
function shipAt(t) {
  return BOAT.state(t).weight;
}
NAV.configure(distanceAt, PLAYER_Z);
function lateralAt(travel, z) {
  const anchor = travel + PLAYER_Z,
    w = travel + z;
  const centre = (x) =>
    22000 * Math.sin(x / 2200) + 5300 * Math.sin(x / 850 + 0.4);
  const heading =
    10 * Math.cos(anchor / 2200) + (5300 / 850) * Math.cos(anchor / 850 + 0.4);
  const raw =
    ((centre(w) - centre(anchor) - heading * (z - PLAYER_Z)) * 22) / z;
  const factor = 1 + (0.3 * profileAt(travel).grade) / 1450;
  const finish =
    (1 - smooth(distanceAt(704), distanceAt(712), travel)) *
    (1 - smooth(distanceAt(627), distanceAt(630), travel));
  return (
    (145 * Math.tanh((raw * factor) / 145) + NAV.turnOffset(travel, z)) * finish
  );
}
function camera(travel, bend) {
  const slope = (heightAt(travel + 35) - heightAt(travel - 35)) / 70;
  let horizon = 105 + clamp(slope * 11, -25, 25),
    camHeight = heightAt(travel + PLAYER_Z) + ((268 - horizon) * PLAYER_Z) / 22;
  const minHeight = heightAt(travel) + 105;
  if (camHeight < minHeight) {
    camHeight = minHeight;
    horizon = 268 - ((camHeight - heightAt(travel + PLAYER_Z)) * 22) / PLAYER_Z;
  }
  return { horizon: clamp(horizon, 43, 151), camHeight, bend, slope };
}
function point(z, m, outside = false) {
  const scale = 22 / z,
    world = m.travel + z,
    p = profileAt(world),
    height = outside ? baseHeightAt(world) : heightAt(world);
  return {
    z,
    world,
    p: scale,
    scale,
    city: p.urban,
    profile: p,
    center: 160 + lateralAt(m.travel, z) - (m.cameraOffset || 0),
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
    y: heightAt(m.travel + z),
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
    if (!bridgeAt(n.world)) landClip = Math.min(landClip, n.y);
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
          p = profileAt(m.travel + z);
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
