import { exitSide } from './navigation.js';
import {
  DRIVE_CITIES,
  END,
  JAPAN_SCENES,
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
export function regionOf(path) {
  if (path === 'main') return null;
  return returns[path]?.region ?? path;
}
const scenes = (path) => JAPAN_SCENES[regionOf(path)] ?? SCENES;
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
const exits = {
  main: {
    NAKANO: to('kanto'),
    MISHIMA: to('chubu'),
    TOYOHASHI: to('kansai'),
    OSAKA: to('chugoku'),
    ONOMICHI: to('shikoku'),
    SHIMONOSEKI: to('kyushu'),
    KURUME: {
      ...to('kumamoto', 'KUMAMOTO'),
      directions: ['NAHA', 'MOTOBU'],
    },
  },
  kanto: { UTSUNOMIYA: to('tohoku') },
  kansai: { OSAKA: to('chugoku') },
  fukui: { NAGOYA: to('kansai') },
  tohoku: { AOMORI: to('hokkaido', null, 'north') },
  chugoku: { ONOMICHI: to('shikoku') },
};
// Fixed continuations at the end of each road, including the return drives
// to the ferry ports. A connector never counts as finishing another chapter.
const joins = {
  kanto: { YOKOHAMA: to('main', 'FUJISAWA') },
  tohoku: { AOMORI: to('morioka', 'MORIOKA') },
  hokkaido: { WAKKANAI: to('hakodate', 'ASAHIKAWA') },
  hakodate: { HAKODATE: to('morioka', 'AOMORI', 'south') },
  morioka: { FUKUSHIMA: to('kanto', 'MAEBASHI') },
  chubu: { KANAZAWA: to('fukui', 'FUKUI') },
  fukui: { NAGOYA: to('main', 'OTSU') },
  kansai: { OSAKA: to('main', 'KOBE') },
  chugoku: { ONOMICHI: to('main', 'HIROSHIMA') },
  shikoku: { MATSUYAMA: to('main', 'HIROSHIMA', 'hiroshima') },
  kyushu: { NAGASAKI: to('saga', 'SAGA') },
  saga: { KAGOSHIMA: to('okinawa', null, 'motobu') },
  kumamoto: { KUMAMOTO: to('saga', 'KAGOSHIMA') },
  okinawa: { NAHA: to('okinawa', 'ISHIGAKI', 'flight') },
};
const guides = {
  kanto: 'NAKANO → CHIBA',
  tohoku: 'NAKANO → CHIBA → UTSUNOMIYA → FUKUSHIMA',
  hokkaido: 'NAKANO → CHIBA → UTSUNOMIYA → FUKUSHIMA → AOMORI → HAKODATE',
  chubu: 'MISHIMA → SHIZUOKA',
  kansai: 'TOYOHASHI → TSU',
  chugoku: 'OSAKA → OKAYAMA',
  shikoku: 'OKAYAMA → ONOMICHI → IMABARI',
  kyushu: 'SHIMONOSEKI → FUKUOKA',
  okinawa: 'KURUME → KUMAMOTO → KAGOSHIMA → MOTOBU → NAGO',
};
export const regionGuide = (id) => guides[id];

const cities = new Set(DRIVE_CITIES.map((city) => city.name));
export function validDrive(drive, checkpoint) {
  if (!drive) return drive === undefined;
  const { path, rows } = drive;
  return (
    typeof path === 'string' &&
    (path === 'main' ||
      Object.hasOwn(returns, path) ||
      Object.hasOwn(JAPAN_SCENES, path)) &&
    checkpoint < scenes(path).length &&
    (!Object.hasOwn(returns, path) ||
      (checkpoint >= to(path, returns[path].to).index &&
        checkpoint <= to(path, returns[path].from).index)) &&
    Array.isArray(rows) &&
    rows.length > 0 &&
    rows.length < 256 &&
    Number.isInteger(drive.completed) &&
    drive.completed >= rows.length &&
    drive.completed < 256 &&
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
function continuation(path, name, index) {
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
  const side = run.turn ?? run.exitSign?.side;
  const exit = side === 1 && exits[path]?.[current.name];
  const target = exit || continuation(path, current.name, current.index);
  if (target) return target;
  const next = sceneForStage(current.index + 1, choices);
  return next
    ? { path, region: regionOf(path), index: next.index, name: next.name }
    : null;
}

export function nextStop(run, choices = run.routeChoices) {
  return nextRoad(run, choices)?.name;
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
  if (region) japan.attach(run, region, region !== path);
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
