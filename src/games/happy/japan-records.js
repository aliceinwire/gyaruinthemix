import { assets } from './assets.js';
import { songTape, mixCover } from './japan-tape-art.js';
import { stations, secretSong } from './japan-radio.js';

// Use one slot per recording even when two destinations share a song.
const releases = new Map();
for (const [region, [id, title]] of Object.entries(stations)) {
  if (!releases.has(id))
    releases.set(id, { id, title, key: region, regions: [] });
  releases.get(id).regions.push(region);
}

export const sets = {
  arinee: ['DJ ありねぇ', 'kansai', 'kyushu', 'shikoku'],
  chana: ['DJ ちゃな', 'tohoku', 'kyushu', 'okinawa'],
  miki: ['Miki', 'hokkaido', 'chubu', 'kansai'],
  aya: ['Aya', 'shikoku', 'okinawa', 'chubu'],
  rin: ['Rin', 'secret', 'hokkaido', 'tokyo'],
};

export function collection(gallery) {
  const goals = new Map();
  for (const { region, goal } of gallery) {
    if (!goals.has(region)) goals.set(region, new Set());
    goals.get(region).add(goal);
  }
  const songs = [...releases.values()].map((song, index) => ({
    ...song,
    number: index + 1,
    won: song.regions.find((id) => goals.get(id)?.has(0)),
  }));
  const best = [...goals]
    .filter(([id]) => id !== 'tokyo')
    .sort((a, b) => b[1].size - a[1].size)[0];
  const [region, earned] = best ?? [undefined, new Set()];
  const missing = [0, 1, 2].find((i) => !earned.has(i));
  songs.push({
    key: 'secret',
    id: secretSong[0],
    title: secretSong[1],
    won: missing === undefined ? region : undefined,
    region,
    missing,
    progress: earned.size,
  });
  return songs;
}

export function mixTracks(songs, name) {
  return Object.hasOwn(sets, name)
    ? sets[name].slice(1).map((key) => songs.find((song) => song.key === key))
    : songs;
}

export function musicRewards(before, after) {
  const prior = collection(before);
  const current = collection(after);
  const songs = current.filter((s, i) => s.won && !prior[i].won);
  const mixes = Object.keys(sets).filter(
    (key) =>
      mixTracks(current, key).every((s) => s.won) &&
      mixTracks(prior, key).some((s) => !s.won),
  );
  return { songs, mixes };
}

const $ = (id) => document.getElementById('jp-' + id);
const count = (songs) => songs.filter((s) => s.won).length + '/' + songs.length;

