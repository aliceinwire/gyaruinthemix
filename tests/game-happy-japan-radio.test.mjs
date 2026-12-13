import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TRACK_CHARTS,
  ORITORI_CHART,
} from '../public/game-nightfall/src/track-charts.js';
import { createStreamAudio } from '../public/game/radio/src/stream-audio.js';
import { createSound, TRACK_ID } from '../src/games/happy/sound.js';
import {
  songTape,
  mixCover,
  endingTape,
} from '../src/games/happy/japan-tape-art.js';
import { japanRadio, japanRadioCopy } from '../src/games/happy/japan-radio.js';
import {
  collection,
  mixTracks,
  musicRewards,
  sets,
  unlockedIds,
} from '../src/games/happy/japan-records.js';
import { chapters } from '../src/games/happy/japan.js';

const catalog = TRACK_CHARTS.map(({ trackId: id, title, duration }) => ({
  id,
  title,
  duration,
}));
const nextFrame = () => new Promise((resolve) => setImmediate(resolve));

function element() {
  const item = new EventTarget();
  return Object.assign(item, {
    ownerDocument: { createElement: element },
    classList: { add() {} },
    textContent: '',
    setAttribute() {},
    append(...children) {
      this.children = children;
    },
    replaceChildren(...children) {
      this.children = children;
    },
    click() {
      this.dispatchEvent(new Event('click'));
    },
    getContext() {
      this.art = [];
      return {
        fillRect(...args) {
          item.art.push([this.fillStyle, ...args]);
        },
      };
    },
  });
}

async function player(t, tracks = catalog, gallery = allGoals) {
  const requests = [];
  const media = Object.assign(new EventTarget(), {
    currentTime: 0,
    paused: true,
    canPlayType: () => 'probably',
    async play() {
      this.paused = false;
      this.dispatchEvent(new Event('playing'));
    },
    pause() {
      this.paused = true;
    },
    removeAttribute() {
      this.currentTime = 0;
    },
    load() {},
  });
  function createCarStereo({
    controllerFactory,
    canPlay,
    onState,
    loadAvailability,
  }) {
    const controller = controllerFactory({
      media,
      canPlay,
      onState,
      loadAvailability,
    });
    return {
      media,
      controller,
      equalizer: { unlock() {} },
      destroy: controller.destroy,
    };
  }
  const loadClient = async () => [
    { createCarStereo },
    { createStreamAudio },
    { loadGameAudioConfig: async () => true },
    { i18n: { setLanguage: async () => {} } },
  ];
  const fetchImpl = async (url, options) => {
    if (url.endsWith('/catalog')) return Response.json({ tracks });
    assert.equal(url, '/game-audio/v1/session');
    const { trackId } = JSON.parse(options.body);
    requests.push(trackId);
    return Response.json({ trackId, expiresAt: Date.now() + 60000 });
  };
  const sound = createSound(
    {},
    () => true,
    () => {},
    { loadClient, fetchImpl, unlockedIds: unlockedIds(gallery) },
  );
  t.after(() => sound.destroy());
  const { controller } = await sound.ready;
  await controller.loadCatalog();
  const root = element();
  const refresh = japanRadio(root, sound, (key) => japanRadioCopy.en[key]);
  return { root, refresh, sound, controller, requests, media };
}

