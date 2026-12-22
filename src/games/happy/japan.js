import { JAPAN_SCENES, TOUR_ROADS } from './itinerary.js';
import { createJapanGoals } from './japan-goals.js';
import { profileStorage } from './profile-storage.js';
import {
  createRun,
  kantoIndex,
  kantoSave,
  snapshot,
  validSave,
} from './simulation.js';
import { restoreResults } from './results.js';
import { cityEvent } from './chain-events.js';
import { CARS } from './garage.js';
import { RIVALS } from './rival-roster.js';

export const chapters = Object.keys(JAPAN_SCENES);
const validGoal = (goal) => [0, 1, 2].includes(goal);
const prefix = 'gyaruinthemix.happy.japan.v1.';
const photoKey = ({ region, goal }) => 'photo.' + region + '.' + goal;
const next = {
  kanto: 'tohoku',
  tohoku: 'hokkaido',
  hokkaido: 'chubu',
  chubu: 'kansai',
  kansai: 'chugoku',
  chugoku: 'shikoku',
  shikoku: 'kyushu',
  kyushu: 'okinawa',
  okinawa: 'kanto',
};

export function createJapan(storage) {
  const db = profileStorage(storage, prefix);
  const controls = createJapanGoals(storage);
  const visited = () =>
    chapters.filter((id) => db.read('garage.' + id) === '1');
  function validObjective(region, objective, goal) {
    return (
      validGoal(goal) &&
      (objective === region || (goal > 0 && visited().includes(objective)))
    );
  }
  function saved(region) {
    if (!chapters.includes(region)) return;
    try {
      const item = JSON.parse(db.read('drive.' + region));
      if (
        region === 'kanto' &&
        item?.save &&
        item.save.kantoCity === undefined
      ) {
        item.start = kantoIndex(item.start);
        item.save = kantoSave(item.save, region);
      }
      if (
        item?.region === region &&
        validObjective(region, item.objective, item.goal) &&
        Number.isInteger(item.start) &&
        item.start >= 0 &&
        (!item.start || visited().includes(region)) &&
        item.start <= item.save?.checkpoint &&
        item.save?.version === 2 &&
        validSave(item.save) &&
        item.save.checkpoint < JAPAN_SCENES[region].length
      )
        return item;
    } catch {}
  }
  const options = (region, t) => controls.options(region, t, visited());
  function available(region, goal) {
    const cleared = visited();
    if (region === 'tokyo')
      return goal === 0 && cleared.length === chapters.length;
    return (
      cleared.includes(region) &&
      validGoal(goal) &&
      controls.earned(region, goal, cleared)
    );
  }
  function gallery() {
    const cleared = visited();
    const endings = [];
    for (const region of cleared)
      for (const goal of [0, 1, 2])
        if (controls.earned(region, goal, cleared))
          endings.push({ region, goal });
    if (cleared.length === chapters.length)
      endings.push({ region: 'tokyo', goal: 0 });
    return endings;
  }
  // Old postcards predate the car snapshot and use the original roadster.
  function photoCar(ending) {
    try {
      const { id, generation, livery, project, crown } = JSON.parse(
        db.read(photoKey(ending)),
      );
      if (
        CARS.includes(id) &&
        Number.isSafeInteger(generation) &&
        generation >= 0 &&
        (livery === 'stock' || RIVALS.some((r) => r.id === livery)) &&
        (!project ||
          ([0, 1, 2].includes(project.model) &&
            [0, 1, 2].includes(project.stage)))
      )
        return {
          id,
          generation,
          livery,
          project,
          ...(generation >= 3 && crown === true ? { crown } : {}),
        };
    } catch {}
  }
  function recordPhotos(run) {
    const trip = run.japan;
    const { id, generation, livery = 'stock' } = run.build;
    const project = ['cover', 'models', 'keep'].includes(run.japanLeg?.key)
      ? run.club?.shop.project
      : undefined;
    const car = {
      id,
      generation,
      livery,
      ...(run.build.crown ? { crown: true } : {}),
      project: project && {
        model: project.model,
        stage: Math.min(2, project.stage),
      },
    };
    if (trip.ending) trip.photoCar = car;
    // A side objective can be earned on an earlier checkpoint of another trip.
    const prior = new Set(trip.album.map(photoKey));
    const finish = trip.ending && photoKey(trip.ending);
    const photos = gallery();
    for (const photo of photos) {
      const key = photoKey(photo);
      if (key === finish || (!prior.has(key) && !db.read(key)))
        db.write(key, JSON.stringify(car));
    }
    return photos.length - trip.album.length;
  }
  function latest() {
    const id = db.read('last');
    return chapters.includes(id) ? id : 'shikoku';
  }
  function onward(region) {
    const cleared = visited();
    let target = next[region];
    for (let i = 0; i < chapters.length; i++) {
      if (!cleared.includes(target)) return target;
      target = next[target];
    }
    return next[region];
  }
  function best(region) {
    const value = Number(db.read('best.' + region));
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
  }
  function open(
    { region, goal = 0, objective = region, start = 0, resume = false },
    spec,
    build,
  ) {
    const item = resume && saved(region);
    if (resume && !item) return;
    if (item) ({ goal, objective, start } = item);
    const scenes = JAPAN_SCENES[region];
    if (
      !chapters.includes(region) ||
      !validObjective(region, objective, goal) ||
      !Number.isInteger(start) ||
      !scenes[start] ||
      (start > 0 && !visited().includes(region))
    )
      return;
    const run = createRun(item?.save, spec, build);
    if (!item && start) {
      run.checkpoint = start;
      run.progress = scenes[start].start;
      run.ledger = restoreResults(null, start, 0, 0);
    }
    attach(run, region);
    Object.assign(run.japan, { goal, objective, start });
    return run;
  }
  function attach(run, path, connector = false) {
    const scenes = TOUR_ROADS[path];
    const region = scenes[0].district ?? path;
    run.routeChoices = { japan: path };
    run.japan = {
      region,
      goal: 0,
      objective: region,
      start: 0,
      connector,
      length: scenes.length,
      // Keep the projection on the finishing road at the final time boundary.
      end: scenes.at(-1).end - 1e-6,
      controls,
      best: best(region),
      album: gallery(),
    };
    run.chain.event = cityEvent(scenes[run.checkpoint].name);
    run.tuned = true;
  }
  function save(run) {
    const { region, goal, objective, start } = run.japan;
    if (run.status === 'finished') return;
    const data = snapshot(run);
    db.write(
      'drive.' + region,
      JSON.stringify({ region, goal, objective, start, save: data }),
    );
    db.write('last', region);
  }
  function begin(run, club) {
    const cleared = visited();
    // Surface an unfinished local goal while all objectives remain live.
    if (run.drive && !run.japan.connector) {
      const { region } = run.japan;
      run.japan.goal =
        [1, 2].find((goal) => !controls.earned(region, goal, cleared)) ?? 0;
    }
    run.japan.legAt = run.elapsed;
    controls.prepare(run, cleared);
    club.begin(run);
    controls.equip(run, cleared);
  }
  function settle(run, result) {
    const trip = run.japan;
    if (!result || trip.ending || result.index !== run.japanLeg?.index) return;
    controls.settle(run, result);
    if (run.status !== 'finished' || trip.connector) {
      recordPhotos(run);
      return;
    }
    const { region, objective, goal } = trip;
    const first = !visited().includes(region);
    db.write('garage.' + region, '1');
    db.write('drive.' + region, '');
    db.write('last', region);
    trip.homecoming = first && visited().length === chapters.length;
    trip.achieved = available(objective, goal);
    trip.ending = {
      region,
      goal: objective === region && trip.achieved ? goal : 0,
    };
    trip.added = Math.max(0, recordPhotos(run));
    trip.best = Math.max(best(region), Math.floor(run.score));
    db.write('best.' + region, String(trip.best));
    run.showEndingResults = Boolean(run.drive);
  }
  return {
    attach,
    open,
    saved,
    save,
    begin,
    settle,
    visited,
    available,
    gallery,
    photoCar,
    latest,
    onward,
    options,
  };
}
