import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_CITIES,
  CITY_JUNCTIONS,
  END,
  SCENES,
  cityNamed,
  sceneForStage,
} from '../src/games/happy/itinerary.js';
import {
  advanceDrive,
  createRun,
  cityAt,
  snapshot,
  step,
} from '../src/games/happy/simulation.js';
import { FORKS, routeAtTime } from '../src/games/happy/navigation.js';
import { currentCityResult, resultsRows } from '../src/games/happy/results.js';
import {
  distanceAt,
  profileAtTime,
  RATE,
  lateralAt,
  heightAt,
  baseHeightAt,
  bridgeAt,
  camera,
  point,
  PLAYER_Z,
} from '../src/games/happy/route.js';
import {
  objects,
  cityPlaceAt,
  landmarkTime,
} from '../src/games/happy/world.js';
import { LANDMARKS } from '../src/games/happy/landmarks.js';
import { cityProfile } from '../src/games/happy/city-profiles.js';
import { fixture } from '../src/games/happy/signage.js';
import { scorePost } from '../src/games/happy/score-share.js';
import { TRAFFIC } from '../src/games/happy/traffic.js';

test('each city exit leads into its signed destination, checkpoint and streetscape', () => {
  for (const fork of CITY_JUNCTIONS) {
    const origin = cityNamed(fork.city);
    const positions = [];
    for (const side of [-1, 1]) {
      const run = Object.assign(createRun(), {
        status: 'running',
        checkpoint: origin.index,
        progress: fork.time - 0.003,
        lane: side,
        speed: 340,
      });
      step(run, {}, 0.02);
      const signed = (side < 0 ? fork.left : fork.right)[1];
      assert.equal(run.routeChoices[fork.id], side);
      assert.equal(routeAtTime(run.progress, run.routeChoices)[1], signed);
      const sign = fixture(
        distanceAt(fork.time + 1),
        'route',
        run.routeChoices,
      );
      assert.equal(sign.route[1], signed);
      run.progress = origin.end - 0.003;
      step(run, {}, 0.02);
      assert.equal(cityAt(run), signed);
      assert.equal(currentCityResult(run).name, signed);
      assert.equal(run.checkpointResult.name, fork.city);
      const resumed = createRun(JSON.parse(JSON.stringify(snapshot(run))));
      assert.equal(cityAt(resumed), signed);
      const city = cityNamed(signed),
        middle = city.start + city.duration * 0.54,
        travel = distanceAt(middle);
      const profile = profileAtTime(middle, run.routeChoices);
      assert.equal(profile.scene.name, signed);
      assert.equal(profile.width, city.width);
      positions.push(lateralAt(travel, 950, run.routeChoices));
      const seenLandmarks = new Set();
      for (let t = city.start; t < city.end; t += 0.5)
        for (const prop of objects(distanceAt(t), run.routeChoices)) {
          if (prop.type === 'landmark' && prop.sceneIndex === city.index)
            seenLandmarks.add(LANDMARKS[prop.kind].city);
          if (
            prop.type === 'prop' &&
            Math.floor(prop.world / RATE) > city.start &&
            prop.world / RATE < city.end - 1
          ) {
            assert.equal(prop.city, signed);
            if (prop.family === 'cityBuildings')
              assert.equal(
                Math.floor(prop.kind / 9),
                cityProfile(signed).index,
              );
          }
        }
      assert.deepEqual([...seenLandmarks], [signed]);
      run.progress = city.end - 0.003;
      step(run, {}, 0.02);
      assert.equal(run.checkpointResult.name, signed);
      assert.equal(resultsRows(run)[city.index].name, signed);
      assert.equal(cityAt(run), SCENES[city.index + 1].name);
    }
    assert.notEqual(positions[0], positions[1], fork.city);
  }
});

test('alternate road grades meet the common road smoothly and keep the car grounded', () => {
  for (const { id, alternate: city } of CITY_JUNCTIONS) {
    const choices = { [id]: 1 };
    for (const t of [city.start, city.end]) {
      const w = t * RATE;
      assert.ok(Math.abs(heightAt(w, choices) - heightAt(w)) < 0.00001);
      assert.ok(
        Math.abs(
          heightAt(w + 1, choices) -
            heightAt(w - 1, choices) -
            (heightAt(w + 1) - heightAt(w - 1)),
        ) < 0.001,
      );
    }
    const w = (city.start + city.duration / 2) * RATE;
    assert.ok(
      Math.abs(baseHeightAt(w, choices) - baseHeightAt(w) - city.rise) < 0.001,
    );
    const m = { travel: w, routeChoices: choices, ...camera(w, 0, choices) };
    assert.ok(Math.abs(point(PLAYER_Z, m).y - 268) < 0.01);
  }
});

test('all destination combinations visit 34 distinct cities and converge on both sea legs and Ishigaki', () => {
  const paths = new Set();
  for (let mask = 0; mask < 2 ** CITY_JUNCTIONS.length; mask++) {
    const choices = Object.fromEntries(
      CITY_JUNCTIONS.map((f, i) => [f.id, mask & (1 << i) ? 1 : -1]),
    );
    const itinerary = SCENES.map((_, i) => sceneForStage(i, choices).name);
    assert.equal(itinerary[0], 'NAKANO');
    assert.equal(new Set(itinerary).size, 34);
    assert.deepEqual(itinerary.slice(-3), ['KAGOSHIMA', 'NAHA', 'ISHIGAKI']);
    for (const fork of FORKS.filter((f) => !f.alternate)) choices[fork.id] = 1;
    assert.deepEqual(
      SCENES.map((_, i) => sceneForStage(i, choices).name),
      itinerary,
    );
    paths.add(itinerary.join('/'));
  }
  assert.equal(paths.size, 128);
  assert.equal(new Set(ALL_CITIES.map((c) => c.name)).size, 41);
});

