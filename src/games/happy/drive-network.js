import { exitSide } from './navigation.js';
import { cityRoutes } from './japan-routes.js';
import { crossings } from './road-atlas.js';
import {
  DRIVE_CITIES,
  CITY_JUNCTIONS,
  END,
  TOUR_ROADS,
  SCENES,
  sceneForStage,
} from './itinerary.js';

// Stops share the arcade clock of the original road. Name both ends of a
// connection so changing a stage duration never moves an exit to another city.
const returns = {
  hakodate: { region: 'hokkaido', from: 'ASAHIKAWA', to: 'HAKODATE' },
  morioka: { region: 'tohoku', from: 'AOMORI', to: 'FUKUSHIMA' },
  fukui: { region: 'chubu', from: 'FUKUI', to: 'NAGOYA' },
  saga: { region: 'kyushu', from: 'SAGA', to: 'KAGOSHIMA' },
  kumamoto: { region: 'kyushu', from: 'KUMAMOTO', to: 'KUMAMOTO' },
};
// A turn can choose a later road while the two routes still share cities.
// Keep that choice in drive.path until the last common checkpoint. The
// alternative at Kobe (Akashi) uses the same stage index as Himeji.
const approaches = {
  tokyoBay: { region: 'kanto', first: 'TOKYO', onward: 'kanto' },
  suruga: { first: 'NUMAZU', onward: 'chubu' },
  ise: { first: 'NAGOYA', onward: 'kansai' },
  sanyo: { first: 'KOBE', last: 'HIMEJI', onward: 'chugoku' },
  kanmon: { first: 'KITAKYUSHU', onward: 'kyushu' },
};
export function regionOf(path) {
  if (path === 'main') return null;
  if (Object.hasOwn(approaches, path)) return approaches[path].region ?? null;
  return returns[path]?.region ?? path;
}
const scenes = (path) => TOUR_ROADS[regionOf(path)] ?? SCENES;
function to(path, city, crossing) {
  const stop = city
    ? scenes(path).find((scene) => scene.name === city)
    : scenes(path)[0];
  return {
    path,
    region: regionOf(path),
    index: stop.index,
    name: stop.name,
    crossing,
  };
}
function via(path, straight, right) {
  const approach = approaches[path];
  const target = to(path, approach.first);
  return {
    ...target,
    directions: [straight, right ?? to(approach.onward).name],
  };
}
const osakaExit = via('sanyo', 'HIROSHIMA', 'TOTTORI');
const exits = {
  main: {
    NAKANO: via('tokyoBay', null),
    MISHIMA: via('suruga', 'FUJIEDA', 'KOFU'),
    TOYOHASHI: via('ise', 'OTSU'),
    OSAKA: osakaExit,
    ONOMICHI: to('shikoku'),
    SHIMONOSEKI: via('kanmon', 'KURUME', 'OITA'),
    KURUME: {
      ...to('kumamoto', 'KUMAMOTO'),
      directions: ['NAHA', 'MOTOBU'],
    },
  },
  kanto: {
    CHIBA: { ...to('kanto', 'MISATO'), directions: [null, 'MITO'] },
    UTSUNOMIYA: to('tohoku'),
  },
  kansai: { OSAKA: osakaExit },
  fukui: { NAGOYA: to('kansai') },
  tohoku: { AOMORI: to('hokkaido', null, 'north') },
  chugoku: { ONOMICHI: to('shikoku') },
};
// Fixed continuations at the end of each road, including the return drives
// to the ferry ports. A connector never counts as finishing another chapter.
const joins = {
  kanto: {
    CHIBA: to('kanto', 'MITO'),
    YOKOHAMA: to('main', 'FUJISAWA'),
  },
  tohoku: { AOMORI: to('morioka', 'MORIOKA') },
  hokkaido: { WAKKANAI: to('hakodate', 'ASAHIKAWA') },
  hakodate: { HAKODATE: to('morioka', 'AOMORI', 'south') },
  morioka: { FUKUSHIMA: to('kanto', 'MAEBASHI') },
  chubu: { KANAZAWA: to('fukui', 'FUKUI') },
  fukui: { NAGOYA: to('main', 'OTSU') },
  kansai: { OSAKA: to('main', 'KOBE') },
  chugoku: { ONOMICHI: to('main', 'HIROSHIMA') },
  shikoku: { MATSUYAMA: to('main', 'HIROSHIMA') },
  kyushu: { NAGASAKI: to('saga', 'SAGA') },
  saga: { KAGOSHIMA: to('okinawa', null, 'motobu') },
  kumamoto: { KUMAMOTO: to('saga', 'KAGOSHIMA') },
  okinawa: { NAHA: to('okinawa', 'ISHIGAKI', 'ishigaki') },
};
// Each prefecture road rejoins the through lane's onward road, even on
// return journeys. Only connections between separate islands use a boat.
const ferries = new Map(
  Object.entries(crossings).map(([id, [from, dest]]) => [
    from + '>' + dest,
    id,
  ]),
);
function localTarget(from, path, name) {
  return to(path, name, ferries.get(from + '>' + name));
}
for (const [path, { entry, exit, stops, prefecture }] of cityRoutes) {
  if (entry) {
    const [parent, from] = entry;
    const branch = (exits[parent] ??= {});
    branch[from] = {
      ...localTarget(from, path, stops[0].name),
      directions: [null, prefecture.toUpperCase()],
    };
  }
  const last = stops.at(-1).name;
  joins[path] = { [last]: localTarget(last, ...exit) };
  for (let i = 1; i < stops.length; i++) {
    const from = stops[i - 1].name;
    const target = localTarget(from, path, stops[i].name);
    if (target.crossing) joins[path][from] = target;
  }
}

