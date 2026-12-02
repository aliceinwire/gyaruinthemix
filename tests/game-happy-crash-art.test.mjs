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

test('the jacket trim, silver vest and different boots stay readable throughout the rollover', async () => {
  const fuchsia = new Set([0xaa4488, 0xbb2266, 0xdd3388, 0xff55aa, 0xff88cc]),
    ivory = new Set([0xbbbbaa, 0xeeeecc, 0xd8d2b6, 0xf1e8c9]),
    silver = new Set([...ivory, 0x59616a, 0x78828a, 0xa1ada6, 0x958a91]),
    gold = new Set([0xffcc88, 0xb4916c, 0xd8be91]),
    darkPrint = new Set([0x221133, 0x332244, 0x614c48]);
  for (const actor of [0, 1])
    for (const frame of poses.keys()) {
      const data = await framePixels(actor, frame),
        pixels = [];
      for (let i = 0; i < width * height; i++) {
        if (data[4 * i + 3])
          pixels.push({
            i,
            x: i % width,
            y: Math.floor(i / width),
            color: data.readUIntBE(4 * i, 3),
          });
      }
      const bottom = pixels.at(-1).y,
        upperBody = pixels.filter((p) => p.y < hipY - 6),
        legSide = actor === 0 ? 1 : -1,
        boots = pixels.filter((p) =>
          frame < 2
            ? p.y > bottom - 12
            : legSide * (p.x - hipX) > 12 && p.y > hipY - 12,
        );
      if (actor === 0) {
        assert.ok(
          upperBody.filter((p) => fuchsia.has(p.color)).length >= 18,
          'Arinee’s pink collar and cuffs',
        );
        assert.ok(
          boots.filter((p) => ivory.has(p.color)).length >= 18,
          'Arinee’s ivory boot shafts',
        );
      } else {
        assert.ok(
          upperBody.filter((p) => silver.has(p.color)).length >= 28,
          'Chana’s silver vest and white tank',
        );
        const spots = new Set(
          boots.filter((p) => darkPrint.has(p.color)).map((p) => p.i),
        );
        const printEdges = boots.filter(
          (p) =>
            gold.has(p.color) &&
            [-1, 1, -width, width].some((d) => spots.has(p.i + d)),
        );
        assert.ok(
          printEdges.length >= 6,
          'Distinct dark markings against the gold boot shafts',
        );
      }
    }
});

test('Chana keeps her left-facing profile from bracing to sitting', async () => {
  const cheek = new Set([0xcc7755, 0xdd9977]),
    blonde = new Set([0xffcc88, 0xffeeaa, 0xd8be91]);
  for (const pose of ['brace', 'seated']) {
    const data = await framePixels(1, poses.indexOf(pose));
    let cheekRows = 0,
      trailingHighlights = 0;
    for (let y = hipY - 26; y <= hipY - 21; y++) {
      const row = data.subarray(y * width * 4, (y + 1) * width * 4);
      let left = 0;
      while (left < width && !row[left * 4 + 3]) left++;
      if (left >= hipX) continue;
      if (
        [0, 1, 2].every((dx) => cheek.has(row.readUIntBE((left + dx) * 4, 3)))
      ) {
        cheekRows++;
        for (let x = left + 7; x < width; x++) {
          if (row[4 * x + 3] && blonde.has(row.readUIntBE(4 * x, 3)))
            trailingHighlights++;
        }
      }
    }
    assert.ok(
      cheekRows >= 2 && trailingHighlights > 0,
      `${pose}: the cheek leads on the left and the ponytail trails on the right`,
    );
  }
});
