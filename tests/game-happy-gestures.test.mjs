import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createGestureInput,
  installGestureInput,
  loadControlMode,
  saveControlMode,
  HOLD_MS,
} from '../src/games/happy/gestures.js';
import { createRun, step } from '../src/games/happy/simulation.js';

const begin = (g, id = 1, now = 0) =>
  g.begin({ id, x: 160, y: 100, width: 320, now });
const move = (g, x, y = 100, now = 60, id = 1, lane = 0) =>
  g.move({ id, x, y, now, lane });

test('horizontal swipes steer in their direction and finish smoothly after release', () => {
  const g = createGestureInput(),
    run = createRun();
  run.status = 'running';
  run.speed = 340;
  begin(g);
  move(g, 100);
  g.end(1);
  for (let i = 0; i < 90; i++)
    step(run, g.sample((i * 1000) / 120, run.lane, run.velocity), 1 / 120);
  assert.ok(run.lane < -0.9 && run.lane >= -1.05);
  begin(g, 2, 800);
  move(g, 220, 100, 860, 2, run.lane);
  g.end(2);
  for (let i = 0; i < 90; i++)
    step(
      run,
      g.sample(900 + (i * 1000) / 120, run.lane, run.velocity),
      1 / 120,
    );
  assert.ok(Math.abs(run.lane) < 0.06);
});
test('a short swipe uses no boost; a stationary hold boosts until release', () => {
  const g = createGestureInput();
  begin(g);
  assert.equal(g.sample(HOLD_MS - 1, 0, 0).boost, false);
  assert.equal(g.sample(HOLD_MS, 0, 0).boost, true);
  g.end(1);
  assert.equal(g.sample(1000, 0, 0).boost, false);
  begin(g, 2, 1100);
  move(g, 215, 100, 1150, 2);
  g.end(2);
  assert.equal(g.sample(2000, 0, 0).boost, false);
});
test('short fast flicks change lanes on release; taps, slow drift and vertical movement do not', () => {
  for (const [dx, dy, duration, expected] of [
    [-20, 2, 100, -1],
    [20, 2, 100, 1],
    [12, 2, 100, 0],
    [20, 2, 400, 0],
    [20, 30, 100, 0],
  ]) {
    const g = createGestureInput();
    begin(g);
    move(g, 160 + dx, 100 + dy, duration);
    g.end(1, { x: 160 + dx, y: 100 + dy, now: duration, lane: 0 });
    assert.equal(Math.sign(g.sample(500, 0, 0).steer), expected);
    assert.equal(g.sample(500, 0, 0).boost, false);
  }
});
test('small touch jitter keeps the hold timer; intentional movement restarts arming', () => {
  const g = createGestureInput();
  begin(g);
  move(g, 164, 103, 100);
  assert.equal(g.sample(300, 0, 0).boost, true);
  g.reset();
  begin(g);
  move(g, 190, 100, 250);
  assert.equal(g.sample(549, 0, 0).boost, false);
  assert.equal(g.sample(550, 0, 0).boost, true);
});
test('one finger can keep boosting while swiping in both directions', () => {
  const g = createGestureInput();
  begin(g);
  assert.equal(g.sample(301, 0, 0).boost, true);
  move(g, 100, 100, 400);
  assert.deepEqual(g.sample(400, 0, 0), {
    steer: -1,
    boost: true,
    brake: false,
  });
  move(g, 165, 100, 500, 1, -0.5);
  const turning = g.sample(500, -0.5, 0);
  assert.ok(turning.steer > 0);
  assert.equal(turning.boost, true);
  g.cancel(1);
  assert.deepEqual(g.sample(900, -0.5, 0), {
    steer: 0,
    boost: false,
    brake: false,
  });
});
test('a second finger can steer while the first holds boost', () => {
  const g = createGestureInput();
  begin(g);
  g.sample(301, 0, 0);
  begin(g, 2, 350);
  move(g, 215, 100, 400, 2);
  assert.deepEqual(g.sample(400, 0, 0), {
    steer: 1,
    boost: true,
    brake: false,
  });
  g.end(2);
  assert.equal(g.sample(450, 0, 0).boost, true);
  g.end(1);
  assert.equal(g.sample(800, 0, 0).boost, false);
});
test('downward hold brakes, suppresses boost and releases cleanly; upward swipes stay neutral', () => {
  const g = createGestureInput();
  begin(g);
  move(g, 162, 160);
  assert.deepEqual(g.sample(1000, 0, 0), {
    steer: 0,
    boost: false,
    brake: true,
  });
  g.end(1);
  assert.equal(g.sample(1200, 0, 0).brake, false);
  begin(g, 2, 1300);
  move(g, 160, 30, 1400, 2);
  assert.deepEqual(g.sample(2000, 0, 0), {
    steer: 0,
    boost: false,
    brake: false,
  });
});
test('wide swipes stay within the road and resize, pause or mode reset drops every contact', () => {
  const g = createGestureInput();
  begin(g);
  move(g, -1000);
  assert.equal(g.sample(100, -1, 0).steer, 0);
  begin(g, 2);
  assert.deepEqual(g.reset().sort(), [1, 2]);
  assert.deepEqual(g.sample(5000, 0, 0), {
    steer: 0,
    boost: false,
    brake: false,
  });
});
test('implicit lost capture after normal release preserves the completed swipe', () => {
  const g = createGestureInput();
  begin(g);
  move(g, 215);
  g.end(1);
  g.cancel(1);
  assert.equal(g.sample(500, 0, 0).steer, 1);
});
test('first visits use phone and pointer capabilities to choose controls', () => {
  const phone = { navigator: { userAgentData: { mobile: true } } };
  const safariPhone = { navigator: { userAgent: 'iPhone OS Mobile/15E148' } };
  const tablet = {
    navigator: { userAgentData: { mobile: false } },
    matchMedia: (query) => ({
      matches: query === '(pointer: coarse) and (any-hover: none)',
    }),
  };
  const touchLaptop = {
    navigator: { maxTouchPoints: 10 },
    matchMedia: (query) => ({
      matches: [
        '(pointer: fine)',
        '(any-pointer: coarse)',
        '(any-hover: hover)',
      ].includes(query),
    }),
  };
  for (const device of [phone, safariPhone, tablet]) {
    assert.equal(loadControlMode(null, device), 'gestures');
  }
  for (const device of [touchLaptop, {}]) {
    assert.equal(loadControlMode(null, device), 'buttons');
  }
});
test('only a player selection is saved and it wins over the device default', () => {
  const phone = { navigator: { userAgentData: { mobile: true } } };
  const values = new Map(),
    storage = {
      getItem: (k) => values.get(k),
      setItem: (k, v) => values.set(k, v),
    };
  assert.equal(loadControlMode(storage, phone), 'gestures');
  assert.equal(values.size, 0);
  values.set('gyaruinthemix.happy.controls', 'buttons');
  assert.equal(loadControlMode(storage, phone), 'buttons');
  saveControlMode(storage, 'gestures');
  assert.equal(loadControlMode(storage, {}), 'gestures');
  values.set('gyaruinthemix.happy.controls', 'obsolete');
  assert.equal(loadControlMode(storage, phone), 'gestures');
  assert.equal(loadControlMode(storage, {}), 'buttons');
  saveControlMode(storage, 'unexpected');
  assert.equal(loadControlMode(storage, phone), 'buttons');
  const blocked = {
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  };
  assert.equal(loadControlMode(blocked, phone), 'gestures');
  assert.equal(loadControlMode(blocked, {}), 'buttons');
  assert.doesNotThrow(() => saveControlMode(blocked, 'gestures'));
});

