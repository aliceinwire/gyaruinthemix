import { createCityRoads } from './city-centerlines.js';
import { createTokyoRoads, shinjuku } from './tokyo-roads.js';
import {
  SCENES,
  CITY_JUNCTIONS,
  sceneAt,
  sceneForStage,
  cityNamed,
} from './itinerary.js';

const corridors = [
  ['KAWASAKI', 'KAWASAKI', ['R1', 'TOWN'], ['K1', 'BYPASS']],
  ['ATSUGI', 'ATSUGI IC', ['R271', 'ODAWARA'], ['E85', 'ODAWARA']],
  ['HAKONE', 'HAKONE', ['P732', 'OLD ROAD'], ['R1', 'BYPASS']],
  ['NUMAZU', 'NUMAZU IC', ['R1', 'COAST'], ['E1', 'EXPRESS']],
  ['NAGOYA', 'NAGOYA JCT', ['E1A', 'SHINMEI'], ['E1', 'MEISHIN']],
  ['HIROSHIMA', 'HIROSHIMA', ['R2', 'SEASIDE'], ['E2', 'EXPRESS']],
  ['YAMAGUCHI', 'YAMAGUCHI', ['R2', 'COAST'], ['E2A', 'EXPRESS']],
  ['KUMAMOTO', 'KUMAMOTO', ['R3', 'SCENIC'], ['E3', 'EXPRESS']],
];
const localForks = corridors.map(([city, name, left, right]) => {
  const stage = cityNamed(city);
  return {
    id: city.toLowerCase(),
    city,
    name,
    left,
    right,
    choose: -1,
    time: stage.start + 6,
    endTime: Math.min(stage.end - 1, stage.start + 15),
    world: 0,
    endWorld: 0,
  };
});
const FORKS = [
  ...localForks,
  ...CITY_JUNCTIONS.map((j) => ({
    ...j,
    choose: -1,
    world: 0,
    endWorld: 0,
  })),
].sort((a, b) => a.time - b.time);
const SIGNALS = SCENES.filter(
  (s) => ['local', 'city', 'traditional'].includes(s.type) && s.start < 630,
).map((s, id) => ({ time: s.start + 3.5, id, world: 0 }));
export let tokyoRoads, cityRoads;
let ready = false,
  playerDepth = 23.75;
