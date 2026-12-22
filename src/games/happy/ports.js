import * as dep0 from './boat.js';
import * as dep1 from './markings.js';
const B = dep0;
const MARK = dep1;
const F = 60,
  H = 40,
  CHASE_Z = (F * H) / (268 - 105),
  ROAD_HALF = (((140 * 22) / ((22 * 176) / (268 - 105))) * CHASE_Z) / F,
  CAR_WIDTH = (56 * CHASE_Z) / F;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, t) => {
  const q = clamp((t - a) / (b - a));
  return q * q * (3 - 2 * q);
};
function hermite(a, b, va, vb, t, duration) {
  const q = clamp(t / duration),
    q2 = q * q,
    q3 = q2 * q;
  return (
    (2 * q3 - 3 * q2 + 1) * a +
    (q3 - 2 * q2 + q) * duration * va +
    (-2 * q3 + 3 * q2) * b +
    (q3 - q2) * duration * vb
  );
}
function bezier(a, b, c, d, u) {
  const v = 1 - u;
  return {
    x:
      v * v * v * a.x +
      3 * v * v * u * b.x +
      3 * v * u * u * c.x +
      u * u * u * d.x,
    z:
      v * v * v * a.z +
      3 * v * v * u * b.z +
      3 * v * u * u * c.z +
      u * u * u * d.z,
  };
}
function pathBuilder() {
  const points = [];
  let length = 0;
  return {
    points,
    add(x, z, half = ROAD_HALF) {
      const last = points.at(-1);
      if (last) length += Math.hypot(x - last.x, z - last.z);
      points.push({ x, z, half, s: length });
    },
    get length() {
      return length;
    },
  };
}
function line(p, a, b, widthA = ROAD_HALF, widthB = widthA, step = 8) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step);
  for (let i = p.points.length ? 1 : 0; i <= n; i++) {
    const u = i / n;
    p.add(mix(a.x, b.x, u), mix(a.z, b.z, u), mix(widthA, widthB, u));
  }
}
function curve(p, a, b, c, d, widthA, widthB) {
  for (let i = 1; i <= 80; i++) {
    const u = i / 80,
      v = bezier(a, b, c, d, u);
    p.add(v.x, v.z, mix(widthA, widthB, smooth(0.15, 0.9, u)));
  }
}
const ORIGINS = new Map(),
  DESTINATIONS = new Map();
const NAHA_OFFSET = {
  x:
    B.LEGS[0].endX -
    175 * (B.LEGS[1].start - B.LEGS[0].exit) +
    B.LEGS[1].startX,
  z: 108,
};
for (const leg of B.LEGS) {
  const p = pathBuilder();
  line(p, { x: leg.startX, z: -85 }, { x: -240, z: -85 });
  curve(
    p,
    { x: -240, z: -85 },
    { x: -80, z: -85 },
    { x: 0, z: -85 },
    { x: 0, z: -35 },
    ROAD_HALF,
    14,
  );
  const rampStart = p.length;
  line(p, { x: 0, z: -35 }, { x: 0, z: 0 }, 14, 14, 3);
  const stern = p.length;
  line(p, { x: 0, z: 0 }, { x: 0, z: 58 }, 14, 14, 3);
  ORIGINS.set(leg, { points: p.points, length: p.length, stern, rampStart });
  const d = pathBuilder();
  line(d, { x: 0, z: 58 }, { x: 0, z: 125 }, 14, 14, 3);
  line(d, { x: 0, z: 125 }, { x: 0, z: 143 }, 14, 14, 3);
  line(d, { x: 0, z: 143 }, { x: 0, z: 171 }, 14, 14, 3);
  curve(
    d,
    { x: 0, z: 171 },
    { x: 0, z: 238 },
    { x: -110, z: 193 },
    { x: -240, z: 193 },
    14,
    ROAD_HALF,
  );
  const join = d.length;
  line(d, { x: -240, z: 193 }, { x: leg.endX, z: 193 });
  DESTINATIONS.set(leg, { points: d.points, length: d.length, join });
}
function poseAt(path, s) {
  s = clamp(s, 0, path.length);
  let a = 0,
    b = path.points.length - 1;
  while (a + 1 < b) {
    const i = (a + b) >> 1;
    if (path.points[i].s < s) a = i;
    else b = i;
  }
  const p = path.points[a],
    q = path.points[b],
    u = clamp((s - p.s) / (q.s - p.s || 1)),
    heading = (i) => {
      const before = path.points[Math.max(0, i - 1)],
        after = path.points[Math.min(path.points.length - 1, i + 1)],
        dx = after.x - before.x,
        dz = after.z - before.z,
        l = Math.hypot(dx, dz) || 1;
      return { x: dx / l, z: dz / l };
    },
    h0 = heading(a),
    h1 = heading(b);
  return {
    x: mix(p.x, q.x, u),
    z: mix(p.z, q.z, u),
    half: mix(p.half, q.half, u),
    yaw: Math.atan2(mix(h0.x, h1.x, u), mix(h0.z, h1.z, u)),
  };
}
const roadPaths = new Map(),
  arterial = [];
