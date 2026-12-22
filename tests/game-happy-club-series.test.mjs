import { ENGINES } from '../src/games/happy/engines.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeries, seriesCopy } from '../src/games/happy/club-series.js';
import { updateExit } from '../src/games/happy/drive-network.js';
import { CITY_JUNCTIONS, cityNamed } from '../src/games/happy/itinerary.js';
import { createJapan } from '../src/games/happy/japan.js';
import { RIVALS, tourRivals } from '../src/games/happy/rivals.js';
import { createRun, step } from '../src/games/happy/simulation.js';

const t = (key) => seriesCopy.en[key];
const actions = (series) => series.menu(t).actions.map((a) => a.id);
const bank = (series) =>
  series.menu(t).actions.find((a) => a.id === 'bank')?.label;
function start(series, city = 'SHIBUYA', preferred) {
  const road = cityNamed(city);
  const run = Object.assign(createRun(), {
    status: 'running',
    progress: road.start,
    checkpoint: road.index,
    speed: 340,
    rivals: tourRivals(RIVALS.length - 1),
    club: { activity: series, index: road.index, passes: 0 },
  });
  if (road.region) {
    run.drive = { path: road.region };
    createJapan().attach(run, road.region);
  }
  series.begin(run, {
    garage: { rivals: () => tourRivals(RIVALS.length - 1, preferred) },
  });
  return run;
}
function race(series, id, passes = 0, slingshot = true) {
  const run = start(series);
  const win = id ? { id, slingshot } : null;
  run.duel = { phase: id ? 'won' : 'missed' };
  series.tick(run, { won: win });
  series.finish(run, { passes, win });
}

test('new challengers appear in the eight-car grid and a fourth win cannot put the player above P1', () => {
  const series = createSeries();
  start(series, 'SHIBUYA', 'runa');
  assert.ok(series.menu(t).order.includes('runa'));
  for (const id of ['runa', 'nao', 'yui', 'kira']) {
    race(series, id, 4);
    assert.equal(series.menu(t).order.length, 8);
  }
  assert.match(series.menu(t).text, /^P1\/8/);
  assert.deepEqual(series.menu(t).order.slice(-3), ['yui', 'nao', 'runa']);
});

test('the eight-car order survives city changes and a promotion keeps the title but requires slingshots', () => {
  const values = new Map();
  const db = {
    getItem: (k) => values.get(k),
    setItem: (k, v) => values.set(k, v),
  };
  let series = createSeries(db);
  assert.match(series.menu(t).text, /^P8\/8/);
  series.act('promote');
  race(series, 'miki', 3);
  series = createSeries(db);
  const next = start(series);
  assert.equal(next.rivals.preferred.id, 'aya');
  assert.match(series.cue(next, t), /^P4/);
  assert.equal(start(series, 'KAWASAKI', 'miki').rivals.preferred.id, 'miki');
  race(series, 'miki', 2);
  assert.match(series.menu(t).text, /^P3\/8/);
  race(series, 'aya');
  race(series, 'rin');
  assert.ok(actions(series).includes('promote'));
  series.act('promote');
  assert.match(series.menu(t).text, /P8\/8.*Tour champion/);
  race(series, 'aya', 1, false);
  assert.match(series.menu(t).text, /P7\/8/);
  race(series, 'aya', 0, true);
  assert.match(series.menu(t).text, /P6\/8/);
  assert.ok(!actions(series).includes('promote'));
});

test('banked points survive a lost stake and seed the next chain without overwriting a stronger chain', () => {
  const series = createSeries();
  race(series, 'miki');
  assert.equal(bank(series), 'Bank 10 pt');
  assert.match(
    series.menu(t).actions.find((a) => a.id === 'risk').label,
    /10 → 30/,
  );
  series.act('risk');
  series.act('bank');
  race(series, 'aya');
  assert.equal(bank(series), 'Bank 30 pt');
  series.act('bank');
  series.act('bank');
  const run = start(series);
  assert.equal(run.chain.points, 1);
  series.finish(run, { win: { id: 'rin' } });
  series.act('risk');
  series.finish(start(series, 'NAKANO'), { passes: 0 });
  assert.equal(bank(series), undefined);
  race(series, null);
  assert.equal(bank(series), undefined);
  assert.match(series.menu(t).text, /Bank 30 pt/);
  run.chain.points = 4;
  series.begin(run, { garage: { rivals: () => tourRivals(2) } });
  assert.equal(run.chain.points, 4);
});

test('a license consumes the linked wins, increases future offers and cannot be bought twice', () => {
  const series = createSeries();
  race(series, 'miki');
  series.act('license');
  series.act('risk');
  series.act('license');
  race(series, 'aya');
  series.act('license');
  series.act('license');
  assert.equal(bank(series), undefined);
  race(series, 'rin');
  assert.equal(bank(series), 'Bank 20 pt');
  const run = start(series);
  run.duel = { phase: 'ready' };
  series.tick(run, {});
  run.duel.phase = 'chase';
  series.tick(run, {});
  series.act('risk');
  series.finish(run, { win: { id: 'miki' } });
  assert.equal(bank(series), 'Bank 20 pt');
  assert.match(series.menu(t).text, /Bank 20 pt/);
  series.act('risk');
  race(series, 'aya');
  series.act('license');
  race(series, 'rin');
  assert.equal(bank(series), 'Bank 30 pt');
});

