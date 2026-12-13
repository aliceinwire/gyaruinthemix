import { chapters } from './japan.js';
import { JAPAN_SCENES } from './itinerary.js';
import { japanRadio, stations } from './japan-radio.js';
import {
  collection,
  mixLabel,
  musicRewards,
  recordShelf,
  sets,
} from './japan-records.js';
import { drawTransfer } from './japan-transfer.js';

const $ = (name) => document.getElementById('jp-' + name);

export function japanPlanner({
  japan,
  t,
  sound,
  rally,
  renderer,
  drive,
  original,
  reduced,
}) {
  const radio = japanRadio($('radio'), sound, t, showRecords);
  const dialog = $('dialog');
  let region = japan.latest();
  let goal = 0;
  let objective = region;
  let hub = 0;
  let photo;
  let photoCar;
  let tab = 'plan';
  const shelf = recordShelf(sound, t, (song) => {
    const destination =
      song.key === 'tokyo'
        ? japan.onward(region)
        : song.key === 'secret'
          ? (song.region ?? region)
          : song.regions.includes(region)
            ? region
            : song.key;
    choose(destination);
    if (song.key === 'secret' && song.missing && !japan.saved(destination)) {
      goal = song.missing;
      refreshGoals();
    }
    dialog.scrollTop = 0;
    $('region').focus({ preventScroll: true });
  });

  function tabs(next, selected) {
    tab = next;
    for (const key of ['plan', 'album', 'records'])
      $(key).setAttribute('aria-pressed', String(tab === key));
    $('trips').hidden = tab !== 'plan';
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
  function picture() {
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
    $('story').textContent = option.scene;
    photoCar = japan.photoCar(photo);
    renderer().drawJapanCard(card, photo.region, photo.goal, 0, true, photoCar);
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
  function confirm(active) {
    $('confirm').hidden = !active;
    $('actions').hidden = active;
    if (active) $('back').focus();
  }
  function refreshGoals() {
    const options = japan.options(region, t);
    $('goals').replaceChildren(
      ...options.map((item, i) => {
        const label = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'jp-goal';
        radio.value = i;
        radio.checked = objective === region && i === goal;
        const text = document.createElement('span');
        const title = document.createElement('strong');
        title.textContent = [
          t(i ? 'club_' + item.activity : 'jpCruise'),
          item.title,
          japan.available(region, i) ? '✓' : item.progress,
        ]
          .filter(Boolean)
          .join(' · ');
        const hint = document.createElement('small');
        hint.textContent = item.objective;
        text.append(title, hint);
        const sticker = document.createElement('canvas');
        sticker.width = sticker.height = 64;
        sticker.setAttribute('aria-hidden', 'true');
        renderer().drawJapanSticker(sticker, region, i);
        label.append(radio, text, sticker);
        return label;
      }),
    );
    const others = japan
      .visited()
      .filter((id) => id !== region)
      .flatMap((id) =>
        japan
          .options(id, t)
          .flatMap((item, i) =>
            !i || japan.available(id, i)
              ? []
              : [
                  new Option(
                    [t('jp_' + id), item.title, item.progress].join(' · '),
                    id + '-' + i,
                  ),
                ],
          ),
      );
    $('away').hidden = !others.length;
    $('extra').replaceChildren(new Option(t('jpAway'), ''), ...others);
    $('away-hint').hidden = objective === region;
    if (objective !== region) {
      $('extra').value = objective + '-' + goal;
      const item = japan.options(objective, t)[goal];
      $('away-hint').textContent =
        t('club_' + item.activity) + ' · ' + item.objective;
    }
    $('perk').textContent = [
      japan.available(region, 0) ? '✓ ' + t('jpRegionGarage') : t('jpBonus'),
      options[0].perk,
    ].join(' · ');
  }
  function plan() {
    tabs('plan');
    confirm(false);
    const visited = japan.visited();
    const roads = JAPAN_SCENES[region];
    const save = japan.saved(region);
    $('region').replaceChildren(
      ...chapters.map(
        (id) =>
          new Option(
            (visited.includes(id) ? '✓ ' : '') +
              t('jp_' + id) +
              ' · ' +
              JAPAN_SCENES[id].at(-1).name,
            id,
          ),
      ),
    );
    $('region').value = region;
    const pref = new Set(
      Object.values(JAPAN_SCENES)
        .flat()
        .filter((s) => rally.stamped(s.name))
        .map((s) => s.prefecture),
    );
    $('progress').textContent = t('jpProgress') + ' ' + pref.size + '/47';
    $('destination').textContent = roads[hub].name + ' → ' + roads.at(-1).name;
    const row = chapters.indexOf(region);
    $('banner').style.objectPosition =
      'center ' + (100 * row) / (chapters.length - 1) + '%';
    $('list').replaceChildren(
      ...roads.map(({ name, road }, index) => {
        const li = document.createElement('li');
        li.classList.toggle('earned', rally.stamped(name));
        li.classList.toggle('skipped', index < hub);
        li.textContent = (rally.stamped(name) ? '✓ ' : '') + name;
        li.setAttribute('aria-label', name + ' ' + road);
        return li;
      }),
    );
    $('hubs').hidden = !visited.includes(region);
    $('hub').replaceChildren(
      ...roads.map((stop, i) => new Option(stop.name + ' · ' + stop.road, i)),
    );
    $('hub').value = hub;
    refreshGoals();
    $('resume').hidden = !save;
    if (save) {
      const option = japan.options(save.objective, t)[save.goal];
      $('resume').textContent =
        t('jpResume') +
        ' · ' +
        roads[save.save.checkpoint].name +
        ' / ' +
        t(save.goal ? 'club_' + option.activity : 'jpCruise');
    }
    $('start').classList.toggle('primary', !save);
    $('resume').classList.toggle('primary', !!save);
    $('start').textContent =
      t(save ? 'jpNew' : 'jpLaunch') + ' · ' + roads[hub].name;
    $('original').hidden = false;
  }
  function choose(id) {
    region = id;
    const save = japan.saved(id);
    goal = save?.goal ?? 0;
    objective = save?.objective ?? region;
    if (objective !== region && japan.available(objective, goal)) {
      objective = region;
      goal = 0;
    }
    hub = 0;
    plan();
  }
  function launch(resume = false) {
    dialog.close();
    drive({ region, goal, objective, start: hub, resume });
  }
  $('original').onclick = () => {
    dialog.close();
    original();
  };
  $('region').onchange = () => choose($('region').value);
  $('goals').onchange = (event) => {
    objective = region;
    goal = Number(event.target.value);
    $('extra').value = '';
    $('away-hint').hidden = true;
    confirm(false);
  };
  $('extra').onchange = () => {
    const [id, index] = $('extra').value.split('-');
    objective = id || region;
    goal = Number(index || 0);
    confirm(false);
    refreshGoals();
  };
  $('hub').onchange = () => {
    hub = Number($('hub').value);
    plan();
  };
  $('start').onclick = () => (japan.saved(region) ? confirm(true) : launch());
  $('resume').onclick = () => launch(true);
  $('back').onclick = () => {
    confirm(false);
    $('start').focus();
  };
  $('replace').onclick = () => launch();
  $('plan').onclick = plan;
  $('records').onclick = () => showRecords();
  $('album').onclick = () => showAlbum(photo);
  $('ending').onchange = () => {
    photo = japan.gallery()[$('ending').selectedIndex];
    picture();
  };
  // Only redraw the opened postcard. A static thumbnail never plays audio.
  let frame;
  function animate(ms) {
    if (!dialog.open || tab !== 'album' || !photo || reduced()) return;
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
    if (tab === 'album' && !reduced()) frame = requestAnimationFrame(animate);
  }
  dialog.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    radio(null);
    shelf(null);
  });
  $('album').addEventListener('click', play);
  return {
    reward(trip) {
      const button = $('reward');
      const { songs, mixes, advance } = musicRewards(
        trip.album,
        japan.gallery(),
      );
      button.hidden = !advance;
      if (!advance) return;
      const label = mixes.length
        ? mixes.map((id) => sets[id][0]).join(' / ')
        : mixLabel(advance);
      const added = songs.length ? ' +' + songs.length : '';
      button.textContent = t('jpRecords') + added + ' · ' + label + ' ›';
      button.onclick = () => {
        choose(trip.region);
        dialog.showModal();
        showRecords(mixes[0] || advance.mix);
      };
    },
    showRadio() {
      if (!renderer()) return;
      dialog.showModal();
      showRecords('all');
    },
    show(id, ending) {
      if (!renderer()) return;
      choose(id ?? japan.latest());
      dialog.showModal();
      dialog.scrollTop = 0;
      if (ending) {
        showAlbum(ending);
        play();
      }
    },
    refresh() {
      if (dialog.open) {
        if (tab === 'album') showAlbum(photo);
        else if (tab === 'records') tabs('records');
        else plan();
      }
    },
  };
}

export function crossingControls() {
  const canvas = $('crossing');
  const ctx = canvas.getContext('2d');
  let age = 0;
  function stop() {
    $('transfer').hidden = true;
  }
  $('skip').onclick = stop;
  return {
    start(run, t) {
      const region = run.japan?.region;
      age = 0;
      $('crossing-name').textContent = t(
        region === 'hokkaido' ? 'jpCoast' : 'jpFlight',
      );
      drawTransfer(ctx, region, age, run.reducedMotion);
      $('transfer').hidden = false;
    },
    stop,
    active: () => !$('transfer').hidden,
    tick(run, dt) {
      age += dt;
      if (age >= 3.5) stop();
      else if (!run.reducedMotion)
        drawTransfer(ctx, run.japan.region, age, false);
    },
  };
}
