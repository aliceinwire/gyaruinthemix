import assert from 'node:assert/strict';

export async function checkHappyCovers(page) {
  const proofs = await page.evaluate(async () => {
    const { makeRenderer } = await import('/__scenery/renderer.js');
    const { covers } = await import('/__scenery/ending-covers.js');
    const { framing } = await import('/__scenery/arrival-crew.js');
    const { assets } = await import('/__scenery/assets.js');
    const { BEACH } = await import('/__scenery/ports.js');
    const create = () => {
      const card = document.createElement('canvas');
      card.width = card.height = 1280;
      return card;
    };
    const album = create(),
      road = create(),
      score = create(),
      reference = create();
    const original = reference.getContext('2d');
    original.drawImage((await assets()).arrivalCrew, 0, 0);
    const renderer = await makeRenderer(road);
    const sample = (canvas, x, y, w, h) => {
      const pixels = canvas.getContext('2d').getImageData(x, y, w, h).data;
      let hash = 0;
      for (const channel of pixels) hash = Math.imul(hash ^ channel, 16777619);
      return hash;
    };
    // Check both profiles, their hair and clothes, the hand resting on
    // the rail and the leopard boot at the original illustration's scale.
    function portraitMatches(canvas, name) {
      const [dx, dy] = framing[name];
      const areas = [
        [664, 347, 37, 52],
        [876, 368, 29, 54],
        [610, 365, 44, 157],
        [794, 368, 42, 105],
        [666, 495, 67, 110],
        [843, 491, 54, 129],
        [613, 656, 98, 30],
        [824, 665, 99, 29],
        [988, 702, 25, 12],
        [875, 871, 37, 163],
      ];
      return areas.every(
        ([x, y, w, h]) =>
          sample(canvas, x + dx, y + dy, w, h) ===
          sample(reference, x, y, w, h),
      );
    }
    const images = [];
    const replay = document.createElement('canvas');
    replay.width = replay.height = 320;
    const seated = (await assets()).cars[3]
      .getContext('2d')
      .getImageData(0, 0, 76, 44).data;
    function checkArrival(ending) {
      const frames = new Set();
      for (const t of [
        BEACH.turn,
        BEACH.stop,
        BEACH.exit[0],
        BEACH.pose - 1,
        BEACH.settled,
      ]) {
        renderer.drawArrival(replay, ending, undefined, t);
        frames.add(sample(replay, 120, 216, 96, 44));
      }
      // Compare each seated character against the original sprite at 3x.
      // A few pixels may be covered by falling snow.
      const shot = replay.getContext('2d').getImageData(54, 142, 228, 132).data;
      return (
        frames.size === 5 &&
        [23, 41].every((left) => {
          let matched = 0,
            count = 0;
          for (let y = 0; y < 38; y++)
            for (let x = left; x < left + 14; x++) {
              const i = (76 * y + x) * 4;
              if (seated[i + 3] !== 255) continue;
              const j = (228 * (y * 3 + 1) + x * 3 + 1) * 4;
              count++;
              if (
                seated[i] === shot[j] &&
                seated[i + 1] === shot[j + 1] &&
                seated[i + 2] === shot[j + 2]
              )
                matched++;
            }
          return count > 0 && matched / count > 0.95;
        })
      );
    }
    for (const [region, names] of Object.entries(covers)) {
      for (const [goal, name] of names.entries()) {
        const game = {
          status: 'finished',
          japan: { ending: { region, goal } },
          reducedMotion: true,
          endingElapsed: 0,
        };
        await renderer.drawJapanCard(album, region, goal);
        await renderer.draw(game);
        await renderer.scoreCard(score, game, {
          score: 100,
          time: '01:00.00',
          region,
          city: region,
          ending: name,
          rows: [],
        });
        const shot = (canvas, offset = 0) =>
          sample(canvas, 32, 357 + offset, 1100, 760);
        images.push({
          name,
          arrival: checkArrival(game.japan.ending),
          samePose: portraitMatches(album, name),
          album: shot(album),
          road: shot(road),
          share: shot(score, 116),
        });
      }
    }
    // A late album request cannot paint over an already cached choice.
    const prior = renderer.drawJapanCard(album, 'hokkaido', 0);
    await renderer.drawJapanCard(album, 'tokyo', 0);
    await prior;
    const latest = sample(album, 32, 357, 1100, 760);
    return { images, latest };
  });
  const { images, latest } = proofs;
  assert.equal(new Set(images.map((item) => item.album)).size, 28);
  assert.equal(latest, images.at(-1).album);
  for (const { name, arrival, samePose, album, road, share } of images) {
    assert.ok(arrival, name);
    assert.ok(samePose, name);
    assert.equal(road, album, name);
    assert.equal(share, album, name);
  }
}
