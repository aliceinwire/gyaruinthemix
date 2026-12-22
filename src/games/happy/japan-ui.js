import { chapters } from './japan.js';
import { JAPAN_SCENES } from './itinerary.js';
import { japanRadio, stations } from './japan-radio.js';
import { collection, mixLabel, recordShelf } from './japan-records.js';
import { regionGuide } from './drive-network.js';
import { cityDirectory } from './city-directory.js';
import { prefectures } from './road-atlas.js';
import { ARRIVAL_END, BEACH } from './ports.js';

const $ = (name) => document.getElementById('jp-' + name);

export function japanPlanner({ japan, t, sound, rally, renderer, reduced }) {
  const radio = japanRadio($('radio'), sound, t, showRecords);
  const dialog = $('dialog');
  const directory = cityDirectory(rally, t, renderer);
  const shelf = recordShelf(sound, t, showHint);
  let region = chapters[0];
  let photo;
  let photoCar;
  const arrival = $('arrival');
  const replay = $('replay');
  let started;
  function setReplay(playing) {
    started = playing ? performance.now() : undefined;
    $('postcard').hidden = playing;
    arrival.hidden = !playing;
    replay.textContent = t(playing ? 'jpShowPoster' : 'jpReplayArrival');
  }
  const save = $('save-cover');
  let revision = 0;
  let tab = 'log';

  function tabs(next, selected) {
    if (tab === 'album' && next !== 'album') clearPoster();
    tab = next;
    for (const key of ['log', 'album', 'records', 'cities'])
      $(key).setAttribute('aria-pressed', String(tab === key));
    $('trips').hidden = tab !== 'log';
    $('directory').hidden = tab !== 'cities';
    $('photos').hidden = tab !== 'album';
    $('collection').hidden = tab !== 'records';
    const gallery = japan.gallery();
    $('album').textContent = t('jpArchive') + ' ' + gallery.length + '/28';
    shelf(gallery, tab === 'records', selected);
    return gallery;
  }
  function showRecords(mix) {
    tabs('records', mix);
    dialog.scrollTop = 0;
    $('mix').focus({ preventScroll: true });
  }
  function clearPoster() {
    revision++;
    setReplay(false);
    if (save.href) URL.revokeObjectURL(save.href);
    save.removeAttribute('href');
    save.hidden = true;
  }
  async function picture() {
    clearPoster();
    const current = revision;
    const card = $('postcard');
    const earned = photo && japan.available(photo.region, photo.goal);
    $('photo').hidden = !earned;
    $('empty').hidden = !!earned;
    if (!earned) return radio(null);
    const song = collection(japan.gallery()).find(
      (item) => item.id === stations[photo.region][0],
    );
    radio(photo, song.won ? null : { mix: song.mix, label: mixLabel(song) });
    const option = japan.options(photo.region, t)[photo.goal];
    card.setAttribute('aria-label', option.title);
    arrival.setAttribute('aria-label', option.title);
    $('story').textContent = option.scene;
    photoCar = japan.photoCar(photo);
    const { region, goal } = photo;
    await renderer().drawJapanCard(card, region, goal, 0, true, photoCar);
    if (current !== revision) return;
    card.toBlob((blob) => {
      if (!blob || current !== revision) return;
      save.download = 'bounce-reactor-' + region + '-' + (goal + 1) + '.png';
      save.href = URL.createObjectURL(blob);
      save.hidden = false;
    }, 'image/png');
  }
  function showAlbum(selected) {
    const all = tabs('album');
    const items = all.map(
      ({ region, goal }) =>
        new Option(
          t('jp_' + region) + ' · ' + japan.options(region, t)[goal].title,
          region + '-' + goal,
        ),
    );
    $('ending').replaceChildren(...items);
    photo =
      all.find(
        (e) => e.region === selected?.region && e.goal === selected.goal,
      ) ?? all.at(-1);
    if (photo) $('ending').value = photo.region + '-' + photo.goal;
    picture();
    dialog.scrollTop = 0;
  }
  function goalRow(id, item, index, earned) {
    const row = document.createElement('li');
    row.dataset.goal = index;
    row.classList.toggle('earned', earned);
    const text = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = [item.title, earned ? '✓' : item.progress]
      .filter(Boolean)
      .join(' · ');
    const hint = document.createElement('small');
    hint.textContent = index || id === 'tokyo' ? item.objective : t('jpFinish');
    text.append(title, hint);
    const sticker = document.createElement('canvas');
    sticker.width = sticker.height = 64;
    sticker.setAttribute('aria-hidden', 'true');
    renderer().drawJapanSticker(sticker, id, index);
    row.append(text, sticker);
    return row;
  }

  function chapter(id, gallery) {
    const details = document.createElement('details');
    details.dataset.chapter = id;
    const earned = gallery.filter((e) => e.region === id).map((e) => e.goal);
    const options = japan.options(id, t);
    const summary = document.createElement('summary');
    const banner = document.createElement('img');
    banner.className = 'jp-banner';
    banner.src = '/game/art/japan-destinations.png';
    banner.alt = '';
    banner.style.objectPosition =
      'center ' + (100 * chapters.indexOf(id)) / (chapters.length - 1) + '%';
    const title = document.createElement('strong');
    title.textContent = t('jp_' + id);
    const count = document.createElement('span');
    count.textContent =
      t('jpArchive') + ' ' + earned.length + '/' + options.length;
    summary.append(banner, title, count);

    const guide = document.createElement('p');
    guide.className = 'jp-guide';
    guide.textContent = t('jpRoute') + ' · ' + regionGuide(id);
    const stops = document.createElement('ol');
    stops.className = 'jp-stops';
    for (const { name, road } of JAPAN_SCENES[id]) {
      const stop = document.createElement('li');
      const stamped = rally.stamped(name);
      stop.classList.toggle('earned', stamped);
      stop.textContent = (stamped ? '✓ ' : '') + name;
      stop.setAttribute('aria-label', stop.textContent + ' ' + road);
      stops.append(stop);
    }
    const goals = document.createElement('ul');
    goals.className = 'jp-goals';
    goals.append(
      ...options.map((item, i) => goalRow(id, item, i, earned.includes(i))),
    );
    const perk = document.createElement('p');
    perk.className = 'jp-perk';
    perk.textContent =
      (earned.includes(0) ? '✓ ' : '') + t('jpBonus') + ' · ' + options[0].perk;
    details.append(summary, guide, stops, goals, perk);
    return details;
  }

  function showLog(id = region) {
    const gallery = tabs('log');
    const visited = new Set(
      Object.values(JAPAN_SCENES)
        .flat()
        .filter((s) => rally.stamped(s.name))
        .map((s) => s.prefecture),
    );
    for (const pref of prefectures) {
      if (
        pref.existing.some((c) => rally.stamped(c.name)) ||
        pref.cities.some((c) => rally.stamped(c.name))
      )
        visited.add(pref.name);
    }
    $('progress').textContent = t('jpProgress') + ' ' + visited.size + '/47';
    $('regions').textContent =
      t('jpLog') + ' ' + japan.visited().length + '/' + chapters.length;
    const entries = [region, ...chapters.filter((key) => key !== region)];
    $('chapters').replaceChildren(
      ...entries.map((key) => {
        const details = chapter(key, gallery);
        details.open = key === id;
        return details;
      }),
    );
    $('tokyo').replaceChildren(
      goalRow(
        'tokyo',
        japan.options('tokyo', t)[0],
        0,
        japan.available('tokyo', 0),
      ),
    );
    dialog.scrollTop = 0;
  }

  function showHint(song) {
    const id =
      song.key === 'secret'
        ? (song.region ?? region)
        : song.regions.includes(region)
          ? region
          : song.key;
    showLog(id);
    const page =
      id === 'tokyo'
        ? $('tokyo')
        : $('chapters').querySelector('details[open]');
    const hint = page.querySelector(
      '[data-goal="' + (song.missing ?? 0) + '"]',
    );
    hint.tabIndex = -1;
    hint.focus({ preventScroll: true });
    page.scrollIntoView({ block: 'start' });
    hint.scrollIntoView({ block: 'nearest' });
  }

  function showCities() {
    if (!dialog.open) dialog.showModal();
    tabs('cities');
    directory();
    dialog.scrollTop = 0;
  }
  $('cities').onclick = showCities;
  $('log').onclick = () => showLog();
  $('records').onclick = () => showRecords();
  $('album').onclick = () => showAlbum(photo);
  $('ending').onchange = () => {
    photo = japan.gallery()[$('ending').selectedIndex];
    picture();
  };
  // Keep the full-size postcard intact while playing its arrival.
  let frame;
  function animate(ms) {
    if (!dialog.open || tab !== 'album' || !photo) return;
    if (started !== undefined) {
      const t = BEACH.turn + Math.max(0, ms - started) / 1000;
      if (t < ARRIVAL_END) {
        renderer().drawArrival(arrival, photo, photoCar, t);
        frame = requestAnimationFrame(animate);
        return;
      }
      setReplay(false);
    }
    if (reduced()) return;
    renderer().drawJapanCard(
      $('postcard'),
      photo.region,
      photo.goal,
      ms / 1000,
      false,
      photoCar,
    );
    frame = requestAnimationFrame(animate);
  }
  function play() {
    cancelAnimationFrame(frame);
    if (tab === 'album' && (started !== undefined || !reduced()))
      frame = requestAnimationFrame(animate);
  }
  replay.onclick = () => {
    setReplay(arrival.hidden);
    play();
  };
  dialog.addEventListener('close', () => {
    clearPoster();
    cancelAnimationFrame(frame);
    radio(null);
    shelf(null);
  });
  $('album').addEventListener('click', play);
  return {
    showCities,
    remember(ending) {
      photo = ending;
    },
    showRadio() {
      if (!renderer()) return;
      dialog.showModal();
      showRecords('all');
    },
    show(id, ending) {
      if (!renderer()) return;
      region = chapters.includes(id) ? id : chapters[0];
      dialog.showModal();
      dialog.scrollTop = 0;
      if (ending) {
        showAlbum(ending);
        play();
      } else showLog();
    },
    refresh() {
      if (dialog.open) {
        if (tab === 'cities') directory();
        else if (tab === 'album') showAlbum(photo);
        else if (tab === 'records') tabs('records');
        else showLog();
      }
    },
  };
}
