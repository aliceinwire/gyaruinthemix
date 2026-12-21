import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CITY_JUNCTIONS,
  JAPAN_SCENES,
  SCENES,
  sceneForStage,
} from '../src/games/happy/itinerary.js';
import {
  roadKey,
  roadLine,
  roads,
  localRoad,
  crossings,
} from '../src/games/happy/road-atlas.js';
import {
  roadLink,
  roadPosition,
  roadTime,
  stageTime,
} from '../src/games/happy/road-links.js';
import { nextRoad } from '../src/games/happy/drive-network.js';
import {
  motion,
  portApproach,
  portDeparture,
} from '../src/games/happy/renderer.js';
import { viewAt, project } from '../src/games/happy/ports.js';
import { CONTROL_WINDOWS } from '../src/games/happy/controls.js';
import { NAV, PLAYER_Z, point } from '../src/games/happy/route.js';
import {
  createRun,
  snapshot,
  step,
  visiblePickups,
} from '../src/games/happy/simulation.js';
import { trafficOnRoad } from '../src/games/happy/traffic.js';
import tokyo from '../src/games/happy/tokyo-routes.json' with { type: 'json' };
import shonan from '../src/games/happy/shonan-routes.json' with { type: 'json' };
import tokai from '../src/games/happy/tokai-routes.json' with { type: 'json' };
import kansai from '../src/games/happy/kansai-routes.json' with { type: 'json' };

const lines = new Map();
for (const data of [shonan, tokai, kansai]) {
  for (const { properties, geometry } of data.features)
    if (properties.kind === 'road')
      lines.set(properties.city, geometry.coordinates);
}
for (const { id, geometry } of tokyo.features)
  lines.set(
    id === 'approach' ? 'SHINJUKU' : id.toUpperCase(),
    geometry.coordinates,
  );
const line = (scene) =>
  scene.points ?? lines.get(scene.name) ?? localRoad(scene.name);
function samePoint(actual, expected, key) {
  for (const axis of [0, 1])
    assert.ok(Math.abs(actual[axis] - expected[axis]) <= 0.00000051, key);
}

function checkRoadResume(route, scene, link) {
  const run = Object.assign(createRun(), route, {
    status: 'running',
    drive: {
      path: route.drive.path,
      completed: 1,
      meter: 1,
      rows: [
        { name: route.drive.rows?.at(-1)?.name ?? 'NAKANO', time: 1, score: 0 },
      ],
    },
    progress: stageTime(link.start + link.seconds / 2, link),
    routeChoices: { ...route.routeChoices },
  });
  for (const fork of NAV.FORKS)
    if (!scene.region && fork.city === scene.name && fork.time < run.progress)
      run.routeChoices[fork.id] ??= fork.choose;
  const copy = createRun(JSON.parse(JSON.stringify(snapshot(run))));
  const resumed = roadLink(
    copy,
    sceneForStage(copy.checkpoint, copy.routeChoices),
  );
  assert.equal(
    copy.progress,
    run.progress,
    scene.name + ' / ' + link.destination,
  );
  assert.deepEqual(
    roadPosition(resumed, copy.progress),
    roadPosition(link, run.progress),
  );
}