for (let x = -5000; x <= 5000; x += 16)
  arterial.push({ x, z: 0, s: x, half: ROAD_HALF });
const mirroredArterial = arterial.map((p) => ({
  ...p,
  s: NAHA_OFFSET.x - p.x,
}));
for (const leg of B.LEGS) {
  const origin = ORIGINS.get(leg).points.filter(
      (p) => p.x >= -240 - 0.001 && p.z <= -35 + 0.001,
    ),
    destination = DESTINATIONS.get(leg).points.filter(
      (p) => p.s <= DESTINATIONS.get(leg).join + 0.001 && p.z >= 143 - 0.001,
    );
  roadPaths.set(leg, { origin, destination });
}
const nextNaha = roadPaths.get(B.LEGS[1]).origin.map((p) => ({
  ...p,
  x: NAHA_OFFSET.x - p.x,
  z: NAHA_OFFSET.z - p.z,
}));
const BEACH = {
  start: 704,
  turn: 706,
  stop: 710.6,
  orbitStart: 710.3,
  orbitEnd: 713.7,
  exit: [712.65, 712.9],
  exitEnd: [713.35, 713.65],
  exitX: [7.5, -7.5],
  poseX: [4.1, -2.9],
  pose: 715.5,
  settled: 716,
  carX: -1550,
  carZ: 128,
  sideLength: 31.3,
};
// The photo follows the seated pose. This clock never advances the race.
const ARRIVAL_END = BEACH.settled + 4;
const beachPath = pathBuilder();
line(beachPath, { x: B.LEGS[1].endX, z: 193 }, { x: -1115, z: 193 });
const beachTurn = beachPath.length;
curve(
  beachPath,
  { x: -1115, z: 193 },
  { x: -1290, z: 193 },
  { x: -1390, z: 155 },
  { x: -1450, z: 155 },
  ROAD_HALF,
  11,
);
curve(
  beachPath,
  { x: -1450, z: 155 },
  { x: -1490, z: 155 },
  { x: -1500, z: 128 },
  { x: -1530, z: 128 },
  11,
  9,
);
line(
  beachPath,
  { x: -1530, z: 128 },
  { x: BEACH.carX, z: BEACH.carZ },
  9,
  9,
  2,
);
const beachAccess = beachPath.points.filter(
  (p) => p.s >= beachTurn - 0.001 && p.x >= -1525,
);
const sandStart = beachAccess.findIndex((p) => p.x <= -1380),
  pavedBeachAccess = beachAccess.slice(0, sandStart + 1),
  sandBeachAccess = beachAccess.slice(sandStart);
