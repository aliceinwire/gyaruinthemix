import { ports, roadLink, roadPosition, roadTime } from './road-links.js';
import { drawRoadMap } from './road-map.js';
import { drawDriveSign, drawExitRow } from './drive-sign.js';
import { createLandmarkSprites } from './landmarks.js';
import { createCityBuildings } from './city-art.js';
import { regionalSprites } from './regional-art.js';
import { propDimensions } from './building-layout.js';
import { createCityScenery, createCityBackdrops } from './city-scenery.js';
import {
  streetMaterial,
  drawStreetRow,
  drawRoadHaze,
  drawWetRoad,
  drawWaterRow,
} from './city-roads.js';
import {
  tunnelAt,
  tunnelAtWorld,
  tunnelCover,
  createTunnelRenderer,
} from './tunnels.js';
import { createCanvas } from './canvas.js';
import {
  createRoadStructures,
  suspensionCableHeight,
  structureSpan,
} from './road-structures.js';
import { cometArt } from './comet-art.js';
import { sprintArt } from './sprint-art.js';
import { projectBody } from './club-project.js';
import { drawShow } from './club-show.js';
import { drawScout } from './club-team.js';
import { drawPit, drawMechanics } from './club-pit.js';
import { drawMeet, meetGate } from './club-meet.js';
import { createCarArt, drawCrown } from './car-evolution.js';
import { assets } from './assets.js';
import { drawTransfer } from './japan-transfer.js';
import { journeyProgress } from './drive-network.js';
import { coverLibrary, coverPainter } from './ending-covers.js';
import { arrivalModel, PHOTO_SIZE } from './arrival-art.js';
import { drawJapanEnding, drawSouvenir } from './japan-art.js';
import { createFinale, overlookAt } from './finale.js';
import {
  connectedRoad,
  japanRoad,
  drawJapanHorizon,
  drawJapanFlurries,
  japanTrees,
  crowdSprites,
} from './japan-road.js';
import { crewMotion, drawCockpitCrew } from './crew.js';
import { shinjuku } from './tokyo-roads.js';
import { rivalSprite } from './rivals.js';
import { rivalFrames } from './rival-art.js';
import { trafficOnRoad } from './traffic.js';
import { visiblePickups } from './simulation.js';
import { crashPose } from './crash.js';
import { CRASH_ART } from './crash-characters.js';
import { drawEndingResults, drawScoreCard } from './ending-results.js';
import { controlAt, vehicleTime, CONTROL_WINDOWS } from './controls.js';
import * as dep0 from './route.js';
import { TOUR_ROADS, sceneForStage } from './itinerary.js';
import { cityProfile } from './city-profiles.js';
import * as dep1 from './markings.js';
import * as dep2 from './panels.js';
import * as dep3 from './signage.js';
import * as dep4 from './ports.js';
import * as dep5 from './occlusion.js';
import * as dep6 from './world.js';
import * as dep7 from './weather.js';
import * as dep8 from './vehicle-lights.js';
import * as dep9 from './marine.js';
import dep10 from './journey.json' with { type: 'json' };
import dep11 from './timing.json' with { type: 'json' };
const SIZE = 320,
  FPS = 50,
  SECONDS = 718,
  HORIZON = 105,
  FLOOR = 281;
const PALETTE = [
  '#110022',
  '#221133',
  '#332244',
  '#443355',
  '#554466',
  '#665577',
  '#776688',
  '#998899',
  '#bbbbaa',
  '#eeeecc',
  '#66bbcc',
  '#111144',
  '#222266',
  '#333399',
  '#5555aa',
  '#7777cc',
  '#9966bb',
  '#aa4488',
  '#bb2266',
  '#dd3388',
  '#ff55aa',
  '#ff88cc',
  '#ffbbdd',
  '#773344',
  '#aa5544',
  '#cc7755',
  '#dd9977',
  '#eebb99',
  '#ffcc88',
  '#ffeeaa',
  '#447755',
  '#669966',
  '#1e2330',
  '#2c3140',
  '#3d4250',
  '#59616a',
  '#78828a',
  '#a1ada6',
  '#d8d2b6',
  '#f1e8c9',
  '#223f38',
  '#315747',
  '#48765a',
  '#608b61',
  '#82a465',
  '#b4b37a',
  '#5c6950',
  '#a4a17b',
  '#21485c',
  '#2c6579',
  '#398599',
  '#55a5ad',
  '#8fc8bd',
  '#273f58',
  '#4a667a',
  '#72909f',
  '#958a91',
  '#b7a0a3',
  '#614c48',
  '#876a58',
  '#b4916c',
  '#d8be91',
  '#8f6a8b',
  '#b88ba8',
];
const RGB = PALETTE.map((s) => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
]);
const LUT = new Uint32Array(4096);
for (let k = 0; k < 4096; k++) {
  const r = (k >> 8) * 17,
    g = ((k >> 4) & 15) * 17,
    b = (k & 15) * 17;
  let best = 0,
    d = Infinity;
  for (let j = 0; j < RGB.length; j++) {
    const p = RGB[j],
      v = (r - p[0]) ** 2 + (g - p[1]) ** 2 + (b - p[2]) ** 2;
    if (v < d) {
      d = v;
      best = j;
    }
  }
  const p = RGB[best];
  LUT[k] = (p[0] | (p[1] << 8) | (p[2] << 16) | (255 << 24)) >>> 0;
}
const GLYPHS = {
  A: '01110/10001/10001/11111/10001/10001/10001',
  B: '11110/10001/10001/11110/10001/10001/11110',
  C: '01111/10000/10000/10000/10000/10000/01111',
  D: '11110/10001/10001/10001/10001/10001/11110',
  E: '11111/10000/10000/11110/10000/10000/11111',
  F: '11111/10000/10000/11110/10000/10000/10000',
  G: '01111/10000/10000/10111/10001/10001/01111',
  H: '10001/10001/10001/11111/10001/10001/10001',
  I: '11111/00100/00100/00100/00100/00100/11111',
  J: '00111/00010/00010/00010/10010/10010/01100',
  K: '10001/10010/10100/11000/10100/10010/10001',
  L: '10000/10000/10000/10000/10000/10000/11111',
  M: '10001/11011/10101/10101/10001/10001/10001',
  N: '10001/11001/10101/10011/10001/10001/10001',
  O: '01110/10001/10001/10001/10001/10001/01110',
  P: '11110/10001/10001/11110/10000/10000/10000',
  Q: '01110/10001/10001/10001/10101/10010/01101',
  R: '11110/10001/10001/11110/10100/10010/10001',
  S: '01111/10000/10000/01110/00001/00001/11110',
  T: '11111/00100/00100/00100/00100/00100/00100',
  U: '10001/10001/10001/10001/10001/10001/01110',
  V: '10001/10001/10001/10001/10001/01010/00100',
  W: '10001/10001/10001/10101/10101/10101/01010',
  X: '10001/10001/01010/00100/01010/10001/10001',
  Y: '10001/10001/01010/00100/00100/00100/00100',
  Z: '11111/00001/00010/00100/01000/10000/11111',
  0: '01110/10001/10011/10101/11001/10001/01110',
  1: '00100/01100/00100/00100/00100/00100/01110',
  2: '01110/10001/00001/00010/00100/01000/11111',
  3: '11110/00001/00001/01110/00001/00001/11110',
  4: '00010/00110/01010/10010/11111/00010/00010',
  5: '11111/10000/10000/11110/00001/00001/11110',
  6: '01110/10000/10000/11110/10001/10001/01110',
  7: '11111/00001/00010/00100/01000/01000/01000',
  8: '01110/10001/10001/01110/10001/10001/01110',
  9: '01110/10001/10001/01111/00001/00001/01110',
  '%': '11001/11010/00010/00100/01000/01011/10011',
  '(': '00010/00100/01000/01000/01000/00100/00010',
  ')': '01000/00100/00010/00010/00010/00100/01000',
  '/': '00001/00010/00010/00100/01000/01000/10000',
  '-': '00000/00000/00000/11111/00000/00000/00000',
  ':': '00000/00100/00100/00000/00100/00100/00000',
  '.': '00000/00000/00000/00000/00000/00110/00110',
  ' ': '00000/00000/00000/00000/00000/00000/00000',
};
const smooth = (a, b, v) => {
  const q = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return q * q * (3 - 2 * q);
};

function text(ctx, s, x, y, color = 9, scale = 1) {
  ctx.fillStyle = PALETTE[color];
  for (const ch of s.toUpperCase()) {
    const g = (GLYPHS[ch] || GLYPHS[' ']).split('/');
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 5; c++)
        if (g[r][c] === '1')
          ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
    x += 6 * scale;
  }
}
// The score sheet uses the same column widths as the road HUD, with
// full-resolution type for the poster and PNG.
function scoreText(ctx, value, x, y, color = 9, scale = 1) {
  ctx.save();
  ctx.font = 'bold ' + 10 * scale + 'px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE[color];
  if (color === 29 && scale > 1) {
    const gradient = ctx.createLinearGradient(0, y, 0, y + scale * 7);
    gradient.addColorStop(0, '#fff8d7');
    gradient.addColorStop(0.5, '#ffd898');
    gradient.addColorStop(0.55, '#ff935d');
    gradient.addColorStop(1, '#ffebaa');
    ctx.fillStyle = gradient;
  }
  const width = (6 * value.length - 1) * scale;
  ctx.fillText(value, x + width / 2, y + 3.5 * scale, width);
  ctx.restore();
}
const R = dep0;
const NAV = R.NAV,
  BOAT = R.BOAT;
const MARK = dep1,
  PANELS = dep2;
const SIGNAGE = dep3;
const PORTS = dep4,
  { createRoadOcclusion } = dep5;
const WORLD = dep6;
const PLAYER_WIDTH = 56,
  PLAYER_Y = 268,
  VIEW_DEPTH = 22;