test('28 two-sided bonus tapes have distinct art and replies in every language, with no automatic playback', () => {
  const regions = [
    'hokkaido',
    'tohoku',
    'kanto',
    'chubu',
    'kansai',
    'chugoku',
    'shikoku',
    'kyushu',
    'okinawa',
    'tokyo',
  ];
  for (const copy of Object.values(japanRadioCopy)) {
    const art = new Set(),
      replies = new Set();
    const root = element();
    const sound = {
      onRadio: (update) => update({ catalog, status: 'ready', volume: 1 }),
      tune: assert.fail,
    };
    const refresh = japanRadio(root, sound, (key) => {
      assert.ok(copy[key], key);
      return copy[key];
    });
    for (const region of regions)
      for (const goal of region === 'tokyo' ? [0] : [0, 1, 2]) {
        refresh({ region, goal });
        const [tape, label, intro, reply, action] = root.children;
        assert.match(intro.textContent, /^ちゃな/);
        assert.equal(reply.textContent, '');
        assert.equal(action.textContent, copy.omakeFlip);
        assert.ok(
          catalog.some((song) => song.title === label.children[1].textContent),
        );
        const sideA = JSON.stringify(tape.art);
        art.add(sideA);
        action.click();
        assert.notEqual(JSON.stringify(tape.art), sideA);
        assert.match(reply.textContent, /^ありねぇ/);
        replies.add(reply.textContent);
        refresh({ region, goal });
        assert.equal(action.textContent, copy.omakePlay);
      }
    assert.equal(replies.size, 28);
    assert.equal(art.size, 28);
    for (const invalid of [
      null,
      { region: 'tokyo', goal: 2 },
      { region: 'constructor', goal: 1 },
    ]) {
      refresh(invalid);
      assert.equal(root.hidden, true);
      assert.deepEqual(root.children, []);
    }
  }
});

test('the island tape uses the existing stereo and stable recording ID, keeping manual transport on resume', async (t) => {
  const tracks = catalog.map((track) =>
    track.id === ORITORI_CHART.trackId
      ? { ...track, title: 'Renamed single' }
      : track,
  );
  const { root, refresh, controller, requests, sound } = await player(
    t,
    tracks,
  );
  sound.pause();
  refresh({ region: 'okinawa', goal: 2 });
  const [, label, , , action] = root.children;
  assert.equal(label.children[1].textContent, 'Renamed single');
  action.click();
  assert.deepEqual(requests, []);
  assert.equal(controller.state.track.id, TRACK_ID);
  action.click();
  await nextFrame();
  assert.deepEqual(requests, [ORITORI_CHART.trackId]);
  assert.equal(controller.state.playing, true);
  assert.equal(controller.state.catalog.length, tracks.length);
  assert.equal(action.textContent, japanRadioCopy.en.omakePause);
  action.click();
  assert.equal(controller.state.playing, false);
  assert.equal(await sound.play(230), false);
  action.click();
  await nextFrame();
  assert.equal(controller.state.playing, true);
  assert.equal(requests.length, 1);
  await controller.next({ userGesture: true });
  assert.equal(action.textContent, japanRadioCopy.en.omakePlay);
  const choice = controller.state.track.id;
  refresh({ region: 'kanto', goal: 0 });
  refresh(null);
  assert.equal(controller.state.track.id, choice);
  assert.equal(controller.state.playing, true);
});

test('a missing or muted recording still lets both characters finish the event without replacing the selected song', async (t) => {
  const { root, refresh, controller, requests, sound } = await player(
    t,
    catalog.filter((track) => track.id !== ORITORI_CHART.trackId),
  );
  refresh({ region: 'okinawa', goal: 1 });
  const [, , , reply, action] = root.children;
  action.click();
  assert.match(reply.textContent, /^ありねぇ/);
  assert.equal(action.textContent, japanRadioCopy.en.omakeOffline);
  assert.equal(action.disabled, true);
  assert.equal(sound.tune(ORITORI_CHART.trackId), false);
  sound.mute(true);
  refresh({ region: 'tokyo', goal: 0 });
  action.click();
  assert.equal(action.textContent, japanRadioCopy.en.omakeMuted);
  assert.equal(action.disabled, true);
  assert.equal(controller.state.muted, true);
  assert.equal(controller.state.track.id, TRACK_ID);
  sound.mute(false);
  assert.equal(action.disabled, false);
  assert.deepEqual(requests, []);
  assert.equal(await sound.play(0), true);
  assert.deepEqual(requests, [TRACK_ID]);
});

