import assert from 'node:assert/strict';
import test from 'node:test';
import { cityNamed, JAPAN_SCENES } from '../src/games/happy/itinerary.js';
import { japanRoad, drawJapanFlurries } from '../src/games/happy/japan-road.js';
import { motion } from '../src/games/happy/renderer.js';
import * as R from '../src/games/happy/route.js';

const cities = Object.values(JAPAN_SCENES).flat();
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);

test('tour roads keep the player, traffic and lane markings aligned through each city and the finish', () => {
  for (const [japan, stages] of Object.entries(JAPAN_SCENES)) {
    const choices = { japan };
    for (const s of stages) {
      for (const fraction of [0, 0.21, 0.5, 0.83, 0.999]) {
        const m = motion(s.start + s.duration * fraction, choices);
        assert.equal(m.scene, s);
        assert.equal(m.turn, null);
        assert.equal(m.ship, 0);
        assert.equal(m.profile.width, s.width);
        assert.equal(m.japan.skin.index >= 0, true);
        assert.ok(m.weather.palette.length);
        const p = R.point(R.PLAYER_Z, m);
        close(p.center, 160);
        close(p.y, 268);
        const { nodes, rows } = R.geometry(m);
        close(rows[268].center, p.center);
        close(rows[268].half, p.half);
        assert.ok(
          nodes.every((n) => Number.isFinite(n.y + n.center + n.half)),
          s.name,
        );
        const ahead = R.point(750, m);
        close(ahead.center - 160, R.lateralAt(m.travel, 750, choices));
      }
    }
    const end = stages.at(-1);
    assert.equal(motion(end.end + 0.02, choices).scene, end);
  }
});

test('mapped bends respect direction and distance along the road between unequally spaced points', () => {
  const stage = JAPAN_SCENES.hokkaido[0];
  for (const turn of [-1, 1]) {
    const { start, end, lateral } = R.japanCourse({
      ...stage,
      points: [
        [0, 0],
        [0, 0.01],
        [0, 0.02],
        [0, 1],
        [turn, 1],
      ],
    });
    const approach = (start + end) / 2 - R.PLAYER_Z - 300;
    close(lateral(approach, 150), 0);
    assert.ok(turn * lateral(approach, 750) > 30);
  }
});

test('each bridge carries the player on a guarded deck only between its mapped banks', () => {
  for (const name of ['NIIGATA', 'KOBE', 'IMABARI']) {
    const scene = cities.find((s) => s.name === name);
    const choices = { japan: scene.region };
    const road = japanRoad(scene);
    const { start, end } = R.bridgeRange(scene);
    const at = (f) => road.start + (road.end - road.start) * f;
    close(start, at(scene.bridgeSpan[0]));
    close(end, at(scene.bridgeSpan[1]));
    assert.equal(R.bridgeAt(start - 1, choices), null);
    assert.equal(R.bridgeAt(end + 1, choices), null);
    const kind = name === 'NIIGATA' ? 'river' : 'suspension';
    assert.equal(R.bridgeAt((start + end) / 2, choices).kind, kind);
    const objects = road.objects(start - 20);
    const towers = objects.filter((o) => o.type === 'tower');
    assert.equal(towers.length, { NIIGATA: 0, KOBE: 2, IMABARI: 6 }[name]);
    for (const tower of towers)
      assert.ok(tower.world > start && tower.world < end);
    assert.ok(objects.some((o) => o.type === 'rail' && o.kind === kind));
    assert.ok(
      objects.every(
        (o) =>
          o.world < start ||
          o.world > end ||
          ['rail', 'tower'].includes(o.type),
      ),
    );
  }
});

