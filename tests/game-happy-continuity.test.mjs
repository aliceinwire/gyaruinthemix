import assert from 'node:assert/strict';
import test from 'node:test';
import * as R from '../src/games/happy/route.js';
import { motion } from '../src/games/happy/renderer.js';
import {
  TUNNELS,
  tunnelObjects,
  rasterizeTunnels,
} from '../src/games/happy/tunnels.js';

const hakone = R.SCENES.find((s) => s.name === 'HAKONE');

test('Hakone road advances continuously on either route throughout the mountain stage', () => {
  for (const side of [-1, 1]) {
    let maximum = 0;
    for (let offset = 0; offset < hakone.duration - 0.02; offset += 0.02) {
      const t = hakone.start + offset,
        choices = { hakone: side };
      for (const z of [100, 300, 600, 1000, 1900]) {
        const before = R.lateralAt(R.distanceAt(t), z, choices),
          after = R.lateralAt(R.distanceAt(t + 0.02), z, choices);
        maximum = Math.max(maximum, Math.abs(after - before));
      }
    }
    assert.ok(maximum < 2.5, `${side}: ${maximum}px per frame`);
  }
});

test('fork previews only change sign highlights, keeping the world and road barriers stable', () => {
  const travel = R.distanceAt(hakone.start + 3),
    committed = {};
  const left = R.NAV.objects(travel, committed, { id: 'hakone', side: -1 }),
    right = R.NAV.objects(travel, committed, { id: 'hakone', side: 1 });
  assert.deepEqual(
    left.filter((o) => o.type !== 'sign'),
    right.filter((o) => o.type !== 'sign'),
  );
  assert.ok(left.some((o) => o.type === 'sign' && o.f.highlight === -1));
  assert.ok(right.some((o) => o.type === 'sign' && o.f.highlight === 1));
  assert.deepEqual(committed, {});
});

test('choosing a branch preserves both fork roads as the car enters the split', () => {
  for (const fork of R.NAV.FORKS) {
    const travel = R.distanceAt(fork.time);
    for (const z of [80, 300, 900, 1900]) {
      const centers = [-1, 1].map((side) => {
        const choices = { [fork.id]: side },
          center = R.lateralAt(travel, z, choices);
        return [
          center,
          center + R.NAV.branchOffset(fork, travel + z, 22 / z, choices),
        ].sort((a, b) => a - b);
      });
      for (let i = 0; i < 2; i++)
        assert.ok(
          Math.abs(centers[0][i] - centers[1][i]) < 0.03,
          `${fork.city}: road ${i} at ${z}`,
        );
    }
  }
});

test('tunnel slabs meet on fixed world sections while the camera crosses an entrance or exit', () => {
  for (const tunnel of TUNNELS)
    for (const boundary of [tunnel.start, tunnel.end]) {
      for (const advance of [-40, -8.01, -7.99, 0, 10, 40]) {
        const travel = boundary + advance,
          parts = tunnelObjects(travel).filter((o) => o.tunnel === tunnel);
        for (let i = 1; i < parts.length; i++)
          assert.equal(parts[i - 1].far, parts[i].near);
        for (const part of parts) {
          assert.ok(part.far > part.near && part.far - part.near <= 16.00001);
          assert.ok(part.near >= travel + 8);
        }
        if (parts.length) {
          assert.equal(parts[0].near, Math.max(travel + 8, tunnel.start));
          assert.equal(parts.at(-1).far, Math.min(travel + 3200, tunnel.end));
        }
      }
    }
});

test('Hakone tunnel coverage remains continuous through portal and roof transitions', () => {
  for (const side of [-1, 1]) {
    const tunnel = TUNNELS.find((t) => t.city === 'HAKONE' && t.side === side);
    for (const time of [tunnel.startTime, tunnel.endTime]) {
      let previous;
      for (let frame = -8; frame <= 8; frame++) {
        const m = motion(time + frame / 50, { hakone: side });
        m.geometry = R.geometry(m);
        const raster = rasterizeTunnels(m);
        const mask = Uint8Array.from(raster.colors, (value) =>
          Number(value > 0),
        );
        if (previous) {
          let changed = 0;
          for (let i = 0; i < mask.length; i++)
            changed += mask[i] !== previous[i];
          assert.ok(
            changed < raster.colors.length * 0.18,
            `${side} ${time} ${frame}: ${changed} pixels jumped`,
          );
        }
        previous = mask;
      }
    }
  }
});
