import assert from 'node:assert/strict';
import test from 'node:test';
import {
  crewMotion,
  drawCockpitCrew,
  RESTING_CREW,
  soundtrackBeat,
} from '../src/games/happy/crew.js';
import cues from '../src/games/happy/crew-beats.json' with { type: 'json' };
import { createRun, snapshot } from '../src/games/happy/simulation.js';
import { musicOnsets } from '../public/game/radio/src/music-reactivity.js';

function musicAt(beat) {
  const i = Math.floor(beat / 8),
    q = (beat % 8) / 8;
  return {
    musicTime: (cues[i] + (cues[i + 1] - cues[i]) * q) / 1000,
    bass: 0.85,
    percussion: 0.7,
    pulse: 0,
  };
}

test('the theme follows recorded kicks through the opening and the later tempo changes', () => {
  for (const time of [
    0.32723, 30.149, 75.576, 145.427, 240.571, 300.665, 380.623, 450.704,
    550.517, 681.459, 717.82655,
  ]) {
    const beat = soundtrackBeat(time);
    assert.ok(Math.abs(beat - Math.round(beat)) < 0.06, `kick at ${time}s`);
  }
  assert.ok(
    soundtrackBeat(31) - soundtrackBeat(30) >
      soundtrackBeat(681) - soundtrackBeat(680),
  );
  for (let i = 0; i < cues.length - 1; i++) {
    assert.ok(cues[i + 1] > cues[i]);
    assert.ok(Math.abs(soundtrackBeat(cues[i] / 1000) - i * 8) < 1e-9);
  }
});

test('both characters dip on the beat, answer each other and land shared accents', () => {
  const run = { crewSeed: 13 };
  const poses = [new Set(), new Set()],
    bars = new Set();
  let raisedInAnswer = false,
    together = false;
  for (let bar = 0; bar < 48; bar++) {
    const at = (offset) => crewMotion(musicAt(bar * 4 + offset), run);
    const down = at(0),
      up = at(0.5);
    for (const role of ['driver', 'passenger'])
      assert.ok(down[role].height < up[role].height);
    const first = at(0.75),
      answer = at(2.75);
    raisedInAnswer ||=
      first.driver.pose === 1 &&
      first.passenger.pose === 0 &&
      answer.driver.pose === 0 &&
      answer.passenger.pose === 2;
    together ||= first.driver.pose === 1 && first.passenger.pose === 1;
    const signature = [];
    for (const offset of [0.25, 0.75, 1.25, 1.5, 2.25, 2.75, 3.25, 3.5]) {
      const movement = at(offset);
      for (const [i, member] of [
        movement.driver,
        movement.passenger,
      ].entries()) {
        poses[i].add(member.pose);
        signature.push(
          member.pose,
          Math.sign(member.tilt),
          Math.round(member.y),
        );
        assert.ok(Math.abs(member.x) <= 1.4 && Math.abs(member.y) <= 2.8);
        assert.ok(
          Math.abs(member.tilt) <= 0.24 &&
            member.height >= 0.88 &&
            member.height <= 1,
        );
      }
    }
    bars.add(signature.join(','));
  }
  assert.deepEqual(poses, [new Set([0, 1, 2]), new Set([0, 1, 2])]);
  assert.ok(bars.size >= 8 && raisedInAnswer && together);
});

test('seeking, frame cadence, driving speed and checkpoint restores preserve a phrase', () => {
  const run = createRun(),
    saved = snapshot(run);
  const time = musicAt(149.4);
  const original = crewMotion(time, run);
  for (let beat = 255; beat > 145; beat -= 0.38) crewMotion(musicAt(beat), run);
  assert.deepEqual(
    crewMotion(time, { ...run, elapsed: 8, progress: 92, speed: 300 }),
    original,
  );
  assert.deepEqual(crewMotion(time, createRun(saved)), original);
  delete saved.crewSeed;
  assert.ok(Number.isInteger(createRun(saved).crewSeed));
  const signature = (seed) =>
    Array.from({ length: 12 }, (_, bar) =>
      crewMotion(musicAt(bar * 4 + 0.75), { crewSeed: seed }),
    );
  assert.notDeepEqual(signature(42), signature(87521));
  assert.equal(crewMotion(time, { ...run, reducedMotion: true }), RESTING_CREW);
  assert.equal(crewMotion(time, { ...run, crash: { age: 0.1 } }), RESTING_CREW);
  assert.equal(crewMotion(time, { ...run, crewPlayback: null }), RESTING_CREW);
});

test('alternate recordings move on their own bass attacks, fall quiet in gaps and follow a seek', () => {
  const frames = 110,
    data = new Uint8Array(frames * 5);
  for (const frame of [14, 24, 37, 91]) data[frame * 5] = 210;
  const onsets = musicOnsets({ frames, data });
  assert.deepEqual(onsets, [0.7, 1.2, 1.85, 4.55]);
  const radio = { theme: false, audible: true, onsets };
  const at = (time, themeBeat) =>
    crewMotion(musicAt(themeBeat), {
      crewSeed: 12,
      crewPlayback: { ...radio, time },
    });
  assert.equal(at(0.5, 0), RESTING_CREW);
  assert.equal(at(3.3, 12), RESTING_CREW);
  for (const time of onsets) assert.equal(at(time, 5).pulse, 1);
  const first = at(1.25, 4);
  at(4.8, 15);
  assert.deepEqual(at(1.25, 300), first);
  assert.ok(at(1.45, 4).driver.height > at(1.2, 4).driver.height);
  const live = (levels) =>
    crewMotion(musicAt(10), { crewPlayback: { ...radio, onsets: [], levels } });
  assert.equal(live({ active: false }), RESTING_CREW);
  const bass = live({ active: true, bass: 1, treble: 0 }),
    treble = live({ active: true, bass: 0, treble: 1 });
  assert.ok(
    bass.driver.height < treble.driver.height &&
      treble.passenger.y < bass.passenger.y,
  );
});

test('drawing uses the six existing sprites at the waist in the correct seats', () => {
  const occupants = Array.from({ length: 6 }, (_, image) => ({
    image,
    anchorX: 12,
    anchorY: 21,
  }));
  const images = [],
    seats = [],
    scales = [];
  const ctx = {
    save() {},
    restore() {},
    rotate() {},
    translate(...v) {
      seats.push(v);
    },
    drawImage(...v) {
      images.push(v);
    },
    scale(...v) {
      scales.push(v);
    },
  };
  drawCockpitCrew(
    ctx,
    occupants,
    {
      driver: { ...RESTING_CREW.driver, pose: 1 },
      passenger: { ...RESTING_CREW.passenger, pose: 2 },
    },
    160,
    240,
  );
  assert.deepEqual(images, [
    [5, -12, -21],
    [1, -12, -21],
  ]);
  assert.deepEqual(seats, [
    [150, 240],
    [170, 240],
  ]);
  assert.deepEqual(scales, [
    [1, 1],
    [-1, 1],
  ]);
});