test('tour scenery follows the shore side and uses local route signs without classic exits or landmarks', () => {
  const waterfronts = new Set();
  for (const scene of cities) {
    const road = japanRoad(scene);
    if (scene.shore) waterfronts.add(scene.shoreSide);
    const signs = [];
    for (let w = road.start - 10; w < road.end; w += 900) {
      for (const obj of road.objects(w)) {
        assert.ok(['prop', 'japanSign', 'rail', 'tower'].includes(obj.type));
        if (obj.type === 'prop' && scene.shore)
          assert.notEqual(obj.side, scene.shoreSide);
        if (obj.type === 'japanSign') signs.push(obj.route);
      }
    }
    assert.ok(signs.length, scene.name);
    for (const route of signs)
      assert.deepEqual(route, [scene.road, scene.name]);
  }
  assert.deepEqual(waterfronts, new Set([-1, 1]));
});

test('reduced motion hides snow and autumn leaves', () => {
  for (const japan of ['hokkaido', 'tohoku']) {
    const m = motion(3, { japan });
    let count = 0;
    const ctx = {
      fillRect() {
        count++;
      },
    };
    drawJapanFlurries(ctx, m);
    assert.ok(count > 0);
    count = 0;
    drawJapanFlurries(ctx, { ...m, player: { reducedMotion: true } });
    assert.equal(count, 0);
  }
});

function approach(name, path, turn, preview) {
  const scene = cities.find((s) => s.name === name);
  const choices = { japan: scene.region };
  return motion(scene.end - 0.025, choices, {
    checkpoint: scene.index,
    drive: { path: path ?? scene.region },
    routeChoices: choices,
    turn,
    exitSign: { side: preview },
  });
}

test('main road exits project the selected city before the clock changes', () => {
  for (const [name, path, destination] of [
    ['NAKANO', null, 'TOKYO'],
    ['NUMAZU', 'suruga', 'SHIZUOKA'],
    ['NAGOYA', 'ise', 'TSU'],
    ['HIMEJI', 'sanyo', 'OKAYAMA'],
    ['KITAKYUSHU', 'kanmon', 'FUKUOKA'],
    ['KURUME', null, 'KUMAMOTO'],
  ]) {
    const scene = cityNamed(name);
    const run = {
      checkpoint: scene.index,
      routeChoices: {},
      turn: path ? null : 1,
      drive: path && { path },
    };
    const m = motion(scene.end - 0.001, run.routeChoices, run);
    assert.equal(m.scene, scene);
    const road = m.japan;
    const next = road.approach.scene;
    assert.equal(next.name, destination);
    assert.equal(m.profile.to, next);
    const target = japanRoad(next);
    assert.equal(m.weather.to, target.weather.to);
    const after = motion(next.start, { japan: next.region });
    for (const z of [R.PLAYER_Z, 85, 320, 750]) {
      const before = R.point(z, m);
      const point = R.point(z, after);
      assert.ok(Math.abs(before.y - point.y) < 1, name);
      assert.ok(Math.abs(before.center - point.center) < 1, name);
      assert.ok(Math.abs(before.half - point.half) < 1, name);
    }
    const ahead = road.objects(m.travel).filter((obj) => obj.world >= road.end);
    assert.deepEqual(
      ahead.map((obj) => obj.type),
      target
        .objects(target.start - (road.end - m.travel))
        .map((obj) => obj.type),
    );
  }
});

test('a cancelled right exit and a shared road keep their normal scenery', () => {
  for (const [name, turn] of [
    ['NAKANO', -1],
    ['OSAKA', 1],
  ]) {
    const scene = cityNamed(name);
    const run = {
      checkpoint: scene.index,
      routeChoices: {},
      turn,
      exitSign: { side: 1 },
    };
    const m = motion(scene.end - 0.005, run.routeChoices, run);
    assert.equal(m.japan.approach.scene, R.SCENES[scene.index + 1]);
    assert.equal(m.link.next.region, undefined);
    assert.equal(m.profile.to, R.SCENES[scene.index + 1]);
  }
});