const arrivals = [...chapters, 'tokyo'].map((region) => ({ region, goal: 0 }));
const allGoals = [
  ...arrivals,
  { region: 'kansai', goal: 1 },
  { region: 'kansai', goal: 2 },
];
const fullShelf = collection(allGoals);
const completed = (...ids) => ids.map((region) => ({ region, goal: 0 }));

test('only the theme plays until a complete set awards its recordings, including on an existing stereo', async (t) => {
  const partial = completed('kansai');
  const cleared = completed('kansai', 'kyushu');
  const { sound, controller, media, requests } = await player(t, catalog, []);
  const songs = mixTracks(fullShelf, 'arinee').map((s) => s.id);
  const ids = () => controller.state.catalog.map((s) => s.id);
  assert.deepEqual(ids(), [TRACK_ID]);
  assert.deepEqual(unlockedIds(partial), [TRACK_ID]);
  const progress = musicRewards([], partial);
  assert.equal(progress.advance.mix, 'arinee');
  assert.equal(progress.advance.steps, 2);
  assert.deepEqual(progress.songs, []);
  assert.deepEqual(progress.mixes, []);
  sound.unlockTracks(unlockedIds(partial));
  assert.equal(sound.tune(songs[0]), false);
  assert.equal(sound.playSet('arinee', songs), false);
  assert.deepEqual(requests, []);
  await sound.tune(TRACK_ID);
  media.currentTime = 17;
  const rewards = musicRewards(partial, cleared);
  assert.deepEqual(rewards.mixes, ['arinee']);
  assert.deepEqual(
    rewards.songs.map((s) => s.id),
    songs.slice(0, 2),
  );
  sound.unlockTracks(unlockedIds(cleared));
  assert.deepEqual(new Set(ids()), new Set(songs));
  assert.deepEqual(requests, [TRACK_ID]);
  assert.equal(media.currentTime, 17);
  assert.equal(media.paused, false);
  assert.equal(controller.state.track.id, TRACK_ID);
  await sound.tune(songs[0]);
  assert.deepEqual(requests, [TRACK_ID, songs[0]]);
  assert.deepEqual(musicRewards(cleared, cleared).songs, []);
});

test('overlapping sets award shared songs only once and cannot unlock each other early', () => {
  const first = completed('chugoku', 'okinawa', 'kyushu');
  const plus = [...first, ...completed('chubu')];
  const shared = musicRewards(first, plus);
  assert.deepEqual(shared.mixes, ['aya']);
  assert.deepEqual(
    shared.songs.map((s) => s.key),
    ['chubu'],
  );
  const second = musicRewards(plus, [...plus, ...completed('kansai')]);
  assert.deepEqual(second.mixes, ['arinee']);
  assert.deepEqual(
    second.songs.map((s) => s.key),
    ['kansai'],
  );
  assert.equal(
    unlockedIds([...plus, ...completed('kansai', 'kanto')]).length,
    7,
  );
});

test('three endings alone mark the secret goal but only Rin’s completed set pays out', () => {
  const region = allGoals.filter((g) => g.region === 'kansai');
  const secret = collection(region).at(-1);
  assert.equal(secret.source, 'kansai');
  assert.equal(secret.won, false);
  assert.deepEqual(unlockedIds(region), [TRACK_ID]);
  assert.equal(unlockedIds(arrivals).includes(secret.id), false);
  assert.equal(unlockedIds(allGoals).includes(secret.id), true);
});

