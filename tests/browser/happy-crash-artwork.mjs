import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export async function checkCrashArtwork(page, { output }) {
  const result = await page.evaluate(async () => {
    const [
      { makeRenderer, PALETTE },
      { assets },
      {
        createCrashCharacters,
        CRASH_CHARACTER_POSES,
        CRASH_HEAD_FRAMES,
        CRASH_HEAD_ROWS,
        CRASH_CHARACTER_SIZE,
      },
      { createRun },
    ] = await Promise.all([
      import('/__scenery/renderer.js'),
      import('/__scenery/assets.js'),
      import('/__scenery/crash-characters.js'),
      import('/__scenery/simulation.js'),
    ]);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const renderer = await makeRenderer(canvas),
      g = canvas.getContext('2d'),
      crew = (await assets()).occupants,
      actors = createCrashCharacters(PALETTE, crew),
      known = new Map(),
      measured = new WeakMap();
    const measure = (sprite) => {
      if (measured.has(sprite)) return measured.get(sprite);
      const data = sprite
        .getContext('2d')
        .getImageData(0, 0, sprite.width, sprite.height).data;
      let hash = 2166136261,
        opaque = 0,
        left = sprite.width,
        right = 0,
        top = sprite.height,
        bottom = 0;
      const colors = new Set();
      for (const byte of data) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] <= 128) continue;
        const x = (i / 4) % sprite.width,
          y = Math.floor(i / 4 / sprite.width);
        opaque++;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      }
      const result = {
        hash,
        opaque,
        colors: colors.size,
        left,
        right,
        top,
        bottom,
      };
      measured.set(sprite, result);
      return result;
    };
    for (const [index, actor] of actors.entries())
      for (const [frame, pose] of CRASH_CHARACTER_POSES.entries()) {
        const head = crew[index * 3 + CRASH_HEAD_FRAMES[frame]],
          x = actor[pose].anchorX + Math.round(-head.anchorX),
          expected = head.image
            .getContext('2d')
            .getImageData(0, 0, 24, CRASH_HEAD_ROWS).data,
          actual = actor[pose]
            .getContext('2d')
            .getImageData(x, 0, 24, CRASH_HEAD_ROWS).data;
        let changedHeadPixels = 0;
        for (let i = 0; i < expected.length; i += 4) {
          if (expected[i + 3] === 0 && actual[i + 3] !== 0) changedHeadPixels++;
          if (
            expected[i + 3] === 255 &&
            [0, 1, 2, 3].some((n) => expected[i + n] !== actual[i + n])
          )
            changedHeadPixels++;
        }
        known.set(measure(actor[pose]).hash, {
          actor: index,
          pose,
          changedHeadPixels,
          ...measure(actor[pose]),
        });
      }
    let calls = [];
    const original = g.drawImage;
    g.drawImage = function (image, ...args) {
      if (
        image?.width === CRASH_CHARACTER_SIZE &&
        Number.isFinite(image.anchorY)
      ) {
        const m = measure(image),
          transform = g.getTransform(),
          point = (x, y) =>
            transform.transformPoint({ x: args[0] + x, y: args[1] + y }),
          foot = point(image.anchorX, image.anchorY),
          corners = [
            [m.left, m.top],
            [m.right, m.top],
            [m.left, m.bottom],
            [m.right, m.bottom],
          ].map(([x, y]) => point(x, y));
        calls.push({
          ...known.get(m.hash),
          footX: foot.x,
          footY: foot.y,
          left: Math.min(...corners.map((p) => p.x)),
          right: Math.max(...corners.map((p) => p.x)),
          top: Math.min(...corners.map((p) => p.y)),
          bottom: Math.max(...corners.map((p) => p.y)),
        });
      }
      return original.call(this, image, ...args);
    };
    const samples = [],
      frames = [];
    for (const direction of [-1, 1])
      for (const gentle of [false, true])
        for (const age of [0.12, 0.32, 0.58, 0.84, 1.08, 1.2, 1.4, 1.7]) {
          const run = Object.assign(createRun(), {
            status: 'paused',
            progress: 5,
            elapsed: 5,
            lane: direction * 1.91,
            cameraLane: direction * 1.91,
            speed: 0,
            reducedMotion: gentle,
            crash: {
              age,
              direction,
              cause: 'offroad',
              fatal: false,
              returned: false,
            },
          });
          calls = [];
          renderer.draw(run);
          samples.push({ direction, gentle, age, people: calls });
          frames.push({
            name: `crash-${direction}-${gentle}-${age}.png`,
            png: canvas.toDataURL(),
          });
        }
    g.drawImage = original;
    return { sprites: [...known.values()], samples, frames };
  });
  assert.equal(result.sprites.length, 8);
  for (const sprite of result.sprites) {
    assert.ok(sprite.opaque > 450 && sprite.colors >= 12);
    assert.ok(sprite.bottom - sprite.top > 35);
    assert.equal(
      sprite.changedHeadPixels,
      0,
      'Crash hair, faces and tops retain the cockpit pixels',
    );
  }
  for (const sample of result.samples) {
    assert.equal(
      sample.people.length,
      2,
      'One complete drawing per person, without double exposure',
    );
    assert.deepEqual(
      sample.people.map((p) => p.actor),
      [0, 1],
    );
    if (sample.age < 1.17) continue;
    assert.ok(sample.people.every((p) => p.pose === 'seated'));
    assert.ok(
      Math.abs(sample.people[0].footY - sample.people[1].footY) < 0.01,
      'Both seated characters stay planted at the same road height',
    );
    for (const p of sample.people)
      assert.ok(
        p.left >= 0 && p.right <= 320 && p.top >= 32 && p.bottom < 282,
        `${sample.direction}/${sample.gentle}/${sample.age}: complete visible seated silhouette`,
      );
    assert.ok(
      sample.people[0].left > sample.people[1].right,
      'Neither seated character covers the other',
    );
  }
  await mkdir(output, { recursive: true });
  for (const frame of result.frames)
    await writeFile(
      resolve(output, frame.name),
      Buffer.from(frame.png.split(',')[1], 'base64'),
    );
  console.log(
    'PASS original cockpit crew artwork, full-body crash poses and grounded seated landings on both road edges',
  );
}