test('every reachable exit, shared approach, return and terminal connects to its city streets', () => {
  const checked = new Set();
  const visited = new Set();
  function check(link, from, to) {
    const key = from + '>' + to;
    assert.ok(link, key);
    assert.equal(link.line, roads[key].line, key);
    checked.add(key);
    for (let i = 1; i < link.points.length; i++)
      assert.ok(link.length[i] > link.length[i - 1], key);
    for (const f of [0.01, 0.25, 0.5, 0.75, 0.99]) {
      const time = stageTime(link.start + link.timeAt(f * link.meters), link);
      const p = roadPosition(link, time);
      assert.ok(Math.abs(p.remaining - (1 - f) * link.meters) < 0.001, key);
      assert.ok(p.lon > 120 && p.lon < 150 && p.lat > 23 && p.lat < 47, key);
    }
  }
  function continuous(a, b, key) {
    for (const depth of [PLAYER_Z, 80, 240, 550, 1260]) {
      const before = point(depth, a);
      const after = point(depth, b);
      for (const field of ['center', 'half', 'y'])
        assert.ok(
          Math.abs(after[field] - before[field]) < 1,
          key + ' ' + field,
        );
    }
  }
  const terminals = {
    ...Object.fromEntries(
      Object.keys(crossings).map((id) => [id, [id + '_OUT', id + '_IN']]),
    ),
    north: ['AOMORI_PORT', 'HAKODATE_PORT'],
    south: ['HAKODATE_PORT', 'AOMORI_PORT'],
    motobu: ['KAGOSHIMA_PORT', 'MOTOBU_PORT'],
    ishigaki: ['NAHA_PORT', 'ISHIGAKI_PORT'],
  };
  function visit(path, scene) {
    const from = roadKey(scene);
    if (visited.has(path + from)) return;
    visited.add(path + from);
    const current = CITY_JUNCTIONS.find((f) => f.alternate === scene);
    const fork =
      !scene.region && CITY_JUNCTIONS.find((f) => f.city === scene.name);
    for (const turn of [-1, 1]) {
      const routeChoices = scene.region ? { japan: scene.region } : {};
      if (current) routeChoices[current.id] = 1;
      if (fork) routeChoices[fork.id] = turn;
      const run = {
        checkpoint: scene.index,
        progress: scene.end - 0.5,
        drive: { path },
        routeChoices,
        turn,
      };
      const target = nextRoad(run);
      const link = roadLink(run, scene);
      if (!target) {
        assert.equal(scene.name, 'ISHIGAKI');
        assert.equal(link, undefined);
        continue;
      }
      const next = sceneForStage(
        target.index,
        target.region
          ? { japan: target.region }
          : routeChoices.japan
            ? {}
            : routeChoices,
      );
      const to = roadKey(next);
      if (link) checkRoadResume(run, scene, link);
      const start = line(scene).at(-1),
        end = line(next)[0];
      if (target.crossing) {
        const [outbound, inbound] = terminals[target.crossing];
        check(link, from, outbound);
        samePoint(link.points[0], start, from);
        for (const f of [0.01, 0.5, 0.99]) {
          const t = stageTime(link.start + link.timeAt(f * link.meters), link);
          const m = motion(t, routeChoices, run);
          const edge = point(m.japan.end - m.travel, m);
          const port = portApproach(m);
          const p = project(port.car, port);
          assert.ok(Math.abs(p.x - edge.center) < 0.01, outbound);
          assert.ok(Math.abs(p.y - edge.y) < 0.01, outbound);
          assert.ok(
            Math.abs(p.scale * port.car.half - edge.half) < 0.01,
            outbound,
          );
        }
        const landing = {
          checkpoint: next.index,
          progress: next.start,
          drive: { path: target.path, rows: [{ name: scene.name }] },
          routeChoices: next.region ? { japan: next.region } : {},
          lane: 0,
          velocity: 0,
        };
        const arrival = roadLink(landing, next);
        check(arrival, inbound, to);
        checkRoadResume(landing, next, arrival);
        samePoint(arrival.points.at(-1), end, to);
        const voyage = {
          type: target.crossing,
          from: scene.name,
          to: next.name,
          time: CONTROL_WINDOWS[0].leg.end - 0.0001,
        };
        const ship = { ...landing, voyage };
        // Align the player and camera on both outer lanes, including a
        // shoulder approach where the chase camera has started following.
        const finalTime = stageTime(link.start + link.seconds - 0.00001, link);
        const incoming = motion(finalTime, routeChoices, run);
        for (const lane of [-1, 0, 1, 1.35]) {
          incoming.cameraOffset = Math.max(0, lane - 1) * 72;
          const road = point(PLAYER_Z, incoming);
          const entry = viewAt(CONTROL_WINDOWS[0].turn, {
            ...ship,
            lane,
            cameraLane: lane,
          });
          const car = project(entry.car, entry);
          assert.ok(
            Math.abs(car.x - (road.center + (road.half * 2 * lane) / 3)) < 1,
            outbound,
          );
          assert.ok(Math.abs(car.y - road.y) < 1, outbound);
        }
        continuous(
          portDeparture(ship, viewAt(voyage.time, ship)),
          motion(next.start, landing.routeChoices, landing),
          inbound,
        );
      } else if (scene === SCENES.at(-3) || scene === SCENES.at(-2)) {
        assert.equal(link, undefined);
      } else if (start.every((p, i) => p === end[i])) {
        assert.equal(link, undefined);
      } else {
        check(link, from, to);
        samePoint(link.points[0], start, from);
        samePoint(link.points.at(-1), end, to);
        assert.equal(link.next, next);
        const view = (t) => motion(t, routeChoices, run);
        const gate = scene.end - 2;
        const key = from + '>' + to;
        continuous(view(gate - 0.0001), view(gate + 0.0001), key);
        continuous(
          view(stageTime(scene.end - 0.0001, link)),
          view(stageTime(scene.end + 0.0001, link)),
          key,
        );
        const choices = next.region
          ? { japan: next.region }
          : scene.region
            ? {}
            : routeChoices;
        continuous(
          view(scene.end - 0.0001),
          motion(next.start, choices, {
            routeChoices: choices,
            checkpoint: next.index,
            drive: { path: target.path },
          }),
          key,
        );
      }
      visit(target.path, next);
    }
  }
  visit('main', SCENES[0]);
  assert.deepEqual(
    [...Object.keys(roads).filter((key) => !checked.has(key))],
    [],
  );
});