function configure(distanceAt, playerZ) {
  if (ready) return;
  playerDepth = playerZ;
  cityRoads = createCityRoads(distanceAt, playerZ);
  tokyoRoads = createTokyoRoads(distanceAt, playerZ);
  for (const f of FORKS) {
    f.world = distanceAt(f.time) + playerZ;
    f.endWorld = distanceAt(f.endTime) + playerZ;
    f.selected = f.left;
  }
  for (const s of SIGNALS) s.world = distanceAt(s.time) + playerZ;
  ready = true;
}
export function selectedSide(f, choices) {
  return choices?.[f.id] === 1 ? 1 : choices?.[f.id] === -1 ? -1 : f.choose;
}
function resolved(f, choices) {
  const choose = selectedSide(f, choices);
  return {
    ...f,
    choose,
    selected: choose < 0 ? f.left : f.right,
    highlight: choices?.[f.id] ? choose : 0,
  };
}
function upcoming(t, choices) {
  if (choices?.japan) return null;
  const f = FORKS.find((f) => t >= f.time - 6 && t < f.time + 2.5);
  return f ? resolved(f, choices) : null;
}
function around(travel, choices) {
  if (choices?.japan) return [];
  return FORKS.filter(
    (f) => f.endWorld > travel - 100 && f.world < travel + 8000,
  ).map((f) => resolved(f, choices));
}
function forkAt(world, nearby) {
  return (
    (nearby || FORKS).find((f) => world >= f.world && world < f.endWorld) ||
    null
  );
}
export function separation(f, world) {
  if (f.id === shinjuku.id) return tokyoRoads.separation(world);
  const u = (world - f.world) / (f.endWorld - f.world);
  if (f.alternate) {
    const t = Math.max(0, Math.min(1, u));
    // The unchosen exit continues offscreen while the selected road levels out.
    return (f.endWorld - f.world) * 1.55 * t ** 3 * (t * (t * 6 - 15) + 10);
  }
  return u <= 0 || u >= 1 ? 0 : 850 * Math.sin(Math.PI * u) ** 2;
}
function branchOffset(f, world, scale, choices) {
  return -selectedSide(f, choices) * 2 * separation(f, world) * scale;
}
function routeAtTime(t, choices) {
  if (choices?.japan) {
    const road = sceneAt(t, choices);
    return [
      road.road,
      sceneForStage(road.index + 1, choices)?.name ?? road.name,
    ];
  }
  const f = FORKS.find((f) => t >= f.time && t < f.endTime);
  if (f) return selectedSide(f, choices) < 0 ? f.left : f.right;
  if (t >= shinjuku.endTime && t < shinjuku.alternate.end)
    return choices?.[shinjuku.id] === 1 ? shinjuku.right : shinjuku.left;
  const scene = sceneAt(t, choices);
  return [
    cityRoads?.get(scene.name)?.streetAt(t).ref ?? scene.road,
    sceneForStage(scene.index + 1, choices)?.name || 'WEST COAST',
  ];
}
function onBranchSide(world) {
  return FORKS.some((f) => world > f.world - 60 && world < f.endWorld + 60);
}
function turnOffset(travel, z, choices) {
  const anchor = travel + playerDepth;
  let offset = 0;
  for (const f of FORKS) {
    if (f.id === shinjuku.id) continue;
    if (f.world > travel + 8000 || f.endWorld < travel - 100) continue;
    const heading = (separation(f, anchor + 1) - separation(f, anchor - 1)) / 2;
    offset +=
      (selectedSide(f, choices) *
        (separation(f, travel + z) -
          separation(f, anchor) -
          heading * (z - playerDepth)) *
        22) /
      z;
  }
  return offset;
}
function signalColor(s, t) {
  const dt = t - s.time;
  return dt < -3.2
    ? 'red'
    : dt < -2.65
      ? 'amber'
      : dt < 1.25
        ? 'green'
        : dt < 1.8
          ? 'amber'
          : 'red';
}
function objects(travel, choices, preview) {
  if (choices?.japan) return [];
  const out = [];
  for (const raw of FORKS) {
    const f = resolved(raw, choices);
    for (const lead of [800, 235]) {
      const z = f.world - lead - travel;
      if (z > 3 && z < 1400)
        out.push({
          type: 'sign',
          world: f.world - lead,
          z,
          lead,
          f:
            preview?.id === f.id
              ? resolved(raw, { ...choices, [f.id]: preview.side })
              : f,
        });
    }
    const a = Math.max(0, Math.ceil((travel + 8 - 19.5 - f.world) / 39));
    for (
      let world = f.world + a * 39;
      world < Math.min(f.endWorld, travel + 1500);
      world += 39
    )
      out.push({
        type: 'forkRail',
        z: world - travel,
        f,
        world,
        start: f.world,
        stop: f.endWorld,
      });
  }
  for (const s of SIGNALS) {
    const z = s.world - travel;
    if (z > 3 && z < 900) out.push({ type: 'signal', world: s.world, z, s });
  }
  for (const sign of tokyoRoads.signs(choices)) {
    const z = sign.world - travel;
    if (z > 3 && z < 1200) out.push({ ...sign, z });
  }
  for (const [step, far, type] of [
    [1250, 1200, 'routeSign'],
    [1900, 900, 'curveSign'],
  ])
    for (let k = Math.ceil(travel / step); k * step < travel + far; k++) {
      const world = k * step;
      if (world >= tokyoRoads.split && world <= tokyoRoads.end) continue;
      const z = world - travel;
      if (z > 3) out.push({ type, world: k * step, z });
    }
  return out;
}
export function routeChoicesAt(run) {
  return run.routePreview
    ? { ...run.routeChoices, [run.routePreview.id]: run.routePreview.side }
    : run.routeChoices;
}
export function updateRouteChoice(run, previous, steer) {
  if (run.japan) return;
  const f = FORKS.find(
    (f) =>
      previous < f.time &&
      run.progress >= f.time - 6 &&
      !run.routeChoices[f.id],
  );
  if (!f) {
    run.routePreview = null;
    return;
  }
  const side =
    Math.abs(steer) > 0.15
      ? Math.sign(steer)
      : Math.abs(run.lane) > 0.24
        ? Math.sign(run.lane)
        : run.routePreview?.id === f.id
          ? run.routePreview.side
          : 0;
  run.routePreview = side ? { id: f.id, side } : null;
  if (run.progress >= f.time) {
    run.routeChoices[f.id] = side || f.choose;
    run.routePreview = null;
    run.routeEvent = {
      id: f.id,
      side: run.routeChoices[f.id],
      at: run.elapsed,
    };
  }
}
export function routePace(t, choices) {
  const f = FORKS.find((f) => t >= f.time && t < f.endTime);
  if (!f || !choices?.[f.id]) return 1;
  const code = routeAtTime(t, choices)[0];
  return code.startsWith('E') || code === 'K1' ? 1.08 : 0.96;
}
export function savedChoices(choices, before) {
  return Object.fromEntries(
    FORKS.filter(
      (f) => f.time < before && [-1, 1].includes(choices?.[f.id]),
    ).map((f) => [f.id, choices[f.id]]),
  );
}
export {
  FORKS,
  SIGNALS,
  configure,
  upcoming,
  around,
  forkAt,
  branchOffset,
  onBranchSide,
  turnOffset,
  signalColor,
  objects,
  routeAtTime,
};