test('the leader names an actual exit and matching it earns one chain point only once', () => {
  for (const junction of CITY_JUNCTIONS) {
    const series = createSeries();
    race(series, 'rin');
    const run = start(series, junction.city, 'miki');
    assert.equal(series.menu(t).order[0], 'aya');
    run.progress = junction.time - 2;
    assert.ok(series.cue(run, t).includes('Aya ← ' + junction.left[1]));
    run.routeChoices[junction.id] = -1;
    series.tick(run, {});
    series.tick(run, {});
    assert.equal(run.chain.points, 1);
    const other = start(series, junction.city, 'aya');
    other.routeChoices[junction.id] = 1;
    series.tick(other, {});
    assert.equal(other.chain.points, 0);
  }
});

test('a live city carries counted traffic passes and the actual rival across a checkpoint', () => {
  const series = createSeries();
  const run = start(series, 'SHINJUKU');
  let target = 0;
  run.build = { ...run.build, engine: ENGINES.twinScroll };
  const index = run.checkpoint;
  for (let n = 0; n < 1400 && run.checkpoint === index; n++) {
    if (run.duel?.phase === 'chase') target = 1;
    if (run.duel?.phase === 'ready') target = 0;
    step(
      run,
      {
        steer: Math.max(
          -1,
          Math.min(1, (target - run.lane) * 7 - run.velocity * 0.5),
        ),
      },
      1 / 60,
    );
  }
  assert.equal(run.checkpoint, index + 1);
  assert.equal(run.club.win?.id, 'miki');
  assert.ok(run.club.passes > 0);
  const place = series.cue(run, t).split(' ')[0].split('/')[0];
  series.finish(run, run.club);
  assert.equal(series.menu(t).text.split('/')[0], place);
  assert.equal(bank(series), 'Bank 10 pt');
});

test('grid, stake and license choices settle at the exit and survive reloading', () => {
  const values = new Map();
  const reload = () =>
    createSeries({
      getItem: (k) => values.get(k),
      setItem: (k, v) => values.set(k, v),
    });
  const first = reload();
  const run = start(first, 'SHINJUKU');
  assert.deepEqual(first.menu(t).order, [
    'rin',
    'aya',
    'miki',
    'traffic',
    'traffic',
    'traffic',
    'traffic',
    'player',
  ]);
  const win = { id: 'miki', slingshot: true };
  first.tick(run, { won: win, pass: true });
  const order = first.menu(t).order;
  assert.equal(order.indexOf('player'), 5);
  assert.equal(order.at(-1), 'miki');
  assert.equal(bank(first), 'Bank 10 pt');
  first.act('risk');
  first.act('bank');
  assert.equal(bank(first), undefined);
  assert.match(reload().menu(t).text, /^P8\/8/);
  first.finish(run, { passes: 1, win });
  const second = reload();
  assert.deepEqual(second.menu(t).order, order);
  assert.match(second.menu(t).text, /Risk 10 → 30/);
  second.act('bank');
  assert.equal(bank(second), undefined);
  const next = start(second);
  const secondWin = { id: 'aya', slingshot: true };
  second.tick(next, { won: secondWin });
  assert.equal(bank(second), 'Bank 30 pt');
  second.act('license');
  assert.match(reload().menu(t).text, /License C/);
  second.finish(next, { passes: 0, win: secondWin });
  const third = reload();
  assert.match(third.menu(t).text, /License B/);
  assert.equal(bank(third), undefined);
  race(third, 'rin');
  assert.equal(bank(third), 'Bank 20 pt');
});

test('signed junctions award the announced leader turn once, never on a preview', () => {
  for (const [city, sign, bonusLane] of [
    ['NAKANO', /Rin ↑ SHINJUKU \+1/, 0],
    ['AOMORI', /Rin → HAKODATE \+1/, 1],
  ]) {
    for (const lane of [0, 1]) {
      const series = createSeries();
      const run = start(series, city);
      const scene = cityNamed(city);
      run.progress = scene.end - 4;
      run.lane = 1 - lane;
      updateExit(run, scene);
      series.tick(run, {});
      assert.match(series.cue(run, t), sign);
      assert.equal(run.chain.points, 0);
      run.lane = lane;
      run.progress = scene.end - 2;
      updateExit(run, scene);
      series.tick(run, {});
      assert.equal(run.turn, lane === 1 ? 1 : -1);
      series.tick(run, {});
      assert.equal(run.chain.points, lane === bonusLane ? 1 : 0);
    }
  }
});