export function recordShelf(sound, t, plan) {
  const picker = $('mix');
  const play = $('play-set');
  const note = $('audio-note');
  let songs, tracks, rows, radio;

  function hint(song) {
    if (song.key === 'secret')
      return song.won
        ? t('jpSecret') + ' · ' + t('jp_' + song.won)
        : t('jpComplete') + ' ' + song.progress + '/3';
    if (song.key === 'tokyo' && !song.won) return t('jpTokyo');
    if (song.won) return t('jp_' + song.won);
    return song.regions.map((id) => t('jp_' + id)).join(t('jpOr'));
  }
  function row(song) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    const tape = document.createElement('canvas');
    tape.width = 60;
    tape.height = 38;
    tape.setAttribute('aria-hidden', 'true');
    songTape(tape, song, (stations[song.key] ?? secretSong)[2]);
    const label = document.createElement('span');
    const title = document.createElement('strong');
    if (song.won) title.translate = false;
    const sub = document.createElement('small');
    sub.textContent = hint(song);
    label.append(title, sub);
    const action = document.createElement('b');
    button.type = 'button';
    button.dataset.song = song.key;
    button.classList.toggle('locked', !song.won);
    button.append(tape, label, action);
    li.append(button);
    button.onclick = () => {
      if (song.won) void sound.tune(song.id);
      else plan(song);
    };
    return { li, button, title, action, song };
  }
  function transport() {
    if (!rows) return;
    const muted = radio.muted || radio.volume === 0;
    const active = radio.mix === picker.value;
    let message = '';
    for (const { button, title, action, song } of rows) {
      const track = radio.catalog?.find((item) => item.id === song.id);
      const current = song.won && radio.track?.id === song.id && radio.enabled;
      const name = song.won
        ? track?.title || song.title
        : song.key === 'secret'
          ? t('jpSecret')
          : 'TRACK ' + String(song.number).padStart(2, '0');
      const key = !song.won
        ? 'jpFind'
        : current
          ? 'omakePause'
          : !track
            ? radio.status === 'idle'
              ? 'jpTuning'
              : 'jpOffline'
            : radio.track?.id === song.id && radio.status === 'unavailable'
              ? 'jpRetry'
              : 'jpListen';
      if (title.textContent !== name) title.textContent = name;
      if (action.textContent !== t(key)) action.textContent = t(key);
      button.disabled = Boolean(song.won && !current && (!track || muted));
      button.classList.toggle('on-air', !!current);
    }
    const full = picker.value !== 'all' && tracks.every((s) => s.won);
    play.hidden = !full;
    if (full) {
      const missing = tracks.some(
        (s) => !radio.catalog?.some(({ id }) => id === s.id),
      );
      play.disabled = !(active && radio.enabled) && (missing || muted);
      const text = active
        ? t(radio.enabled ? 'omakePause' : 'jpResumeSet') +
          ' · ' +
          (radio.position + 1) +
          '/' +
          tracks.length
        : t('jpPlaySet');
      if (play.textContent !== text) play.textContent = text;
      if (missing)
        message = t(radio.status === 'idle' ? 'omakeWait' : 'omakeOffline');
    }
    if (muted && tracks.some((s) => s.won)) message = t('omakeMuted');
    if (note.textContent !== message) note.textContent = message;
    note.hidden = !message;
  }
  function showDJ(name) {
    const dj = $('dj');
    if (name === 'all') {
      dj.textContent = t('jpRadioHelp');
      return;
    }
    const art = document.createElement('canvas');
    art.width = 70;
    art.height = 52;
    art.setAttribute('aria-hidden', 'true');
    const description = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = sets[name][0];
    description.append(title, t('jpSet_' + name));
    dj.replaceChildren(art, description);
    const selected = tracks;
    const paint = (image) => mixCover(art, name, selected, image);
    paint();
    if (name === 'arinee' || name === 'chana') {
      void assets().then(({ portraits }) =>
        paint(portraits[name === 'arinee' ? 0 : 1]),
      );
    } else {
      const image = new Image();
      image.onload = () => paint(image);
      image.onerror = () =>
        void assets().then(({ rivalCars }) => paint(rivalCars[name]));
      image.src = '/game/art/' + name + '-portrait.png';
    }
  }
  function render() {
    const name = picker.value;
    tracks = mixTracks(songs, name);
    showDJ(name);
    rows = tracks.map(row);
    $('tracks').replaceChildren(...rows.map((r) => r.li));
    transport();
  }
  picker.onchange = render;
  play.onclick = () => {
    if (picker.value !== 'all' && tracks.every((s) => s.won))
      void sound.playSet(
        picker.value,
        tracks.map((s) => s.id),
      );
  };
  sound.onRadio((state) => {
    radio = state;
    transport();
  });
  return (gallery, open, rewards) => {
    rows = null;
    if (!gallery) return;
    songs = collection(gallery);
    $('records').textContent = t('jpRecords') + ' ' + count(songs);
    if (!open) return;
    const chosen = rewards
      ? rewards.mixes[0] || 'all'
      : picker.value || radio.mix || 'all';
    if (rewards) {
      const fresh = new Set(rewards.songs.map((s) => s.id));
      songs.sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)));
    }
    picker.replaceChildren(
      new Option(t('jpAll') + ' · ' + count(songs), 'all'),
      ...Object.entries(sets).map(
        ([key, [name]]) =>
          new Option(name + ' · ' + count(mixTracks(songs, key)), key),
      ),
    );
    picker.value = chosen;
    render();
  };
}