const { weatherAt, DEFINITIONS: WEATHER_DEFINITIONS, WEATHER_SEGMENTS } = dep7;
const JOURNEY = dep10;
const TIMING = dep11;
const TAU = Math.PI * 2;
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
function envelope(values, t) {
  const u = Math.max(0, t / TIMING.hopSeconds),
    i = Math.floor(u),
    f = u - i;
  return (
    (values[Math.min(i, values.length - 1)] || 0) * (1 - f) +
    (values[Math.min(i + 1, values.length - 1)] || 0) * f
  );
}
function music(t) {
  const beat = (t - TIMING.offset) / TIMING.period,
    events = TIMING.strongOnsets;
  let lo = 0,
    hi = events.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (events[m] <= t) lo = m + 1;
    else hi = m;
  }
  const elapsed = lo > 0 ? t - events[lo - 1] : 10;
  return {
    musicTime: t,
    beat,
    pulse: Math.exp(-elapsed * 17),
    bass: envelope(TIMING.bass, t),
    percussion: envelope(TIMING.percussion, t),
  };
}
const BORDER_LEVELS = new Float32Array(SECONDS * FPS + 1);
for (let n = 1; n < BORDER_LEVELS.length; n++) {
  const target = envelope(TIMING.bass, n / FPS),
    previous = BORDER_LEVELS[n - 1],
    tau = target > previous ? 0.9 : 1.8;
  BORDER_LEVELS[n] =
    previous + (target - previous) * (1 - Math.exp(-1 / (FPS * tau)));
}
function borderColorAt(t) {
  const n = Math.max(
      0,
      Math.min(BORDER_LEVELS.length - 1, Math.round(t * FPS)),
    ),
    q = Math.max(0, Math.min(1, BORDER_LEVELS[n]));
  return [
    187 + Math.round(q * 12),
    34 + Math.round(q * 6),
    102 + Math.round(q * 12),
  ];
}
const distanceAt = R.distanceAt;
const displayKmh = (original) => Math.round(original / 2);
function motion(t, routeChoices, run) {
  const sync = music(t),
    b = sync.beat,
    profile = R.profileAtTime(t, routeChoices),
    scene = profile.scene,
    port = PORTS.viewAt(t),
    ship = R.shipAt(t),
    brake = smooth(708, 712, t),
    park = 0;
  const link = roadLink(run, scene, t);
  const position = roadPosition(link, t);
  const onRoad = link && (!link.inbound || position);
  const clock = onRoad ? roadTime(t, link) : t;
  const travel = position
    ? distanceAt(link.start) + R.RATE * (clock - link.start)
    : distanceAt(clock);
  const japan = connectedRoad(scene, travel, run, onRoad ? link : undefined);
  let weather = japan?.weather ?? weatherAt(t);
  // The city approach has already finished blending. Do not bring back the
  // previous skyline on the first frame after the checkpoint.
  const entering =
    run &&
    !run.trial &&
    profile.from !== scene &&
    profile.from.name !== 'SHINJUKU' &&
    t < 630;
  if (entering) {
    profile.from = scene;
    profile.mix = 0;
    for (const prop of ['urban', 'width', 'shore', 'grade'])
      profile[prop] = scene[prop];
  }
  if (onRoad) {
    const next = link.crossing ? scene : link.next;
    const mix = smooth(0, 1, position?.fraction ?? 0);
    profile.from = scene;
    profile.to = next;
    profile.mix = mix;
    for (const prop of ['urban', 'width', 'shore', 'grade'])
      profile[prop] = R.mix(scene[prop], next[prop], mix);
    if (link.crossing || link.inbound) {
      const dock = link.inbound ? 1 - mix : mix;
      profile.width = R.mix(profile.width, 140, dock);
    }
    if (scene !== next && position) {
      const from = japan.weather ?? weatherAt(scene.end - 2);
      const to = japan.approach.road.weather ?? weatherAt(next.start);
      weather = {
        ...dep7.blendWeather(from.to, to.to, mix),
        finale: from.finale || to.finale,
        sunDrop: 0,
        sunAlpha: R.mix(
          from.finale ? from.sunAlpha : 0,
          to.finale ? to.sunAlpha : 0,
          mix,
        ),
      };
    }
  }
  const lateral = japan?.lateral ?? R.lateralAt;
  const bend = lateral(travel, 2600, routeChoices) * (1 - ship),
    curve =
      (lateral(
        onRoad ? travel + R.RATE * 0.02 : distanceAt(Math.min(718, t + 0.02)),
        750,
        routeChoices,
      ) -
        lateral(travel, 750, routeChoices)) /
      0.02;
  const originalKmh = Math.round(
      680 + 25 * Math.sin((TAU * b) / 32) + 18 * sync.bass,
    ),
    speed = port
      ? Math.round(Math.min(362, (port.velocity * 340) / 175))
      : Math.round(displayKmh(originalKmh) * (1 - brake));
  const camera = R.camera(onRoad ? distanceAt(t) : travel, bend, routeChoices);
  if (onRoad) {
    const next = link.next;
    const target =
      next.region || link.crossing
        ? HORIZON
        : R.camera(distanceAt(next.start), 0, scene.region ? {} : routeChoices)
            .horizon;
    camera.horizon = R.mix(camera.horizon, target, profile.mix);
  }
  camera.horizon =
    camera.horizon * (1 - ship) + (105 + Math.sin(t * 2.1) * 0.4) * ship;
  camera.camHeight =
    (japan?.height(travel + R.PLAYER_Z) ??
      R.heightAt(travel + R.PLAYER_Z, routeChoices)) +
    ((268 - camera.horizon) * R.PLAYER_Z) / 22;
  return {
    ...sync,
    entering,
    quay: link?.crossing
      ? distanceAt(link.start) + R.PLAYER_Z + R.RATE * link.seconds
      : undefined,
    link,
    position,
    t,
    travel,
    bend,
    curve,
    originalKmh,
    speed,
    scene,
    profile,
    ship,
    port,
    boat: BOAT.state(t),
    japan,
    turn: japan ? null : NAV.upcoming(t, routeChoices),
    routeChoices,
    brake,
    park,
    city: profile.urban,
    weather,
    ...camera,
  };
}
function project(z, m, outside = false) {
  return R.point(z, m, outside);
}

const portCities = new Map(
  Object.values(TOUR_ROADS)
    .flat()
    .map((scene) => [scene.name, scene]),
);
// Express the end of the measured approach in the ferry camera. Its road
// centre, width and ground plane must agree at every distance, not just
// when the player reaches the quay.
export function portApproach(m) {
  const type = m.link?.crossing;
  if (!type) return;
  const [from, to] = ports[type];
  const t = CONTROL_WINDOWS[0].turn;
  const view = PORTS.viewAt(t, {
    voyage: { type, from, to },
    lane: 0,
    velocity: 0,
  });
  const edge = project(m.quay - m.travel, m);
  const depth = (PORTS.F * PORTS.ROAD_HALF) / edge.half;
  view.cam.z = view.car.z - depth;
  view.cam.x = ((160 - edge.center) * depth) / PORTS.F;
  view.eyeHeight = ((edge.y - HORIZON) * depth) / PORTS.F;
  view.originMaterial = m.japan.mat;
  view.openWater = 0;
  return view;
}

// The destination road grows from the bow as the ferry docks. Keep its
// bends, traffic and street furniture at their own distance from the car.
export function portDeparture(run, view) {
  const distance =
    ((view.roadStart - view.cam.z) / PORTS.CHASE_Z - 1) * R.PLAYER_Z;
  if (distance > 1600) return;
  const ahead = motion(run.progress, run.routeChoices, run);
  const { lateral } = ahead.japan;
  ahead.travel -= distance;
  ahead.previewDistance = distance;
  ahead.japan = {
    ...ahead.japan,
    lateral(camera, z) {
      if (z <= distance) return 0;
      return (lateral(camera + distance, z - distance) * (z - distance)) / z;
    },
  };
  ahead.geometry = R.geometry(ahead);
  return ahead;
}

