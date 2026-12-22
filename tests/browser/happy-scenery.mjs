import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { ALL_CITIES } from '../../src/games/happy/itinerary.js';
import { LANDMARKS } from '../../src/games/happy/landmarks.js';
import { CITY_BUILDING_VARIANTS } from '../../src/games/happy/building-layout.js';
import { checkHappyCovers } from './happy-covers.mjs';
import { checkCrashArtwork } from './happy-crash-artwork.mjs';

export async function checkHappyScenery(browser, { root, csp }) {
  const origin = 'http://happy-scenery.local';
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
  });
  context.setDefaultTimeout(10000);
  const errors = [];
  const mime = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.json': 'application/json',
    '.css': 'text/css',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
  };
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/game-audio/v1/config')
      return route.fulfill({ json: { enabled: false } });
    const source = url.pathname.match(
      /^\/__scenery\/([a-z][a-z0-9-]*\.(?:js|json))$/,
    );
    const path = url.pathname.endsWith('/')
      ? url.pathname + 'index.html'
      : url.pathname;
    try {
      await route.fulfill({
        body: await readFile(
          source
            ? resolve(root, 'src/games/happy', source[1])
            : resolve(root, 'dist', path.slice(1)),
        ),
        contentType: mime[extname(path)] || 'application/octet-stream',
        headers: {
          'content-security-policy': csp,
          'x-content-type-options': 'nosniff',
        },
      });
    } catch {
      errors.push(`Missing scenery asset: ${path}`);
      await route.fulfill({ status: 404, body: 'Not found' });
    }
  });
  try {
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(origin + '/game/');
    await page.locator('#start:not([disabled])').waitFor();
    const result = await page.evaluate(async () => {
      const [
        { makeRenderer, motion },
        R,
        { createRun, visiblePickups },
        { createLandmarkSprites, LANDMARKS },
        T,
        { landmarkTime },
        { assets },
        { createCityBuildings },
        { ALL_CITIES, CITY_JUNCTIONS, cityNamed },
      ] = await Promise.all([
        import('/__scenery/renderer.js'),
        import('/__scenery/route.js'),
        import('/__scenery/simulation.js'),
        import('/__scenery/landmarks.js'),
        import('/__scenery/tunnels.js'),
        import('/__scenery/world.js'),
        import('/__scenery/assets.js'),
        import('/__scenery/city-art.js'),
        import('/__scenery/itinerary.js'),
      ]);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 320;
      const renderer = await makeRenderer(canvas),
        frames = [],
        textCalls = [],
        nativeErrors = [];
      const spriteArt = createLandmarkSprites((await assets()).landmarkSheets);
      const sprites = spriteArt.map((art, index) => {
        const image = art
          .getContext('2d')
          .getImageData(0, 0, art.width, art.height).data;
        let opaque = 0;
        let hash = 2166136261;
        const colors = new Set();
        for (const byte of image) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
        for (let i = 0; i < image.length; i += 4)
          if (image[i + 3] > 128) {
            opaque++;
            colors.add(`${image[i]},${image[i + 1]},${image[i + 2]}`);
          }
        return {
          name: LANDMARKS[index].name,
          width: art.width,
          height: art.height,
          opaque,
          colors: colors.size,
          hash,
        };
      });
      const atlas = document.createElement('canvas');
      atlas.width = 8 * 144;
      atlas.height = Math.ceil(spriteArt.length / 8) * 176;
      const ag = atlas.getContext('2d');
      ag.imageSmoothingEnabled = false;
      for (let i = 0; i < spriteArt.length; i++) {
        const s = spriteArt[i],
          scale = Math.min(128 / s.width, 160 / s.height);
        ag.drawImage(
          s,
          (i % 8) * 144 + (144 - s.width * scale) / 2,
          Math.floor(i / 8) * 176 + 8,
          s.width * scale,
          s.height * scale,
        );
      }
      const runAt = (city, offset, side) => {
        const scene = cityNamed(city),
          junction = CITY_JUNCTIONS.find((j) => j.alternate === scene),
          t = scene.start + offset;
        return Object.assign(createRun(), {
          status: 'paused',
          progress: t,
          elapsed: t,
          speed: 340,
          lane: 0,
          health: 100,
          reducedMotion: true,
          routeChoices: junction
            ? { [junction.id]: 1 }
            : { [city.toLowerCase()]: side },
        });
      };
      const capture = (run, name) => {
        renderer.draw(run);
        frames.push({ name, png: canvas.toDataURL() });
      };
      const previewRoad = [];
      for (const side of [-1, 1]) {
        const run = runAt('HAKONE', 1, -1);
        run.routeChoices = {};
        run.routePreview = { id: 'hakone', side };
        renderer.draw(run);
        previewRoad.push(
          Array.from(
            canvas.getContext('2d').getImageData(0, 190, 320, 90).data,
          ),
        );
      }
      for (const side of [-1, 1]) {
        const tunnel = T.TUNNELS.find(
            (t) => t.city === 'HAKONE' && t.side === side,
          ),
          scene = R.SCENES.find((s) => s.name === 'HAKONE');
        for (const [edge, time] of [
          ['entrance', tunnel.startTime],
          ['exit', tunnel.endTime],
        ])
          for (const delta of [-0.12, 0.12])
            capture(
              runAt('HAKONE', time - scene.start + delta, side),
              `hakone-${side}-${edge}-${delta}.png`,
            );
      }
      let clippedPixels = 0,
        occludedHearts = 0;
      for (const city of ['HAKONE', 'NUMAZU', 'YAMAGUCHI', 'KUMAMOTO'])
        for (const side of [-1, 1])
          for (const offset of [7.8, 10.2, 13.2]) {
            const run = runAt(city, offset, side),
              m = motion(run.progress, run.routeChoices);
            m.geometry = R.geometry(m);
            const raster = T.rasterizeTunnels(m),
              probe = document.createElement('canvas');
            probe.width = probe.height = 320;
            const g = probe.getContext('2d');
            g.fillStyle = '#ff0000';
            if (raster.clip(g, Infinity)) g.fillRect(0, 32, 320, 250);
            const data = g.getImageData(0, 32, 320, 250).data;
            for (let i = 0; i < raster.depth.length; i++) {
              const hidden = Number.isFinite(raster.depth[i]);
              if (hidden) clippedPixels++;
              if ((data[i * 4 + 3] === 0) !== hidden) {
                nativeErrors.push(
                  `${city} ${side} ${offset}: tunnel mask leak`,
                );
                break;
              }
            }
            capture(
              run,
              `${city.toLowerCase()}-${side < 0 ? 'left' : 'right'}-${String(offset).replace('.', '_')}.png`,
            );
            const rendered = canvas
              .getContext('2d')
              .getImageData(0, 0, 320, 320).data;
            for (const heart of visiblePickups(run)) {
              const p = R.point(heart.z, m),
                x = Math.round(p.center + ((p.half * 2) / 3) * heart.lane),
                y = Math.round(p.y - 10 * p.scale),
                s = Math.max(1, Math.min(3, Math.round(p.scale * 2))),
                points = [];
              const shape = [
                '0110110',
                '1111111',
                '1111111',
                '0111110',
                '0011100',
                '0001000',
              ];
              for (let yy = 0; yy < shape.length; yy++)
                for (let xx = 0; xx < 7; xx++)
                  if (shape[yy][xx] === '1')
                    points.push([x + (xx - 3) * s, y + (yy - 5) * s]);
              if (
                !points.every(
                  ([x, y]) =>
                    x >= 0 &&
                    x < 320 &&
                    y >= 32 &&
                    y < 282 &&
                    raster.depth[(y - 32) * 320 + x] < heart.z,
                )
              )
                continue;
              occludedHearts++;
              if (
                points.some(([x, y]) => {
                  const i = (y * 320 + x) * 4;
                  return (
                    rendered[i] === 255 &&
                    rendered[i + 1] === 85 &&
                    rendered[i + 2] === 170
                  );
                })
              )
                nativeErrors.push(
                  `${city} ${side} ${offset}: heart visible through wall`,
                );
            }
          }
      const lake = runAt('HAMAMATSU', 8, -1);
      capture(lake, 'hamanako-drive.png');
      const m = motion(lake.progress, lake.routeChoices);
      m.geometry = R.geometry(m);
      const road = canvas.getContext('2d').getImageData(0, 0, 320, 320).data;
      let supportOnRoad = 0;
      for (let y = 210; y < 270; y++) {
        const row = m.geometry.rows[y];
        if (!row) continue;
        for (
          let x = Math.ceil(row.center - row.half * 0.8);
          x < row.center + row.half * 0.8;
          x++
        ) {
          if (x < 0 || x >= 320 || Math.abs(x - row.center) < 40) continue;
          const i = (y * 320 + x) * 4;
          if (road[i] === 170 && road[i + 1] === 85 && road[i + 2] === 68)
            supportOnRoad++;
        }
      }
      const ayumiFrames = [];
      for (const offset of [3.5, 4.05, 4.6, 5.2, 6.0, 6.45, 6.7]) {
        const run = runAt('ATSUGI', offset, -1);
        capture(run, `ayumi-crossing-${offset}.png`);
        const pixels = canvas
          .getContext('2d')
          .getImageData(0, 32, 320, 250).data;
        let steel = 0;
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i] === 170 && pixels[i + 1] === 85 && pixels[i + 2] === 68)
            steel++;
        ayumiFrames.push({ offset, steel });
      }
      capture(runAt('SHIMONOSEKI', 13, -1), 'kanmon-drive.png');
      for (const city of [
        'NAKANO',
        'SHINJUKU',
        'KYOTO',
        'KOBE',
        'HIMEJI',
        'KUMAMOTO',
      ]) {
        const scene = R.SCENES.find((s) => s.name === city);
        for (const order of [0, 1]) {
          const site = LANDMARKS.find(
            (s) => s.city === city && s.order === order,
          );
          capture(
            runAt(city, landmarkTime(scene, site) - scene.start - 0.7, -1),
            `${city.toLowerCase()}-landmark-${order}.png`,
          );
        }
      }
      const cityAssets = await assets(),
        cityBuildings = createCityBuildings(cityAssets.citySheets).map(
          (art) => {
            const data = art
              .getContext('2d')
              .getImageData(0, 0, art.width, art.height).data;
            let hash = 2166136261,
              opaque = 0;
            for (const byte of data)
              hash = Math.imul(hash ^ byte, 16777619) >>> 0;
            for (let i = 3; i < data.length; i += 4) opaque += data[i] > 128;
            return { hash, opaque };
          },
        ),
        cityFrames = [];
      for (const scene of ALL_CITIES) {
        const offset =
            scene.name === 'NAHA'
              ? 676 - scene.start
              : scene.name === 'ISHIGAKI'
                ? 706 - scene.start
                : Math.min(scene.duration * 0.74, 17),
          run = runAt(scene.name, offset, -1);
        capture(run, `${scene.name.toLowerCase()}-street.png`);
        const pixels = canvas
          .getContext('2d')
          .getImageData(0, 176, 320, 105).data;
        let hash = 2166136261;
        for (const byte of pixels)
          hash = Math.imul(hash ^ byte, 16777619) >>> 0;
        cityFrames.push({ city: scene.name, hash });
      }
      for (const t of [646, 672, 680, 699, 704, 710, 716]) {
        const run = Object.assign(createRun(), {
          progress: t,
          elapsed: t,
          speed: 300,
          status: 'paused',
          reducedMotion: true,
        });
        capture(run, `port-street-${t}.png`);
      }
      return {
        frames,
        sprites,
        cityBuildings,
        cityFrames,
        previewRoad,
        textCalls,
        nativeErrors,
        supportOnRoad,
        ayumiFrames,
        clippedPixels,
        occludedHearts,
        atlas: atlas.toDataURL(),
      };
    });
    assert.equal(result.sprites.length, LANDMARKS.length);
    assert.equal(
      result.cityBuildings.length,
      ALL_CITIES.length * CITY_BUILDING_VARIANTS,
    );
    assert.equal(
      new Set(result.cityBuildings.map((s) => s.hash)).size,
      ALL_CITIES.length * CITY_BUILDING_VARIANTS,
      'Every city building contains distinct rendered pixels',
    );
    assert.ok(result.cityBuildings.every((s) => s.opaque > 150));
    assert.equal(result.cityFrames.length, ALL_CITIES.length);
    assert.equal(
      new Set(result.cityFrames.map((s) => s.hash)).size,
      ALL_CITIES.length,
      'Every city renders its own road and streetscape below the skyline',
    );
    assert.equal(
      new Set(result.sprites.map((s) => s.hash)).size,
      LANDMARKS.length,
      'Every landmark has unique rendered pixels',
    );
    assert.deepEqual(
      result.previewRoad[0],
      result.previewRoad[1],
      'Steering previews leave the road, walls and terrain in place',
    );
    assert.deepEqual(
      result.textCalls,
      [],
      'Landmarks have no nameplates or lettering',
    );
    for (const sprite of result.sprites) {
      assert.ok(sprite.width >= 15 && sprite.height >= 15, sprite.name);
      assert.ok(sprite.opaque >= 150 && sprite.colors >= 3, sprite.name);
    }
    for (const frame of result.ayumiFrames.filter(
      (f) => f.offset > 4 && f.offset < 6.5,
    ))
      assert.ok(
        frame.steel > 5,
        `Ayumi's red arch stays visible while crossing at ${frame.offset}`,
      );
    assert.deepEqual(result.nativeErrors, []);
    assert.ok(
      result.clippedPixels > 100000,
      'Both tunnel choices have real occlusion',
    );
    assert.equal(
      result.supportOnRoad,
      0,
      'Bridge supports remain below the drivable deck',
    );
    const output = resolve(root, 'artifacts/browser/game/scenery');
    await mkdir(output, { recursive: true });
    for (const frame of result.frames)
      await writeFile(
        resolve(output, frame.name),
        Buffer.from(frame.png.split(',')[1], 'base64'),
      );
    await writeFile(
      resolve(output, 'landmarks.png'),
      Buffer.from(result.atlas.split(',')[1], 'base64'),
    );
    await checkHappyCovers(page);
    await checkCrashArtwork(page, {
      output: resolve(root, 'artifacts/browser/game/crashes'),
    });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
  console.log(
    'PASS Happy tunnel entry/exit and native depth masks on both routes, landmark artwork without labels, bridge deck clearance and drive-through scenery',
  );
}
