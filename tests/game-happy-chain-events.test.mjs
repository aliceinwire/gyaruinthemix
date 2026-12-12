import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cityEvent,
  eventCopy,
  eventLabel,
  forkEvents,
} from '../src/games/happy/chain-events.js';
import { ALL_CITIES, sceneForStage } from '../src/games/happy/itinerary.js';
import { createRun, snapshot, step } from '../src/games/happy/simulation.js';
import { NAV } from '../src/games/happy/route.js';

test('fork bonuses match the city actually reached by each exit in all three languages', () => {
  for (const locale of ['ja', 'en', 'it']) {
    const t = (key) => eventCopy[locale][key];
    assert.equal(forkEvents(null, t), '');
    for (const fork of NAV.FORKS) {
      const cue = forkEvents(fork, t);
      if (!fork.alternate) {
        assert.equal(cue, '');
        continue;
      }
      const [left, right] = [-1, 1].map((side) => {
        const scene = sceneForStage(fork.alternate.index, { [fork.id]: side });
        const label = eventLabel(cityEvent(scene.name), t);
        assert.ok(label, scene.name);
        return label;
      });
      assert.notEqual(left, right);
      assert.equal(cue, `← ${left} · ${right} →`);
      assert.ok(cue.length <= 32, cue);
    }
  }
});

test('extra hearts, passing and burst duration stay local to the selected cities', () => {
  const t = (key) => eventCopy.en[key];
  assert.equal(eventLabel(cityEvent('AKASHI'), t), 'Heart +1');
  assert.equal(eventLabel(cityEvent('HAKONE'), t), 'Pass +1');
  assert.equal(eventLabel(cityEvent('OSAKA'), t), 'Burst +0.5s');
  assert.equal(eventLabel(cityEvent('NAKANO'), t), '');
  assert.equal(cityEvent('UNKNOWN'), '');
  assert.ok(
    ALL_CITIES.filter((city) => !cityEvent(city.name)).length >
      ALL_CITIES.length / 2,
  );
});

test('a city bonus follows each chosen exit and survives a checkpoint reload', () => {
  for (const fork of NAV.FORKS.filter((f) => f.alternate)) {
    for (const side of [-1, 1]) {
      const scene = sceneForStage(fork.alternate.index, { [fork.id]: side });
      const run = createRun();
      run.status = 'running';
      run.checkpoint = scene.index - 1;
      run.progress = scene.start - 0.02;
      run.speed = 340;
      run.routeChoices[fork.id] = side;
      step(run, {}, 0.1);
      assert.equal(run.checkpoint, scene.index);
      assert.equal(run.chain.event, cityEvent(scene.name), scene.name);
      assert.equal(createRun(snapshot(run)).chain.event, run.chain.event);
    }
  }
});