test('arrival announces only newly earned recordings and complete sets', () => {
  const north = completed('hokkaido', 'tohoku');
  const duplicate = [...north, ...completed('kanto', 'chugoku')];
  assert.deepEqual(musicRewards(north, duplicate), {
    songs: [],
    mixes: [],
    advance: undefined,
  });
  const mainland = arrivals.filter(
    ({ region }) => !['tokyo', 'okinawa'].includes(region),
  );
  const final = musicRewards(mainland, arrivals);
  assert.deepEqual(
    final.songs.map((song) => song.key),
    ['tohoku', 'okinawa'],
  );
  assert.deepEqual(final.mixes, ['chana', 'aya']);
  const secret = musicRewards(arrivals, [
    ...arrivals,
    { region: 'shikoku', goal: 1 },
    { region: 'shikoku', goal: 2 },
  ]);
  assert.deepEqual(
    secret.songs.map((s) => s.key),
    ['tokyo', 'secret'],
  );
  assert.deepEqual(secret.mixes, ['rin']);
});

test('radio rewards count shared songs once and the secret requires three different endings in one region', () => {
  const earned = (shelf) => shelf.filter((s) => s.won);
  assert.deepEqual(unlockedIds([]), [TRACK_ID]);
  const north = { region: 'hokkaido', goal: 0 };
  const east = { region: 'kanto', goal: 0 };
  const one = collection([east]);
  assert.equal(earned(one).length, 1);
  assert.equal(one.find((song) => song.key === 'hokkaido').source, 'kanto');
  assert.equal(earned(collection([east, north])).length, 1);
  const partial = collection([
    ...arrivals,
    { ...north, goal: 1 },
    { ...north, goal: 1 },
    { ...east, goal: 2 },
  ]);
  assert.equal(earned(partial).length, 7);
  assert.equal(partial.at(-1).missing, 2);
  assert.equal(partial.at(-1).progress, 2);
  assert.equal(fullShelf.at(-1).source, 'kansai');
  assert.deepEqual(
    new Set(earned(fullShelf).map((s) => s.id)),
    new Set(catalog.map((s) => s.id)),
  );
  const programs = new Set();
  for (const name of Object.keys(sets)) {
    const songs = mixTracks(fullShelf, name);
    assert.equal(new Set(songs.map((s) => s.id)).size, 3);
    assert.equal(earned(songs).length, 3);
    programs.add(songs.map((s) => s.id).join(','));
  }
  assert.equal(programs.size, 5);
});

test('a DJ set uses one stereo, resumes in order, and stops after its closing track', async (t) => {
  const { sound, media, requests, controller, refresh, root } = await player(t);
  const songs = mixTracks(fullShelf, 'chana').map((s) => s.id);
  let state;
  const unsubscribe = sound.onRadio((s) => {
    state = s;
  });
  sound.mute(true);
  assert.equal(sound.playSet('chana', songs), false);
  sound.mute(false);
  assert.equal(sound.playSet('chana', [...songs, 'missing']), false);
  assert.deepEqual(requests, []);
  refresh({ region: 'okinawa', goal: 0 });
  root.children.at(-1).click();
  await sound.playSet('chana', songs);
  assert.equal(state.position, 0);
  assert.equal(state.mix, 'chana');
  assert.equal(await sound.play(50), false);
  const end = async () => {
    media.paused = true;
    media.dispatchEvent(new Event('ended'));
    await nextFrame();
  };
  await end();
  assert.equal(state.track.id, songs[1]);
  assert.equal(state.position, 1);
  await sound.playSet('chana', songs);
  assert.equal(state.playing, false);
  await sound.playSet('chana', songs);
  assert.equal(state.playing, true);
  assert.equal(state.position, 1);
  await end();
  assert.equal(state.track.id, ORITORI_CHART.trackId);
  assert.equal(root.children.at(-1).textContent, japanRadioCopy.en.omakePause);
  await end();
  assert.equal(state.playing, false);
  assert.equal(state.enabled, false);
  assert.equal(state.mix, undefined);
  assert.deepEqual(requests, songs);
  assert.equal(controller.state.catalog.length, catalog.length);
  unsubscribe();
  await sound.tune(TRACK_ID);
  assert.equal(state.playing, false);
  assert.equal(controller.state.playing, true);
});