function crossingHorizon(m, run) {
  const port = m.port;
  const start = portCities.get(run.voyage.from);
  const finish = sceneForStage(run.checkpoint, run.routeChoices);
  const from = japanRoad(start),
    to = japanRoad(finish);
  port.originMaterial = from.mat;
  port.destinationMaterial = to.mat;
  const fraction = port.b.distance / port.leg.totalDistance;
  port.openWater = smooth(0, 0.25, fraction) * (1 - smooth(0.75, 1, fraction));
  // Switch the land silhouettes only while completely beyond both coasts.
  const arriving = fraction >= 0.5;
  const scene = arriving ? finish : start;
  const japan = arriving ? to : from;
  m.weather = dep7.blendWeather(
    from.weather.to,
    to.weather.to,
    smooth(0.25, 0.75, fraction),
  );
  return {
    scene,
    japan,
    weather: japan.weather,
    bend: 0,
    horizon: HORIZON,
    geometry: { minY: HORIZON },
    player: run,
    t: arriving
      ? finish.start + m.t - port.leg.end
      : start.end + m.t - CONTROL_WINDOWS[0].turn,
  };
}
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
async function makeRenderer(canvas) {
  const PLAYER = Array.from({ length: SECONDS * FPS + 1 }, () => ({
    lane: 0,
    velocity: 0,
  }));
  let activeGame = null;
  function playerPosition(n, m) {
    if (m.crashPosition) return m.crashPosition;
    const p = project(R.PLAYER_Z, m),
      live = PLAYER[Math.min(PLAYER.length - 1, n)];
    return {
      x: p.center + ((p.half * 2) / 3) * live.lane,
      y: PLAYER_Y - Math.round(2 * (m.crew?.pulse ?? 0)),
    };
  }
  const a = { ...(await assets()) },
    ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  a.cityLandmarks = createLandmarkSprites(a.landmarkSheets);
  a.cityBuildings = createCityBuildings(a.citySheets);
  a.cityScenery = createCityScenery(PALETTE, a.vegetationSheet);
  a.japanTrees = japanTrees();
  a.regional = regionalSprites(text);
  a.japanCrowd = crowdSprites();
  a.cityBackdrops = createCityBackdrops(a.cityBuildings, PALETTE);
  const lights = dep8.createVehicleLights(ctx, PALETTE, a.cars);
  const rivalCar = rivalFrames(a.rivalCars);
  const carArt = createCarArt({
    roadster: { cars: a.cars, sideCar: a.sideCar },
    sprint: sprintArt(a),
    comet: cometArt(a),
  });
  let marine, marineBody;

  const drawTunnels = createTunnelRenderer(ctx, PALETTE);
  const structures = createRoadStructures(ctx, PALETTE);
  const imageData = ctx.createImageData(SIZE, SIZE),
    pixels = imageData.data,
    words = new Uint32Array(pixels.buffer);
  // Pre-dither the haze against the same palette as the sky. A plain
  // transparency ramp would quantize into bands across the road.
  const haze = Array.from({ length: 24 }, (_, level) => {
    const tile = createCanvas(4, 4);
    const g = tile.getContext('2d');
    g.fillStyle = PALETTE[55];
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        const bias = (BAYER[y][x] - 7.5) / 32;
        g.globalAlpha = Math.max(0, level / 40 + bias * Math.min(1, level / 6));
        g.fillRect(x, y, 1, 1);
      }
    return ctx.createPattern(tile, 'repeat');
  });
  const skies = {};
  for (const [name, weather] of Object.entries(WEATHER_DEFINITIONS)) {
    const c = createCanvas(SIZE, HORIZON - 32),
      g = c.getContext('2d'),
      pal = weather.palette;
    for (let y = 0; y < HORIZON - 32; y++) {
      const u = (y / (HORIZON - 33)) * (pal.length - 1),
        base = Math.floor(u),
        fraction = u - base;
      for (let x = 0; x < SIZE; x++) {
        const k = Math.min(
          pal.length - 1,
          base + (BAYER[y % 4][x % 4] / 16 < fraction ? 1 : 0),
        );
        g.fillStyle = PALETTE[pal[k]];
        g.fillRect(x, y, 1, 1);
      }
    }
    skies[name] = c;
  }
  const effectRng = random(0x71ba49),
    clouds = Array.from({ length: 12 }, (_, i) => ({
      x: effectRng() * 580 - 130,
      y: 28 + effectRng() * 55,
      width: 65 + effectRng() * 105,
      speed: 2 + effectRng() * 5,
      phase: effectRng() * TAU,
      layer: i % 3,
    }));
  const raindrops = Array.from({ length: 125 }, () => ({
    x: effectRng() * 320,
    y: effectRng() * 250,
    depth: 0.3 + effectRng() * 0.7,
    speed: 110 + effectRng() * 200,
    phase: effectRng() * TAU,
  }));
  function skyline(m) {
    const w = m.weather,
      t = m.t;
    ctx.fillStyle = PALETTE[WEATHER_DEFINITIONS[w.from].palette.at(-1)];
    ctx.fillRect(0, 32, 320, 250);
    ctx.drawImage(skies[w.from], 0, 32, 320, Math.max(1, m.horizon - 32));
    ctx.globalAlpha = w.mix;
    ctx.drawImage(skies[w.to], 0, 32, 320, Math.max(1, m.horizon - 32));
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 32, 320, 250);
    ctx.clip();
    if (w.finale) {
      ctx.globalAlpha = w.sunAlpha;
      const x = Math.round(160 + m.bend),
        cy = Math.round(m.horizon - 17 + 31 * w.sunDrop);
      for (let yy = -10; yy <= 10; yy++) {
        const half = Math.floor(Math.sqrt(100 - yy * yy));
        if ((yy + 10) % 5 === 4) continue;
        ctx.fillStyle = PALETTE[w.twilight > 0.5 ? 26 : 29];
        ctx.fillRect(x - half, cy + yy, half * 2 + 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    for (const c of clouds) {
      const x = Math.round(
          ((((c.x +
            t * c.speed * 0.8 +
            Math.sin(t * 0.12 + c.phase) * w.wind * 18 +
            90) %
            580) +
            580) %
            580) -
            130 -
            m.bend * 0.05,
        ),
        y = Math.round(
          c.y + (m.horizon - HORIZON) * 0.4 + Math.sin(t * 0.11 + c.phase) * 2,
        ),
        width = Math.round(c.width),
        alpha = w.cloud * (0.45 + c.layer * 0.15);
      const draw = (kind, opacity) => {
        if (opacity < 0.01) return;
        const sprite = a.clouds[WEATHER_DEFINITIONS[kind].cloudSprite],
          height = Math.round((sprite.height * width) / sprite.width);
        ctx.globalAlpha = opacity;
        ctx.drawImage(sprite, x, y, width, height);
      };
      draw(w.from, alpha * (1 - w.mix));
      draw(w.to, alpha * w.mix);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  function rain(m) {
    const w = m.weather;
    if (w.rain < 0.01) return;
    for (let i = 0; i < raindrops.length; i++) {
      const d = raindrops[i];
      if (i > Math.ceil(w.rain * raindrops.length)) continue;
      const y = 32 + ((d.y + m.t * d.speed) % 250),
        x = (((d.x - m.t * (29 + w.wind * 40) * d.depth) % 320) + 320) % 320,
        length = 2 + Math.round(d.depth * 4);
      ctx.globalAlpha = (0.3 + d.depth * 0.4) * Math.min(1, w.rain * 2);
      ctx.fillStyle = PALETTE[d.depth > 0.7 ? 8 : 15];
      for (let j = 0; j < length; j++)
        ctx.fillRect(Math.round(x - j * 0.4), Math.round(y + j), 1, 1);
      if (y > 257 && Math.sin(m.t * 16 + d.phase) > 0.7) {
        ctx.fillRect(Math.round(x) - 2, Math.round(y), 2, 1);
        ctx.fillRect(Math.round(x) + 1, Math.round(y) - 1, 2, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
  const fogCache = new Map();
  let fogPixels = 0;
  function fogged(sprite, level, city) {
    if (level === 0) return sprite;
    let map = fogCache.get(sprite);
    if (!map) {
      map = new Map();
      fogCache.set(sprite, map);
    }
    const key = level + city * 10;
    if (!map.has(key)) {
      const c = createCanvas(sprite.width, sprite.height),
        g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(sprite, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = level * 0.11;
      g.fillStyle = PALETTE[city ? 12 : 5];
      g.fillRect(0, 0, sprite.width, sprite.height);
      map.set(key, c);
      fogPixels += c.width * c.height;
    }
    fogCache.delete(sprite);
    fogCache.set(sprite, map);
    while (fogPixels > 6000000 && fogCache.size > 1) {
      const [oldSprite, levels] = fogCache.entries().next().value;
      fogPixels -= oldSprite.width * oldSprite.height * levels.size;
      fogCache.delete(oldSprite);
    }
    return map.get(key);
  }
  function distant(m) {
    const horizon = m.horizon;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 32, 320, Math.max(0, Math.floor(horizon) - 32));
    ctx.clip();
    const paint = (scene, alpha) => {
      if (alpha < 0.01) return;
      const sprite = a.cityBackdrops[cityProfile(scene.name).index],
        height =
          scene.type === 'mountain' ? 72 : scene.type === 'city' ? 48 : 57;
      ctx.globalAlpha = alpha * 0.75;
      ctx.drawImage(
        fogged(sprite, 3, m.city > 0.5 ? 1 : 0),
        Math.round(-20 - m.bend * 0.15),
        Math.round(horizon - height),
        360,
        height,
      );
    };
    if (!m.profile.from.region) paint(m.profile.from, 1 - m.profile.mix);
    if (!m.profile.to.region) paint(m.profile.to, m.profile.mix);
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  function outsideBranch(o, m, side) {
    if (m.japan) return 0;
    const fork = NAV.forkAt(o.world);
    return fork && side === -NAV.selectedSide(fork, m.routeChoices)
      ? Math.abs(NAV.branchOffset(fork, o.world, 1, m.routeChoices))
      : 0;
  }
  function landmarkLateral(o, m) {
    const side = Math.sign(o.lateral);
    return o.lateral + side * outsideBranch(o, m, side);
  }
  function landmark(o, m) {
    const q = VIEW_DEPTH / o.z,
      sprite = a[o.family][o.kind],
      size = o.size / (sprite.referenceWidth || sprite.width),
      w = Math.max(1, Math.round(sprite.width * size * q)),
      h = Math.max(1, Math.round(sprite.height * size * q));
    const p = project(o.z, m, true),
      x = Math.round(p.center + landmarkLateral(o, m) * q - w / 2),
      y = Math.round(p.y);
    if (x + w < 0 || x > SIZE) return;
    ctx.globalAlpha =
      (1 - smooth((o.far || 9000) * 0.78, o.far || 9000, o.z)) *
      (1 - smooth(627, 630, m.t)) *
      (o.sceneIndex === undefined
        ? 1
        : smooth(
            R.SCENES[o.sceneIndex].start - 2,
            R.SCENES[o.sceneIndex].start + 1,
            m.t,
          ) *
          (1 -
            smooth(
              R.SCENES[o.sceneIndex].end,
              R.SCENES[o.sceneIndex].end + 2,
              m.t,
            )));
    ctx.drawImage(
      fogged(
        sprite,
        o.family === 'cityLandmarks' && o.z < 1400
          ? Math.floor(o.z / 450)
          : o.z > 6000
            ? 7
            : o.z > 3000
              ? 6
              : o.z > 1800
                ? 5
                : 3,
        m.city > 0.5 ? 1 : 0,
      ),
      x,
      y - h,
      w,
      h,
    );
    ctx.globalAlpha = 1;
  }
  function roadTunnel(m, world) {
    return m.japan
      ? m.japan.tunnels?.find((t) => world >= t.start && world < t.end)
      : tunnelAtWorld(world, m.routeChoices);
  }
  function ground(m) {
    const exit = !m.player?.crash && m.player?.exitSign;
    const gate =
      exit && distanceAt(m.player.progress + exit.remaining) + R.PLAYER_Z;
    const rows = m.geometry.rows,
      wave = m.player?.reducedMotion ? 0 : Math.floor(m.t * 4),
      forks = m.japan ? [] : NAV.around(m.travel, m.routeChoices),
      signals = m.japan ? [] : NAV.SIGNALS;
    for (let y = 32; y <= FLOOR; y++) {
      const r = rows[y];
      if (!r) continue;
      if (m.quay !== undefined && r.world >= m.quay) continue;
      if (m.previewDistance !== undefined && r.world < m.japan.start) continue;
      const p = r.scale,
        world = r.world,
        approach = m.japan && world >= m.japan.end && m.japan.approach,
        mat = approach?.mat ?? m.japan?.mat ?? streetMaterial(r.profile),
        bridge = m.japan
          ? m.japan.bridgeAt(world)
          : R.bridgeAt(world, m.routeChoices),
        shore = r.profile.shore,
        fork = NAV.forkAt(world, forks),
        cross = MARK.section(
          r,
          fork,
          fork ? NAV.branchOffset(fork, world, p, m.routeChoices) : 0,
        );
      const curb = Math.max(1, Math.round(3 * p)),
        walk = Math.max(1, Math.round(mat.walk * p));
      ctx.fillStyle = mat.land;
      ctx.fillRect(0, y, 320, 1);
      const overWater = bridge && bridge.kind !== 'flyover';
      const shoreSide = m.japan
        ? (approach?.shoreSide ??
          (m.position ? 0 : (m.scene.shoreSide ?? (m.scene.shore ? -1 : 0))))
        : shore > 0.5
          ? -1
          : 0;
      if (overWater || shoreSide) {
        const edge = Math.min(
          320,
          Math.max(0, Math.round(cross.union[0].left) - walk - curb),
        );
        if (overWater || shoreSide === -1)
          drawWaterRow(ctx, r, mat.water, 0, edge, wave);
        if (overWater || shoreSide === 1) {
          const right = Math.max(
            0,
            Math.round(cross.union.at(-1).right) + walk + curb,
          );
          drawWaterRow(ctx, r, mat.water, right, 320, wave);
        }
      }
      if (!overWater && y % 2 === 0 && p > 0.012) {
        ctx.fillStyle = mat.tile;
        const start =
          shoreSide === -1
            ? Math.max(0, Math.ceil(cross.union.at(-1).right))
            : 0;
        const end =
          shoreSide === 1
            ? Math.min(320, Math.floor(cross.union[0].left))
            : 320;
        for (let x = start; x < end; x += 3) {
          const cell = Math.floor((x - r.center) / p / 18);
          let seed =
            Math.imul(Math.floor(world / 18), 73856093) ^
            Math.imul(cell, 19349663);
          seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
          seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
          seed = (seed ^ (seed >>> 16)) >>> 0;
          if (seed % 47 === 0)
            ctx.fillRect(x, y, Math.max(1, Math.min(3, Math.round(3 * p))), 1);
        }
      }
      if (p < 0.32) {
        ctx.fillStyle = haze[Math.round((1 - p / 0.32) * 17)];
        ctx.fillRect(0, y, 320, 1);
      }
      for (const u of cross.union) {
        const x = Math.round(u.left),
          right = Math.round(u.right);
        ctx.fillStyle = mat.paving;
        ctx.fillRect(x - curb - walk, y, walk + curb, 1);
        ctx.fillRect(right, y, walk + curb, 1);
        ctx.fillStyle = bridge ? PALETTE[8] : mat.curb;
        ctx.fillRect(x - curb, y, curb, 1);
        ctx.fillRect(right, y, curb, 1);
      }
      const shelter = roadTunnel(m, world);
      ctx.fillStyle =
        shelter && shelter.kind === 'closed'
          ? PALETTE[Math.floor(world / 96) % 2 ? 1 : 11]
          : mat.asphalt;
      for (const u of cross.union)
        ctx.fillRect(
          Math.round(u.left),
          y,
          Math.max(1, Math.round(u.right) - Math.round(u.left)),
          1,
        );
      if (!shelter) {
        drawRoadHaze(ctx, r, cross, m.weather.fog, haze);
        drawWetRoad(ctx, r, cross, m.weather.wet, PALETTE[55]);
      }
      if (!shelter || !m.japan)
        drawStreetRow(
          ctx,
          r,
          cross,
          mat,
          PALETTE,
          bridge,
          approach ? world - m.japan.end + approach.road.start : world,
        );
      const line = Math.max(1, Math.round(1.5 * p));
      for (const road of cross.roads) {
        ctx.fillStyle = mat.edge;
        for (const side of [-1, 1]) {
          const edge = side < 0 ? road.left + 3 * p : road.right - 4 * p;
          if (cross.exposed(edge, road.id, 2 * p))
            ctx.fillRect(Math.round(edge), y, line, 1);
        }
        const neutral = cross.overlap || (fork && world - fork.world < 24);
        if (!neutral && world % (mat.dash + mat.gap) < mat.dash) {
          ctx.fillStyle = mat.stripe;
          for (const mark of [-1 / 3, 1 / 3])
            ctx.fillRect(
              Math.round(road.center + road.half * mark),
              y,
              line,
              1,
            );
        }
      }
      if (fork && cross.union.length === 2 && world - fork.world < 140) {
        const a = cross.union[0].right,
          b = cross.union[1].left,
          gap = b - a;
        if (gap > 3 && gap < 50) {
          ctx.fillStyle = mat.paving;
          ctx.fillRect(
            Math.ceil(a),
            y,
            Math.max(0, Math.floor(b) - Math.ceil(a)),
            1,
          );
          if (y % 6 === 0) {
            ctx.fillStyle = mat.stripe;
            ctx.fillRect(
              Math.ceil(a) + 1,
              y,
              Math.max(0, Math.floor(gap) - 2),
              1,
            );
          }
        }
      }
      const crossing = signals.find((s) => Math.abs(world - s.world) < 22);
      if (crossing && p > 0.02 && !bridge && !cross.overlap) {
        ctx.fillStyle = mat.stripe;
        const stripe = r.half / 9;
        for (let k = -7; k <= 7; k += 2)
          ctx.fillRect(
            Math.round(r.center + k * stripe),
            y,
            Math.max(1, Math.round(stripe * 0.75)),
            1,
          );
      }
      if (
        signals.some((s) => world > s.world - 39 && world < s.world - 34) &&
        !bridge &&
        !cross.overlap
      ) {
        ctx.fillStyle = PALETTE[9];
        ctx.fillRect(
          Math.round(r.center - r.half + 3),
          y,
          Math.round(r.half * 2 - 6),
          1,
        );
      }
      if (exit && !fork) drawExitRow(ctx, r, gate - world, exit, PALETTE);
    }
  }
  function prop(o, m) {
    const p = project(o.z, m, true),
      sprite = a[o.family][o.kind],
      { w, h } = propDimensions(sprite, o, p.scale);
    const x =
        Math.round(
          p.center +
            o.side *
              (p.half + (o.offset + outsideBranch(o, m, o.side)) * p.scale),
        ) + (o.side < 0 ? -w : 0),
      y = Math.round(p.y);
    if (x + w < 0 || x > SIZE || y - h > FLOOR) return;
    if (o.family === 'roadside' && o.category === 'building' && o.z > 390)
      return;
    const haze = Math.min(
      8,
      (o.z > 1100
        ? 7
        : o.z > 700
          ? 6
          : o.z > 450
            ? 5
            : o.z > 250
              ? 3
              : o.z > 140
                ? 1
                : 0) + (o.z > 250 ? Math.round(m.weather.fog * 2) : 0),
    );
    const far =
      o.family === 'roadside' && o.category === 'building'
        ? 390
        : o.category === 'background'
          ? 1900
          : 1100;
    ctx.globalAlpha =
      (1 - smooth(far * 0.78, far, o.z)) * (1 - smooth(627, 630, m.t));
    if (o.z < 700) {
      ctx.fillStyle = 'rgba(17,16,26,.22)';
      ctx.beginPath();
      ctx.ellipse(
        x + w / 2,
        y - 1,
        w * 0.43,
        Math.max(1, 3 * p.scale),
        0,
        0,
        TAU,
      );
      ctx.fill();
    }
    ctx.drawImage(fogged(sprite, haze, m.city > 0.5 ? 1 : 0), x, y - h, w, h);
    ctx.globalAlpha = 1;
  }
  function sceneryBounds(o, m) {
    const p = project(o.z, m, true),
      s = a[o.family][o.kind];
    if (o.type === 'landmark') {
      const q = VIEW_DEPTH / o.z,
        unit = o.size / (s.referenceWidth || s.width),
        w = Math.max(1, Math.round(s.width * unit * q)),
        h = Math.max(1, Math.round(s.height * unit * q));
      return {
        x: Math.round(p.center + landmarkLateral(o, m) * q - w / 2),
        y: Math.round(p.y) - h,
        w,
        h,
      };
    }
    if (o.family === 'roadside' && o.category === 'building' && o.z > 390)
      return null;
    const { w, h } = propDimensions(s, o, p.scale),
      x =
        Math.round(
          p.center +
            o.side *
              (p.half + (o.offset + outsideBranch(o, m, o.side)) * p.scale),
        ) + (o.side < 0 ? -w : 0);
    return { x, y: Math.round(p.y) - h, w, h };
  }
  function trafficSprite(o) {
    return o.rival ? rivalCar(o.rival.id, o.sway) : a.traffic[o.kind];
  }
  function roadObjectBounds(o, m) {
    if (o.type === 'player') {
      const p = project(o.z, m),
        x = p.center + ((p.half * 2) / 3) * (activeGame?.lane || 0);
      return { x: x - 60, y: 190, w: 120, h: 92 };
    }
    if (o.type === 'traffic') {
      const p = project(o.z, m),
        s = trafficSprite(o),
        x = p.center + ((p.half * 2) / 3) * o.lane;
      return {
        x: x - s.width * p.scale,
        y: p.y - s.height * p.scale - 4,
        w: s.width * p.scale * 2,
        h: s.height * p.scale + 12,
      };
    }
    if (['retaining', 'rail', 'forkRail'].includes(o.type)) {
      const points = [],
        { near, far } = structureSpan(o, m);
      for (const z of [near, far]) {
        const p = project(z, m),
          f = o.type === 'forkRail' ? o.f : null,
          centre =
            p.center +
            (f ? NAV.branchOffset(f, p.world, p.scale, m.routeChoices) : 0),
          h = o.type === 'retaining' ? 70 : o.style === 'ayumi' ? 280 : 24;
        for (const side of o.type === 'retaining' ? [1] : [-1, 1]) {
          const x = centre + side * (p.half + 35 * p.scale);
          points.push(
            { x: x - 8 * p.scale, y: p.y - h * p.scale - 2 },
            { x: x + 8 * p.scale, y: p.y + 22 * p.scale + 2 },
          );
        }
      }
      const left = Math.min(...points.map((p) => p.x)),
        top = Math.min(...points.map((p) => p.y));
      return {
        x: left,
        y: top,
        w: Math.max(...points.map((p) => p.x)) - left,
        h: Math.max(...points.map((p) => p.y)) - top,
      };
    }
    return null;
  }
  function polygon(points, color) {
    ctx.fillStyle = typeof color === 'number' ? PALETTE[color] : color;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++)
      ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  }
  function rail(o, m) {
    if (o.style === 'ayumi') {
      structures.ayumi(o, m);
      return;
    }
    const branch = o.type === 'forkRail',
      owner = branch ? 'branch' : 'main',
      susp = !branch && o.kind === 'suspension';
    function edge(z, side) {
      const raw = project(Math.max(8, z), m),
        fork = !m.japan && NAV.forkAt(raw.world),
        cross = MARK.section(
          raw,
          fork,
          fork
            ? NAV.branchOffset(fork, raw.world, raw.scale, m.routeChoices)
            : 0,
        ),
        road = cross.roads.find((r) => r.id === owner);
      if (!road) return null;
      const x = road.center + side * (road.half + 4 * raw.scale);
      return { ...raw, x, exposed: cross.exposed(x, owner, 2 * raw.scale) };
    }
    for (const side of [-1, 1]) {
      const { near, far } = structureSpan(o, m);
      if (far <= near) continue;
      const n = edge(near, side),
        f = edge(far, side),
        mid = edge((near + far) / 2, side);
      if (!n || !f || !mid || !n.exposed || !f.exposed || !mid.exposed)
        continue;
      if (o.style === 'uji') {
        for (const h of [8, 20])
          polygon(
            [
              [f.x, f.y - h * f.scale],
              [n.x, n.y - h * n.scale],
              [n.x, n.y - (h - 4) * n.scale],
              [f.x, f.y - (h - 4) * f.scale],
            ],
            59,
          );
        ctx.fillStyle = PALETTE[59];
        ctx.fillRect(
          n.x - 2 * n.scale,
          n.y - 27 * n.scale,
          Math.max(1, 4 * n.scale),
          27 * n.scale,
        );
        ctx.fillStyle = PALETTE[32];
        ctx.fillRect(
          n.x - 3 * n.scale,
          n.y - 29 * n.scale,
          Math.max(1, 6 * n.scale),
          Math.max(1, 4 * n.scale),
        );
        continue;
      }
      const nx = n.x,
        fx = f.x,
        nh = 22 * n.scale,
        fh = 22 * f.scale,
        reflective = o.kind === 'guard' || o.kind === 'river';
      if (reflective) {
        // Painted steel with a dark lower edge and amber reflectors.
        polygon(
          [
            [fx, f.y - fh],
            [nx, n.y - nh],
            [nx, n.y - nh + Math.max(2, 7 * n.scale)],
            [fx, f.y - fh + Math.max(2, 7 * f.scale)],
          ],
          34,
        );
        ctx.fillStyle = PALETTE[28];
        ctx.fillRect(
          Math.round(nx),
          Math.round(n.y - nh - 4 * n.scale),
          Math.max(1, 4 * n.scale),
          Math.max(1, 4 * n.scale),
        );
      }
      polygon(
        [
          [fx, f.y - fh],
          [nx, n.y - nh],
          [nx, n.y - nh + Math.max(1, 3 * n.scale)],
          [fx, f.y - fh + Math.max(1, 3 * f.scale)],
        ],
        reflective ? 9 : 8,
      );
      ctx.fillStyle = PALETTE[reflective ? 35 : 7];
      ctx.fillRect(
        Math.round(nx),
        Math.round(n.y - nh),
        Math.max(1, Math.round(2 * n.scale)),
        Math.max(1, Math.round(nh)),
      );
      if (o.style === 'hamanako') {
        polygon(
          [
            [fx, f.y + 3 * f.scale],
            [nx, n.y + 3 * n.scale],
            [nx, n.y + 19 * n.scale],
            [fx, f.y + 19 * f.scale],
          ],
          24,
        );
        polygon(
          [
            [fx, f.y + 3 * f.scale],
            [nx, n.y + 3 * n.scale],
            [nx, n.y + 5 * n.scale],
            [fx, f.y + 5 * f.scale],
          ],
          28,
        );
      }
      if (susp) {
        const cable = (w) => {
            const u = (w - o.start) / (o.stop - o.start);
            return suspensionCableHeight(
              o.cable ? o.cable[0] + (o.cable[1] - o.cable[0]) * R.clamp(u) : u,
            );
          },
          ny = n.y - cable(m.travel + n.z) * n.scale,
          fy = f.y - cable(m.travel + f.z) * f.scale;
        polygon(
          [
            [fx, fy],
            [nx, ny],
            [nx, ny + Math.max(1, 2 * n.scale)],
            [fx, fy + Math.max(1, 2 * f.scale)],
          ],
          8,
        );
        ctx.fillStyle = PALETTE[7];
        ctx.fillRect(
          Math.round(nx),
          Math.round(ny),
          Math.max(1, Math.round(n.scale)),
          Math.max(1, Math.round(n.y - nh - ny)),
        );
      }
    }
  }
  function traffic(o, m) {
    ctx.globalAlpha *= o.opacity ?? 1;
    const r = project(o.z, m),
      sprite = trafficSprite(o),
      w = Math.max(2, Math.round(sprite.width * r.scale)),
      h = Math.max(2, Math.round(sprite.height * r.scale));
    const x = Math.round(r.center + ((r.half * 2) / 3) * o.lane),
      y = Math.round(r.y);
    ctx.fillStyle = PALETTE[0];
    ctx.fillRect(
      x - Math.round(w * 0.4),
      y - 2,
      Math.round(w * 0.8),
      Math.max(1, Math.round(2 * r.scale)),
    );
    if (o.wake) {
      ctx.strokeStyle = o.rival.color;
      for (const distance of [6, 16, 26]) {
        const farZ = o.z - distance;
        const nearZ = Math.max(R.PLAYER_Z + 2, farZ - 4);
        if (nearZ >= farZ) break;
        const far = project(farZ, m);
        const near = project(nearZ, m);
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(
            far.center + ((far.half * 2) / 3) * o.lane + side * 19 * far.scale,
            far.y,
          );
          ctx.lineTo(
            near.center +
              ((near.half * 2) / 3) * o.lane +
              side * 21 * near.scale,
            near.y,
          );
          ctx.stroke();
        }
      }
    }
    ctx.save();
    ctx.translate(x, y - h / 2);
    ctx.rotate(o.yaw || 0);
    ctx.drawImage(sprite, -Math.floor(w / 2), -h / 2, w, h);
    if (o.impact > 0 || o.contactSide != null)
      dep8.drawImpactLights(ctx, o.rival?.id ?? o.kind, w, h);
    else if (o.braking)
      dep8.drawTrafficBrakes(ctx, o.rival?.id ?? o.kind, w, h);
    else if (o.skillActive)
      dep8.drawRivalSkill(
        ctx,
        o.rival,
        o.signal,
        w,
        h,
        m.player?.reducedMotion,
      );
    if (o.contactSide != null) {
      const sx = Math.round(o.contactSide * (w / 2 - 2));
      const sy = Math.round(h * (o.contactSide ? 0.2 : 0.38));
      ctx.fillStyle = '#ffb75a';
      ctx.fillRect(sx - 3, sy, 7, 1);
      ctx.fillRect(sx, sy - 3, 1, 6);
      ctx.fillStyle = '#fff1ce';
      ctx.fillRect(sx - 1, sy - 1, 3, 2);
    }
    ctx.restore();
  }
  const signCache = new Map();
  function signSprite(f) {
    if (signCache.has(f.name + f.highlight))
      return signCache.get(f.name + f.highlight);
    const c = createCanvas(150, 49),
      g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = f.selected[0].startsWith('E') ? '#226655' : '#2244aa';
    g.fillRect(0, 0, 150, 49);
    g.strokeStyle = PALETTE[9];
    g.strokeRect(1.5, 1.5, 147, 46);
    text(g, f.name, Math.round((150 - f.name.length * 6) / 2), 5, 9);
    g.fillStyle = PALETTE[9];
    g.fillRect(74, 16, 1, 29);
    for (const [i, entry] of [f.left, f.right].entries()) {
      const chosen = (i === 0 ? -1 : 1) === f.highlight,
        ox = i * 75;
      if (chosen) {
        g.fillStyle = '#447755';
        g.fillRect(ox + 3, 17, 69, 28);
      }
      text(g, entry[0], ox + 7, 19, 9);
      text(
        g,
        entry[1],
        ox + Math.max(3, Math.round((75 - entry[1].length * 6) / 2)),
        30,
        9,
      );
      g.fillStyle = PALETTE[chosen ? 29 : 9];
      g.fillRect(ox + 57, 19, 3, 7);
      g.beginPath();
      if (f.id === shinjuku.id && i === 1) {
        g.moveTo(ox + 58, 15);
        g.lineTo(ox + 53, 21);
        g.lineTo(ox + 63, 21);
      } else {
        g.moveTo(ox + 57, 21);
        g.lineTo(ox + (i === 0 ? 51 : 66), 17);
        g.lineTo(ox + (i === 0 ? 53 : 64), 24);
      }
      g.closePath();
      g.fill();
      if (chosen) {
        g.fillStyle = PALETTE[29];
        g.fillRect(ox + 7, 42, 60, 1);
      }
    }
    signCache.set(f.name + f.highlight, c);
    return c;
  }
  const fixtureCache = new Map();
  function routeSprite(route, district) {
    const key = district ? [...route, district].join('-') : route.join('-');
    if (fixtureCache.has(key)) return fixtureCache.get(key);
    const c = createCanvas(100, 30),
      g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = route[0].startsWith('E') ? '#226655' : '#2244aa';
    g.fillRect(0, 0, 100, 30);
    g.strokeStyle = PALETTE[9];
    g.strokeRect(1, 1, 98, 28);
    if (district) {
      const digits = route[0].slice(1);
      for (let i = 0; i < 21; i++) {
        const inset = i < 3 ? 3 - i : Math.max(0, Math.floor((i - 4) * 0.63));
        g.fillStyle = PALETTE[9];
        g.fillRect(4 + inset, 4 + i, 26 - inset * 2, 1);
        if (i > 0 && i < 20) {
          g.fillStyle = PALETTE[13];
          g.fillRect(6 + inset, 4 + i, 22 - inset * 2, 1);
        }
      }
      text(g, digits, 17 - 3 * digits.length, 9);
      text(g, route[1], 34, 5);
      text(g, district, 34, 17);
    } else {
      text(g, route[0], 5, 5, 9);
      text(g, route[1], 5, 17, 9);
    }
    fixtureCache.set(key, c);
    return c;
  }
  function warningSprite() {
    if (fixtureCache.has('curve')) return fixtureCache.get('curve');
    const c = createCanvas(32, 32),
      g = c.getContext('2d');
    g.fillStyle = PALETTE[1];
    g.beginPath();
    g.moveTo(16, 0);
    g.lineTo(32, 16);
    g.lineTo(16, 32);
    g.lineTo(0, 16);
    g.closePath();
    g.fill();
    g.fillStyle = PALETTE[29];
    g.beginPath();
    g.moveTo(16, 2);
    g.lineTo(30, 16);
    g.lineTo(16, 30);
    g.lineTo(2, 16);
    g.closePath();
    g.fill();
    g.strokeStyle = PALETTE[1];
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(12, 24);
    g.lineTo(20, 19);
    g.lineTo(12, 13);
    g.lineTo(19, 7);
    g.stroke();
    fixtureCache.set('curve', c);
    return c;
  }
  function modelLine(a, b, m, color = 8, width = 1) {
    const p = SIGNAGE.project(a, m),
      q = SIGNAGE.project(b, m);
    if (!p || !q) return;
    ctx.strokeStyle = PALETTE[color];
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  function supports(g, m) {
    const lift = g.lift,
      points = g.feet.map((p) => ({ ...p, y: p.y + lift }));
    for (let i = 0; i < g.feet.length; i++) {
      const foot = g.feet[i],
        p = SIGNAGE.project(foot, m);
      modelLine(foot, points[i], m, 8, Math.max(1, (3 * 22) / foot.z));
      if (p) {
        ctx.fillStyle = PALETTE[7];
        ctx.fillRect(
          Math.round(p.x - 3 * p.scale),
          Math.round(p.y - 1),
          Math.max(2, Math.round(6 * p.scale)),
          2,
        );
      }
    }
    if (points.length === 2) {
      modelLine(
        points[0],
        points[1],
        m,
        8,
        Math.max(1, (3 * 22) / g.feet[0].z),
      );
      for (let i = 0; i < 2; i++)
        modelLine(points[i], g.corners[i === 0 ? 3 : 2], m, 7, 1);
    } else {
      modelLine(
        points[0],
        { ...g.centre, y: g.centre.y - g.height / 2 },
        m,
        8,
        Math.max(1, (2 * 22) / g.feet[0].z),
      );
    }
  }
  function roadSign(o, m) {
    const kind =
        o.type === 'curveSign'
          ? 'curve'
          : o.type === 'routeSign'
            ? 'route'
            : 'gantry',
      g = SIGNAGE.mountAt(o.world, m, kind);
    if (
      kind === 'curve' &&
      !['mountain', 'country', 'coast'].includes(g.fixture.sceneType)
    )
      return;
    const sprite =
      kind === 'curve'
        ? warningSprite()
        : kind === 'route'
          ? routeSprite(o.route || g.fixture.route)
          : signSprite(o.f);
    supports(g, m);
    PANELS.draw(
      ctx,
      sprite,
      g.corners,
      g.forward,
      (p) => SIGNAGE.project(p, m),
      PALETTE,
    );
  }
  function signal(o, m) {
    const active = NAV.signalColor(o.s, m.t),
      key = 'signal-' + active;
    let sprite = fixtureCache.get(key);
    if (!sprite) {
      sprite = createCanvas(36, 12);
      const g = sprite.getContext('2d');
      g.fillStyle = PALETTE[1];
      g.fillRect(0, 0, 36, 12);
      for (let i = 0; i < 3; i++) {
        g.fillStyle =
          PALETTE[
            active === ['green', 'amber', 'red'][i]
              ? [10, 29, 19][i]
              : [30, 23, 23][i]
          ];
        g.beginPath();
        g.arc(6 + i * 12, 6, 3.6, 0, TAU);
        g.fill();
      }
      fixtureCache.set(key, sprite);
    }
    const g = SIGNAGE.mountAt(o.world, m, 'signal');
    supports(g, m);
    PANELS.draw(
      ctx,
      sprite,
      g.corners,
      g.forward,
      (p) => SIGNAGE.project(p, m),
      PALETTE,
    );
  }
  function player(n, m) {
    const p = PLAYER[n],
      position = playerPosition(n, m),
      steering = p.velocity * 0.6 + m.curve * 0.012,
      idx = m.ship > 0.5 ? 0 : steering > 0.2 ? 2 : steering < -0.2 ? 1 : 0,
      sprite = a.cars[idx];
    ctx.save();
    ctx.globalAlpha = (1 - m.park) * (1 - m.ship) * (m.recoveryAlpha ?? 1);
    const x = Math.round(position.x),
      y = Math.round(position.y - (activeGame?.jumpLift || 0)),
      left = x - Math.floor(sprite.width / 2),
      top = y - sprite.height,
      cut = Math.round(sprite.height * 0.3),
      cockpitX = x + (idx === 1 ? 2 : idx === 2 ? -2 : 0),
      waistY = top + cut + 3;
    ctx.fillStyle = PALETTE[0];
    ctx.fillRect(x - 21, PLAYER_Y - 1, 42, 3);
    if (activeGame && !activeGame.jumpLift)
      dep8.drawDriveLights(
        ctx,
        activeGame,
        x,
        PLAYER_Y,
        m.weather.wet * (1 - m.shelter),
      );
    ctx.drawImage(sprite, left, top);
    drawCockpitCrew(ctx, a.occupants, m.crew, cockpitX, waistY);
    ctx.drawImage(
      sprite,
      0,
      cut,
      sprite.width,
      sprite.height - cut,
      left,
      top + cut,
      sprite.width,
      sprite.height - cut,
    );
    if (activeGame)
      dep8.drawChainBurst(
        ctx,
        activeGame,
        idx,
        left,
        top,
        activeGame.jumpLift ? y : PLAYER_Y,
      );
    if (activeGame?.brakingTime > 0) dep8.drawBrakeLights(ctx, idx, left, top);
    if (!m.noIndicators)
      lights.draw(
        idx,
        Math.abs(p.velocity) > 0.15 ? Math.sign(p.velocity) : 0,
        m.t,
        {
          x: left,
          y: top,
          w: sprite.width,
          h: sprite.height,
        },
      );
    if (activeGame?.club?.pit) drawMechanics(ctx, activeGame, x, y);
    ctx.restore();
  }
  function accident(n, m) {
    if (activeGame.crash.age < 0.12) {
      player(n, { ...m, noIndicators: true });
      return;
    }
    const pose = crashPose(activeGame.crash, activeGame.reducedMotion);
    if (pose.reforming) {
      player(n, { ...m, recoveryAlpha: pose.alpha, noIndicators: true });
      return;
    }
    const position = playerPosition(n, m),
      roadY = m.crashPosition?.y ?? PLAYER_Y,
      x = position.x + pose.drift,
      y = roadY - a.cars[0].height / 2;
    ctx.save();
    ctx.globalAlpha = pose.alpha;
    ctx.fillStyle = PALETTE[0];
    ctx.beginPath();
    ctx.ellipse(x, roadY, 25 - pose.lift * 0.2, 3, 0, 0, TAU);
    ctx.fill();
    if (pose.dust > 0)
      for (let i = 0; i < 9; i++) {
        const spread = 7 + activeGame.crash.age * 18,
          dx = Math.sin(i * 2.4) * spread,
          dy = Math.cos(i * 3.1) * 4 - activeGame.crash.age * 6;
        ctx.globalAlpha = pose.alpha;
        cloud(
          x + dx,
          roadY - 3 + dy,
          4 + (i % 3),
          pose.dust * 0.35,
          i,
          m.city > 0.5,
        );
      }
    ctx.globalAlpha = pose.alpha;
    const car = a.cars[0],
      age = activeGame.crash.age,
      inCockpit = age < 0.2,
      { width, height, hipX, hipY } = CRASH_ART;
    const drawCar = (cut = 0) => {
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y - pose.lift));
      ctx.rotate(pose.angle);
      ctx.drawImage(
        car,
        0,
        cut,
        car.width,
        car.height - cut,
        -car.width / 2,
        cut - car.height / 2,
        car.width,
        car.height - cut,
      );
      ctx.restore();
    };
    for (const [i, person] of pose.people.entries()) {
      const legSide = i === 0 ? 1 : -1,
        shadow = 1 - Math.min(0.75, -person.y / 90);
      ctx.fillStyle = PALETTE[0];
      ctx.globalAlpha = pose.alpha * shadow * 0.36;
      ctx.beginPath();
      ctx.ellipse(
        Math.round(position.x + person.x + legSide * 5 * person.seat),
        roadY + 1,
        8 + 10 * person.seat,
        2,
        0,
        0,
        TAU,
      );
      ctx.fill();
    }
    ctx.globalAlpha = pose.alpha;
    drawCar();
    for (const [i, person] of pose.people.entries()) {
      const px = Math.round(position.x + person.x),
        py = Math.round(roadY + person.y - 17 * (1 - person.seat));
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(person.angle);
      ctx.scale(person.scaleX, person.scaleY);
      if (inCockpit) {
        const rider = a.occupants[i * 3];
        ctx.drawImage(
          rider.image,
          Math.round(-rider.anchorX),
          -rider.anchorY - 5,
        );
      } else {
        ctx.drawImage(
          a.crashSheet,
          person.frame * width,
          i * height,
          width,
          height,
          -hipX,
          -hipY,
          width,
          height,
        );
      }
      ctx.restore();
      if (person.landed) {
        const phase = activeGame.reducedMotion ? 0 : age * 2;
        ctx.fillStyle = PALETTE[29];
        for (let star = 0; star < 2; star++) {
          const angle = phase + star * Math.PI,
            sx = px + Math.round(Math.cos(angle) * 7),
            sy = py - 36 + Math.round(Math.sin(angle) * 2);
          ctx.fillRect(sx - 1, sy, 3, 1);
          ctx.fillRect(sx, sy - 1, 1, 3);
        }
      }
    }
    // The near door hides the lower bodies until they clear the cockpit.
    if (age < 0.34) drawCar(Math.round(car.height * 0.3));
    ctx.restore();
  }
  function cloud(cx, cy, radius, fade, seed, city) {
    const r = Math.max(2, Math.round(radius)),
      x = Math.round(cx),
      y = Math.round(cy);
    for (let yy = -r; yy <= r; yy++) {
      const half = Math.floor(Math.sqrt(Math.max(0, r * r - yy * yy)));
      for (let xx = -half; xx <= half; xx++) {
        if (BAYER[(y + yy + 320) % 4][(x + xx + 320) % 4] / 16 > fade) continue;
        const upper = yy < -r * 0.15,
          highlight = (xx + yy + seed) % 5 === 0;
        ctx.fillStyle =
          PALETTE[highlight && upper ? 8 : upper ? 7 : city > 0.5 ? 6 : 5];
        ctx.fillRect(x + xx, y + yy, 1, 1);
      }
    }
  }
  function smoke(n, m) {
    if (m.ship > 0.7 || m.brake > 0.8) return;
    if (
      activeGame &&
      Math.abs(activeGame.velocity) < 0.6 &&
      !activeGame.brakingTime
    )
      return;
    const t = n / FPS,
      emitEvery = 0.055,
      life = 0.37,
      last = Math.floor(t / emitEvery);
    for (let ageIndex = 6; ageIndex >= 0; ageIndex--) {
      const event = last - ageIndex,
        born = event * emitEvery,
        age = t - born;
      if (born < 0 || age < 0 || age > life) continue;
      const at = Math.max(
          0,
          Math.min(PLAYER.length - 1, Math.round(born * FPS)),
        ),
        old = motion(born, m.japan ? m.routeChoices : undefined),
        pos = playerPosition(at, old),
        q = age / life;
      const now = playerPosition(n, m),
        steer = PLAYER[at].velocity,
        drift = (pos.x - now.x) * 0.3;
      for (const side of [-1, 1]) {
        const x =
          now.x +
          drift +
          side * (13 + q * 9) +
          Math.sin(event * 2.4 + side) * q * 3;
        const y = PLAYER_Y + 1 + q * 19 - Math.sin(q * Math.PI) * 2;
        cloud(x, y, 2 + q * 6, (1 - q) * 0.75, event + side, m.city);
        cloud(
          x + side * 3,
          y - 2,
          2 + q * 3,
          (1 - q) * 0.55,
          event + side + 3,
          m.city,
        );
        if (Math.abs(steer) > 0.6)
          cloud(
            x + side * 5,
            y + 1,
            2 + q * 3,
            (1 - q) * 0.4,
            event + 7,
            m.city,
          );
      }
    }
  }
  function interfaceLayer(t, m) {
    ctx.fillStyle = PALETTE[0];
    ctx.fillRect(0, 0, 320, 32);
    ctx.fillRect(0, 282, 320, 38);
    ctx.fillStyle = PALETTE[18];
    ctx.fillRect(0, 30, 320, 1);
    ctx.fillRect(0, 282, 320, 2);
    text(ctx, 'GYARUINTHEMIX', 8, 5, 20);
    const voyage = activeGame?.voyage;
    const control = controlAt(t);
    const boarding = control.phase === 'ramp' || control.phase === 'boarding';
    const driving =
      activeGame &&
      ['running', 'paused'].includes(activeGame.status) &&
      !activeGame.crash &&
      control.kind === 'car';
    if (activeGame && control.kind === 'boat') {
      // Compare our position with the next heart before it reaches the bow.
      const laneX = (lane) => 160 + Math.round(lane * 27);
      ctx.fillStyle = PALETTE[5];
      ctx.fillRect(116, 11, 89, 2);
      for (const lane of [-1, 0, 1]) ctx.fillRect(laneX(lane), 9, 1, 6);
      const target = visiblePickups(activeGame)[0];
      if (target) {
        const x = laneX(target.lane);
        ctx.fillStyle = PALETTE[20];
        ctx.fillRect(x - 3, 4, 3, 2);
        ctx.fillRect(x + 1, 4, 3, 2);
        for (let i = 0; i < 4; i++)
          ctx.fillRect(x - 3 + i, 6 + i, 7 - i * 2, 1);
      }
      ctx.fillStyle = PALETTE[29];
      for (let i = 0; i < 4; i++)
        ctx.fillRect(laneX(activeGame.lane) - i, 11 + i, 1 + i * 2, 1);
    }
    if (driving && activeGame.exitSign)
      drawDriveSign(ctx, activeGame.exitSign, text, PALETTE);
    if (driving && m.position) {
      const { fraction } = m.position;
      if (m.link.crossing) ctx.globalAlpha = 1 - smooth(0.84, 1, fraction);
      if (m.link.inbound) ctx.globalAlpha = smooth(0, 0.16, fraction);
      drawRoadMap(ctx, m.link, m.position);
      ctx.globalAlpha = 1;
    }
    let place = control.place;
    if (!place && voyage) {
      const percent = Math.floor(
        (100 * m.boat.distance) / m.boat.leg.totalDistance,
      );
      place = voyage.from + ' / ' + voyage.to + '   ' + percent + '%';
    }
    if (!place && driving) {
      place =
        m.position?.label ??
        (m.scene.region
          ? m.scene.road +
            ' / ' +
            (m.scene.code ? m.scene.prefecture : m.scene.place)
          : WORLD.cityPlaceAt(m.scene, t));
    }
    text(ctx, place ?? 'HAPPY RETRO BOUNCE REACTOR', 8, 17, 9);
    const name = boarding
        ? (voyage?.from ?? m.boat.leg.origin)
        : voyage
          ? 'PORT ' + voyage.to
          : activeGame?.crash?.fatal
            ? (sceneForStage(activeGame.checkpoint, m.routeChoices) ?? m.scene)
                .name
            : m.scene.name,
      seconds = Math.floor(activeGame?.elapsed ?? t),
      clock =
        String(Math.floor(seconds / 60)).padStart(2, '0') +
        ':' +
        String(seconds % 60).padStart(2, '0');
    text(ctx, name, 314 - name.length * 6, 5, 10);
    text(ctx, clock, 314 - clock.length * 6, 17, 21);
    ctx.drawImage(a.portraits[0], 6, 287, 28, 28);
    ctx.drawImage(a.portraits[1], 286, 287, 28, 28);
    ctx.strokeStyle = PALETTE[18];
    ctx.lineWidth = 1;
    ctx.strokeRect(5.5, 286.5, 29, 29);
    ctx.strokeRect(285.5, 286.5, 29, 29);
    text(ctx, 'ARINEE', 40, 289, 9);
    text(ctx, 'CHANA', 248, 289, 9);
    const aboard =
      m.boat.active && ['sailing', 'docking', 'to-car'].includes(m.boat.phase);
    const speed = String(aboard ? Math.round(m.boat.speed) : m.speed).padStart(
      3,
      '0',
    );
    text(ctx, speed, 161 - speed.length * 6, 287, 29, 2);
    text(ctx, aboard ? 'KN' : 'KM/H', aboard ? 155 : 149, 307, 21);
    for (let i = 0; i < 12; i++) {
      const h =
        2 +
        Math.round(
          (0.25 + 0.75 * Math.abs(Math.sin(i * 0.85 + t * 2))) * m.bass * 7,
        );
      ctx.fillStyle =
        PALETTE[i < Math.round(m.bass * 12) ? (i > 8 ? 29 : 19) : 2];
      ctx.fillRect(39 + i * 4, 310 - h, 3, h);
      const h2 =
        2 +
        Math.round(
          (0.35 + 0.65 * Math.abs(Math.cos(i * 0.7 + t * 3))) *
            m.percussion *
            7,
        );
      ctx.fillStyle =
        PALETTE[i < Math.round(m.percussion * 12) ? (i > 8 ? 29 : 16) : 2];
      ctx.fillRect(238 + i * 3, 310 - h2, 2, h2);
    }
    const phase = ((m.beat % 4) + 4) % 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = PALETTE[Math.floor(phase) === i ? 20 : 3];
      ctx.fillRect(109 + i * 6, 303, 4, 4);
    }
    ctx.fillStyle = PALETTE[3];
    ctx.fillRect(40, 316, 239, 1);
    ctx.fillStyle = PALETTE[19];
    const progress = activeGame?.drive ? journeyProgress(activeGame) : t;
    const duration =
      m.scene.region && !activeGame?.drive
        ? TOUR_ROADS[m.scene.region].at(-1).end
        : JOURNEY.fullDurationSeconds;
    ctx.fillRect(
      40,
      316,
      Math.max(1, Math.round((239 * progress) / duration)),
      1,
    );
  }

  function pickups(m, tunnelOcclusion) {
    if (!activeGame) return;
    for (const o of visiblePickups(activeGame)) {
      const p = project(o.z, m),
        x = Math.round(p.center + ((p.half * 2) / 3) * o.lane),
        y = Math.round(p.y - 10 * p.scale),
        s = Math.max(1, Math.min(3, Math.round(p.scale * 2)));
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        0,
        32,
        320,
        Math.max(0, Math.min(282, m.geometry.clipAt(o.z) + 1) - 32),
      );
      ctx.clip();
      if (
        !tunnelOcclusion(ctx, o.z, {
          x: x - 3 * s,
          y: y - 5 * s,
          w: 7 * s,
          h: 6 * s,
        })
      ) {
        ctx.restore();
        continue;
      }
      ctx.fillStyle = PALETTE[20];
      const rows = [
        '0110110',
        '1111111',
        '1111111',
        '0111110',
        '0011100',
        '0001000',
      ];
      for (let j = 0; j < rows.length; j++)
        for (let i = 0; i < 7; i++)
          if (rows[j][i] === '1')
            ctx.fillRect(x + (i - 3) * s, y + (j - 5) * s, s, s);
      ctx.restore();
    }
  }
  function currentBody() {
    return carArt(activeGame?.build);
  }
  function drawActivity(m) {
    const tour = activeGame?.club;
    if (
      !tour ||
      activeGame.crash ||
      controlAt(activeGame.progress).phase !== 'road'
    )
      return;
    const point = (z) => project(z, m);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 32, 320, 250);
    ctx.clip();
    if (tour.pit) drawPit(ctx, activeGame, point);
    if (tour.show) drawShow(ctx, activeGame, point);
    if (tour.team) drawScout(ctx, activeGame, m, project, carArt);
    ctx.restore();
  }
  function sea(m, drawArrival) {
    const body = currentBody();
    if (marineBody !== body) {
      marine = dep9.createMarine(ctx, PALETTE, { ...a, ...body }, text, lights);
      marineBody = body;
    }
    marine(m, drawArrival);
  }
  function frame(
    n,
    { noSmoke = false, noIndicators = false, noOpenDoor = false } = {},
  ) {
    a.cars = currentBody().cars;
    const t = Math.min(
        SECONDS - 0.02,
        Math.max(0, activeGame ? vehicleTime(activeGame) : n / FPS),
      ),
      m = activeGame?.voyage
        ? motion(t)
        : motion(t, activeGame?.routeChoices, activeGame);
    if (activeGame) {
      Object.assign(m, music(activeGame.musicTime ?? activeGame.elapsed));
      if (m.port) {
        m.port = PORTS.viewAt(t, activeGame);
        // Keep the surf moving after the last frame of the driving route.
        m.t = activeGame.arrivalTime ?? t;
        m.boat = m.port.b;
        const control = controlAt(t);
        if (control.kind === 'boat' || control.phase === 'docking')
          m.boat.speed = activeGame.speed;
        if (control.phase === 'ramp') {
          const { leg, turn } = control;
          const pace = R.mix(1, 0.09, smooth(turn, leg.board, t));
          m.speed = Math.round(
            activeGame.speed * pace * (1 - smooth(leg.park - 1, leg.park, t)),
          );
        } else if (control.kind === 'car')
          m.speed = Math.round(activeGame.speed);
        else if (control.phase === 'disembarking')
          m.speed = Math.round(m.port.velocity);
        m.hidePortCar = Boolean(activeGame.crash);
      } else m.speed = Math.round(activeGame.speed);
      m.player = activeGame;
      const follow = activeGame.cameraLane || 0;
      m.cameraOffset =
        Math.sign(follow) * Math.max(0, Math.abs(follow) - 1) * 72;
      PLAYER[n] = { lane: activeGame.lane, velocity: activeGame.velocity };
    }
    m.tunnel = m.japan
      ? roadTunnel(m, m.travel + R.PLAYER_Z)
      : tunnelAt(t, m.routeChoices);
    m.crew = crewMotion(m, activeGame ?? undefined);
    m.shelter = m.japan
      ? Number(Boolean(m.tunnel))
      : tunnelCover(t, m.routeChoices);
    if (m.shelter)
      m.weather = { ...m.weather, rain: m.weather.rain * (1 - m.shelter) };
    m.noIndicators = noIndicators;
    m.noOpenDoor = noOpenDoor;
    if (!m.port) m.geometry = R.geometry(m);
    ctx.fillStyle = PALETTE[0];
    ctx.fillRect(0, 0, 320, 320);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 32, 320, 250);
    ctx.clip();
    const coast = activeGame?.voyage && crossingHorizon(m, activeGame);
    skyline(coast || m);
    if (coast) drawJapanHorizon(ctx, coast);
    if (m.scene.region) {
      ctx.save();
      if (m.profile.to !== m.scene) ctx.globalAlpha = 1 - m.profile.mix;
      drawJapanHorizon(ctx, m);
      ctx.restore();
    }
    if (!activeGame?.voyage && (!m.scene.region || !m.profile.to.region))
      distant(m);
    if (m.profile.to.region && m.profile.to !== m.scene && m.profile.mix > 0) {
      ctx.save();
      ctx.globalAlpha = m.profile.mix;
      drawJapanHorizon(ctx, {
        ...m,
        scene: m.profile.to,
        japan: m.japan.approach.road,
      });
      ctx.restore();
    }
    if (m.port) {
      const ahead = coast && portDeparture(activeGame, m.port);
      sea(m, ahead ? () => drawStreet(ahead) : null);
      if (activeGame?.crash) {
        const position = PORTS.project({ ...m.port.car, y: 0 }, m.port);
        if (position)
          accident(n, {
            ...m,
            ship: 0,
            park: 0,
            curve: 0,
            crashPosition: position,
          });
      }
    } else {
      const port = portApproach(m);
      if (port)
        sea({
          ...m,
          t: CONTROL_WINDOWS[0].turn,
          port,
          hidePortCar: true,
          player: null,
        });
      drawStreet(m);
    }
    function drawStreet(m) {
      const preview = m.previewDistance !== undefined;
      ground(m);
      const roadOcclusion = createRoadOcclusion(m);
      const tunnelOcclusion =
        !m.japan ||
        m.japan.tunnels?.some(
          (t) => t.end > m.travel + 8 && t.start < m.travel + 3200,
        )
          ? drawTunnels(m)
          : () => true;
      if (!preview) drawActivity(m);
      const objects = m.japan
        ? m.japan.objects(m.travel)
        : WORLD.objects(m.travel, m.routeChoices);
      objects.push(
        ...trafficOnRoad(
          activeGame?.progress ?? t,
          activeGame?.traffic,
          m.scene,
          m.link && !m.link.inbound ? m.link.next : undefined,
        ).map((o) => ({
          ...o,
          z: o.z + (m.previewDistance ?? 0),
          type: 'traffic',
        })),
        ...(m.japan
          ? []
          : NAV.objects(m.travel, m.routeChoices, activeGame?.routePreview)),
      );
      if (activeGame?.club?.meet?.target && !activeGame.crash) {
        const gate = meetGate(activeGame);
        if (gate) objects.push(gate);
      }
      const rival = rivalSprite(activeGame);
      if (rival) objects.push(rival);
      if (!preview && !activeGame?.crash)
        objects.push({ type: 'player', z: R.PLAYER_Z });
      objects.sort((a, b) => b.z - a.z);
      if (m.ship < 0.99 && m.park < 0.99)
        for (const o of objects) {
          const outside = o.type === 'prop' || o.type === 'landmark',
            spansRoad = ['retaining', 'rail', 'forkRail'].includes(o.type),
            near = spansRoad ? structureSpan(o, m).near : o.z,
            limit = m.geometry.clipAt(near, outside || o.type === 'pier');
          if (limit <= 32) continue;
          const objectTunnel = roadTunnel(m, o.world);
          if (objectTunnel) {
            const side = o.side || Math.sign(o.lateral || 0);
            if (
              outside &&
              (objectTunnel.kind === 'closed' ||
                side === -objectTunnel.openSide)
            )
              continue;
            if (
              objectTunnel.kind === 'closed' &&
              (o.type === 'retaining' ||
                (o.type === 'rail' && o.kind === 'guard'))
            )
              continue;
          }
          const bounds = outside ? sceneryBounds(o, m) : roadObjectBounds(o, m);
          if (
            outside &&
            (!bounds ||
              bounds.x + bounds.w < 0 ||
              bounds.x > 320 ||
              bounds.y >= limit ||
              bounds.y + bounds.h < 32)
          )
            continue;
          ctx.save();
          ctx.beginPath();
          // The player and the light cast under the rear bumper are in
          // front of the crest used to clip the distant traffic.
          ctx.rect(
            0,
            32,
            320,
            (o.type === 'player' ? 282 : Math.min(282, limit + 1)) - 32,
          );
          ctx.clip();
          if (!tunnelOcclusion(ctx, near, bounds)) {
            ctx.restore();
            continue;
          }
          if (outside) {
            ctx.beginPath();
            ctx.rect(
              Math.floor(bounds.x),
              Math.floor(bounds.y),
              Math.ceil(bounds.w) + 1,
              Math.ceil(bounds.h) + 1,
            );
            ctx.clip();
            roadOcclusion.clip(ctx, o.z, bounds);
          } else if (
            [
              'rail',
              'forkRail',
              'tower',
              'sign',
              'routeSign',
              'japanSign',
              'curveSign',
              'signal',
              'pier',
              'retaining',
            ].includes(o.type)
          )
            roadOcclusion.clip(
              ctx,
              o.type === 'pier'
                ? Infinity
                : spansRoad
                  ? near
                  : Math.max(8, o.z - 20),
              null,
              ['pier', 'retaining'].includes(o.type),
            );
          if (o.type === 'player') player(n, m);
          else if (o.type === 'meet')
            drawMeet(ctx, activeGame, (z) => project(z, m), text);
          else if (o.type === 'landmark') landmark(o, m);
          else if (o.type === 'traffic') traffic(o, m);
          else if (o.type === 'rail' || o.type === 'forkRail') rail(o, m);
          else if (['tower', 'pier', 'retaining'].includes(o.type))
            structures[o.type](o, m);
          else if (['sign', 'routeSign', 'curveSign'].includes(o.type))
            roadSign(o, m);
          else if (o.type === 'japanSign') {
            const p = project(o.z, m),
              k = p.scale;
            const x = Math.round(p.center - p.half - 6 * k),
              y = Math.round(p.y),
              width = Math.round((o.district ? 268 : 140) * k),
              top = y - Math.round((o.district ? 286 : 147) * k);
            ctx.fillStyle = PALETTE[7];
            ctx.fillRect(
              x,
              top,
              Math.max(1, Math.round((o.district ? 6 : 3) * k)),
              y - top,
            );
            if (o.district) {
              ctx.fillStyle = PALETTE[35];
              ctx.fillRect(
                x,
                top + Math.round(78 * k),
                width,
                Math.max(1, Math.round(5 * k)),
              );
              ctx.fillRect(x, top, Math.max(1, Math.round(2 * k)), y - top);
            }
            ctx.drawImage(
              routeSprite(o.route, o.district),
              x,
              top,
              width,
              Math.round((o.district ? 80 : 42) * k),
            );
          } else if (o.type === 'signal') signal(o, m);
          else prop(o, m);
          ctx.restore();
        }
      if (preview) return;
      pickups(m, tunnelOcclusion);
      if (activeGame?.crash) accident(n, m);
      else if (
        !noSmoke &&
        !activeGame?.jumpLift &&
        !activeGame?.boosting &&
        !activeGame?.duel?.burst &&
        !activeGame?.chain?.active
      )
        smoke(n, m);
    }
    if (m.weather.dark > 0) {
      ctx.globalAlpha = m.weather.dark;
      ctx.fillStyle = PALETTE[11];
      ctx.fillRect(0, 32, 320, 250);
      ctx.globalAlpha = 1;
    }
    if (!(m.japan || coast) || !m.player?.reducedMotion) rain(m);
    if (coast) {
      ctx.globalAlpha = 1 - m.port.openWater;
      drawJapanFlurries(ctx, coast);
      ctx.globalAlpha = 1;
    } else if (m.japan) drawJapanFlurries(ctx, m);
    ctx.restore();
    interfaceLayer(t, m);
    const raw = ctx.getImageData(0, 0, SIZE, SIZE).data;
    for (let i = 0, j = 0; i < raw.length; i += 4, j++) {
      const k =
        ((raw[i] >> 4) << 8) | ((raw[i + 1] >> 4) << 4) | (raw[i + 2] >> 4);
      words[j] = LUT[k];
    }
    const [r, g, b] = borderColorAt(
        activeGame?.reducedMotion
          ? 0
          : (activeGame?.musicTime ?? activeGame?.elapsed ?? t),
      ),
      border = (r | (g << 8) | (b << 16) | (255 << 24)) >>> 0;
    for (const [y, h] of [
      [30, 1],
      [282, 2],
    ])
      words.fill(border, y * SIZE, (y + h) * SIZE);
    ctx.putImageData(imageData, 0, 0);
    return pixels;
  }
  const cover = coverLibrary();
  const requests = new WeakMap();
  const arrivals = new WeakMap();
  function drawArrival(target, { region, goal }, car, t) {
    const g = target.getContext('2d');
    const body = projectBody(carArt(car), car?.project);
    let shot = arrivals.get(target);
    if (shot?.body !== body) {
      shot = { body, draw: createFinale(g, PALETTE, { ...a, ...body }) };
      arrivals.set(target, shot);
    }
    const view = overlookAt(t);
    drawJapanEnding(
      g,
      a,
      region,
      goal,
      t - PORTS.BEACH.turn,
      false,
      body.sideCar,
      car?.crown && car.id,
      () => {
        const p = PORTS.project(view.car, view);
        const width = Math.round(PORTS.BEACH.sideLength * p.scale);
        const x = Math.round(p.x - width / 2);
        const y = Math.round(p.y);
        g.fillStyle = '#1c1029';
        g.fillRect(x + 3, y - 9, width - 6, 13);
        g.fillStyle = '#f069a75e';
        g.fillRect(x + 17, y, width - 43, 3);
        shot.draw({ t, beat: music(t).beat }, view);
      },
    );
  }
  const model = arrivalModel();
  let paintCover;
  function prepareEnding(region = 'okinawa', goal = 0) {
    return cover(region, goal).ready;
  }
  function resize(size) {
    if (canvas.width === size && canvas.height === size) return;
    canvas.width = canvas.height = size;
    ctx.imageSmoothingEnabled = false;
  }
  function photo(target, game, results = false) {
    const { region, goal } = game.japan?.ending ?? {
      region: 'okinawa',
      goal: 0,
    };
    return drawJapanCard(
      target,
      region,
      goal,
      game.endingElapsed,
      game.reducedMotion || game.showEndingResults,
      game.japan?.photoCar ?? game.build,
      results ? game : undefined,
    );
  }
  function drawJapanCard(
    target,
    region,
    goal,
    elapsed = 0,
    reduced = true,
    car,
    results,
  ) {
    const entry = cover(region, goal);
    const paint = () => {
      if (target === canvas) resize(PHOTO_SIZE);
      const g = target.getContext('2d');
      g.save();
      g.scale(target.width / SIZE, target.height / SIZE);
      const body = projectBody(carArt(car), car?.project);
      if (entry.view && a.arrivalCrew) {
        paintCover ??= coverPainter(a.arrivalCrew);
        paintCover(g, entry, car, body, model(body, car), elapsed, reduced);
        if (car?.crown) drawCrown(g, car.id, 276, 299, 1);
      } else {
        drawJapanEnding(
          g,
          a,
          region,
          goal,
          elapsed,
          reduced,
          body.sideCar,
          car?.crown && car.id,
        );
      }
      if (results) drawEndingResults(g, results, scoreText);
      g.restore();
    };
    if (entry.loaded) {
      requests.delete(target);
      return paint();
    }
    // A slow album choice must never replace a newer one or a restarted drive.
    const pending = requests.get(target);
    if (pending?.entry === entry) {
      pending.paint = paint;
      return pending.ready;
    }
    const request = { entry, paint };
    requests.set(target, request);
    request.ready = entry.ready.then(() => {
      if (requests.get(target) !== request) return;
      requests.delete(target);
      request.paint();
    });
    if (target !== canvas) {
      const g = target.getContext('2d');
      g.fillStyle = '#180c2b';
      g.fillRect(0, 0, target.width, target.height);
      const size = target.width / 3;
      drawSouvenir(g, a.souvenirs, region, goal, size, size, size);
    }
    return request.ready;
  }
  return {
    draw(game) {
      if (game.status === 'finished' && game.arrivalTime === undefined) {
        return photo(canvas, game, true);
      }
      requests.delete(canvas);
      resize(SIZE);
      activeGame = game;
      if (game.arrivalTime !== undefined) {
        const progress = game.arrivalTime;
        const ending = game.japan?.ending;
        if (ending && ending.region !== 'okinawa')
          return drawArrival(
            canvas,
            ending,
            game.japan.photoCar ?? game.build,
            progress,
          );
        const follow =
          1 - smooth(PORTS.BEACH.turn, PORTS.BEACH.turn + 1, progress);
        activeGame = {
          ...game,
          progress,
          musicTime: progress,
          routeChoices: {},
          japan: null,
          drive: null,
          voyage: null,
          lane: game.lane * follow,
          cameraLane: game.cameraLane * follow,
          velocity: 0,
        };
      }
      // Rounding up on the last frame would show the next atlas entry
      // before we know which road the player is actually entering.
      const frameNumber = vehicleTime(activeGame) * FPS;
      const n = Math.min(SECONDS * FPS - 1, Math.floor(frameNumber));
      return frame(n, { noSmoke: game.reducedMotion });
    },
    drawCrossing(target, type, age, game) {
      const { sideCar } = carArt(game.build);
      drawTransfer(target.getContext('2d'), type, age, game.reducedMotion, {
        coasts: a.crossings,
        portraits: a.portraits,
        sideCar,
      });
    },
    drawJapanSticker(target, region, goal) {
      drawSouvenir(
        target.getContext('2d'),
        a.souvenirs,
        region,
        goal,
        0,
        0,
        target.width,
      );
    },
    drawJapanCard,
    drawArrival,
    prepareEnding,
    drawPaintPreview(target, { id, generation }, livery) {
      const { sideCar, cars, closeup } = carArt({ id, generation, livery });
      const g = target.getContext('2d');
      const color = dep8.rebuildColor(id, generation);
      g.clearRect(0, 0, target.width, target.height);
      g.imageSmoothingEnabled = false;
      // Both views share a floor. Integer scales keep the pinstripes sharp.
      for (const [sprite, x, scale] of [
        [closeup ?? sideCar, 8, closeup ? 1 : 3],
        [cars[0], 248, 2],
      ]) {
        const w = sprite.width * scale,
          h = sprite.height * scale;
        const floor = 84;
        g.save();
        g.translate(x, floor);
        g.scale(1, -1);
        g.globalAlpha = 0.2;
        g.drawImage(sprite, 0, -h, w, h);
        g.restore();
        g.fillStyle = '#100c21';
        g.fillRect(x + 8, floor - 3, w - 16, 5);
        if (color) dep8.drawUnderglow(g, x + w / 2, floor, w - 18, color);
        g.drawImage(sprite, x, floor - h, w, h);
      }
    },
    drawGarageCar(target, id, generation = 0, livery, project) {
      const body = carArt({ id, generation, livery });
      const sprite = project
        ? projectBody(body, project).sideCar
        : (body.closeup ?? body.sideCar);
      const g = target.getContext('2d');
      g.clearRect(0, 0, target.width, target.height);
      g.imageSmoothingEnabled = false;
      const color = dep8.rebuildColor(id, generation);
      if (color) {
        dep8.drawUnderglow(
          g,
          target.width / 2,
          target.height - 3,
          target.width - 12,
          color,
        );
      }
      const inset = color ? 6 : 0;
      g.drawImage(
        sprite,
        inset,
        0,
        target.width - 2 * inset,
        target.height - (color ? 4 : 0),
      );
    },
    drawStamp(target, index) {
      const sprite = a.cityLandmarks[index];
      const scale = Math.min(
        target.width / sprite.width,
        target.height / sprite.height,
      );
      const width = sprite.width * scale,
        height = sprite.height * scale;
      const context = target.getContext('2d');
      context.imageSmoothingEnabled = false;
      context.drawImage(
        sprite,
        (target.width - width) / 2,
        (target.height - height) / 2,
        width,
        height,
      );
    },
    async scoreCard(target, game, result) {
      if (game.status !== 'finished') return;
      const scene = createCanvas(PHOTO_SIZE, PHOTO_SIZE);
      requests.set(target, scene);
      await photo(scene, { ...game, showEndingResults: true });
      if (requests.get(target) !== scene) return;
      requests.delete(target);
      drawScoreCard(target, scene, result, scoreText);
    },
  };
}
function aWidth(kind) {
  return [49, 50, 55, 52, 54, 52][kind];
}
export { makeRenderer, motion, borderColorAt, PALETTE };
