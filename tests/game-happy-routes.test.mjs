import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SCENES,
  END,
  cityNamed,
  cityIndexAt,
  OLD_CITY_NAMES,
  ALL_CITIES,
} from '../src/games/happy/itinerary.js';
import {
  createRun,
  step,
  snapshot,
  validSave,
} from '../src/games/happy/simulation.js';
import {
  FORKS,
  branchOffset,
  routeAtTime,
  routeChoicesAt,
  routePace,
  separation,
} from '../src/games/happy/navigation.js';
import {
  distanceAt,
  camera,
  point,
  geometry,
  bridgeAt,
  bridgeRange,
  RATE,
} from '../src/games/happy/route.js';
import {
  TUNNELS,
  tunnelAt,
  tunnelCover,
  tunnelObjects,
  tunnelCrossSection,
  rasterizeTunnels,
} from '../src/games/happy/tunnels.js';
import { LANDMARKS, landmarksFor } from '../src/games/happy/landmarks.js';
import { section } from '../src/games/happy/markings.js';
import { resultsRows } from '../src/games/happy/results.js';
import { CRASH_SECONDS } from '../src/games/happy/crash.js';
import { createPickupSound } from '../src/games/happy/pickup-sound.js';
import { objects as worldObjects } from '../src/games/happy/world.js';

const saveAt = (name, extra = {}) => ({
  version: 2,
  checkpoint: cityNamed(name).index,
  score: 5000,
  health: 100,
  hearts: 0,
  elapsed: cityNamed(name).start,
  ...extra,
});
function runAt(t, extra = {}) {
  return Object.assign(createRun(saveAt(SCENES[cityIndexAt(t)].name)), {
    status: 'running',
    progress: t,
    speed: 340,
    ...extra,
  });
}
function advance(run, seconds, input = {}) {
  for (let i = 0; i < Math.ceil(seconds * 120); i++) step(run, input, 1 / 120);
}
test('34 connected cities use short Tokyo openings and keep both sea arrivals', () => {
  assert.equal(SCENES.length, 34);
  assert.equal(new Set(SCENES.map((s) => s.name)).size, 34);
  assert.equal(SCENES[0].duration, 12);
  assert.equal(SCENES[1].duration, 15);
  assert.equal(SCENES.at(-1).end, END);
  for (const [index, s] of SCENES.entries()) {
    assert.equal(s.index, index);
    assert.ok(s.end > s.start);
    if (index) assert.equal(s.start, SCENES[index - 1].end);
    assert.equal(cityIndexAt(s.start), index);
    assert.equal(cityIndexAt(s.end - 0.001), index);
  }
  assert.equal(cityNamed('KAGOSHIMA').start, 612);
  assert.equal(cityNamed('NAHA').start, 660);
  assert.equal(cityNamed('ISHIGAKI').start, 690);
  for (const name of [
    'SHIBUYA',
    'KAWASAKI',
    'FUJISAWA',
    'ATSUGI',
    'NUMAZU',
    'FUJIEDA',
    'OTSU',
    'FUKUYAMA',
    'YAMAGUCHI',
    'KURUME',
  ])
    assert.ok(cityNamed(name));
});
test('every old city save resumes in the same named city after expansion', () => {
  for (const [checkpoint, name] of OLD_CITY_NAMES.entries()) {
    const run = createRun({
      version: 1,
      checkpoint,
      score: 12000,
      health: 60,
      hearts: 14,
      elapsed: checkpoint * 30,
    });
    assert.equal(SCENES[run.checkpoint].name, name);
    assert.equal(run.progress, cityNamed(name).start);
    assert.equal(run.score, 12000);
    assert.equal(run.elapsed, checkpoint * 30);
    const save = snapshot(run);
    assert.equal(save.version, 2);
    assert.equal(validSave(save), true);
    assert.equal(createRun(save).progress, run.progress);
  }
  assert.equal(createRun(saveAt('NAKANO', { health: 1 })).health, 1);
});
test('earlier city results migrate by city name without inventing the added cities', () => {
  const run = createRun({
    version: 1,
    checkpoint: 3,
    score: 900,
    health: 80,
    hearts: 2,
    elapsed: 90,
    ledger: {
      cities: [0, 1, 2].map((index) => ({ index, time: 30, score: 300 })),
      startedAt: 90,
      startScore: 900,
      earlierTime: 0,
      earlierScore: 0,
    },
  });
  const rows = resultsRows(run);
  assert.equal(rows[cityNamed('YOKOHAMA').index].score, 300);
  assert.equal(rows[cityNamed('SHIBUYA').index].score, null);
  assert.equal(run.ledger.cities.filter(Boolean).length, 3);
  assert.equal(
    run.ledger.cities.reduce((n, row) => n + (row?.score || 0), 0),
    900,
  );
});
test('left and right steering commit different roads and cannot switch after the fork', () => {
  for (const fork of FORKS)
    for (const side of [-1, 1]) {
      const run = runAt(fork.time - 0.01, { lane: side * 0.9 });
      step(run, { steer: side }, 0.03);
      assert.equal(run.routeChoices[fork.id], side);
      assert.deepEqual(
        routeAtTime(run.progress, run.routeChoices),
        side < 0 ? fork.left : fork.right,
      );
      advance(run, 0.3, { steer: -side });
      assert.equal(run.routeChoices[fork.id], side);
    }
});
test('returning to the centre clears the Chofu preview and keeps the Shibuya road', () => {
  const fork = FORKS.find((f) => f.city === 'SHINJUKU');
  const run = runAt(fork.time - 1.8);
  advance(run, 0.35, { steer: 1 });
  assert.equal(routeChoicesAt(run)[fork.id], 1);
  assert.equal(run.routeChoices[fork.id], undefined);
  advance(run, 0.35, { steer: -1 });
  advance(run, 0.5);
  assert.ok(Math.abs(run.lane) < 0.1);
  assert.equal(run.routePreview, null);
  assert.equal(routeChoicesAt(run)[fork.id], undefined);
  advance(run, 0.65);
  assert.equal(run.routeChoices[fork.id], -1);
  assert.equal(routeAtTime(run.progress, run.routeChoices)[1], 'SHIBUYA');
});

