import assert from 'node:assert/strict';
import test from 'node:test';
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
  loadClient,
  loadCatalog,
  play,
} = {}) {
  const log = {
    plays: 0,
    seeks: [],
    languages: [],
    views: 0,
    states: [],
    unlocks: 0,
    destroyed: false,
  };
  const state = {
    catalog: [],
    track: null,
    status: 'idle',
    enabled: false,
    playing: false,
    currentTime: 0,
    muted: false,
    volume: 0.7,
  };
  let view, options;
  const modules = [
    {
      createCarStereo(props) {
        log.views++;
        const media = {};
        const controller = props.controllerFactory({
          media,
          canPlay: props.canPlay,
          onState: props.onState,
        });
        view = {
          controller,
          media,
          equalizer: {
            unlock() {
              log.unlocks++;
            },
          },
          destroy() {
            controller.destroy();
          },
        };
        log.catalog = controller.loadCatalog();
        return view;
      },
    },
    {
      createStreamAudio(value) {
        options = value;
        const emit = () => value.onState({ ...state });
        const client = {
          get state() {
            return { ...state };
          },
          async loadCatalog() {
            if (loadCatalog) await loadCatalog();
            const data = await (
              await value.fetchImpl('/game-audio/v1/catalog')
            ).json();
            state.catalog = data.tracks;
            state.track =
              state.catalog.find((t) => t.id === value.trackId) ||
              state.catalog[0] ||
              null;
            state.status = state.track ? 'ready' : 'empty';
            emit();
            return state.catalog;
          },
          async play() {
            log.plays++;
            state.playing = state.enabled = true;
            state.status = 'playing';
            emit();
            return play ? play() : true;
          },
          pause() {
            state.playing = state.enabled = false;
            state.status = 'paused';
            emit();
          },
          toggle() {
            return state.enabled ? client.pause() : client.play();
          },
          selectTrack(id) {
            state.track = state.catalog.find((t) => t.id === id);
            state.currentTime = 0;
            emit();
          },
          next() {
            client.selectTrack(
              state.catalog[
                (state.catalog.findIndex((t) => t.id === state.track.id) + 1) %
                  state.catalog.length
              ].id,
            );
          },
          previous() {
            client.seek(0);
          },
          seek(time) {
            log.seeks.push(time);
            state.currentTime = time;
            emit();
          },
          setVolume(value) {
            state.volume = value;
            emit();
          },
          setMuted(value) {
            state.muted = value;
            emit();
          },
          destroy() {
            log.destroyed = true;
            client.pause();
          },
        };
        emit();
        return client;
      },
    },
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
      fetchImpl: async () => new Response(JSON.stringify({ tracks })),
    },
  );
  return {
    sound,
    log,
    state,
    modules,
    get view() {
      return view;
    },
    get options() {
      return options;
    },
  };
}
async function ready(f) {
  await f.sound.ready;
  await f.log.catalog;
}

test('radio exposes the whole catalogue, selects Happy first and stays silent until interaction', async () => {
  const f = fixture();
  await ready(f);
  assert.deepEqual(f.state.catalog, [happy, other]);
  assert.equal(f.log.plays, 0);
  assert.equal(f.view.media.id, 'soundtrack');
  assert.equal(await f.sound.play(30), true);
  assert.deepEqual(f.log.seeks, [30]);
  assert.equal(await f.sound.play(40), false);
  assert.deepEqual(
    f.log.seeks,
    [30],
    'Resuming the game does not rewind a running radio',
  );
  f.view.controller.next();
  assert.equal(f.state.track.id, other.id);
  assert.equal(await f.sound.play(100), false);
  assert.equal(
    f.state.track.id,
    other.id,
    'Game events preserve the chosen radio track',
  );
  f.sound.destroy();
});
test('missing Happy never automatically substitutes another song, while the radio can play it explicitly', async () => {
  const f = fixture({ tracks: [other] });
  await ready(f);
  assert.equal(await f.sound.play(0), false);
  assert.equal(f.log.plays, 0);
  await f.view.controller.toggle();
  assert.equal(f.state.playing, true);
  assert.equal(f.state.track.id, other.id);
  f.sound.destroy();
});
test('crew follows the active media clock, selected recording and audible transport', async () => {
  const f = fixture();
  await ready(f);
  assert.equal(f.sound.playback, null);
  await f.sound.play(0);
  f.state.currentTime = 12.345;
  assert.deepEqual(f.sound.playback, {
    time: 12.345,
    audible: true,
    theme: true,
    onsets: null,
    levels: null,
  });
  f.view.equalizer.onsets = [0.7, 1.2, 1.65];
  f.view.equalizer.reactivity = { active: true, bass: 0.8, treble: 0.3 };
  f.view.controller.next();
  f.view.controller.seek(1.2);
  assert.equal(f.sound.playback.theme, false);
  assert.equal(f.sound.playback.time, 1.2);
  assert.equal(f.sound.playback.onsets, f.view.equalizer.onsets);
  assert.equal(f.sound.playback.levels, f.view.equalizer.reactivity);
  for (const interrupted of [
    { status: 'buffering' },
    { seeking: true },
    { muted: true },
    { volume: 0 },
    { ended: true },
  ]) {
    const previous = { ...f.state };
    Object.assign(f.state, interrupted);
    assert.equal(f.sound.playback.audible, false);
    assert.equal(f.sound.playback.onsets, null);
    Object.assign(f.state, { seeking: false, ended: false }, previous);
  }
  f.view.controller.toggle();
  assert.equal(f.sound.playback, null);
  f.sound.destroy();
});
test('a renamed Happy track is preferred without hiding the rest of the library', async () => {
  const renamed = { ...happy, id: 't-' + 'b'.repeat(24) };
  const f = fixture({ tracks: [other, renamed] });
  await ready(f);
  assert.deepEqual(f.state.catalog, [renamed, other]);
  assert.equal(await f.sound.play(0), true);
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
  assert.deepEqual(f.log.seeks, []);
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
