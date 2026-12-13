import assert from 'node:assert/strict';
import test from 'node:test';
import { createStreamAudio } from '../public/game/radio/src/stream-audio.js';
import { createSound, TRACK_ID } from '../src/games/happy/sound.js';

const happy = {
  id: TRACK_ID,
  title: 'Happy Retro Bounce Reactor',
  duration: 718,
};
const other = {
  id: 't-' + 'a'.repeat(24),
  title: 'Another track',
  duration: 120,
};
const tick = () => new Promise((resolve) => setImmediate(resolve));
function fixture({
  tracks = [other, happy],
  unlockedIds,
  loadClient,
  loadCatalog,
  play,
} = {}) {
  const log = {
    plays: 0,
    requests: [],
    catalogs: 0,
    languages: [],
    views: 0,
    states: [],
    destroyed: false,
  };
  let view;
  const modules = [
    {
      createCarStereo(props) {
        log.views++;
        const media = Object.assign(new EventTarget(), {
          paused: true,
          currentTime: 0,
          canPlayType: () => 'probably',
          async play() {
            log.plays++;
            this.paused = false;
            this.dispatchEvent(new Event('playing'));
            if (play) await play();
          },
          pause() {
            this.paused = true;
          },
          removeAttribute() {
            this.currentTime = 0;
          },
          load() {},
        });
        const controller = props.controllerFactory({
          media,
          canPlay: props.canPlay,
          onState: props.onState,
        });
        view = {
          controller,
          media,
          equalizer: { unlock() {} },
          destroy() {
            log.destroyed = true;
            controller.destroy();
          },
        };
        log.catalog = controller.loadCatalog();
        return view;
      },
    },
    { createStreamAudio },
    { loadGameAudioConfig: async () => true },
    {
      i18n: {
        async setLanguage(...args) {
          log.languages.push(args);
        },
      },
    },
  ];
  const sound = createSound(
    {},
    () => true,
    (s) => log.states.push(s),
    {
      loadClient: loadClient || (() => Promise.resolve(modules)),
      unlockedIds,
      async fetchImpl(url, opts) {
        if (url.endsWith('/catalog')) {
          log.catalogs++;
          if (loadCatalog) await loadCatalog();
          return Response.json({ tracks });
        }
        assert.equal(url, '/game-audio/v1/session');
        const { trackId } = JSON.parse(opts.body);
        log.requests.push(trackId);
        return Response.json({ trackId, expiresAt: Date.now() + 60000 });
      },
    },
  );
  return {
    sound,
    log,
    get state() {
      return view.controller.state;
    },
    modules,
    get view() {
      return view;
    },
  };
}
async function ready(f) {
  await f.sound.ready;
  await f.log.catalog;
}

test('the starter radio offers only Happy and stays silent until interaction', async () => {
  const f = fixture();
  await ready(f);
  assert.deepEqual(f.state.catalog, [happy]);
  assert.equal(f.sound.tune(other.id), false);
  assert.equal(f.sound.playSet('locked', [happy.id, other.id]), false);
  assert.equal(
    await f.view.controller.selectTrack(other.id, {
      autoplay: true,
      userGesture: true,
    }),
    false,
  );
  assert.deepEqual(f.log.requests, []);
  assert.equal(f.log.plays, 0);
  assert.equal(f.view.media.id, 'soundtrack');
  assert.equal(await f.sound.play(30), true);
  assert.equal(f.state.currentTime, 30);
  assert.equal(await f.sound.play(40), false);
  assert.equal(
    f.state.currentTime,
    30,
    'Resuming the game does not rewind a running radio',
  );
  f.view.media.dispatchEvent(new Event('ended'));
  await tick();
  await f.view.controller.next();
  await f.view.controller.previous();
  assert.deepEqual(f.state.catalog, [happy]);
  assert.equal(f.state.track.id, happy.id);
  assert.deepEqual(new Set(f.log.requests), new Set([happy.id]));
  f.sound.unlockTracks([other.id]);
  await f.view.controller.next();
  assert.equal(f.state.track.id, other.id);
  assert.equal(await f.sound.play(100), false);
  assert.equal(
    f.state.track.id,
    other.id,
    'Game events preserve the chosen radio track',
  );
  f.sound.destroy();
});

