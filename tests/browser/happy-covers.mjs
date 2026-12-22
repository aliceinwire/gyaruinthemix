import assert from 'node:assert/strict';

export async function checkHappyCovers(page) {
  const proofs = await page.evaluate(async () => {
    const { makeRenderer } = await import('/__scenery/renderer.js');
    const { covers } = await import('/__scenery/ending-covers.js');
    const { assets } = await import('/__scenery/assets.js');
    const create = () => {
      const card = document.createElement('canvas');
      card.width = card.height = 1280;
      return card;
    };
    const album = create(),
      road = create(),
      score = create(),
      reference = create();
    // Resample decoded pixels at exactly the size used on the printed cover.
    // Direct JPEG downscaling can select a different chroma subsampling path.
    const image = (await assets()).arrivalCrew;
    const decoded = create();
    decoded.width = image.width;
    decoded.height = image.height;
    decoded.getContext('2d').drawImage(image, 0, 0);
    const original = reference.getContext('2d');
    original.imageSmoothingQuality = 'high';
    original.drawImage(decoded, 522, 333, 848, 848);
    const renderer = await makeRenderer(road);
    const sample = (canvas, x, y, w, h) => {
      const pixels = canvas.getContext('2d').getImageData(x, y, w, h).data;
      let hash = 0;
      for (const channel of pixels) hash = Math.imul(hash ^ channel, 16777619);
      return hash;
    };
    const portraitError = (canvas) =>
      [
        [777, 410],
        [1113, 450], // faces
        [811, 583],
        [1118, 596], // tops
        [727, 1060],
        [1047, 1020], // boots
      ].map(([x, y]) => {
        const source = original.getImageData(x, y, 24, 24).data;
        const printed = canvas.getContext('2d').getImageData(x, y, 24, 24).data;
        let max = 0;
        for (let i = 0; i < source.length; i++)
          max = Math.max(max, Math.abs(source[i] - printed[i]));
        return max;
      });
    const images = [];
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
          sample(canvas, 32, 357 + offset, 510, 260);
        images.push({
          name,
          differences: portraitError(album),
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
    const latest = sample(album, 32, 357, 510, 260);
    return { images, latest };
  });
  const { images, latest } = proofs;
  assert.equal(new Set(images.map((item) => item.album)).size, 28);
  assert.equal(latest, images.at(-1).album);
  for (const { name, differences, album, road, share } of images) {
    // One channel step can round differently when canvas scales and composites.
    assert.ok(Math.max(...differences) <= 1, name + ' ' + differences);
    assert.equal(road, album, name);
    assert.equal(share, album, name);
  }
}
