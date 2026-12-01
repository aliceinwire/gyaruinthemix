import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export async function checkCrashArtwork(page, { output }) {
  const samples = await page.evaluate(async () => {
    const [{ makeRenderer }, { assets }, { CRASH_ART }, { createRun }] =
      await Promise.all([
        import('/__scenery/renderer.js'),
        import('/__scenery/assets.js'),
        import('/__scenery/crash-characters.js'),
        import('/__scenery/simulation.js'),
      ]);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const renderer = await makeRenderer(canvas),
      g = canvas.getContext('2d'),
      art = await assets(),
      { width, height, hipX, hipY, poses } = CRASH_ART,
      source = document.createElement('canvas');
    source.width = art.crashSheet.width;
    source.height = art.crashSheet.height;
    const sg = source.getContext('2d', { willReadFrequently: true });
    sg.drawImage(art.crashSheet, 0, 0);
    const bounds = [0, 1].map((actor) =>
      poses.map((_, frame) => {
        const { data } = sg.getImageData(
          frame * width,
          actor * height,
          width,
          height,
        );
        let left = width,
          right = 0,
          top = height,
          bottom = 0;
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            if (!data[(y * width + x) * 4 + 3]) continue;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
        return { left, right, top, bottom };
      }),
    );
    const original = g.drawImage,
      samples = [];
    let crew = [],
      cars = [];
    g.drawImage = function (image, ...args) {
      const transform = g.getTransform();
      if (image === art.crashSheet) {
        const [sx, sy, sw, sh, dx, dy, dw, dh] = args,
          frame = sx / width,
          actor = sy / height,
          box = bounds[actor][frame],
          point = (x, y) =>
            transform.transformPoint({
              x: dx + (x * dw) / sw,
              y: dy + (y * dh) / sh,
            }),
          corners = [
            point(box.left, box.top),
            point(box.left, box.bottom),
            point(box.right, box.top),
            point(box.right, box.bottom),
          ];
        crew.push({
          actor,
          pose: poses[frame],
          hipY: point(hipX, hipY).y,
          left: Math.min(...corners.map((p) => p.x)),
          right: Math.max(...corners.map((p) => p.x)),
          top: Math.min(...corners.map((p) => p.y)),
          bottom: Math.max(...corners.map((p) => p.y)),
        });
      } else if (
        image === art.occupants[0].image ||
        image === art.occupants[3].image
      ) {
        crew.push({
          actor: image === art.occupants[0].image ? 0 : 1,
          pose: 'cockpit',
        });
      } else if (image === art.cars[0]) {
        const cut = args[1],
          left = args[4],
          right = left + args[6],
          top = args[5],
          bottom = top + args[7];
        const xs = [
          [left, top],
          [right, top],
          [left, bottom],
          [right, bottom],
        ].map(([x, y]) => transform.transformPoint({ x, y }).x);
        cars.push({
          cut,
          peopleDrawn: crew.length,
          left: Math.min(...xs),
          right: Math.max(...xs),
        });
      }
      return original.call(this, image, ...args);
    };
    try {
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
            crew = [];
            cars = [];
            renderer.draw(run);
            samples.push({
              direction,
              gentle,
              age,
              crew,
              cars,
              png: canvas.toDataURL(),
            });
          }
    } finally {
      g.drawImage = original;
    }
    return samples;
  });

  const expected = new Map([
    [0.12, 'cockpit'],
    [0.32, 'launch'],
    [0.58, 'tuck'],
    [0.84, 'brace'],
    [1.08, 'seated'],
  ]);
  for (const { age, direction, crew, cars } of samples) {
    assert.deepEqual(
      crew.map((p) => p.actor),
      [0, 1],
      'Exactly one drawing per passenger',
    );
    assert.ok(crew.every((p) => p.pose === (expected.get(age) ?? 'seated')));
    if (age === 0.12) {
      assert.ok(
        cars.at(-1).cut > 0 && cars.at(-1).peopleDrawn === 2,
        'Original occupants emerge behind the actual near door',
      );
    }
    if (age < 1.17) continue;
    for (const p of crew) {
      assert.equal(
        p.hipY,
        268,
        'The seated pelvis stays on the asphalt, including during compression',
      );
      assert.ok(Math.abs(p.bottom - p.hipY) <= 1);
      assert.ok(p.left >= 0 && p.right < 320 && p.top >= 32 && p.bottom < 282);
    }
    assert.ok(
      crew[0].left > crew[1].right,
      'The seated silhouettes do not overlap',
    );
    const car = cars[0];
    assert.ok(
      direction > 0 ? crew[0].right < car.left : crew[1].left > car.right,
      'Both characters and even their extended feet are clear of the car',
    );
  }
  await mkdir(output, { recursive: true });
  for (const { age, gentle, direction, png } of samples)
    await writeFile(
      resolve(output, `crash-${direction}-${gentle}-${age}.png`),
      Buffer.from(png.split(',')[1], 'base64'),
    );
  console.log(
    'PASS cockpit release, individual full-body frames and grounded landings on both road edges',
  );
}