test('manual stereo choices and unavailable tracks exit the set without replacing the catalogue', async (t) => {
  const tracks = [...catalog];
  const { sound, controller, media, requests } = await player(t, tracks);
  const songs = mixTracks(fullShelf, 'rin').map((s) => s.id);
  let state;
  sound.onRadio((s) => {
    state = s;
  });
  await sound.playSet('rin', songs);
  await controller.selectTrack(ORITORI_CHART.trackId, { userGesture: true });
  assert.equal(state.mix, undefined);
  assert.equal(state.track.id, ORITORI_CHART.trackId);
  media.dispatchEvent(new Event('ended'));
  await nextFrame();
  assert.equal(state.track.id, catalog.at(-1).id);
  await sound.playSet('rin', songs);
  await controller.next({ userGesture: true });
  assert.equal(state.mix, undefined);
  await sound.playSet('rin', songs);
  tracks.splice(
    tracks.findIndex((s) => s.id === songs[1]),
    1,
  );
  await controller.loadCatalog();
  const before = requests.length;
  media.dispatchEvent(new Event('ended'));
  await nextFrame();
  assert.equal(state.mix, undefined);
  assert.equal(state.enabled, false);
  assert.equal(requests.length, before);
});

// Rasterize to the actual display grid so covered strokes and tint changes
// cannot make duplicate stickers appear distinct.
function pixels(width, height, paint) {
  const rows = Array.from({ length: height }, () => Array(width).fill(''));
  const ctx = {
    fillRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isInteger));
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
      assert.ok(this.fillStyle);
      for (let i = y; i < y + h; i++) rows[i].fill(this.fillStyle, x, x + w);
    },
    drawImage(image, x, y, w, h) {
      assert.equal(this.imageSmoothingEnabled, false);
      this.fillStyle = image;
      this.fillRect(x, y, w, h);
    },
  };
  paint({ getContext: () => ctx });
  return rows;
}

test('each ending and recording has its own die-cut design even with identical ink', () => {
  const designs = new Set();
  function sticker(paint) {
    const rows = pixels(60, 38, paint);
    return rows
      .slice(3, 17)
      .flatMap((line) => line.slice(23, 37))
      .join('');
  }
  for (const { region } of arrivals) {
    for (const goal of region === 'tokyo' ? [0] : [0, 1, 2]) {
      const draw = (flipped) =>
        sticker((canvas) =>
          endingTape(canvas, region, goal, flipped, '#aaaaaa'),
        );
      designs.add(draw(false));
      assert.notEqual(draw(false), draw(true));
    }
  }
  for (const song of fullShelf)
    designs.add(sticker((canvas) => songTape(canvas, song, '#aaaaaa')));
  assert.equal(designs.size, 28 + 9);
  const locked = collection([])
    .filter((s) => !s.won)
    .map((song) => sticker((canvas) => songTape(canvas, song, '#aaaaaa')));
  assert.equal(new Set(locked.slice(0, -1)).size, 1);
  assert.notEqual(locked[0], locked.at(-1));
  assert.ok(locked.every((shape) => !designs.has(shape)));
});

test('each DJ sleeve uses its own trim and marks completed goals in play order', () => {
  const colors = new Set();
  for (const name of Object.keys(sets)) {
    const tracks = mixTracks(fullShelf, name);
    const partial = tracks.map((song, i) =>
      i === 1 ? { ...song, source: undefined } : song,
    );
    const rows = pixels(70, 52, (canvas) =>
      mixCover(canvas, name, partial, 'portrait'),
    );
    assert.equal(rows[24][24], 'portrait');
    const trim = rows[1][1];
    colors.add(trim);
    assert.equal(rows[49][6], trim);
    assert.notEqual(rows[49][22], trim);
    assert.equal(rows[49][38], trim);
  }
  assert.equal(colors.size, 5);
});
