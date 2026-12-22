import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTeam,
  drawScout,
  teamCopy,
  teammateCue,
} from '../src/games/happy/club-team.js';
import { createRun, snapshot } from '../src/games/happy/simulation.js';
import {
  rivalSprite,
  stepRival,
  tourRivals,
} from '../src/games/happy/rivals.js';
import { cityNamed, CITY_JUNCTIONS } from '../src/games/happy/itinerary.js';
import { CHAIN_GOAL } from '../src/games/happy/chain.js';
import { camera, distanceAt, point } from '../src/games/happy/route.js';

const t = (key) => teamCopy.en[key] || key;
function setup(wins = {}) {
  const entries = new Map();
  const storage = {
    getItem: (key) => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
  };
  const ctx = {
    record: { wins },
    car: 'roadster',
    garage: { owns: () => false },
  };
  const run = createRun();
  run.club = {};
  run.rivals = tourRivals(2, 'miki');
  run.rivalNotes = wins;
  run.speed = 425;
  run.health = run.boost = 60;
  return { storage, ctx, run, team: createTeam(storage) };
}

function ride(team, run, ctx, follow) {
  const road = cityNamed('KAWASAKI');
  Object.assign(run, { progress: road.start, checkpoint: road.index });
  team.begin(run, ctx);
  const frame = { road, control: { phase: 'road' }, pace: 1, dt: 1 / 60 };
  run.lane = follow ? run.club.team.lead.lane : 0;
  let wake = false;
  for (let i = 0; i < 600; i++) {
    run.elapsed += frame.dt;
    run.progress += (frame.dt * (run.duel?.burst > 0 ? 535 : run.speed)) / 340;
    if (follow && run.duel?.phase === 'ready') {
      assert.equal(teammateCue(run, t), '');
      run.lane += run.duel.passDirection === 'left' ? -1 : 1;
    }
    if (!team.beforeRival(run, frame)) {
      stepRival(run, road, frame.control, 1, frame.dt);
      break;
    }
    wake ||= rivalSprite(run)?.wake;
    assert.equal(run.rivalVictory, undefined);
  }
  assert.ok(wake);
  assert.ok(run.duel && !run.duel.teammate);
}

test('a teammate offers a real tow before the challenger without crediting a competitive win', () => {
  for (const follow of [false, true]) {
    const { ctx, run, team } = setup({ miki: 1 });
    ride(team, run, ctx, follow);
    assert.equal(run.duel.rival.id, 'aya');
    assert.equal(run.chain.points, follow ? CHAIN_GOAL : 0);
    assert.equal(run.boost, follow ? 80 : 60);
  }
});

test('a selected challenger cannot be taken out of the race to lead the team', () => {
  const { run, team, ctx } = setup({ runa: 1 });
  run.rivals = { ...tourRivals(10, 'runa'), manual: true };
  team.begin(run, ctx);
  assert.equal(run.club.team.lead, null);
  assert.equal(run.rivals.preferred.id, 'runa');
});

test('a new teammate gives her own assist and a captain still fields only two drivers', () => {
  const { run, team, ctx } = setup({
    miki: 3,
    aya: 1,
    rin: 2,
    nao: 1,
    runa: 1,
  });
  team.act('captain', ctx);
  team.act('nao', ctx);
  run.rivals = tourRivals(10, 'runa');
  ride(team, run, ctx, true);
  assert.deepEqual(
    run.club.team.crew.map((r) => r.id),
    ['nao', 'aya'],
  );
  assert.equal(run.boost, 68);
  assert.equal(run.health, 70);
  assert.equal(run.score, 160);
  assert.equal(run.duel.rival.id, 'runa');
});