test('a turn requires the right lane at the split even with last-moment steering', () => {
  for (const fork of FORKS) {
    for (const [lane, steer, expected] of [
      [0, 1, -1],
      [0.54, 0, -1],
      [0.55, 0, 1],
      [1, -1, 1],
    ]) {
      const run = runAt(fork.time - 0.001, { lane });
      step(run, { steer }, 1 / 120);
      assert.equal(run.routeChoices[fork.id], expected, fork.city);
      assert.equal(run.routeEvent.side, expected);
      assert.equal(run.routePreview, null);
    }
  }
});

test('road choices alter actual journey pace and survive only completed-city saves', () => {
  const f = FORKS.find((fork) => fork.city === 'KAWASAKI'),
    left = runAt(f.time + 0.5),
    right = runAt(f.time + 0.5);
  left.routeChoices[f.id] = -1;
  right.routeChoices[f.id] = 1;
  advance(left, 1);
  advance(right, 1);
  assert.ok(right.progress > left.progress + 0.08);
  assert.ok(
    routePace(f.time + 1, right.routeChoices) >
      routePace(f.time + 1, left.routeChoices),
  );
  assert.deepEqual(snapshot(right).routeChoices, {});
  right.checkpoint++;
  right.progress = SCENES[right.checkpoint].start;
  assert.equal(snapshot(right).routeChoices[f.id], 1);
  assert.equal(createRun(snapshot(right)).routeChoices[f.id], 1);
});
test('destination exits diverge and local lanes rejoin with clean road edges', () => {
  for (const f of FORKS) {
    assert.equal(separation(f, f.world), 0);
    assert.equal(branchOffset(f, f.world, 1), 0);
    if (f.alternate) {
      assert.ok(
        separation(f, f.endWorld) > separation(f, (f.world + f.endWorld) / 2),
      );
      assert.ok(Math.abs(branchOffset(f, f.endWorld, 1)) > 1000);
    } else {
      assert.equal(separation(f, f.endWorld), 0);
      assert.equal(branchOffset(f, f.endWorld, 1), 0);
    }
    const row = { center: 160, half: 50 };
    assert.equal(section(row, f, 0).overlap, true);
    assert.equal(section(row, f, 0).union.length, 1);
    for (const side of [-1, 1]) {
      const cross = section(
        row,
        f,
        branchOffset(f, (f.world + f.endWorld) / 2, 0.1, { [f.id]: side }),
      );
      assert.equal(cross.overlap, false);
      assert.equal(cross.union.length, 2);
      assert.equal(cross.roads[0].half, cross.roads[1].half);
      assert.ok(cross.exposed(cross.roads[0].center, 'main'));
    }
  }
});
test('both junction choices keep hills, road rows and sign projection finite', () => {
  for (const f of FORKS)
    for (const side of [-1, 1])
      for (const t of [
        f.time - 0.05,
        f.time + 0.05,
        (f.time + f.endTime) / 2,
        f.endTime + 0.05,
      ]) {
        const travel = distanceAt(t),
          m = { travel, routeChoices: { [f.id]: side }, ...camera(travel, 0) };
        for (const z of [8, 24, 100, 300, 1500, 6000])
          assert.ok(
            Object.values(point(z, m))
              .filter((v) => typeof v === 'number')
              .every(Number.isFinite),
          );
        const g = geometry(m);
        assert.ok(g.rows.filter(Boolean).length > 20);
      }
});
test('river crossings return to city streets and their rails end at the abutment', () => {
  for (const scene of SCENES.filter((s) =>
    ['river', 'arch'].includes(s.bridge),
  )) {
    const range = bridgeRange(scene);
    assert.ok(range.end - range.start < RATE * 3, scene.name);
    assert.equal(bridgeAt(distanceAt(scene.start + 5))?.kind, scene.bridge);
    assert.equal(bridgeAt(distanceAt(scene.start + 8)), null, scene.name);
    const rails = worldObjects(range.start - 1).filter(
      (o) =>
        o.type === 'rail' &&
        o.kind === scene.bridge &&
        o.world < distanceAt(scene.end),
    );
    assert.ok(rails.length > 0);
    assert.ok(
      rails.every((o) => o.world >= range.start && o.world < range.end),
    );
  }
  for (const tunnel of TUNNELS) {
    const bridge = bridgeAt(
      distanceAt((tunnel.startTime + tunnel.endTime) / 2),
    );
    assert.ok(!bridge || bridge.kind === 'flyover', tunnel.city);
  }
  const street = worldObjects(distanceAt(cityNamed('KAWASAKI').start + 8));
  assert.ok(street.some((o) => o.type === 'prop' && o.category === 'building'));
});
test('enclosed and open-sided tunnels follow the chosen road and keep open views', () => {
  assert.ok(TUNNELS.length >= 10);
  const f = FORKS.find((f) => f.city === 'HAKONE'),
    t = cityNamed('HAKONE').start + 10;
  assert.equal(tunnelAt(t, { [f.id]: -1 }).kind, 'gallery');
  assert.equal(tunnelAt(t, { [f.id]: 1 }).kind, 'closed');
  assert.equal(tunnelCover(t, { [f.id]: 1 }), 1);
  for (const tunnel of TUNNELS) {
    assert.ok(tunnel.startTime >= cityNamed(tunnel.city).start);
    assert.ok(tunnel.endTime <= cityNamed(tunnel.city).end);
    assert.ok([-1, 1].includes(tunnel.openSide));
    for (const side of [-1, 1]) {
      const t = (tunnel.startTime + tunnel.endTime) / 2,
        travel = distanceAt(t),
        m = {
          travel,
          routeChoices: tunnel.fork ? { [tunnel.fork.id]: side } : {},
          ...camera(travel, 0),
        };
      const parts = tunnelObjects(travel).filter((o) => o.tunnel === tunnel);
      assert.ok(parts.length);
      for (const part of parts)
        for (const world of [part.near, part.far]) {
          const p = tunnelCrossSection(world, tunnel, m);
          assert.ok(Object.values(p).every(Number.isFinite));
          assert.ok(p.left < p.right && p.roof < p.y);
        }
    }
  }
});
test('tunnel surfaces respect nearer road depth at entrances and exits on either route', () => {
  for (const tunnel of TUNNELS)
    for (const side of [-1, 1]) {
      for (const t of [
        tunnel.startTime - 0.1,
        tunnel.startTime + 0.1,
        (tunnel.startTime + tunnel.endTime) / 2,
        tunnel.endTime - 0.1,
        tunnel.endTime + 0.1,
      ]) {
        const travel = distanceAt(t),
          m = {
            travel,
            routeChoices: tunnel.fork ? { [tunnel.fork.id]: side } : {},
            ...camera(travel, 0),
          };
        m.geometry = geometry(m);
        const raster = rasterizeTunnels(m);
        for (let y = 32; y < 282; y++)
          for (let x = 0; x < 320; x++) {
            const i = (y - 32) * 320 + x;
            if (!raster.colors[i]) continue;
            assert.ok(
              Number.isFinite(raster.depth[i]) && raster.depth[i] >= 8 - 1e-5,
            );
            assert.ok(
              raster.depth[i] <= (m.geometry.rows[y]?.z ?? Infinity) + 0.021,
              `${tunnel.city} ${t}: surface in front of nearer road`,
            );
          }
      }
    }
});
test('parallel tunnels finish before their road envelopes overlap at the merge', () => {
  for (const tunnel of TUNNELS.filter((t) => t.fork))
    for (const world of [tunnel.start, tunnel.end]) {
      const gap = Math.abs(
        branchOffset(tunnel.fork, world, 1, { [tunnel.fork.id]: tunnel.side }),
      );
      assert.ok(gap > cityNamed(tunnel.city).width * 2.8, tunnel.city);
    }
});
test('tunnel interiors have no trees or buildings planted beside the road', () => {
  for (const tunnel of TUNNELS) {
    const objects = worldObjects(tunnel.start - 20).filter(
      (o) =>
        o.type === 'prop' && o.world >= tunnel.start && o.world <= tunnel.end,
    );
    assert.ok(
      objects.every((o) => o.offset > 42),
      tunnel.city,
    );
  }
});
test('each city has its own named landmarks, with Ayumi reserved for the road', () => {
  assert.equal(LANDMARKS.length, ALL_CITIES.length * 2 - 2);
  assert.ok(new Set(LANDMARKS.map((s) => s.kind)).size >= 25);
  for (const s of ALL_CITIES) {
    const sites = landmarksFor(s.name);
    assert.equal(sites.length, ['ATSUGI', 'UJI'].includes(s.name) ? 1 : 2);
    assert.equal(new Set(sites.map((site) => site.name)).size, sites.length);
    assert.ok(sites.every((s) => s.width > 0 && Number.isInteger(s.index)));
  }
});
test('zero-life crashes reset every score subtotal and stop before checkpoint healing', () => {
  const run = runAt(SCENES[1].start - 0.001, {
    health: 0,
    score: 8000,
    checkpoint: 0,
  });
  run.ledger.earlierScore = 8000;
  run.ledger.startScore = 8000;
  step(run, {}, 0.02);
  assert.equal(run.health, 0);
  assert.equal(run.score, 0);
  assert.equal(run.crash.fatal, true);
  assert.equal(run.checkpoint, 0);
  assert.equal(run.ledger.startScore, 0);
  assert.equal(run.ledger.earlierScore, 0);
  advance(run, CRASH_SECONDS);
  assert.equal(run.status, 'crashed');
  assert.equal(run.health, 0);
  const continued = createRun({ ...snapshot(run), health: 100 });
  assert.equal(continued.progress, 0);
  assert.equal(continued.score, 0);
  assert.equal(continued.health, 100);
  assert.ok(continued.elapsed >= CRASH_SECONDS);
});