const beachBay = [
  { x: -1515, z: 128, half: 9 },
  { x: -1572, z: 128, half: 9 },
];
const beachScenery = [
  {
    type: 'prop',
    x: BEACH.carX + 90,
    z: 130,
    family: 'tropical',
    kind: 0,
    width: 22,
    clearance: 16,
  },
  {
    type: 'prop',
    x: BEACH.carX + 65,
    z: 121,
    family: 'tropical',
    kind: 3,
    width: 26,
    clearance: 20,
  },
  {
    type: 'prop',
    x: BEACH.carX - 35,
    z: 117,
    family: 'tropical',
    kind: 0,
    width: 24,
    clearance: 16,
  },
  {
    type: 'prop',
    x: BEACH.carX + 75,
    z: 130,
    family: 'tropical',
    kind: 3,
    width: 23,
    clearance: 16,
  },
  {
    type: 'beach-lantern',
    x: BEACH.carX + 80,
    z: 123,
    width: 5,
    clearance: 12,
  },
  {
    type: 'beach-lantern',
    x: BEACH.carX - 46,
    z: 116,
    width: 5,
    clearance: 12,
  },
];
const beachShore = [
  { x: -900, z: 143 },
  { x: -1130, z: 130 },
  { x: -1320, z: 104 },
  { x: -1430, z: 106 },
  { x: -1510, z: 114 },
  { x: -1600, z: 106 },
  { x: -1740, z: 99 },
  { x: -2100, z: 108 },
  { x: -2600, z: 121 },
  { x: -3100, z: 143 },
];
function beachShoreAt(x) {
  for (let i = 0; i < beachShore.length - 1; i++) {
    const a = beachShore[i],
      b = beachShore[i + 1];
    if (x <= a.x && x >= b.x) {
      const u = (a.x - x) / (a.x - b.x);
      return mix(a.z, b.z, smooth(0, 1, u));
    }
  }
  return 143;
}
function beachDistance(t) {
  if (t <= BEACH.turn) return Math.max(0, t - BEACH.start) * 175;
  return hermite(
    beachTurn,
    beachPath.length,
    175,
    0,
    t - BEACH.turn,
    BEACH.stop - BEACH.turn,
  );
}
function beachAt(t) {
  const distance = beachDistance(t),
    car = poseAt(beachPath, distance),
    u = smooth(BEACH.orbitStart, BEACH.orbitEnd, t),
    // Follow the two of them out of the cockpit as the orbit finishes.
    close = smooth(BEACH.stop + 1.5, BEACH.pose, t),
    radius = mix(CHASE_Z, (F * BEACH.sideLength) / (76 * (1 + close)), u),
    yaw = car.yaw - (u * Math.PI) / 2,
    lateral = (mix(84, 12, close) * u * radius) / F;
  const cam = {
    x: car.x - Math.sin(yaw) * radius - Math.cos(yaw) * lateral,
    z: car.z - Math.cos(yaw) * radius + Math.sin(yaw) * lateral,
    yaw,
  };
  const eyeHeight = ((268 - 8 * u - 105) * radius) / F,
    dt = 0.002,
    velocity =
      t >= BEACH.stop
        ? 0
        : (beachDistance(t + dt) -
            beachDistance(Math.max(BEACH.start, t - dt))) /
          (t - dt < BEACH.start ? dt : 2 * dt);
  const actors = [0, 1].map((who) => {
    const exit = smooth(BEACH.exit[who], BEACH.exitEnd[who], t),
      walk = smooth(BEACH.exitEnd[who], BEACH.pose - 0.1 + who * 0.05, t),
      seat = who === 0 ? 5.5 : 0.3,
      out = BEACH.exitX[who],
      target = BEACH.poseX[who];
    return {
      who,
      exit,
      walk,
      x: car.x + mix(mix(seat, out, exit), target, walk),
      z: car.z + 0.3 + Math.sin(Math.PI * walk) * 0.7,
      y: 0,
      height: 18.5,
    };
  });
  return {
    car,
    cam,
    eyeHeight,
    velocity: Math.max(0, velocity),
    distance,
    orbit: u,
    side: smooth(710.6, 712.6, t),
    pose: smooth(BEACH.pose, BEACH.settled, t),
    doors: smooth(712.2, 712.65, t) * (1 - smooth(713.65, 714.1, t)),
    actors,
  };
}
// The regional roads already reach the two terminals. In the ferry's local
// frame their final and initial tangents run through the stern and bow.
const approach = pathBuilder();
const departure = pathBuilder();
const exitZ = 58 + DESTINATIONS.get(B.LEGS[0]).join;
line(approach, { x: 0, z: -450 }, { x: 0, z: -235 });
line(approach, { x: 0, z: -235 }, { x: 0, z: -35 }, ROAD_HALF, 14);
line(departure, { x: 0, z: 143 }, { x: 0, z: 343 }, 14, ROAD_HALF);
line(departure, { x: 0, z: 343 }, { x: 0, z: exitZ });