test('right at Nakano passes Shinjuku 4 and keeps the car on the route until the Tokyo checkpoint', () => {
  const scene = SCENES[0];
  const run = Object.assign(createRun(), {
    status: 'running',
    speed: 340,
    lane: 1,
    progress: scene.end - 2.01,
  });
  step(run, {}, 0.04);
  assert.equal(run.turn, 1);
  const link = roadLink(run, scene);
  assert.equal(link.destination, 'TOKYO');
  assert.ok(
    link.points.some(
      ([x, y]) => Math.hypot(x - 139.70415, y - 35.68971) < 0.00018,
    ),
  );
  run.lane = 0;
  let remaining = Infinity,
    shinjuku = false,
    foundHeart = false,
    frames = 0;
  while (run.checkpoint === 0 && frames++ < 800) {
    const p = roadPosition(link, run.progress);
    if (p) {
      assert.ok(p.remaining < remaining);
      remaining = p.remaining;
      shinjuku ||= p.label.includes('SHINJUKU');
      foundHeart ||= visiblePickups(run).some((h) => h.z < 200);
      assert.equal(run.checkpointResult, null);
      assert.equal(run.turn, 1);
    }
    step(run, {}, 1 / 60);
  }
  assert.equal(run.checkpoint, 1);
  assert.ok(shinjuku && foundHeart);
  assert.ok(remaining < 75);
  assert.ok(run.elapsed >= 2 + link.seconds);
});

test('Tokyo Bay bends and Rainbow Bridge move with the car between Tokyo and Chiba', () => {
  const scene = JAPAN_SCENES.kanto.find((s) => s.name === 'TOKYO');
  const run = Object.assign(createRun(), {
    status: 'running',
    drive: { path: 'tokyoBay' },
    routeChoices: { japan: 'kanto' },
    speed: 340,
    checkpoint: scene.index,
    progress: scene.end - 0.5,
  });
  const link = roadLink(run, scene);
  assert.equal(link.next.name, 'CHIBA');
  assert.ok(link.meters > 40000 && link.meters < 43000);
  const timeAt = (meters) => stageTime(scene.end + link.timeAt(meters), link);
  const m = motion(timeAt(5000), run.routeChoices, run);
  assert.ok(Math.abs(m.position.lon - 139.763) < 0.002);
  assert.ok(Math.abs(m.position.lat - 35.6365) < 0.002);
  assert.equal(m.japan.bridgeAt(m.travel + PLAYER_Z).kind, 'suspension');
  assert.equal(point(PLAYER_Z, m).y, 268);
  assert.match(m.position.label, /RAINBOW BRIDGE/);
  assert.match(roadPosition(link, timeAt(19000)).label, /URAYASU/);
  assert.match(roadPosition(link, timeAt(28000)).label, /FUNABASHI/);
  const initial = timeAt(14000);
  run.progress = initial;
  run.status = 'paused';
  step(run, {}, 0.25);
  assert.equal(run.progress, initial);
  run.status = 'running';
  const normal = structuredClone(run);
  for (let i = 0; i < 20; i++) {
    step(run, { brake: true }, 0.04);
    step(normal, {}, 0.04);
  }
  assert.ok(roadTime(normal.progress, link) > roadTime(run.progress, link));
  assert.ok(
    roadPosition(link, initial).remaining >
      roadPosition(link, run.progress).remaining,
  );
  assert.equal(run.checkpoint, scene.index);
  const cars = trafficOnRoad(run.progress, run.traffic, scene, link.next);
  assert.ok(cars.length > 0);
  assert.ok(cars.every((car) => car.z > PLAYER_Z));
});