class AudioProbe {
  static instances = [];
  constructor() {
    this.state = 'suspended';
    this.currentTime = 2;
    this.destination = {};
    this.tones = [];
    this.gains = [];
    AudioProbe.instances.push(this);
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
  createOscillator() {
    const tone = {
      frequency: {
        values: [],
        setValueAtTime(v, t) {
          this.values.push([v, t]);
        },
      },
      connect(to) {
        this.output = to;
      },
      disconnect() {},
      start(t) {
        this.started = t;
      },
      stop(t) {
        this.stopped = t;
      },
    };
    this.tones.push(tone);
    return tone;
  }
  createGain() {
    const gain = {
      gain: {
        values: [],
        setValueAtTime(v, t) {
          this.values.push([v, t]);
        },
        linearRampToValueAtTime(v, t) {
          this.values.push([v, t]);
        },
        exponentialRampToValueAtTime(v, t) {
          this.values.push([v, t]);
        },
      },
      connect(to) {
        this.output = to;
      },
      disconnect() {},
    };
    this.gains.push(gain);
    return gain;
  }
}
test('heart sound unlocks on interaction and plays a brief quiet rising chime', () => {
  const before = AudioProbe.instances.length,
    sound = createPickupSound({ AudioContextClass: AudioProbe });
  assert.equal(sound.pickup(), false);
  assert.equal(AudioProbe.instances.length, before);
  sound.unlock();
  const context = AudioProbe.instances.at(-1);
  assert.equal(context.tones.length, 0);
  assert.equal(sound.pickup(), true);
  const tone = context.tones[0],
    gain = context.gains[0];
  assert.ok(tone.frequency.values[1][0] > tone.frequency.values[0][0]);
  assert.ok(tone.stopped - tone.started <= 0.15);
  assert.ok(Math.max(...gain.gain.values.map(([v]) => v)) < 0.2);
  assert.equal(tone.output, gain);
  assert.equal(gain.output, context.destination);
  sound.destroy();
  assert.equal(context.state, 'closed');
});
test('bumper and scrape use distinct falling tones and follow the game mute', () => {
  let muted = false;
  const sound = createPickupSound({
    AudioContextClass: AudioProbe,
    isMuted: () => muted,
  });
  sound.unlock();
  assert.equal(sound.impact(false), true);
  assert.equal(sound.impact(true), true);
  const [bumper, scrape] = AudioProbe.instances.at(-1).tones;
  assert.notEqual(bumper.type, scrape.type);
  for (const tone of [bumper, scrape])
    assert.ok(tone.frequency.values[0][0] > tone.frequency.values[1][0]);
  muted = true;
  assert.equal(sound.impact(false), false);
  sound.destroy();
});
test('radio volume scales heart chimes and zero volume stays silent', () => {
  let volume = 0.5;
  const sound = createPickupSound({
    AudioContextClass: AudioProbe,
    getVolume: () => volume,
  });
  sound.unlock();
  assert.equal(sound.pickup(), true);
  const context = AudioProbe.instances.at(-1);
  assert.equal(context.gains[0].gain.values[1][0], 0.055);
  volume = 0;
  assert.equal(sound.pickup(), false);
  assert.equal(context.tones.length, 1);
  sound.destroy();
});
test('muting, pausing and leaving the page stop pickup sounds without queuing old hearts', () => {
  let muted = true,
    playing = true;
  const sound = createPickupSound({
    AudioContextClass: AudioProbe,
    isMuted: () => muted,
    canPlay: () => playing,
  });
  const before = AudioProbe.instances.length;
  sound.unlock();
  assert.equal(AudioProbe.instances.length, before);
  muted = false;
  sound.unlock();
  assert.equal(sound.pickup(), true);
  const context = AudioProbe.instances.at(-1);
  sound.pause();
  assert.equal(context.tones[0].stopped, undefined);
  playing = false;
  assert.equal(sound.pickup(), false);
  playing = true;
  muted = true;
  assert.equal(sound.pickup(), false);
  sound.destroy();
  muted = false;
  sound.unlock();
  assert.equal(sound.pickup(), false);
});
test('pickup sound limits overlapping voices and silently tolerates unavailable audio', () => {
  const sound = createPickupSound({ AudioContextClass: AudioProbe });
  sound.unlock();
  for (let i = 0; i < 4; i++) assert.equal(sound.pickup(), true);
  assert.equal(sound.pickup(), false);
  AudioProbe.instances.at(-1).tones[0].onended();
  assert.equal(sound.pickup(), true);
  sound.destroy();
  const blocked = createPickupSound({
    AudioContextClass: class {
      constructor() {
        throw Error('Unavailable');
      }
    },
  });
  assert.doesNotThrow(() => blocked.unlock());
  assert.equal(blocked.pickup(), false);
});