function roadNetwork(view) {
  if (view.voyage)
    return [
      MARK.road('origin-access', approach.points, view.originShift),
      MARK.road('destination-access', departure.points, view.shore - 143),
    ];
  const p = roadPaths.get(view.leg),
    roads = [
      MARK.road(
        'origin-coast',
        view.leg.origin === 'NAHA' ? mirroredArterial : arterial,
        -85 + view.originShift,
      ),
      MARK.road('origin-access', p.origin, view.originShift),
      MARK.road('destination-coast', arterial, view.shore + 50),
      MARK.road('destination-access', p.destination, view.shore - 143),
    ];
  if (view.leg.destination === 'NAHA')
    roads.push(MARK.road('next-access', nextNaha, view.shore - 143));
  if (view.leg.destination === 'ISHIGAKI') {
    roads.push(MARK.road('beach-access', pavedBeachAccess, view.shore - 143));
    roads.push({
      ...MARK.road('beach-trail', sandBeachAccess, view.shore - 143),
      surface: 27,
      marks: false,
      border: false,
    });
    roads.push({
      ...MARK.road('beach-bay', beachBay, view.shore - 143),
      surface: 27,
      marks: false,
      border: false,
    });
  }
  return roads;
}
function portSigns(view) {
  if (view.voyage) return [];
  const signs = [
    {
      type: 'sign',
      x: -220,
      z: -42 + view.originShift,
      label: 'PORT',
      yaw: Math.PI / 2,
    },
    {
      type: 'sign',
      x: -24,
      z: view.shore + 7,
      label: view.leg.destination === 'ISHIGAKI' ? 'P79' : 'R58',
      yaw: 0,
      panelOffset: -8,
    },
  ];
  if (view.leg.destination === 'NAHA')
    signs.push({
      type: 'sign',
      x: NAHA_OFFSET.x + 220,
      z: view.shore - 143 + NAHA_OFFSET.z + 42,
      label: 'PORT',
      yaw: -Math.PI / 2,
    });
  return signs;
}
function carDistance(b, t) {
  const l = b.leg,
    o = ORIGINS.get(l),
    d = DESTINATIONS.get(l);
  if (t < l.board)
    return hermite(0, o.stern, 175, 25, t - l.start, l.board - l.start);
  if (t < l.park)
    return hermite(o.stern, o.length, 25, 0, t - l.board, l.park - l.board);
  if (t < l.unload) return o.length;
  if (t < l.end)
    return hermite(0, d.join, 0, 175, t - l.unload, l.end - l.unload);
  return mix(d.join, d.length, clamp((t - l.end) / (l.exit - l.end)));
}
function outroDistance(t) {
  return beachDistance(t);
}
function filmTravel(b, t) {
  const l = b.leg,
    o = ORIGINS.get(l),
    d = DESTINATIONS.get(l),
    first = B.LEGS[0],
    offset =
      l.origin === 'NAHA'
        ? ORIGINS.get(first).length +
          first.totalDistance * 16 +
          DESTINATIONS.get(first).length +
          175 * (l.start - first.exit)
        : 0;
  if (b.outro)
    return (
      offset + o.length + l.totalDistance * 16 + d.length + outroDistance(t)
    );
  if (b.link)
    return o.length + l.totalDistance * 16 + d.length + 175 * (t - l.exit);
  if (t < l.park) return offset + carDistance(b, t);
  if (t < l.unload) return offset + o.length + b.distance * 16;
  return offset + o.length + l.totalDistance * 16 + carDistance(b, t);
}
function playableView(view, player, t) {
  if (!player) return view;
  view.voyage = player.voyage;
  const { leg } = view;
  if (t >= leg.helm && t < leg.dock) {
    view.navigation = { x: player.lane * 22, yaw: player.boatYaw || 0 };
  } else if (
    view.b.carOccupied &&
    (t < leg.park || t >= leg.unload) &&
    !(view.ending?.orbit > 0)
  ) {
    // The quay narrows to a single ramp. Keep both wheels inside the
    // rails, then ease into the centre of the bay before the crew gets out.
    const width = view.car.half;
    const travel =
      t < leg.park
        ? Math.min((width * 2) / 3, width - CAR_WIDTH / 2 - 0.5) *
          (1 - smooth(leg.park - 1, leg.park, t))
        : (width * 2) / 3;
    const lateral = travel * player.lane,
      shift =
        (Math.sign(player.cameraLane || 0) *
          Math.max(0, Math.abs(player.cameraLane || 0) - 1) *
          72 *
          CHASE_Z) /
        F;
    view.car = {
      ...view.car,
      x: view.car.x + Math.cos(view.car.yaw) * lateral,
      z: view.car.z - Math.sin(view.car.yaw) * lateral,
    };
    view.cam = {
      ...view.cam,
      x: view.cam.x + Math.cos(view.cam.yaw) * shift,
      z: view.cam.z - Math.sin(view.cam.yaw) * shift,
    };
    view.steer += player.velocity * 0.05;
    if (player.control === 'car') view.velocity *= player.speed / 340;
  }
  return view;
}
function viewAt(t, player) {
  const b = B.state(t);
  if (!b.active) return null;
  const l = b.leg,
    o = ORIGINS.get(l),
    d = DESTINATIONS.get(l),
    unloading = t >= l.unload;
  if (b.outro) {
    const ending = beachAt(t);
    return playableView(
      {
        b,
        leg: l,
        car: ending.car,
        cam: ending.cam,
        eyeHeight: ending.eyeHeight,
        ending,
        origin: o,
        destination: d,
        originShift: -b.distance * 16,
        shore: 143,
        waterFlow: filmTravel(b, t),
        steer:
          poseAt(beachPath, ending.distance + 2).yaw -
          poseAt(beachPath, ending.distance - 2).yaw,
        velocity: ending.velocity,
        horizon: 105,
      },
      player,
      t,
    );
  }
  const s = carDistance(b, t);
  let car = b.outro
    ? {
        x: l.endX - outroDistance(t),
        z: 193,
        half: ROAD_HALF,
        yaw: -Math.PI / 2,
      }
    : b.link
      ? {
          x: l.endX - 175 * (t - l.exit),
          z: 193,
          half: ROAD_HALF,
          yaw: -Math.PI / 2,
        }
      : unloading
        ? poseAt(d, s)
        : t < l.park
          ? poseAt(o, s)
          : { x: 0, z: 58, half: 14, yaw: 0 };
  if (player?.voyage) {
    const z = unloading ? 58 + s : s - o.stern;
    const half = mix(
      14,
      ROAD_HALF,
      clamp((unloading ? z - 143 : -35 - z) / 200),
    );
    car = { x: 0, z, half, yaw: 0 };
  }
  const chase = {
    x: car.x - Math.sin(car.yaw) * CHASE_Z,
    z: car.z - Math.cos(car.yaw) * CHASE_Z,
    yaw: car.yaw,
  };
  let cam;
  if (t < l.park) cam = chase;
  else if (t < l.helm) {
    const u = smooth(l.park, l.helm, t);
    cam = { x: 12.5 * u, z: mix(58 - CHASE_Z, 24, u), yaw: 0 };
  } else if (!unloading) cam = { x: 12.5, z: 24, yaw: 0 };
  else {
    const u = smooth(l.unload, l.unload + 1.25, t);
    cam = {
      x: mix(12.5, chase.x, u),
      z: mix(24, chase.z, u),
      yaw: chase.yaw * u,
    };
  }
  const dt = 0.002,
    ta = Math.max(unloading ? l.unload : l.start, t - dt),
    tb = Math.min(l.exit - 0.000001, t + dt),
    velocity =
      t < l.park || unloading
        ? (carDistance(b, tb) - carDistance(b, ta)) / (tb - ta)
        : 0;
  const path = unloading ? d : o,
    at0 = poseAt(path, s - 2).yaw,
    at1 = poseAt(path, s + 2).yaw,
    steer = Math.atan2(Math.sin(at1 - at0), Math.cos(at1 - at0));
  const originShift = -b.distance * 16,
    shore = 143 + (l.totalDistance - b.distance) * 16;
  return playableView(
    {
      b,
      leg: l,
      car,
      cam,
      origin: o,
      destination: d,
      originShift,
      shore,
      roadStart: shore - 143 + exitZ,
      waterFlow: filmTravel(b, t),
      steer: player?.voyage || b.link || b.outro ? 0 : steer,
      velocity: b.outro
        ? 175 * (1 - clamp((t - 708) / 4))
        : b.link
          ? 175
          : Math.max(0, velocity),
      horizon: 105,
    },
    player,
    t,
  );
}
function cameraPoint(point, view) {
  let x = point.x,
    z = point.z;
  if (view.worldSpace && view.navigation) {
    const { x: offset, yaw } = view.navigation,
      dx = x - offset;
    x = dx * Math.cos(yaw) - z * Math.sin(yaw);
    z = dx * Math.sin(yaw) + z * Math.cos(yaw);
  }
  const dx = x - view.cam.x,
    dz = z - view.cam.z,
    s = Math.sin(view.cam.yaw),
    c = Math.cos(view.cam.yaw);
  return { x: dx * c - dz * s, z: dx * s + dz * c, y: point.y || 0 };
}
function worldCamera(view) {
  if (!view.worldSpace || !view.navigation) return view.cam;
  const { x, yaw } = view.navigation,
    s = Math.sin(yaw),
    c = Math.cos(yaw);
  return {
    x: x + view.cam.x * c + view.cam.z * s,
    z: -view.cam.x * s + view.cam.z * c,
    yaw: view.cam.yaw + yaw,
  };
}
function projectCamera(p, view) {
  const scale = F / p.z;
  return {
    x: 160 + p.x * scale,
    y: view.horizon + ((view.eyeHeight ?? H) - p.y) * scale,
    z: p.z,
    scale,
  };
}
function project(point, view) {
  const p = cameraPoint(point, view);
  return p.z > 1.5 ? projectCamera(p, view) : null;
}
function clipNear(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      ain = a.z >= 1.5,
      bin = b.z >= 1.5;
    if (ain) out.push(a);
    if (ain !== bin) {
      const u = (1.5 - a.z) / (b.z - a.z);
      out.push({ x: mix(a.x, b.x, u), y: mix(a.y, b.y, u), z: 1.5 });
    }
  }
  return out;
}
function polygon(points, view) {
  return clipNear(points.map((p) => cameraPoint(p, view))).map((p) =>
    projectCamera(p, view),
  );
}
function wheelAndCrew(view) {
  return {
    driver: { x: 16, z: 39, yaw: 0 },
    companion: { x: 9, z: 39, yaw: 0 },
    wheel: { x: 16, z: 40, y: 5.8 },
    console: { x: 16, z: 43, y: 5, left: 9, right: 23 },
    car: view.car,
  };
}
export {
  F,
  H,
  CHASE_Z,
  ROAD_HALF,
  CAR_WIDTH,
  NAHA_OFFSET,
  ORIGINS,
  DESTINATIONS,
  clamp,
  mix,
  smooth,
  hermite,
  poseAt,
  viewAt,
  project,
  polygon,
  cameraPoint,
  worldCamera,
  wheelAndCrew,
  carDistance,
  outroDistance,
  roadNetwork,
  portSigns,
  BEACH,
  ARRIVAL_END,
  beachPath,
  beachShore,
  beachShoreAt,
  beachAt,
  beachScenery,
};
