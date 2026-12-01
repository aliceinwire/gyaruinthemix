import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import atlas from '../src/games/happy/sprites.json' with { type: 'json' };
import { PALETTE } from '../src/games/happy/renderer.js';
import sharp from 'sharp';
import { crashPose } from '../src/games/happy/crash.js';
import {
  CRASH_CHARACTER_SIZE,
  CRASH_HEAD_FRAMES,
  CRASH_HEAD_ROWS,
  CRASH_CHARACTER_POSES,
  createCrashCharacters,
} from '../src/games/happy/crash-characters.js';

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

test('the driver leaves the right seat and both seated silhouettes have room', () => {
  for (const direction of [-1, 1]) {
    const launch = crashPose({ age: 0.12, direction });
    assert.equal(launch.people[0].x, 10);
    assert.equal(launch.people[1].x, -10);
    const landed = crashPose({ age: 1.5, direction });
    assert.ok(landed.people[0].x - landed.people[1].x >= CRASH_CHARACTER_SIZE);
  }
});

test('the tumble progresses through distinct poses and keeps the landing planted', () => {
  assert.deepEqual(
    [0.12, 0.5, 0.9, 1.3].map(
      (age) => crashPose({ age, direction: 1 }).people[0].frame,
    ),
    [0, 1, 2, 3],
  );
  assert.deepEqual(CRASH_CHARACTER_POSES, [
    'launch',
    'tuck',
    'brace',
    'seated',
  ]);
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

async function artwork() {
  const previous = globalThis.document,
    image = sharp(
      new URL('../public/game/art/sprites.png', import.meta.url).pathname,
    ),
    occupants = await Promise.all(
      atlas.occupants.map(async (entry) => ({
        ...entry,
        image: {
          width: 24,
          height: 24,
          data: await image
            .clone()
            .extract({ left: entry.x, top: entry.y, width: 24, height: 24 })
            .ensureAlpha()
            .raw()
            .toBuffer(),
        },
      })),
    );
  globalThis.document = {
    createElement() {
      const canvas = { width: 0, height: 0 };
      let bytes;
      const buffer = () =>
        (bytes ??= new Uint8ClampedArray(canvas.width * canvas.height * 4));
      const context = {
        fillRect(x, y, w, h) {
          assert.ok([x, y, w, h].every(Number.isInteger));
          assert.ok(w > 0 && h > 0);
          const rgb = [1, 3, 5].map((n) =>
            parseInt(this.fillStyle.slice(n, n + 2), 16),
          );
          for (let yy = y; yy < y + h; yy++)
            for (let xx = x; xx < x + w; xx++)
              if (xx >= 0 && xx < canvas.width && yy >= 0 && yy < canvas.height)
                buffer().set([...rgb, 255], (yy * canvas.width + xx) * 4);
        },
        clearRect(x, y, w, h) {
          for (let yy = y; yy < y + h; yy++)
            for (let xx = x; xx < x + w; xx++)
              if (xx >= 0 && xx < canvas.width && yy >= 0 && yy < canvas.height)
                buffer().fill(
                  0,
                  (yy * canvas.width + xx) * 4,
                  (yy * canvas.width + xx) * 4 + 4,
                );
        },
        drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
          assert.equal(sw, dw);
          assert.equal(sh, dh);
          for (let y = 0; y < sh; y++)
            for (let x = 0; x < sw; x++) {
              const p = ((sy + y) * src.width + sx + x) * 4,
                q = ((dy + y) * canvas.width + dx + x) * 4;
              if (
                src.data[p + 3] &&
                dx + x >= 0 &&
                dx + x < canvas.width &&
                dy + y >= 0 &&
                dy + y < canvas.height
              )
                buffer().set(src.data.subarray(p, p + 4), q);
            }
        },
        getImageData(x, y, w, h) {
          const data = new Uint8ClampedArray(w * h * 4);
          for (let yy = 0; yy < h; yy++)
            for (let xx = 0; xx < w; xx++)
              data.set(
                buffer().subarray(
                  ((y + yy) * canvas.width + x + xx) * 4,
                  ((y + yy) * canvas.width + x + xx) * 4 + 4,
                ),
                (yy * w + xx) * 4,
              );
          return { data };
        },
      };
      canvas.getContext = () => context;
      return canvas;
    },
  };
  try {
    return { actors: createCrashCharacters(PALETTE, occupants), occupants };
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

test('all crash poses keep the actual cockpit head pixels and extend a complete body', async () => {
  const { actors, occupants } = await artwork(),
    hashes = new Set();
  for (const [index, actor] of actors.entries())
    for (const [frame, pose] of CRASH_CHARACTER_POSES.entries()) {
      const sprite = actor[pose],
        source = occupants[index * 3 + CRASH_HEAD_FRAMES[frame]],
        x = sprite.anchorX + Math.round(-source.anchorX),
        top = sprite
          .getContext('2d')
          .getImageData(x, 0, 24, CRASH_HEAD_ROWS).data,
        expected = Uint8ClampedArray.from(
          source.image.data.subarray(0, 24 * CRASH_HEAD_ROWS * 4),
        ),
        data = sprite
          .getContext('2d')
          .getImageData(0, 0, sprite.width, sprite.height).data;
      for (let i = 0; i < expected.length; i += 4)
        if (expected[i + 3] === 0) expected.fill(0, i, i + 4);
      assert.deepEqual(
        [...top],
        [...expected],
        'The existing hair, face and top are copied without redrawing',
      );
      let opaque = 0;
      const colors = new Set();
      for (let i = 0; i < data.length; i += 4)
        if (data[i + 3] > 128) {
          opaque++;
          colors.add(data.subarray(i, i + 3).toString());
        }
      assert.ok(
        opaque > 450 && colors.size >= 12,
        'Complete shaded arms, torso, legs and boots',
      );
      assert.equal(sprite.width, CRASH_CHARACTER_SIZE);
      assert.ok(sprite.anchorY > 38 && sprite.anchorY <= sprite.height);
      hashes.add(createHash('sha256').update(data).digest('hex'));
    }
  assert.equal(hashes.size, 8);
  for (const actor of actors)
    assert.ok(actor.seated.anchorY < actor.launch.anchorY);
  assert.throws(() => createCrashCharacters(PALETTE), /artwork unavailable/);
});

test('seated figures have two visible bent legs and boots below the hips', async () => {
  const { actors } = await artwork(),
    skin = [26, 27].map((i) => PALETTE[i]);
  for (const actor of actors) {
    const sprite = actor.seated,
      data = sprite
        .getContext('2d')
        .getImageData(0, 0, sprite.width, sprite.height).data,
      pixel = (x, y) => {
        const i = (y * sprite.width + x) * 4;
        return {
          alpha: data[i + 3],
          color:
            '#' +
            [...data.subarray(i, i + 3)]
              .map((n) => n.toString(16).padStart(2, '0'))
              .join(''),
        };
      };
    for (const x of [14, 34]) {
      const shin = Array.from({ length: 8 }, (_, i) => pixel(x, 35 + i));
      assert.ok(
        shin.filter((p) => p.alpha === 255 && skin.includes(p.color)).length >=
          6,
        'Each raised knee has a visible lower leg instead of disappearing behind the shorts',
      );
      assert.equal(pixel(x, 49).alpha, 255, 'Each lower leg ends in a boot');
    }
    for (let y = 43; y <= 50; y++)
      for (let x = 21; x <= 27; x++)
        assert.equal(
          pixel(x, y).alpha,
          0,
          'The legs remain separate below the hips',
        );
    assert.ok(sprite.anchorY >= 51, 'The seated pose retains leg length');
  }
});
