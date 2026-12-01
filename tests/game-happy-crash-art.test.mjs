import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { PALETTE } from '../src/games/happy/renderer.js';
import sharp from 'sharp';
import { crashPose } from '../src/games/happy/crash.js';
import { CRASH_ART } from '../src/games/happy/crash-characters.js';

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

test('the driver leaves the right seat and both characters land inboard of the car', () => {
  for (const direction of [-1, 1]) {
    const launch = crashPose({ age: 0.12, direction });
    assert.equal(launch.people[0].x, 10);
    assert.equal(launch.people[1].x, -10);
    const landed = crashPose({ age: 1.5, direction });
    for (const person of landed.people) assert.ok(person.x * direction < 0);
  }
});

test('the tumble progresses through distinct poses and keeps the landing planted', () => {
  assert.deepEqual(
    [0.12, 0.5, 0.9, 1.3].map(
      (age) => crashPose({ age, direction: 1 }).people[0].frame,
    ),
    [0, 1, 2, 3],
  );
  assert.deepEqual(CRASH_ART.poses, ['launch', 'tuck', 'brace', 'seated']);
  const landing = crashPose({ age: 1.29, direction: 1 }),
    gentle = crashPose({ age: 1.29, direction: 1 }, true),
    settled = crashPose({ age: 1.5, direction: 1 });
  for (const person of landing.people) {
    assert.equal(person.y, 0);
    assert.equal(person.frame, 3);
    assert.ok(person.scaleY >= 0.92 && person.scaleY < 1);
    assert.ok(person.scaleX > 1);
  }
  for (const pose of [gentle, settled])
    for (const person of pose.people) {
      assert.equal(person.scaleX, 1);
      assert.equal(person.scaleY, 1);
      assert.equal(person.y, 0);
    }
});

const sheet = sharp(
  new URL(`../public${CRASH_ART.src}`, import.meta.url).pathname,
);
const { width, height, hipX, hipY, poses } = CRASH_ART;

async function framePixels(actor, frame) {
  return sheet
    .clone()
    .extract({ left: frame * width, top: actor * height, width, height })
    .ensureAlpha()
    .raw()
    .toBuffer();
}

test('each character owns four complete native-resolution poses in the driving palette', async () => {
  const dimensions = await sheet.metadata();
  assert.equal(dimensions.width, width * poses.length);
  assert.equal(dimensions.height, height * 2);
  const hashes = new Set();
  for (const actor of [0, 1]) {
    for (const frame of poses.keys()) {
      const data = await framePixels(actor, frame),
        colors = new Set();
      let opaque = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (!data[i + 3]) continue;
        assert.equal(data[i + 3], 255);
        const x = (i / 4) % width,
          y = Math.floor(i / 4 / width);
        assert.ok(
          x > 0 && x < width - 1 && y > 0 && y < height - 1,
          'Unclipped silhouette',
        );
        colors.add('#' + data.subarray(i, i + 3).toString('hex'));
        opaque++;
      }
      assert.ok(opaque > 400 && colors.size >= 16);
      assert.ok([...colors].every((c) => PALETTE.includes(c)));
      hashes.add(createHash('sha256').update(data).digest('hex'));
    }
  }
  assert.equal(hashes.size, 8);
});

test('both seated drawings put the hips, supporting palm and extended shoe on the road', async () => {
  for (const actor of [0, 1]) {
    const frame = await framePixels(actor, poses.indexOf('seated')),
      side = actor === 0 ? 1 : -1,
      visible = (x, y) => frame[(y * width + x) * 4 + 3] === 255,
      touches = (x) => [hipY - 2, hipY - 1, hipY].some((y) => visible(x, y));
    for (let x = hipX - 3; x <= hipX + 3; x++) {
      assert.ok(touches(x), 'Pelvis rests directly on the ground');
    }
    assert.ok(
      touches(hipX + side * 26),
      'Shoe extends sideways along the asphalt',
    );
    assert.ok(touches(hipX - side * 15), 'Palm touches down on the other side');
    assert.ok(
      !visible(hipX - side * 8, hipY - 4),
      'Clear space between bracing arm and hips',
    );
    assert.ok(
      !touches(hipX - side * 26),
      'The two legs do not form a symmetrical squat',
    );
    const occupiedRows = Array.from({ length: height }, (_, y) => y).filter(
      (y) =>
        Array.from({ length: width }, (_, x) => x).some((x) => visible(x, y)),
    );
    assert.ok(
      occupiedRows.at(-1) - occupiedRows[0] <= 36,
      'Seated figure fits the scale of the convertible',
    );
    assert.ok(
      occupiedRows.at(-1) <= hipY + 1,
      'Nothing dangles below the road',
    );
  }
});