test('completed sets expand the running list once, without changing playback or requesting data', async (t) => {
  const third = { ...other, id: 't-' + 'b'.repeat(24), title: 'Third' };
  const locked = { ...other, id: 't-' + 'c'.repeat(24), title: 'Locked' };
  const f = fixture({
    tracks: [other, locked, happy, third, other, happy],
  });
  t.after(() => f.sound.destroy());
  await ready(f);
  await f.sound.play(25);
  const before = f.state;
  f.sound.unlockTracks([happy.id, other.id, other.id]);
  assert.deepEqual(f.state, { ...before, catalog: [happy, other] });
  assert.deepEqual(f.log.requests, [happy.id]);
  f.view.media.dispatchEvent(new Event('ended'));
  await tick();
  assert.equal(f.state.track.id, other.id);
  f.view.controller.toggle();
  const paused = f.state;
  f.sound.unlockTracks(new Set([third.id, other.id]));
  assert.deepEqual(f.state, { ...paused, catalog: [happy, other, third] });
  assert.equal(f.state.status, 'paused');
  assert.deepEqual(f.log.requests, [happy.id, other.id]);
  assert.equal(f.log.catalogs, 1);
  await f.view.controller.loadCatalog();
  assert.deepEqual(f.state.catalog, [happy, other, third]);
  assert.equal(f.state.track.id, other.id);
  assert.equal(f.state.playing, false);
  await f.view.controller.previous();
  assert.equal(f.state.track.id, happy.id);
});

test('saved and newly earned songs are applied together if the catalogue is still loading', async (t) => {
  const pending = Promise.withResolvers();
  const earned = { ...other, id: 't-' + 'd'.repeat(24), title: 'Earned' };
  const duplicateTheme = { ...happy, id: 't-' + 'e'.repeat(24) };
  const f = fixture({
    tracks: [other, duplicateTheme, happy, earned],
    unlockedIds: new Set([other.id, happy.id]),
    loadCatalog: () => pending.promise,
  });
  t.after(() => f.sound.destroy());
  await f.sound.ready;
  await tick();
  assert.equal(f.log.catalogs, 1);
  f.sound.unlockTracks([earned.id]);
  assert.deepEqual(f.state.catalog, []);
  pending.resolve();
  await ready(f);
  assert.deepEqual(f.state.catalog, [happy, other, earned]);
  assert.equal(f.log.catalogs, 1);
  assert.deepEqual(f.log.requests, []);
});

