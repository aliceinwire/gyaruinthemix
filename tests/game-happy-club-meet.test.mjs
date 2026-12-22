import { engineSpeeds } from '../src/games/happy/engines.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createMeet,
  drawMeet,
  meetCopy,
} from '../src/games/happy/club-meet.js';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { tourRivals } from '../src/games/happy/rivals.js';
import { createRun, step } from '../src/games/happy/simulation.js';

const garage = { rivals: () => tourRivals(2, 'miki') };
const t = (key) => meetCopy.en[key];
function begin(meet, city) {
  const road = cityNamed(city);
  const run = Object.assign(createRun(), {
    checkpoint: road.index,
    progress: road.start,
    speed: 340,
    status: 'running',
    rivals: garage.rivals(),
    club: { index: road.index, activity: meet, passes: 0 },
  });
  meet.begin(run);
  return run;
}

test('the meet books a second real rival only after the first clears the road', () => {
  const meet = createMeet();
  const event = begin(meet, 'SHINJUKU');
  assert.equal(begin(meet, 'KAWASAKI').club.meet.target, 1);
  meet.tick(event, { won: { id: 'miki' } });
  meet.finish(event, { name: 'SHINJUKU', hearts: 0 });
  const run = begin(meet, 'KAWASAKI');
  run.build = { ...run.build, engine: engineSpeeds('super', 40) };
  const wins = [];
  let first;
  for (let i = 0; i < 1200 && run.checkpoint === run.club.index; i++) {
    const d = run.duel;
    if (d?.rival.id === 'miki') first = d;
    if (d?.rival.id === 'aya') assert.ok(first.closed);
    const lane =
      d?.phase === 'ready'
        ? d.draftLane + (d.passDirection === 'right' ? 1 : -1)
        : ['chase', 'drafting'].includes(d?.phase)
          ? d.lane
          : Math.round(run.lane);
    step(run, { steer: (lane - run.lane) * 7 - run.velocity * 0.5 }, 1 / 60);
    if (run.rivalVictory) {
      wins.push(run.rivalVictory.id);
      run.rivalVictory = null;
    }
  }
  assert.deepEqual(wins, ['miki', 'aya']);
  assert.equal(run.rivals.preferred.id, 'miki');
  assert.equal(meet.cue(run, t), 'Relay 2/2 · +500');
  meet.finish(run, { name: 'KAWASAKI', hearts: 0 });
  assert.match(meet.menu(t).text, /Relay 1\/2/);
  assert.match(meet.menu(t, { garage }).text, /Tickets 5/);
});

test('a host can hand over a winning format and keep it free without affecting another booking', () => {
  const entries = new Map();
  const storage = {
    getItem: (key) => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
  };
  const meet = createMeet(storage);
  const warmup = begin(meet, 'NAKANO');
  meet.finish(warmup, { name: 'NAKANO', hearts: 2 });
  meet.act('giveDuel', { garage });
  assert.match(meet.menu(t, { garage }).text, /Fans 3 · Tickets 2/);
  for (const name of ['SHINJUKU', 'SHIBUYA']) {
    const run = begin(meet, name);
    run.rivals = { invited: [run.rivals.invited[0]] };
    meet.begin(run);
    meet.tick(run, { won: { id: 'miki' } });
    meet.tick(run, { won: { id: 'miki' } });
    meet.finish(run, { name, hearts: 2 });
    meet.finish(run, { name, hearts: 2 });
    assert.equal(run.club.meet.bonus, name === 'SHINJUKU' ? 250 : 500);
  }
  assert.match(meet.menu(t, { garage }).text, /Fans 13 · Tickets 6/);
  assert.equal(meet.menu(t, { garage }).actions.at(-1).id, 'giveDuel');
  meet.act('giveDuel', { garage });
  const restored = createMeet(storage);
  const menu = restored.menu(t, { garage });
  assert.match(menu.text, /Fans 0 · Tickets 1/);
  assert.match(menu.text, /Duel · Free/);
  assert.equal(menu.actions.length, 0);
  const run = begin(restored, 'KAWASAKI');
  restored.finish(run, { name: 'KAWASAKI', hearts: 0 });
  assert.match(restored.menu(t, { garage }).text, /Tickets 2/);
});

test('meet flags display the chosen city on the approach and clear once passed', () => {
  const meet = createMeet();
  const run = begin(meet, 'SHIBUYA');
  run.routeChoices['shinjuku-cities'] = 1;
  meet.begin(run);
  const labels = [];
  const ctx = {
    save() {},
    restore() {},
    scale() {},
    translate() {},
    fillRect() {},
  };
  const project = () => ({ center: 160, half: 80, scale: 0.5, y: 220 });
  run.progress += 1.8;
  drawMeet(ctx, run, project, (_, text) => labels.push(text));
  assert.deepEqual(labels, ['CHOFU', 'Duel', 'CHOFU', 'Duel']);
  run.progress += 0.5;
  drawMeet(ctx, run, project, assert.fail);
});

test('losing the first relay leg costs entry but a shortened event refunds the missing leg', () => {
  const meet = createMeet();
  const duel = begin(meet, 'SHINJUKU');
  meet.tick(duel, { won: { id: 'miki' } });
  meet.finish(duel, { name: 'SHINJUKU', hearts: 0 });
  const loss = begin(meet, 'SHIBUYA');
  assert.equal(loss.club.meet.target, 2);
  meet.finish(loss, { name: 'SHIBUYA', hearts: 0 });
  assert.match(meet.menu(t, { garage }).text, /Tickets 1/);
  assert.equal(begin(meet, 'KAWASAKI').club.meet.target, 1);
  const next = begin(meet, 'KAWASAKI');
  assert.equal(next.club.meet.format, 'Duel');
  meet.tick(next, { won: { id: 'aya' } });
  meet.finish(next, { name: 'KAWASAKI', hearts: 0 });
  const shortened = begin(meet, 'YOKOHAMA');
  assert.equal(shortened.club.meet.target, 2);
  meet.tick(shortened, { won: { id: 'miki' } });
  meet.finish(shortened, { name: 'YOKOHAMA', hearts: 0 });
  assert.match(meet.menu(t, { garage }).text, /Tickets 5/);
});