test('scenery beyond the checkpoint follows the signed exit, committed turn and return direction', () => {
  for (const [args, city, region] of [
    [['CHIBA'], 'MITO', 'kanto'],
    [['WAKKANAI'], 'ASAHIKAWA', 'hokkaido'],
    [['ASAHIKAWA', 'hakodate'], 'SAPPORO', 'hokkaido'],
    [['FUKUSHIMA', 'morioka'], 'MAEBASHI', 'kanto'],
    [['UTSUNOMIYA', 'kanto', null, 1], 'FUKUSHIMA', 'tohoku'],
    [['UTSUNOMIYA', 'kanto', -1, 1], 'MAEBASHI', 'kanto'],
    [['OSAKA', 'kansai', -1], 'KOBE', undefined],
    [['OSAKA', 'kansai', 1], 'KOBE', undefined],
    [['TOKYO', 'tokyoBay'], 'CHIBA', 'kanto'],
    [['NAGOYA', 'fukui', 1], 'TSU', 'kansai'],
  ]) {
    const m = approach(...args);
    const road = m.japan;
    const next = road.approach.scene;
    assert.equal(next.name, city);
    assert.equal(next.region, region);
    const ahead = road.objects(m.travel).filter((o) => o.world >= road.end);
    assert.ok(
      ahead.some((o) => o.type === 'prop'),
      city,
    );
    for (const o of ahead) {
      close(o.world - m.travel, o.z);
      if (o.type === 'prop') assert.notEqual(o.side, road.approach.shoreSide);
    }
    if (region) {
      const target = japanRoad(next);
      const expected = target.objects(target.start - (road.end - m.travel));
      assert.deepEqual(
        ahead.map((o) => o.type),
        expected.map((o) => o.type),
      );
      close(
        road.lateral(road.end - R.PLAYER_Z, 750),
        target.lateral(target.start - R.PLAYER_Z, 750),
      );
    }
    const p = R.point(R.PLAYER_Z, m);
    close(p.center, 160);
    close(p.y, 268);
    assert.ok(
      R.geometry(m).nodes.every((n) =>
        Number.isFinite(n.y + n.center + n.half),
      ),
    );
  }
});

test('bridge approaches keep towers, cables and road height on the destination deck', () => {
  for (const [m, towers] of [
    [approach('ONOMICHI', 'chugoku', 1), 6],
    [approach('KYOTO'), 2],
    [approach('NAGANO'), 0],
  ]) {
    const road = m.japan;
    const next = japanRoad(road.approach.scene);
    const shift = road.end - next.start;
    const { start, end, kind } = next.deck;
    const at = (start + end) / 2;
    close(road.height(at + shift), next.height(at));
    assert.equal(road.bridgeAt(at + shift).kind, kind);
    assert.equal(road.bridgeAt(start + shift - 1), null);
    const objects = road.objects(m.travel).filter((o) => o.world >= road.end);
    assert.equal(objects.filter((o) => o.type === 'tower').length, towers);
    for (const o of objects) {
      if (o.type === 'tower')
        assert.ok(o.world > start + shift && o.world < end + shift);
      if (o.type === 'rail') assert.ok(o.start <= o.world && o.world <= o.stop);
    }
  }
});

test('ferries, flights and the last stop never draw another city across the water', () => {
  for (const args of [
    ['AOMORI', 'tohoku', 1],
    ['HAKODATE', 'hakodate'],
    ['MATSUYAMA'],
    ['KAGOSHIMA', 'saga'],
    ['NAHA'],
    ['ISHIGAKI'],
  ]) {
    const m = approach(...args);
    assert.equal(m.japan.approach, undefined);
    if (m.scene.name === 'ISHIGAKI') assert.equal(m.japan, japanRoad(m.scene));
    else
      assert.equal(
        m.link.destination,
        m.scene.name === 'NAHA' ? 'AIRPORT' : 'PORT',
      );
    assert.ok(m.japan.objects(m.travel).every((o) => o.world < m.japan.end));
  }
});