class Surface extends EventTarget {
  captures = new Set();
  focus() {}
  getBoundingClientRect() {
    return { width: 320 };
  }
  setPointerCapture(id) {
    this.captures.add(id);
  }
  hasPointerCapture(id) {
    return this.captures.has(id);
  }
  releasePointerCapture(id) {
    this.captures.delete(id);
  }
  send(type, fields = {}) {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      pointerId: 1,
      clientX: 160,
      clientY: 100,
      button: 0,
      pointerType: 'touch',
      pressure: 0,
      ...fields,
    });
    this.dispatchEvent(event);
    if (type === 'pointercancel' || type === 'pointerup') {
      this.captures.delete(event.pointerId);
      this.dispatchEvent(
        Object.assign(new Event('lostpointercapture'), {
          pointerId: event.pointerId,
        }),
      );
    }
    return event;
  }
}
test('surface handles ordinary zero-pressure touches, cancellations and capture release', () => {
  const canvas = new Surface();
  let now = 0,
    enabled = true;
  const controls = installGestureInput(canvas, {
    enabled: () => enabled,
    getLane: () => 0,
    clock: () => now,
  });
  assert.equal(canvas.send('pointerdown').defaultPrevented, true);
  now = 301;
  assert.equal(controls.sample(now, 0, 0).boost, true);
  canvas.send('pointercancel');
  assert.equal(controls.sample(now, 0, 0).boost, false);
  canvas.send('pointerdown', { pointerId: 2 });
  now = 700;
  assert.equal(controls.sample(now, 0, 0).boost, true);
  controls.reset();
  assert.equal(canvas.captures.size, 0);
  assert.equal(canvas.captures.has(2), false);
  assert.equal(controls.sample(900, 0, 0).boost, false);
  enabled = false;
  canvas.send('pointerdown', { pointerId: 3 });
  assert.equal(controls.sample(2000, 0, 0).boost, false);
});
test('a hold released after pause cannot tap through to the menu', () => {
  const canvas = new Surface();
  let playing = true;
  const controls = installGestureInput(canvas, {
    enabled: () => playing,
    getLane: () => 0,
    clock: () => 0,
  });
  canvas.send('pointerdown');
  assert.equal(controls.sample(400, 0, 0).boost, true);
  controls.reset();
  playing = false;
  assert.equal(canvas.send('touchend').defaultPrevented, true);
  playing = true;
  assert.equal(canvas.send('touchend').defaultPrevented, false);
  assert.equal(controls.sample(500, 0, 0).boost, false);
});
test('right clicks and inactive surfaces never arm boost or suppress browser context menus', () => {
  const canvas = new Surface();
  let enabled = false;
  const controls = installGestureInput(canvas, {
    enabled: () => enabled,
    getLane: () => 0,
    clock: () => 0,
  });
  assert.equal(canvas.send('pointerdown').defaultPrevented, false);
  assert.equal(canvas.send('contextmenu').defaultPrevented, false);
  enabled = true;
  canvas.send('pointerdown', { button: 2 });
  assert.equal(controls.sample(1000, 0, 0).boost, false);
  assert.equal(canvas.send('contextmenu').defaultPrevented, true);
});