test('old local Fukuoka bypass choices keep Kurume in saved city results', () => {
  const run = createRun({
    version: 2,
    checkpoint: cityNamed('KURUME').index,
    health: 65,
    score: 1345,
    hearts: 12,
    elapsed: 601.25,
    routeChoices: { fukuoka: 1, hakone: 1 },
  });
  assert.equal(cityAt(run), 'KURUME');
  assert.equal(resultsRows(run)[run.checkpoint].name, 'KURUME');
  assert.equal(run.routeChoices.hakone, 1);
  assert.deepEqual([run.score, run.elapsed], [1345, 601.25]);
});

test('earlier Kyoto and Kobe bypass saves keep Osaka and Himeji in the ledger', () => {
  for (const name of ['OSAKA', 'HIMEJI']) {
    const checkpoint = cityNamed(name).index;
    const run = createRun({
      version: 2,
      checkpoint,
      routeChoices: { kyoto: 1, kobe: 1 },
      elapsed: cityNamed(name).start,
      health: 80,
      score: 200,
      hearts: 2,
    });
    assert.equal(cityAt(run), name);
    assert.equal(resultsRows(run)[checkpoint].name, name);
  }
});

test('Uji leaves the Osaka flyover for shops beside a short river crossing', () => {
  const scene = cityNamed('UJI'),
    choices = { 'kyoto-cities': 1 };
  const river = distanceAt(scene.start + 10),
    street = distanceAt(scene.start + 15);
  assert.equal(bridgeAt(river, choices).kind, 'river');
  assert.equal(bridgeAt(street).kind, 'flyover');
  assert.equal(bridgeAt(street, choices), null);
  assert.equal(heightAt(street, choices), baseHeightAt(street, choices));
  assert.ok(
    objects(street, choices).some(
      (o) => o.city === 'UJI' && o.category === 'building' && o.z < 350,
    ),
  );
});

test('the dashboard names the district on entry and the local landmark on approach', () => {
  for (const city of ALL_CITIES) {
    assert.equal(
      cityPlaceAt(city, city.start),
      cityProfile(city.name).district,
    );
  }
  for (const name of ['KYOTO', 'UJI', 'AKASHI', 'HIMEJI']) {
    const scene = cityNamed(name);
    for (const site of LANDMARKS.filter((s) => s.city === name)) {
      const time = landmarkTime(scene, site);
      assert.equal(cityPlaceAt(scene, time - 1), site.name);
      assert.notEqual(cityPlaceAt(scene, time + 0.7), site.name);
    }
  }
});

test('the Kagoshima checkpoint reaches the ferry on either approach from Fukuoka', () => {
  const port = cityNamed('KAGOSHIMA');
  for (const side of [-1, 1]) {
    const save = {
      version: 2,
      checkpoint: port.index,
      health: 100,
      score: 0,
      elapsed: port.start,
      hearts: 0,
      routeChoices: { 'fukuoka-cities': side },
    };
    for (const laneChange of [0, -1]) {
      const run = createRun(save);
      run.status = 'running';
      for (let frame = 0; frame < 60 * 45 && run.control !== 'boat'; frame++) {
        const steer = frame >= 12 && frame < 23 ? laneChange : 0;
        step(run, { steer }, 1 / 60);
      }
      assert.equal(run.control, 'boat');
      assert.equal(run.status, 'running');
      assert.ok(run.health > 0);
      if (laneChange === 0) assert.equal(run.health, 100);
    }
  }
});

test('a driven alternate route carries its actual stops and totals onto the Ishigaki score card', () => {
  const run = createRun();
  run.status = 'running';
  let lane = 0;
  const visited = new Set();
  for (let frame = 0; frame < 60000 && run.status === 'running'; frame++) {
    visited.add(cityAt(run));
    // Move across early enough to clear the rival on the Shizuoka approach.
    const choice = CITY_JUNCTIONS.find(
      (f) => run.progress > f.time - 4 && run.progress <= f.time,
    );
    if (choice) lane = 0.85;
    else {
      const approaching = TRAFFIC.filter(
        (car) =>
          car.passTime > run.progress && car.passTime < run.progress + 1.35,
      );
      const lanes = run.exitSign ? [-1, 0] : [-1, 0, 1];
      const free = lanes.filter((l) => !approaching.some((c) => c.lane === l));
      if (free.length && !free.includes(lane))
        lane = free.sort(
          (a, b) => Math.abs(a - run.lane) - Math.abs(b - run.lane),
        )[0];
    }
    const steer = (lane - run.lane) * 3 - run.velocity * 0.65;
    const checkpoint = run.checkpoint;
    step(run, { steer }, 1 / 60);
    if (run.checkpoint !== checkpoint) {
      assert.notEqual(run.turn, 1);
      advanceDrive(run);
    }
  }
  assert.equal(run.status, 'finished');
  assert.equal(run.progress, END);
  assert.equal(visited.size, 34);
  for (const fork of CITY_JUNCTIONS) {
    assert.equal(run.routeChoices[fork.id], 1);
    assert.ok(visited.has(fork.alternate.name));
    assert.ok(!visited.has(fork.left[1]));
  }
  const post = scorePost(run, 'en');
  assert.deepEqual(
    post.result.rows.map((r) => r.name),
    [...visited],
  );
  assert.equal(post.result.city, 'ISHIGAKI');
  assert.equal(
    post.result.score,
    post.result.rows.reduce((n, row) => n + row.score, 0),
  );
  assert.equal(
    Math.floor(run.elapsed * 100 + 1e-6),
    resultsRows(run).reduce((n, row) => n + Math.round(row.time * 100), 0),
  );
});
