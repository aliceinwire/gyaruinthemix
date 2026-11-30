import assert from 'node:assert/strict';
import test from 'node:test';
import { crashPose } from '../src/games/happy/crash.js';
import { createCrashCharacters } from '../src/games/happy/crash-characters.js';

function artwork() {
  const previous = globalThis.document,
    palette = Array.from({ length: 32 }, (_, i) => `color-${i}`);
  globalThis.document = {
    createElement() {
      const canvas = { width: 0, height: 0 };
      let pixels;
      const context = {
        fillStyle: null,
        fillRect(x, y, width, height) {
          assert.ok([x, y, width, height].every(Number.isInteger));
          assert.ok(width > 0 && height > 0);
          assert.ok(palette.includes(this.fillStyle));
          pixels ??= new Array(canvas.width * canvas.height).fill(null);
          for (let yy = y; yy < y + height; yy++)
            for (let xx = x; xx < x + width; xx++)
              if (xx >= 0 && xx < canvas.width && yy >= 0 && yy < canvas.height)
                pixels[yy * canvas.width + xx] = this.fillStyle;
        },
      };
      canvas.getContext = () => context;
      canvas.pixels = () => pixels;
      return canvas;
    },
  };
  try {
    return createCrashCharacters(palette);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

test('both passengers settle upright at the same road height in their seated pose', () => {
  for (const direction of [-1, 1])
    for (const gentle of [false, true]) {
      const air = crashPose({ age: 0.5, direction }, gentle);
      assert.ok(air.people.every((p) => p.y < -10 && !p.landed));
      for (const age of [1.17, 1.3, 1.7, 2]) {
        const pose = crashPose({ age, direction }, gentle);
        for (const person of pose.people) {
          assert.equal(person.y, 0);
          assert.equal(Math.abs(person.angle), 0);
          assert.equal(person.seat, 1);
          assert.equal(person.landing, 1);
          assert.equal(person.landed, true);
        }
      }
    }
});

test('landing brings the torso upright smoothly before contact with the road', () => {
  let previous;
  for (let age = 0.9; age <= 1.3; age += 0.002) {
    const pose = crashPose({ age, direction: 1 });
    for (const [i, person] of pose.people.entries()) {
      assert.ok(person.seat >= 0 && person.seat <= 1);
      assert.ok(person.landing >= 0 && person.landing <= 1);
      if (person.seat > 0.8) assert.ok(Math.abs(person.angle) < 0.03);
      if (previous) {
        assert.ok(person.seat >= previous.people[i].seat);
        assert.ok(Math.abs(person.angle - previous.people[i].angle) < 0.02);
      }
    }
    previous = pose;
  }
});

test('flight and seated artwork have full bodies, distinctive clothes and ground anchors', () => {
  const actors = artwork();
  assert.equal(actors.length, 2);
  assert.notDeepEqual(actors[0].flight.pixels(), actors[1].flight.pixels());
  assert.notDeepEqual(actors[0].seated.pixels(), actors[1].seated.pixels());
  for (const actor of actors) {
    assert.ok(actor.seated.height < actor.flight.height);
    assert.ok(actor.seated.width > actor.flight.width);
    for (const pose of [actor.flight, actor.seated]) {
      const pixels = pose.pixels(),
        colors = new Set(pixels.filter(Boolean));
      assert.ok(
        colors.size >= 12,
        'Hair, skin, clothes and accessories have distinct tones',
      );
      assert.equal(pose.anchorX, Math.floor(pose.width / 2));
      assert.equal(pose.anchorY, pose.height - 2);
      const occupied = pixels
        .map((color, i) =>
          color ? [i % pose.width, Math.floor(i / pose.width)] : null,
        )
        .filter(Boolean);
      assert.ok(
        occupied.length > 450,
        'A full body replaces the narrow walking strip',
      );
      assert.ok(
        Math.max(...occupied.map(([x]) => x)) -
          Math.min(...occupied.map(([x]) => x)) >=
          30,
      );
      assert.ok(
        pixels.slice((pose.height - 6) * pose.width).some(Boolean),
        'Boots and hands meet the ground anchor',
      );
    }
    const seat = actor.seated,
      pixels = seat.pixels();
    for (const side of [-1, 1])
      assert.ok(
        pixels.some(
          (color, i) =>
            color &&
            Math.floor(i / seat.width) > 28 &&
            side * ((i % seat.width) - seat.anchorX) > 9,
        ),
        'The seated silhouette has bent legs and braced hands on both sides',
      );
  }
});