const guides = {
  kanto: 'NAKANO → TOKYO → CHIBA → MISATO → MITO',
  tohoku: 'NAKANO → TOKYO → CHIBA → UTSUNOMIYA → FUKUSHIMA',
  hokkaido:
    'NAKANO → TOKYO → CHIBA → UTSUNOMIYA → FUKUSHIMA → AOMORI → HAKODATE',
  chubu: 'MISHIMA → NUMAZU → SHIZUOKA → KOFU',
  kansai: 'TOYOHASHI → NAGOYA → TSU',
  chugoku: 'OSAKA → KOBE → HIMEJI → OKAYAMA → TOTTORI',
  shikoku: 'OKAYAMA → ONOMICHI → IMABARI',
  kyushu: 'SHIMONOSEKI → KITAKYUSHU → FUKUOKA → OITA',
  okinawa: 'KURUME → KUMAMOTO → KAGOSHIMA → MOTOBU → NAGO',
};
export const regionGuide = (id) => guides[id];

const cities = new Set(DRIVE_CITIES.map((city) => city.name));
// Return journeys can visit a stop twice.
const MAX_STOPS = cities.size * 2;
export const MAX_TOUR_HEARTS = MAX_STOPS * 32;
export function validDrive(drive, checkpoint) {
  if (!drive) return drive === undefined;
  const { path, rows } = drive;
  return (
    typeof path === 'string' &&
    (path === 'main' ||
      Object.hasOwn(approaches, path) ||
      Object.hasOwn(returns, path) ||
      Object.hasOwn(TOUR_ROADS, path)) &&
    checkpoint < scenes(path).length &&
    (!Object.hasOwn(approaches, path) ||
      (checkpoint >= to(path, approaches[path].first).index &&
        checkpoint <= approachEnd(path))) &&
    (!Object.hasOwn(returns, path) ||
      (checkpoint >= to(path, returns[path].to).index &&
        checkpoint <= to(path, returns[path].from).index)) &&
    Array.isArray(rows) &&
    rows.length > 0 &&
    rows.length <= MAX_STOPS &&
    Number.isInteger(drive.completed) &&
    drive.completed >= rows.length &&
    drive.completed <= MAX_STOPS &&
    Number.isFinite(drive.meter) &&
    drive.meter >= 0 &&
    drive.meter < END &&
    rows.every(
      (row) =>
        row &&
        (cities.has(row.name) || row.name === 'EARLIER SAVE') &&
        Number.isFinite(row.time) &&
        row.time >= 0 &&
        row.time < 86400 &&
        Number.isSafeInteger(row.score),
    )
  );
}
function approachEnd(path) {
  const { first, last } = approaches[path];
  return to(path, last ?? first).index;
}
function continuation(path, name, index) {
  if (Object.hasOwn(approaches, path) && index === approachEnd(path))
    return to(approaches[path].onward);
  const join = joins[path]?.[name];
  if (join) return join;
  if (Object.hasOwn(returns, path))
    return to(path, scenes(path)[index - 1].name);
}

// The HUD and horizon must agree on which road is visible before the split.
// Only the committed lane is allowed to change the actual drive.
export function nextRoad(run, choices = run.routeChoices) {
  const path = run.drive?.path ?? choices?.japan ?? 'main';
  const current = sceneForStage(run.checkpoint, choices);
  if (!run.japan || run.drive) {
    const side = run.turn ?? run.exitSign?.side;
    const exit = side === 1 && exits[path]?.[current.name];
    const target = exit || continuation(path, current.name, current.index);
    if (target) return target;
  }
  const next = sceneForStage(current.index + 1, choices);
  return next
    ? { path, region: regionOf(path), index: next.index, name: next.name }
    : null;
}

