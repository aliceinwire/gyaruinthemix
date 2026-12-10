import assert from 'node:assert/strict';
import test from 'node:test';
import { cuePosition, cuePoints } from '../src/scripts/cue-drop.mjs';

test('each tempo puts the marker in the cue on the accented beat', () => {
  for (const bpm of [145, 160, 175]) {
    assert.equal(cuePosition(0, bpm).angle, 180);
    for (const beat of [4, 8, 12]) {
      const cue = cuePosition(((beat - 2) * 60000) / bpm, bpm);
      assert.equal(cue.beat, beat);
      assert.equal(cuePoints(cue.angle), 100);
    }
  }
});

test('both sides of the painted cue have the same scoring boundaries', () => {
  for (const [distance, points] of [
    [0, 100],
    [10, 100],
    [11, 60],
    [30, 60],
    [31, 0],
    [180, 0],
  ]) {
    assert.equal(cuePoints(distance), points);
    assert.equal(cuePoints(360 - distance), points);
  }
});