test('missing Happy never automatically substitutes another song, while the radio can play it explicitly', async () => {
  const f = fixture({ tracks: [other] });
  await ready(f);
  assert.deepEqual(f.state.catalog, []);
  assert.equal(f.state.status, 'empty');
  assert.equal(f.state.track, null);
  assert.equal(await f.sound.play(0), false);
  assert.deepEqual(f.log.requests, []);
  f.sound.unlockTracks([other.id]);
  assert.equal(f.state.status, 'ready');
  assert.equal(await f.sound.play(0), false);
  assert.equal(f.log.plays, 0);
  await f.view.controller.toggle();
  assert.equal(f.state.playing, true);
  assert.equal(f.state.track.id, other.id);
  f.sound.destroy();
});
test('crew follows the active media clock, selected recording and audible transport', async () => {
  const f = fixture({ unlockedIds: [other.id] });
  await ready(f);
  assert.equal(f.sound.playback, null);
  await f.sound.play(0);
  f.view.media.currentTime = 12.345;
  assert.deepEqual(f.sound.playback, {
    time: 12.345,
    audible: true,
    theme: true,
    onsets: null,
    levels: null,
  });
  f.view.equalizer.onsets = [0.7, 1.2, 1.65];
  f.view.equalizer.reactivity = { active: true, bass: 0.8, treble: 0.3 };
  await f.view.controller.next();
  f.view.controller.seek(1.2);
  assert.equal(f.sound.playback.theme, false);
  assert.equal(f.sound.playback.time, 1.2);
  assert.equal(f.sound.playback.onsets, f.view.equalizer.onsets);
  assert.equal(f.sound.playback.levels, f.view.equalizer.reactivity);
  for (const [start, finish] of [
    ['waiting', 'playing'],
    ['seeking', 'seeked'],
  ]) {
    f.view.media.dispatchEvent(new Event(start));
    assert.equal(f.sound.playback.audible, false);
    assert.equal(f.sound.playback.onsets, null);
    f.view.media.dispatchEvent(new Event(finish));
  }
  f.sound.mute(true);
  assert.equal(f.sound.playback.audible, false);
  assert.equal(f.sound.playback.onsets, null);
  f.sound.mute(false);
  f.view.controller.setVolume(0);
  assert.equal(f.sound.playback.audible, false);
  assert.equal(f.sound.playback.onsets, null);
  f.view.controller.setVolume(1);
  f.view.media.ended = true;
  assert.equal(f.sound.playback.audible, false);
  assert.equal(f.sound.playback.onsets, null);
  f.view.controller.toggle();
  assert.equal(f.sound.playback, null);
  f.sound.destroy();
});
test('a single theme fallback works with the album and DJ set when the service changes IDs', async () => {
  const renamed = { ...happy, id: 't-' + 'b'.repeat(24) };
  const alternative = { ...happy, id: 't-' + 'c'.repeat(24) };
  const f = fixture({ tracks: [other, renamed, alternative] });
  await ready(f);
  assert.deepEqual(f.state.catalog, [renamed]);
  let radio;
  f.sound.onRadio((s) => {
    radio = s;
  });
  assert.deepEqual(radio.catalog, [happy]);
  assert.equal(await f.sound.play(0), true);
  assert.deepEqual(f.log.requests, [renamed.id]);
  f.sound.tune(TRACK_ID);
  assert.equal(f.state.enabled, false);
  assert.equal(await f.sound.playSet('alias', [TRACK_ID]), true);
  assert.deepEqual(f.log.requests, [renamed.id, renamed.id]);
  assert.equal(radio.track.id, TRACK_ID);
  f.sound.destroy();
});
test('leaving or pausing before module or catalogue loading finishes prevents late playback', async () => {
  let resolveModules;
  const f = fixture({
    loadClient: () =>
      new Promise((resolve) => {
        resolveModules = resolve;
      }),
  });
  const pending = f.sound.play(0);
  f.sound.pause();
  resolveModules(f.modules);
  assert.equal(await pending, false);
  assert.equal(f.log.plays, 0);
  f.sound.destroy();
  let resolveCatalog;
  const g = fixture({
    loadCatalog: () =>
      new Promise((resolve) => {
        resolveCatalog = resolve;
      }),
  });
  await g.sound.ready;
  const second = g.sound.play(0);
  await tick();
  g.sound.pause();
  resolveCatalog();
  assert.equal(await second, false);
  assert.equal(g.log.plays, 0);
  g.sound.destroy();
});
test('manual transport controls cancel a pending automatic start and are never undone by game resume', async () => {
  let finish;
  const f = fixture({
    play: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  await ready(f);
  const pending = f.sound.play(12);
  await tick();
  f.view.controller.toggle();
  finish(true);
  assert.equal(await pending, false);
  assert.equal(f.state.playing, false);
  assert.equal(await f.sound.play(20), false);
  assert.equal(f.state.currentTime, 0);
  f.sound.destroy();
});
test('mute before loading, radio mute changes and language changes share one persistent player', async () => {
  let resolveModules;
  const f = fixture({
    loadClient: () =>
      new Promise((resolve) => {
        resolveModules = resolve;
      }),
  });
  f.sound.mute(true);
  f.sound.setLanguage('it');
  resolveModules(f.modules);
  await ready(f);
  assert.equal(f.state.muted, true);
  assert.ok(f.log.states.every((s) => s.muted));
  assert.deepEqual(f.log.languages.at(-1), ['it', { persist: false }]);
  f.view.controller.setMuted(false);
  assert.equal(f.log.states.at(-1).muted, false);
  f.sound.setLanguage('en');
  assert.deepEqual(f.log.languages.at(-1), ['en', { persist: false }]);
  assert.equal(f.log.views, 1);
  f.sound.destroy();
});
test('destroying before the radio loads cannot create a late player', async () => {
  let resolveModules;
  const f = fixture({
    loadClient: () =>
      new Promise((resolve) => {
        resolveModules = resolve;
      }),
  });
  f.sound.destroy();
  resolveModules(f.modules);
  await f.sound.ready;
  assert.equal(f.log.views, 0);
  assert.equal(await f.sound.play(0), false);
});