test('the last beaten rival leads by default while a manual pick keeps her seat', () => {
  const { run, team, ctx } = setup({ miki: 1, aya: 1, rin: 1 });
  function advance(id) {
    team.begin(run, ctx);
    team.finish(run, { win: { id } });
    team.begin(run, ctx);
    return run.club.team.lead.id;
  }
  assert.equal(advance('aya'), 'aya');
  team.act('miki', ctx);
  assert.equal(advance('rin'), 'miki');
  team.act('auto', ctx);
  assert.equal(advance('aya'), 'aya');
});

test('captaincy requires two replacements, retires the leader and combines both remaining perks', () => {
  const { storage, ctx, run, team } = setup({ miki: 3, aya: 1 });
  team.act('captain', ctx);
  assert.doesNotMatch(team.menu(t, ctx).text, /Captain/);
  ctx.record.wins.rin = 1;
  team.act('captain', ctx);
  const restored = createTeam(storage);
  restored.act('miki', ctx);
  assert.match(restored.menu(t, ctx).text, /Captain Miki/);
  ride(restored, run, ctx, true);
  assert.equal(run.health, 70);
  assert.equal(run.score, 250);
  assert.equal(run.boost, 60);
});

test('the loaner covers the opposite fork and a dispatcher earns both rewards after two different junctions', () => {
  const { ctx, team, storage, run } = setup();
  assert.match(team.menu(t, ctx).text, /Loaner/);
  function scout(i, side) {
    const fork = CITY_JUNCTIONS[i];
    run.checkpoint = fork.alternate.index - 1;
    run.progress = cityNamed(fork.city).start;
    team.begin(run, ctx);
    run.routeChoices[fork.id] = side;
    run.routeEvent = { id: fork.id, at: run.elapsed, side };
    assert.ok(
      team.cue(run, t).includes((side === 1 ? fork.left : fork.right)[1]),
    );
    run.checkpoint++;
    run.progress = fork.alternate.start;
    for (let j = 0; j < 2; j++) team.finish(run, { name: fork.city });
    const restored = createRun(snapshot(run));
    restored.club = {};
    const next = createTeam(storage);
    next.begin(restored, ctx);
    for (let j = 0; j < 2; j++) next.tick(restored, { won: { id: 'miki' } });
    return restored.score;
  }
  assert.equal(scout(0, -1), 500);
  team.act('dispatch', ctx);
  team.act('service', ctx);
  assert.equal(scout(1, 1), 0);
  assert.equal(run.health, 80);
  team.act('dispatch', ctx);
  assert.equal(scout(2, -1), 500);
  assert.equal(run.health, 100);
});

test('the parked car appears beyond the driven road edge at either exit of every city fork', () => {
  const { run, team, ctx } = setup();
  ctx.garage.owns = (car) => car === 'comet';
  ctx.garage.state = (id) => ({ build: { id } });
  for (const fork of CITY_JUNCTIONS)
    for (const side of [-1, 1]) {
      run.checkpoint = fork.alternate.index - 1;
      team.begin(run, ctx);
      run.routeChoices[fork.id] = side;
      let shown = 0;
      const getArt = ({ id }) => {
        assert.equal(id, 'comet');
        return { cars: [{ width: 56, height: 36 }] };
      };
      for (let i = 0; i < 40; i++) {
        run.progress = fork.time + i / 10;
        const travel = distanceAt(run.progress);
        const m = {
          travel,
          routeChoices: run.routeChoices,
          ...camera(travel, 0, run.routeChoices),
          geometry: { clipAt: () => 282 },
        };
        let p;
        const canvas = {
          save() {},
          restore() {},
          fillRect() {},
          globalAlpha: 1,
          drawImage(_, x, y, w) {
            if (x + w < 0 || x > 320) return;
            assert.ok(
              side === -1 ? x >= p.center + p.half : x + w <= p.center - p.half,
            );
            shown++;
          },
        };
        drawScout(
          canvas,
          run,
          m,
          (z) => {
            p = point(z, m);
            return p;
          },
          getArt,
        );
      }
      assert.ok(shown > 3, fork.id);
    }
});