test('each E6 stage and its connecting roads follow the through highway including both river decks', () => {
  const express = roads['j.CHIBA>j.MITO'];
  const line = roadLine(express);
  const via = JAPAN_SCENES.kanto.slice(0, 8);
  const decks = [];
  let meters = 0,
    vertex = 0;
  for (const [i, city] of via.slice(0, -1).entries()) {
    const next = via[i + 1];
    const link = roads[roadKey(city) + '>' + roadKey(next)];
    for (const [a, b, kind] of link.bridges ?? [])
      decks.push([a + meters, b + meters, kind]);
    const points = roadLine(link);
    assert.deepEqual(points, line.slice(vertex, vertex + points.length));
    meters += link.meters;
    vertex += points.length - 1;
    if (next.name === 'MITO') break;
    const [start, end, name] = express.places[i];
    assert.equal(next.name, name);
    assert.equal(next.road, 'E6');
    assert.equal(meters, start);
    samePoint(next.points[0], line[vertex], name);
    for (const p of next.points.slice(1)) {
      const a = line[vertex],
        b = line[vertex + 1];
      if (p[0] === b[0] && p[1] === b[1]) vertex++;
      else
        samePoint(
          p,
          a.map((v, j) => (v + b[j]) / 2),
          name,
        );
    }
    meters = end;
  }
  assert.equal(vertex, line.length - 1);
  assert.equal(meters, express.meters);
  assert.deepEqual(decks, express.bridges);
  assert.deepEqual(
    decks.map(([a, b]) => b - a),
    [414, 775],
  );
});

test('Matsuyama returns to Hiroshima by road across the Shimanami Kaido decks', () => {
  const scene = JAPAN_SCENES.shikoku.at(-1);
  const run = Object.assign(createRun(), {
    status: 'running',
    drive: { path: 'shikoku' },
    routeChoices: { japan: 'shikoku' },
    speed: 340,
    checkpoint: scene.index,
    progress: scene.end - 0.8,
  });
  assert.equal(scene.name, 'MATSUYAMA');
  const link = roadLink(run, scene);
  assert.equal(link.destination, 'HIROSHIMA');
  assert.equal(link.crossing, undefined);
  assert.ok(link.meters > 180000 && link.meters < 190000);
  assert.equal(link.bridges.length, 9);
  const at = (meters) =>
    motion(
      stageTime(scene.end + link.timeAt(meters), link),
      run.routeChoices,
      run,
    );
  assert.match(at(47000).position.label, /IMABARI E76/);
  assert.match(at(96500).position.label, /ONOMICHI E76/);
  assert.match(at(120000).position.label, /E2/);
  for (const [start, end, kind] of link.bridges) {
    const deck = at((start + end) / 2);
    assert.equal(deck.japan.bridgeAt(deck.travel + PLAYER_Z).kind, kind);
    assert.equal(deck.port, null);
    assert.equal(point(PLAYER_Z, deck).y, 268);
    for (const edge of [start, end]) {
      const before = point(350, at(edge - 0.01));
      const after = point(350, at(edge + 0.01));
      for (const key of ['center', 'y', 'half'])
        assert.ok(Math.abs(before[key] - after[key]) < 1);
    }
  }
});