export function nextStop(run, choices = run.routeChoices) {
  return nextRoad(run, choices)?.name;
}

// Walk the same exits as the driver. A city may be encountered again on
// the return leg, with different options from the outbound approach.
export function tourDirections() {
  const routes = new Map(),
    visited = new Set();
  const queue = [{ path: 'main', scene: SCENES[0], turns: [], previous: null }];
  for (const { path, scene, turns, previous } of queue) {
    const key = path + '/' + scene.name;
    if (visited.has(key)) continue;
    visited.add(key);
    // On the original road Naha and Ishigaki are transfers. The Okinawa
    // route has the full driving stages in both cities.
    if (
      !routes.has(scene.name) &&
      (scene.region || scene.index < SCENES.length - 2)
    )
      routes.set(scene.name, turns);
    const fork =
      !scene.region && CITY_JUNCTIONS.find((f) => f.city === scene.name);
    const alternate =
      !scene.region && CITY_JUNCTIONS.find((f) => f.alternate === scene);
    for (const turn of [-1, 1]) {
      const choices = scene.region ? { japan: scene.region } : {};
      if (alternate) choices[alternate.id] = 1;
      if (fork) choices[fork.id] = turn;
      const target = nextRoad({
        drive: { path },
        checkpoint: scene.index,
        turn,
        routeChoices: choices,
      });
      if (!target) continue;
      const next = sceneForStage(
        target.index,
        target.region ? { japan: target.region } : scene.region ? {} : choices,
      );
      const via =
        turn === 1
          ? [
              ...turns,
              { at: scene.name, from: previous, to: target.name, path },
            ]
          : turns;
      queue.push({
        path: target.path,
        scene: next,
        turns: via,
        previous: scene.name,
      });
    }
  }
  return routes;
}

export function exitTime(run, scene) {
  if (run.trial || (run.japan && !run.drive)) return;
  const path = run.drive?.path ?? 'main';
  if (exits[path]?.[scene.name]) return scene.end - 2;
}

export function updateExit(run, scene) {
  const gate = exitTime(run, scene);
  if (gate === undefined) return;
  const path = run.drive?.path ?? 'main';
  const exit = exits[path][scene.name];
  const remaining = gate - run.progress;
  if (remaining > 6) return;
  const side = run.turn ?? exitSide(run.lane);
  if (remaining <= 0) run.turn = side || -1;
  const straight =
    continuation(path, scene.name, scene.index)?.name ??
    sceneForStage(scene.index + 1, run.routeChoices).name;
  run.exitSign =
    remaining < -1
      ? null
      : {
          left: straight,
          right: exit.name,
          directions: exit.directions,
          remaining,
          side: run.turn ?? side,
          committed: !!run.turn,
        };
}

function routeLabel(city, direction, t) {
  return direction
    ? t('cityToward').replace('{city}', city).replace('{direction}', direction)
    : city;
}

export function exitCue(sign, t) {
  const left = routeLabel(sign.left, sign.directions?.[0], t);
  const right = routeLabel(sign.right, sign.directions?.[1], t);
  return sign.committed
    ? t('next') + ' ' + (sign.side === 1 ? right : left)
    : t('left') + ' ' + left + ' / ' + t('right') + ' ' + right;
}

export function connectorCue(run, t) {
  const direction =
    run.drive?.path === 'kumamoto' ? exits.main.KURUME.directions[1] : null;
  return t('next') + ' · ' + routeLabel(nextStop(run), direction, t);
}

export function connection(run, result) {
  const path = run.drive?.path ?? 'main';
  return run.turn === 1
    ? exits[path]?.[result.name]
    : continuation(path, result.name, result.index);
}

export function attachRoad(run, japan) {
  if (!run.drive) return;
  const { path } = run.drive;
  const region = regionOf(path);
  if (region)
    japan.attach(run, region, region !== path || cityRoutes.has(path));
}

// Spread the rest of the progress bar across the road ahead. A detour
// changes how far we still have to travel, never the part already driven.
const distances = new Map();
function distance(path, index) {
  const key = path + '/' + index;
  if (!distances.has(key)) {
    const road = scenes(path);
    const stop = road[index];
    const join = continuation(path, stop.name, index);
    const rest = join
      ? distance(join.path, join.index)
      : road[index + 1]
        ? distance(path, index + 1)
        : 0;
    distances.set(key, stop.duration + rest);
  }
  return distances.get(key);
}

export function journeyProgress(
  run,
  index = run.checkpoint,
  progress = run.progress,
) {
  if (!run.drive) return progress;
  const { meter, path } = run.drive;
  const covered = progress - SCENES[index].start;
  return meter + ((END - meter) * covered) / distance(path, index);
}
