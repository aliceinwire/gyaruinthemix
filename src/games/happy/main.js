import { crossingLabel, roadLink, roadPosition } from './road-links.js';
import { roadLabel, roadSnapshot } from './road-save.js';
import { restoreRoadActivity } from './road-activity.js';
import { makeRenderer } from './renderer.js';
import {
  createRun,
  advanceDrive,
  isTunedCar,
  kantoSave,
  step,
  loadSave,
  writeSave,
  snapshot,
  cityAt,
  BEST_KEY,
  SAVE_KEY,
} from './simulation.js';
import { SCENES, NAV } from './route.js';
import { cityIndexAt, sceneForStage, DRIVE_CITIES } from './itinerary.js';
import { TITLE_WINS } from './rivals.js';
import { rivalCue } from './rival-ui.js';
import { shinjuku } from './tokyo-roads.js';
import { cityPlaceAt } from './world.js';
import { createTour } from './tour.js';
import { forkEvents } from './chain-events.js';
import { chainDisplay } from './chain-ui.js';
import { createGarage } from './garage.js';
import { installReset } from './reset.js';
import {
  attachRoad,
  nextStop,
  journeyProgress,
  exitCue,
  connectorCue,
} from './drive-network.js';
import { createJapan } from './japan.js';
import { unlockedIds } from './japan-records.js';
import { drawJapanStamp } from './japan-stamps.js';
import { japanPlanner } from './japan-ui.js';
import { createClub } from './club.js';
import { clubControls } from './club-ui.js';
import { garageControls, tuningGoal } from './garage-ui.js';
import { createRally, makeTank } from './rally.js';
import { COPY } from './i18n.js';
import { ARRIVAL_END, BEACH } from './ports.js';
import { controlAt, vehicleTime } from './controls.js';
import {
  formatDuration,
  splitSeconds,
  resultsRows,
  endingPresentation,
  finalScore,
} from './results.js';
import { createSound } from './sound.js';
import { createPickupSound } from './pickup-sound.js';
import { createScoreShare } from './score-share.js';
import {
  installGestureInput,
  loadControlMode,
  saveControlMode,
} from './gestures.js';

const cityForkCue = {
  [shinjuku.id]: 'chanaShinjuku',
  'kyoto-cities': 'chanaKyoto',
  'kobe-cities': 'chanaKobe',
};
const $ = (id) => document.getElementById(id);
let storage;
try {
  storage = window.localStorage;
} catch {
  /* Gameplay works without storage. */
}
const entryLanguage = new URLSearchParams(window.location.search).get('lang');
let language = Object.hasOwn(COPY, entryLanguage) ? entryLanguage : 'ja';
try {
  language = storage?.getItem('gyaruinthemix.happy.language') || language;
} catch {}
if (!Object.hasOwn(COPY, language)) language = 'ja';
const t = (key) => COPY[language][key] || COPY.en[key] || key;
let radioHidden = true;
function updateRadioVisibility() {
  $('car-stereo').hidden = radioHidden;
  const button = $('radio-toggle');
  button.dataset.copyLabel = radioHidden ? 'showRadio' : 'hideRadio';
  button.setAttribute('aria-label', t(button.dataset.copyLabel));
  button.title = t(button.dataset.copyLabel);
  button.setAttribute('aria-expanded', String(!radioHidden));
}
let saved = loadSave(storage);
const rally = createRally(storage);
const tour = createTour(storage);
const garage = createGarage(storage, rally, tour);
const club = createClub(storage, { garage, tour });
const japan = createJapan(storage);
const refreshClub = clubControls(club, t, (reserveChanged) => {
  if (reserveChanged) applyEquipment();
  updateGarage();
  if (reserveChanged) updateUI();
});
const updateChain = chainDisplay($('chain-strip'), t);
function equippedBuild(car) {
  const { build, chainPerk } = garage.state(car);
  return { ...build, chainPerk, livery: tour.state().livery };
}
function updateLineup() {
  const city = cityAt(run);
  run.rivalNotes = tour.state().wins;
  run.rivals = tour.lineup(garage.rivals(), city, run.rivalNotes);
}
let run, pausedPlace;
if (saved) {
  const journey = createRun(
    saved,
    club.project.reserve().spec,
    equippedBuild(),
  );
  rally.importJourney(journey);
  if (journey.resumedRoad) {
    attachRoad(journey, japan);
    run = journey;
  }
}
const garageDialog = $('garage-dialog');
installReset(storage, () => {
  // Do not let pagehide save a ferry or road checkpoint over a reset.
  run.status = 'ready';
  window.location.reload();
});
const { refresh: refreshCars, restart: restartInNakano } = garageControls({
  garage,
  tour,
  rally,
  t,
  locks: navigator.locks,
  depart() {
    if (garageDialog.open) garageDialog.close();
    start();
  },
  changed() {
    applyEquipment(garage.active());
    updateGarage();
    updateOverlay();
    updateUI();
  },
});
function readBest(key) {
  try {
    return Math.max(
      0,
      Math.min(Number.MAX_SAFE_INTEGER, Number(storage?.getItem(key)) || 0),
    );
  } catch {
    return 0;
  }
}
const tunedBestKey = 'gyaruinthemix.happy.tuned-best.v1';
const highScores = { stock: readBest(BEST_KEY), tuned: readBest(tunedBestKey) };
function tourBest() {
  return highScores[run.tuned ? 'tuned' : 'stock'];
}
run ??= createRun(null, club.project.reserve().spec, equippedBuild());
const resumePlace = run.resumedRoad && roadLabel(run);
const motionSetting = window.matchMedia('(prefers-reduced-motion: reduce)');
run.reducedMotion = motionSetting.matches;
const canvas = $('happy-road');
const shareDialog = $('score-share-dialog');
const scoreShare = createScoreShare(shareDialog);
let controlMode = loadControlMode(storage);
let gestureState = { steer: 0, boost: false, brake: false };
const gestures = installGestureInput(canvas, {
  enabled: () =>
    controlMode === 'gestures' &&
    run.status === 'running' &&
    !run.crash &&
    controlAt(vehicleTime(run)).kind !== 'automatic' &&
    !overlay,
  getLane: () => run.lane,
});
const reduced = $('gentle-motion');
reduced.checked = run.reducedMotion;
const stampNotice = $('stamp-notice');
const stampImage = stampNotice.querySelector('img');
let stampTimer;
function hideStamp() {
  clearTimeout(stampTimer);
  stampNotice.hidden = true;
  // Detach the finished GIF so the next city starts with the press again.
  stampImage.src = '/game/art/city-stamp.png';
}
function showStamp(city) {
  clearTimeout(stampTimer);
  $('stamp-city').textContent = city;
  stampImage.src = reduced.checked
    ? '/game/art/city-stamp.png'
    : '/game/art/city-stamp.gif';
  stampNotice.hidden = false;
  stampTimer = setTimeout(hideStamp, 2400);
}
let renderer = null,
  needsDraw = true,
  ready = false,
  overlay = 'menu',
  muted = false,
  volume = 0.65;
let audioState = 'idle',
  previousEvent = '',
  previousCity = '',
  previousForkCue = '';
let keys = new Set();
const pointers = new Map();
let checkpointSave = null;
let nextRoadSave = 0;
let loadingEnding;
let lastEndingFrame = '',
  lastEndingPhase = '',
  reportKey = '',
  checkpointCopyKey = '';

function localize() {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll('[data-copy]'))
    element.textContent = t(element.dataset.copy);
  for (const element of document.querySelectorAll('[data-copy-label]'))
    element.setAttribute('aria-label', t(element.dataset.copyLabel));
  $('language').value = language;
  updateRadioVisibility();
  updateControlMode();
  sound.setLanguage(language);
  planner.refresh();
  updateArrival();
  refreshObjective();
  $('streaming-guidelines').href =
    language === 'ja' ? '/streaming-guidelines/' : '/en/streaming-guidelines/';
  previousCity = '';
  previousForkCue = '';
  updateOverlay();
  if (garageDialog.open) updateGarage();
  updateUI();
}
function clearInput() {
  gestures.reset();
  gestureState = { steer: 0, boost: false, brake: false };
  physicallyHeld.clear();
  keys.clear();
  pointers.clear();
  for (const button of document.querySelectorAll('[data-drive]'))
    button.classList.remove('held');
}
const sound = createSound(
  $('car-stereo'),
  () => true,
  (state) => {
    audioState = state.status;
    muted = state.muted;
    volume = state.volume ?? volume;
    if (muted || !volume) effects.pause();
    updateSound();
  },
  { unlockedIds: unlockedIds(japan.gallery()) },
);
const planner = japanPlanner({
  japan,
  t,
  sound,
  rally,
  renderer: () => renderer,
  reduced: () => reduced.checked,
});
function refreshObjective() {
  if (!run.japan) return;
  const j = run.japan;
  if (j.connector) {
    j.hint = j.label = connectorCue(run, t);
    return;
  }
  const item = japan.options(j.objective, t)[j.goal];
  j.hint = [item.objective, item.progress].filter(Boolean).join(' · ');
  j.label = [item.title, item.progress].filter(Boolean).join(' · ');
}
function updateArrival() {
  const label = t(
    run.arrivalTime !== undefined
      ? 'jpShowPoster'
      : run.japan
        ? 'jpMovie'
        : 'sunset',
  );
  $('ending-sunset').textContent = label;
  $('view-sunset').textContent = label;
}
const effects = createPickupSound({
  canPlay: () => run.status === 'running',
  isMuted: () => muted,
  getVolume: () => volume,
});
function updateSound() {
  $('music').textContent = t(muted ? 'muted' : 'sound');
  $('music').setAttribute('aria-pressed', String(!muted));
  $('sound-status').textContent = t(
    ['unavailable', 'empty'].includes(audioState)
      ? 'unavailable'
      : audioState === 'tap-to-play'
        ? 'soundTap'
        : 'soundReady',
  );
}
function updateOverlay() {
  updateArrival();
  const menu = $('overlay');
  menu.hidden = !overlay;
  radioSets.disabled = !ready;
  if (!overlay) return;
  const titleKey =
    overlay === 'menu'
      ? 'journey'
      : overlay === 'paused'
        ? 'paused'
        : overlay === 'crashed'
          ? 'crashed'
          : 'finished';
  $('overlay-heading').textContent = t(titleKey);
  $('overlay-copy').textContent = t(
    overlay === 'crashed'
      ? 'crashedCopy'
      : overlay === 'finished'
        ? 'finishedCopy'
        : 'intro',
  );
  if (
    overlay === 'finished' &&
    run.endingTitle &&
    run.endingTitle !== 'sunset'
  ) {
    $('overlay-heading').textContent = t(run.endingTitle);
    $('overlay-copy').textContent = t(run.endingTitle + 'Copy');
  }
  if (overlay === 'paused') {
    const state = garage.state();
    $('overlay-copy').textContent = state.choices.length
      ? t('rebuildReady')
      : tuningGoal(state, t);
  }
  const card = $('jp-crossing');
  card.hidden = overlay !== 'paused' || !run.voyage || run.control !== 'boat';
  if (!card.hidden) renderer.drawCrossing(card, run.voyage.type, 1.75, run);
  if (run.japan && overlay === 'paused')
    $('overlay-copy').textContent = run.voyage
      ? crossingLabel(run.voyage.type, t)
      : run.japan.hint;
  if (run.japan?.ending && overlay === 'finished') {
    const { region, goal } = run.japan.ending;
    const option = japan.options(region, t)[goal];
    $('overlay-heading').textContent = option.title;
    $('overlay-copy').textContent = option.scene;
  }
  $('jp-open').disabled = !ready;
  $('start').classList.toggle('primary', !saved);
  $('start').hidden = overlay !== 'menu';
  $('resume').hidden = overlay !== 'menu' || !saved;
  $('continue').hidden = overlay !== 'paused';
  $('retry-checkpoint').hidden = overlay !== 'crashed';
  $('restart').hidden = overlay === 'menu';
  $('view-sunset').hidden = overlay !== 'finished';
  $('replay-results').hidden = overlay !== 'finished';
  $('result-share').hidden = overlay !== 'finished';
  $('city-results-report').hidden = overlay !== 'finished';
  $('result').hidden = !['finished', 'crashed'].includes(overlay);
  $('result').textContent =
    overlay === 'crashed'
      ? `${t('runScore')} ${finalScore(run).toLocaleString(language)}`
      : `${t('score')} ${Math.floor(run.score).toLocaleString(language)} / ${t(run.tuned ? 'tunedBest' : 'best')} ${Math.floor(tourBest()).toLocaleString(language)}`;
  const place =
    overlay === 'paused'
      ? pausedPlace
      : overlay === 'menu' && ready && resumePlace;
  $('load-status').hidden = overlay !== 'menu' && !place;
  $('load-status').classList.toggle('road-saved', Boolean(place));
  $('load-status').textContent = place
    ? t('roadSaved') + ' · ' + place
    : t(ready ? 'ready' : 'loading');
  $('start').disabled = !ready;
  $('resume').disabled = !ready;
}
function showOverlay(mode) {
  needsDraw = true;
  overlay = mode;
  document.body.dataset.screen = mode || 'running';
  updateOverlay();
  if (mode)
    requestAnimationFrame(() => {
      const target =
        mode === 'paused'
          ? $('continue')
          : mode === 'crashed'
            ? $('retry-checkpoint')
            : mode === 'finished'
              ? $('restart')
              : $(saved ? 'resume' : 'start');
      target.focus({ preventScroll: true });
    });
}
function storeCheckpoint(recover = false) {
  const checkpointRun = recover ? { ...run, health: 100 } : run;
  checkpointSave = snapshot(checkpointRun);
  nextRoadSave = 0;
  if (writeSave(storage, checkpointSave)) saved = checkpointSave;
  else $('live-status').textContent = t('savingOff');
}
function storeRoad(immediate = false) {
  if (!immediate && run.elapsed < nextRoadSave) return;
  const data = roadSnapshot(run, checkpointSave);
  nextRoadSave = run.elapsed + (data ? 2 : 0.25);
  if (!data) return;
  if (!writeSave(storage, data, saved)) {
    $('live-status').textContent = t('savingOff');
    return false;
  }
  saved = data;
  return true;
}
function start(continueSaved = false) {
  if (!ready) return;
  scoreShare.close();
  run = createRun(
    continueSaved ? saved : null,
    club.project.reserve().spec,
    equippedBuild(),
  );
  attachRoad(run, japan);
  beginDrive();
  if (run.resumedRoad) {
    // Keep the original city record for retries and subsequent autosaves.
    checkpointSave = { ...kantoSave(saved) };
    delete checkpointSave.road;
    nextRoadSave = run.elapsed + 2;
  } else storeCheckpoint();
}
function enterCity() {
  if (run.voyage) return;
  if (run.japan) {
    japan.begin(run, club);
    refreshObjective();
    const trip = run.japan;
    if (!trip.connector && run.checkpoint === trip.length - 1) {
      void renderer.prepareEnding(trip.region);
      if (trip.goal && trip.objective === trip.region)
        void renderer.prepareEnding(trip.region, trip.goal);
    }
  } else {
    club.begin(run);
    if (run.checkpoint === SCENES.length - 1) void renderer.prepareEnding();
  }
}
function beginDrive() {
  hideStamp();
  updateLineup();
  const points = run.chain.points;
  enterCity();
  if (run.resumedRoad) {
    run.chain.points = points;
    restoreRoadActivity(run, saved.road);
  }
  run.reducedMotion = reduced.checked;
  run.status = 'running';
  effects.unlock();
  clearInput();
  previousEvent = '';
  previousCity = '';
  previousForkCue = '';
  lastEndingFrame = '';
  lastEndingPhase = '';
  reportKey = '';
  checkpointCopyKey = '';
  showOverlay(null);
  canvas.focus({ preventScroll: true });
  if (!muted) void sound.play(run.elapsed);
  updateUI();
}
function pause() {
  if (run.status !== 'running') return;
  pausedPlace = null;
  if (run.voyage) storeCheckpoint();
  else if (storeRoad(true)) pausedPlace = roadLabel(run);
  run.status = 'paused';
  clearInput();
  effects.pause();
  showOverlay('paused');
  updateUI();
}
function resume() {
  if (run.status !== 'paused') return;
  applyEquipment(garage.active());
  clearInput();
  run.status = 'running';
  effects.unlock();
  showOverlay(null);
  canvas.focus({ preventScroll: true });
  if (!muted) void sound.play(run.elapsed);
}
function input(now) {
  if (run.crash || controlAt(vehicleTime(run)).kind === 'automatic')
    return { steer: 0, boost: false, brake: false };
  const held = new Set([...keys, ...pointers.values()]);
  const steering = Number(held.has('right')) - Number(held.has('left'));
  if (steering) gestures.stopSteering();
  gestureState =
    controlMode === 'gestures'
      ? gestures.sample(now, run.lane, run.velocity)
      : { steer: 0, boost: false, brake: false };
  return {
    steer: steering || gestureState.steer,
    boost: held.has('boost') || gestureState.boost,
    brake: held.has('brake') || gestureState.brake,
  };
}
function updateControlMode() {
  document.body.dataset.controls = controlMode;
  $('control-mode').value = controlMode;
  $('drive-controls').hidden = controlMode === 'gestures';
  $('gesture-guide').hidden = controlMode !== 'gestures';
  if (controlMode === 'gestures')
    canvas.setAttribute('aria-describedby', 'gesture-guide');
  else canvas.removeAttribute('aria-describedby');
}
function rewardText(result) {
  if (result?.crown) return t('crownWon');
  if (result?.sprintUnlocked) return t('sprintUnlocked');
  if (result?.rebuildReady) return t('rebuildReady');
  if (!result?.awards) return '';
  const rewards = result.awards.map(
    ({ part, points, level, upgraded }) =>
      t(part) +
      ' +' +
      points +
      (upgraded ? ' · ' + t('partRank').replace('{rank}', level) : ''),
  );
  return rewards.join(' / ');
}
function updateRivalCall(playable, fork) {
  const duel = run.duel;
  const call = $('rival-call');
  call.hidden =
    !playable ||
    !duel ||
    duel.closed ||
    (duel.ended === null && run.exitSign && !run.exitSign.committed) ||
    (run.club?.show.ramp?.started && duel.ended === null) ||
    run.club?.servicing ||
    (duel.ended === null && fork?.alternate && !run.routeChoices[fork.id]);
  if (call.hidden) return;
  const phase = duel.phase;
  const portrait = $('rival-portrait');
  if (portrait.dataset.driver !== duel.rival.id) {
    portrait.dataset.driver = duel.rival.id;
    portrait.src = '/game/art/' + duel.rival.id + '-portrait.png';
    portrait.alt = duel.rival.name;
  }
  const meter = $('rival-draft');
  meter.hidden = !['drafting', 'ready', 'wait'].includes(phase);
  if (!meter.hidden) meter.dataset.level = Math.floor(duel.charge * 3);
  const cue =
    run.club?.activity.teammateCue?.(run, t) || rivalCue(run, controlMode, t);
  if (call.dataset.phase !== phase) call.dataset.phase = phase;
  if ($('rival-cue').textContent !== cue) $('rival-cue').textContent = cue;
}
function updateUI() {
  const voyage = run.voyage,
    city = cityAt(run),
    index = run.crash?.fatal ? run.checkpoint : cityIndexAt(run.progress),
    control = controlAt(vehicleTime(run)),
    playable =
      run.status === 'running' && !run.crash && control.kind !== 'automatic';
  const scene = sceneForStage(index, run.routeChoices);
  const position = !voyage && roadPosition(roadLink(run, scene), run.progress);
  const place =
    ['running', 'paused'].includes(run.status) &&
    !run.crash &&
    control.kind === 'car'
      ? (control.place ??
        position?.label ??
        (run.japan ? scene.place : cityPlaceAt(scene, run.progress)))
      : '';
  if ($('city-place').textContent !== place)
    $('city-place').textContent = place;
  if (document.body.dataset.japan !== run.japan?.region) {
    if (run.japan) document.body.dataset.japan = run.japan.region;
    else delete document.body.dataset.japan;
  }
  document.body.dataset.control = control.kind;
  const fork = !voyage && NAV.upcoming(run.progress, NAV.routeChoicesAt(run));
  updateChain(run, fork, control.kind === 'car');
  updateRivalCall(playable, fork);
  const checkpoint = run.checkpointResult;
  $('checkpoint-result').hidden =
    !checkpoint ||
    !!voyage ||
    !!run.exitSign ||
    run.status !== 'running' ||
    run.elapsed - checkpoint.at >= 4 ||
    Boolean(run.crash);
  const checkpointKey = checkpoint
    ? `${language}:${checkpoint.index}:${checkpoint.at}:${checkpoint.score}`
    : '';
  if (checkpoint && checkpointCopyKey !== checkpointKey) {
    const card = $('checkpoint-card');
    card.hidden = !checkpoint.photo;
    if (checkpoint.photo) {
      const { region, goal } = checkpoint.photo;
      renderer.drawJapanCard(
        card,
        region,
        goal,
        0,
        true,
        japan.photoCar(checkpoint.photo),
      );
    }
    $('checkpoint-city').textContent = `${checkpoint.name} / ${t('cityClear')}`;
    // Keep the route call visible while the previous city's prizes are shown.
    const bonus = checkpoint.clubReward;
    const reward = [
      checkpoint.songs && t('jpRecords') + ' +' + checkpoint.songs,
      checkpoint.photos && t('jpArchive') + ' +' + checkpoint.photos,
      rewardText(checkpoint),
      checkpoint.awards && t('engineEarned'),
      bonus && t(bonus.key) + ' · ' + bonus.value,
    ]
      .filter(Boolean)
      .join(' / ');
    $('garage-reward').textContent = reward;
    $('garage-reward').hidden = !reward;
    $('checkpoint-score').textContent = checkpoint.score.toLocaleString();
    $('checkpoint-time').textContent = formatDuration(
      splitSeconds(checkpoint.at - checkpoint.time, checkpoint.at),
    );
    checkpointCopyKey = checkpointKey;
  }
  $('drive-controls').hidden =
    controlMode === 'gestures' || run.status === 'finished';
  $('gesture-guide').hidden =
    controlMode !== 'gestures' || run.status === 'finished';
  $('ending-actions').hidden = run.status !== 'finished';
  $('city').textContent = city;
  $('next-city').textContent = voyage
    ? voyage.to
    : nextStop(run, NAV.routeChoicesAt(run)) ||
      (run.japan ? t('jpMovie') : 'TWILIGHT BEACH');
  $('city-count').textContent = run.drive
    ? String(
        run.drive.completed + Number(!voyage && run.status !== 'finished'),
      ).padStart(2, '0')
    : `${String(index + 1).padStart(2, '0')} / ${SCENES.length}`;
  $('score').textContent = Math.floor(run.score).toLocaleString();
  $('best-label').textContent = t(run.tuned ? 'tunedBest' : 'best');
  $('reserve-status').hidden = !run.tank.capacity;
  if (run.tank.capacity)
    $('reserve-status').textContent =
      t('reserve') + ' ' + run.tank.charge + '/2';
  $('best').textContent = Math.floor(tourBest()).toLocaleString();
  $('car-name').textContent = t(run.build.id);
  $('health').value = run.health;
  $('health-value').textContent = Math.ceil(run.health);
  $('boost').value = run.boost;
  $('boost-value').textContent = Math.floor(run.boost);
  $('journey-progress').max = SCENES.at(-1).end;
  $('journey-progress').value =
    run.status === 'finished' ? SCENES.at(-1).end : journeyProgress(run);
  $('combo').textContent = `×${run.combo}`;
  $('pause').disabled = !ready || !['running', 'finished'].includes(run.status);
  $('pause').textContent = t(run.status === 'finished' ? 'results' : 'pause');
  $('drive-controls').inert = !playable;
  const gestureCopy =
    playable && gestureState.brake
      ? 'gestureBraking'
      : control.phase === 'ramp'
        ? 'rampGuide'
        : playable && gestureState.boost && run.boost >= 1
          ? 'gestureBoosting'
          : control.kind === 'automatic'
            ? 'automaticGuide'
            : control.kind === 'boat'
              ? 'boatGuide'
              : 'gestureGuide';
  $('gesture-guide').textContent = t(gestureCopy);
  $('gesture-guide').classList.toggle(
    'boosting',
    gestureCopy === 'gestureBoosting',
  );
  $('gesture-guide').classList.toggle(
    'braking',
    gestureCopy === 'gestureBraking',
  );
  const event = run.crash
    ? 'event_rollover'
    : control.phase === 'ramp'
      ? 'ramp'
      : control.phase === 'beach'
        ? 'finale'
        : control.kind === 'automatic'
          ? control.phase === 'boarding'
            ? 'boarding'
            : 'disembarking'
          : control.kind === 'boat'
            ? 'boat'
            : run.eventTime > 0
              ? `event_${run.event}`
              : '';
  $('road-message').textContent =
    event && run.status !== 'finished' ? t(event) : '';
  if (fork && !run.routeChoices[fork.id] && playable) {
    const label = (road) => (fork.alternate ? road[1] : road[0]);
    $('road-message').textContent = cityForkCue[fork.id]
      ? t(cityForkCue[fork.id])
      : `${t('chooseRoad')}: ${t('left')} ${label(fork.left)} / ${t('right')} ${label(fork.right)}`;
  } else if (fork?.alternate && playable)
    $('road-message').textContent =
      fork.id === shinjuku.id
        ? t(fork.choose === 1 ? 'chanaKoshu' : 'chanaMeiji')
        : `${t('next')} / ${fork.selected.join(' ')}`;
  $('road-message').hidden =
    !!run.exitSign || (!$('checkpoint-result').hidden && !fork?.alternate);
  const location = voyage?.type ?? city;
  if (location !== previousCity) {
    previousCity = location;
    const trip = run.japan;
    $('route-heading').textContent = voyage
      ? voyage.from + ' → ' + voyage.to
      : trip
        ? t('jp_' + trip.region) +
          ' · ' +
          (trip.connector
            ? city
            : sceneForStage(trip.length - 1, run.routeChoices).name)
        : t('route');
    $('route-goal').textContent = voyage
      ? crossingLabel(voyage.type, t)
      : trip
        ? trip.hint
        : t('routeCopy');
    $('route-save').textContent = t(trip ? 'jpSave' : 'checkpointCopy');
    canvas.setAttribute(
      'aria-label',
      `GYARUINTHEMIX / ${city}. ${t('guideCopy')}`,
    );
    $('live-status').textContent = voyage
      ? crossingLabel(voyage.type, t)
      : `${t('now')}: ${city}`;
  }
  if (!voyage && run.event === 'checkpoint' && run.event !== previousEvent)
    $('live-status').textContent = `${city} / ${t('event_checkpoint')}`;
  if (run.exitSign) {
    const cue = exitCue(run.exitSign, t);
    if (cue !== previousForkCue) {
      previousForkCue = cue;
      $('live-status').textContent = cue;
    }
  } else if (fork?.alternate && playable) {
    const side = run.routeChoices[fork.id];
    const cue = fork.id + (side || 0);
    if (cue !== previousForkCue) {
      previousForkCue = cue;
      $('live-status').textContent =
        side && fork.id !== shinjuku.id
          ? `${t('next')} ${fork.selected[1]}`
          : [$('road-message').textContent, !side && forkEvents(fork, t)]
              .filter(Boolean)
              .join(' · ');
    }
  }
  previousEvent = run.event;
  if (run.status === 'finished') {
    const rows = resultsRows(run),
      phase = run.showEndingResults
        ? endingPresentation(run.endingElapsed, rows.length).phase
        : 'sunset';
    document.body.dataset.ending = phase;
    if (phase !== lastEndingPhase) {
      if (phase === 'cities') $('live-status').textContent = t('cityResults');
      if (phase === 'total')
        $('live-status').textContent =
          `${t('total')}: ${t('timeLabel')} ${formatDuration(run.elapsed)} / ${t('score')} ${Math.floor(run.score).toLocaleString()}`;
      lastEndingPhase = phase;
    }
    const key = `${language}:${run.elapsed}:${run.score}:${rows.length}`;
    if (key !== reportKey) {
      const fragment = document.createDocumentFragment();
      for (const row of rows) {
        const tr = document.createElement('tr');
        for (const value of [
          row.name === 'EARLIER SAVE' ? t('earlierSave') : row.name,
          formatDuration(row.time),
          row.score === null
            ? t('notRecorded')
            : row.score.toLocaleString(language),
        ]) {
          const td = document.createElement('td');
          td.textContent = value;
          tr.append(td);
        }
        fragment.append(tr);
      }
      $('city-results-rows').replaceChildren(fragment);
      $('total-time').textContent = formatDuration(run.elapsed);
      $('total-score').textContent = Math.floor(run.score).toLocaleString(
        language,
      );
      reportKey = key;
    }
  }
  updateSound();
}
const keymap = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'boost',
  KeyW: 'boost',
  Space: 'boost',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  ArrowDown: 'brake',
  KeyS: 'brake',
};
const physicallyHeld = new Set();
const blockedKeys = new Set();
document.addEventListener('keydown', (event) => {
  if (
    $('jp-dialog').open ||
    shareDialog.open ||
    garageDialog.open ||
    $('rebuild-dialog').open
  )
    return;
  if (
    event.target.closest('select,input,a,button,[role=slider],.happy-radio') &&
    event.code !== 'Escape'
  )
    return;
  if (['Escape', 'KeyP'].includes(event.code) && !event.repeat) {
    event.preventDefault();
    run.status === 'running' ? pause() : resume();
    return;
  }
  if (run.status !== 'running' || !keymap[event.code]) return;
  event.preventDefault();
  if (
    !event.repeat &&
    !run.crash &&
    controlAt(vehicleTime(run)).kind !== 'automatic'
  )
    blockedKeys.delete(event.code);
  if (
    run.crash ||
    controlAt(vehicleTime(run)).kind === 'automatic' ||
    blockedKeys.has(event.code)
  ) {
    blockedKeys.add(event.code);
    return;
  }
  physicallyHeld.add(event.code);
  keys = new Set([...physicallyHeld].map((key) => keymap[key]));
});
document.addEventListener('keyup', (event) => {
  blockedKeys.delete(event.code);
  physicallyHeld.delete(event.code);
  keys = new Set([...physicallyHeld].map((key) => keymap[key]));
});
for (const button of document.querySelectorAll('[data-drive]')) {
  button.addEventListener('pointerdown', (event) => {
    if (
      run.status !== 'running' ||
      run.crash ||
      controlAt(vehicleTime(run)).kind === 'automatic'
    )
      return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, button.dataset.drive);
    button.classList.add('held');
  });
  const release = (event) => {
    pointers.delete(event.pointerId);
    if (![...pointers.values()].includes(button.dataset.drive))
      button.classList.remove('held');
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}
function updateGarage() {
  const cities = new Set(rally.cities),
    spec = club.project.reserve().spec;
  refreshCars(renderer, false);
  refreshClub(run, renderer, garage.state().build, tour.state().livery);
  const driveKey =
    overlay === 'paused'
      ? 'continue'
      : overlay === 'crashed'
        ? 'checkpoint'
        : overlay === 'menu' && saved
          ? 'resume'
          : 'start';
  $('garage-drive').textContent = t(driveKey);
  $('garage-drive').disabled = !ready;
  $('garage-restart').disabled = !ready;
  if (driveKey === 'start') $('garage-restart').hidden = true;
  const stamps = garageDialog.querySelectorAll('[data-stamp]');
  $('stamp-count').textContent = cities.size + ' / ' + DRIVE_CITIES.length;
  for (const item of stamps) {
    const earned = cities.has(item.dataset.stamp);
    item.classList.toggle('earned', earned);
    item.querySelector('small').hidden = !earned;
    const art = item.querySelector('canvas');
    if (renderer && earned && !art.dataset.painted) {
      if (art.dataset.sprite === undefined)
        drawJapanStamp(art, item.dataset.stamp);
      else renderer.drawStamp(art, Number(art.dataset.sprite));
      art.dataset.painted = 'true';
    }
  }
  const hasRecord = cities.has('SHIBUYA') || cities.has('CHOFU');
  const trialBuild = garage.state().build;
  const carRecords = ['SHIBUYA', 'CHOFU']
    .map((exit) => [exit, rally.carBest(exit, trialBuild.id)])
    .filter(([, time]) => time > 0);
  $('car-records').hidden = !carRecords.length;
  $('car-records').textContent =
    t('carBest') +
    ' · ' +
    carRecords
      .map(([exit, time]) => exit + ' ' + formatDuration(time))
      .join(' / ');
  $('trial-records').hidden = !hasRecord;
  for (const label of $('trial-records').querySelectorAll('[data-exit]')) {
    const time = rally.trialBest(label.dataset.exit, spec, trialBuild);
    label.textContent = formatDuration(time || null);
  }
}
function applyEquipment(car = run.build.id) {
  if (!['ready', 'paused', 'running'].includes(run.status)) return;
  const next = equippedBuild(car);
  if (next.id !== run.build.id || next.specialty !== run.build.specialty)
    run.brakingTime = run.exitTime = 0;
  if (
    run.duel &&
    (next.id !== run.build.id || next.generation !== run.build.generation)
  ) {
    run.duel.charge = run.duel.burst = 0;
    if (run.duel.ended === null) run.duel.phase = 'chase';
  }
  run.build = next;
  if (
    run.club?.index !== run.checkpoint &&
    (!run.japan || run.japanLeg?.index !== run.checkpoint)
  )
    updateLineup();
  if (isTunedCar(run.build)) run.tuned = true;
  needsDraw = true;
  const spec = club.project.reserve().spec;
  if (spec.tune !== run.tank.tune || spec.capacity !== run.tank.capacity) {
    const previous = run.tank;
    run.tank = makeTank(spec);
    if (spec.tune === previous.tune) {
      run.tank.charge = previous.charge;
      run.tank.used = previous.used;
    }
    if (spec.capacity) run.tuned = true;
  }
}
const radioSets = document.createElement('button');
radioSets.type = 'button';
radioSets.id = 'radio-sets';
radioSets.dataset.copy = 'jpSets';
radioSets.setAttribute('aria-haspopup', 'dialog');
radioSets.setAttribute('aria-controls', 'jp-dialog');
void sound.ready.then((stereo) => {
  if (!stereo) return;
  radioSets.textContent = t('jpSets');
  const playlist = $('car-stereo').querySelector('.stereo-playlist');
  playlist.querySelector('p')?.remove();
  playlist.append(radioSets);
});
radioSets.onclick = () => {
  if (!ready) return;
  pause();
  $('car-stereo').querySelector('[data-action="list"]').click();
  planner.showRadio();
};
$('jp-open').onclick = () => planner.show(run.japan?.region);
$('stamp-cities').onclick = () => planner.showCities();
$('garage-drive').addEventListener('click', () => {
  if (!ready) return;
  garageDialog.close();
  if (overlay === 'paused') resume();
  else if (overlay === 'crashed') $('retry-checkpoint').click();
  else if (overlay === 'menu' && saved) start(true);
  else restartInNakano();
});
$('open-garage').addEventListener('click', () => {
  updateGarage();
  garageDialog.showModal();
});
window.addEventListener('storage', (event) => {
  if (
    event.key?.startsWith('gyaruinthemix.happy.japan.v1.garage.') ||
    event.key?.startsWith('gyaruinthemix.happy.japan.goals.')
  ) {
    sound.unlockTracks(unlockedIds(japan.gallery()));
    planner.refresh();
  }
  if (garageDialog.open) updateGarage();
});
for (const id of ['start', 'restart', 'ending-restart', 'garage-restart'])
  $(id).addEventListener('click', restartInNakano);
$('resume').addEventListener('click', () => start(true));
$('continue').addEventListener('click', resume);
$('retry-checkpoint').addEventListener('click', () => {
  saved = checkpointSave;
  start(true);
});
$('pause').addEventListener('click', () => {
  if (run.status === 'finished') showOverlay('finished');
  else pause();
});
function startArrival(replay = false) {
  const ending = run.japan?.ending;
  const pending = renderer.prepareEnding(ending?.region, ending?.goal);
  loadingEnding = pending;
  pending.then(() => {
    if (loadingEnding !== pending) return;
    loadingEnding = null;
    needsDraw = true;
  });
  // The classic route already plays the beach sequence during the drive.
  // Regional roads finish at the approach, and replays start there too.
  if ((ending || replay) && !run.reducedMotion) run.arrivalTime = BEACH.turn;
}
const sunset = () => {
  run.arrivalTime = undefined;
  run.showEndingResults = false;
  showOverlay(null);
  updateUI();
};
$('view-sunset').addEventListener('click', sunset);
$('ending-sunset').addEventListener('click', sunset);
$('ending-results').addEventListener('click', () => showOverlay('finished'));
for (const button of [$('result-share'), $('ending-share')])
  button.addEventListener('click', () => {
    scoreShare.open(run, language, (target, game, result) =>
      renderer.scoreCard(target, game, result),
    );
  });
$('replay-results').addEventListener('click', () => {
  run.showEndingResults = true;
  run.endingElapsed = 0;
  startArrival(true);
  lastEndingFrame = '';
  lastEndingPhase = '';
  showOverlay(null);
  updateUI();
});
$('control-mode').addEventListener('change', (event) => {
  clearInput();
  controlMode = event.target.value === 'gestures' ? 'gestures' : 'buttons';
  saveControlMode(storage, controlMode);
  updateControlMode();
  updateUI();
  if (run.status === 'running') canvas.focus({ preventScroll: true });
});
$('language').addEventListener('change', (event) => {
  language = event.target.value;
  try {
    storage?.setItem('gyaruinthemix.happy.language', language);
  } catch {}
  localize();
});
$('radio-toggle').addEventListener('click', () => {
  radioHidden = !radioHidden;
  updateRadioVisibility();
});
function updateMotion() {
  run.reducedMotion = reduced.checked;
  if (reduced.checked && !stampNotice.hidden)
    stampImage.src = '/game/art/city-stamp.png';
  needsDraw = true;
}
reduced.addEventListener('change', updateMotion);
motionSetting.addEventListener('change', () => {
  reduced.checked = motionSetting.matches;
  updateMotion();
});
$('music').addEventListener('click', () => {
  if (audioState === 'tap-to-play' && !muted) {
    effects.unlock();
    void sound.play(run.elapsed, { explicit: true });
  } else {
    muted = !muted;
    sound.mute(muted);
    if (muted) {
      effects.pause();
    } else if (run.status === 'running') {
      effects.unlock();
      void sound.play(run.elapsed);
    }
  }
  updateSound();
});
$('fullscreen').hidden = !document.documentElement.requestFullscreen;
$('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    /* Embedded browsers may decline fullscreen. */
  }
});
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').textContent = t(
    document.fullscreenElement ? 'exitFullscreen' : 'fullscreen',
  );
});
window.addEventListener('blur', () => {
  physicallyHeld.clear();
  pause();
});
for (const name of ['pointerdown', 'keydown'])
  $('car-stereo').addEventListener(name, () => effects.unlock());
window.addEventListener('resize', clearInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    physicallyHeld.clear();
    pause();
  }
});
window.addEventListener('pagehide', (event) => {
  pause();
  sound.pause();
  if (!event.persisted) {
    sound.destroy();
    effects.destroy();
  }
});
let last = 0,
  uiAt = 0,
  drawingAt = 0;
function loop(now) {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  if (run.status === 'running') {
    const wasCrashing = Boolean(run.crash);
    const previousHearts = run.hearts;
    const previousBursts = run.chain.count;
    const previousImpact = run.duel?.impactAt;
    const previousCheckpoint = run.checkpoint;
    const previousTurn = run.turn;
    const previousFork = run.routeEvent;
    const epoch = run.controlEpoch;
    const wasAboard = Boolean(run.voyage);
    step(run, input(now), dt);
    if (wasAboard && !run.voyage) {
      updateLineup();
      enterCity();
      storeCheckpoint();
    }
    const burst = run.chain.count > previousBursts;
    if (burst) {
      const city = sceneForStage(run.chain.burstStage, run.routeChoices).name;
      const trained = garage.trainParked(run.build.id, city);
      const champion = tour.champion();
      const earnedRegion = !run.japan && tour.burst(city);
      if (earnedRegion && !champion && tour.champion()) {
        run.chain.cometAt = run.elapsed;
        $('live-status').textContent = t('cometUnlocked');
      }
      if (earnedRegion || trained)
        Object.assign(run.chain, {
          earnedRegion,
          trained,
          awardedAt: run.elapsed,
        });
      effects.burst();
    }
    if (run.rivalVictory) {
      const { car, city, id, slingshot } = run.rivalVictory;
      const previousInvites = run.rivals.invited.length;
      if (tour.win(city, id, slingshot, run.japan?.region)) {
        const record = tour.state();
        // A pass can clear the finish line in the same simulation frame.
        if (run.duel?.phase === 'won') run.duel.paintWins = record.wins[id];
        run.build.livery = record.livery;
      }
      const newCity = garage.winRival(car, city, id);
      if (run.japan) run.rivalNotes = tour.state().wins;
      else updateLineup();
      if (run.duel?.phase === 'won') {
        if (run.rivals.invited.length > previousInvites)
          run.duel.invitation = run.rivals.invited.at(-1).name;
        const wins = garage.state(car).wins;
        if (newCity && wins <= TITLE_WINS) run.duel.cityWins = wins;
        run.duel.title = newCity && wins === TITLE_WINS;
      }
      run.rivalVictory = null;
    }
    if (run.duel?.impactAt != null && run.duel.impactAt !== previousImpact)
      effects.impact(run.duel.phase === 'scrape');
    if (!burst && run.hearts > previousHearts) effects.pickup();
    if (epoch !== run.controlEpoch) {
      for (const code of physicallyHeld) blockedKeys.add(code);
      clearInput();
      if (run.voyage && run.control === 'boat') storeCheckpoint();
      updateUI();
    }
    if (!wasCrashing && run.crash) {
      if (run.crash.fatal) storeCheckpoint(true);
      for (const code of physicallyHeld) blockedKeys.add(code);
      clearInput();
      $('live-status').textContent = t('event_rollover');
      updateUI();
    } else if (wasCrashing && !run.crash) {
      clearInput();
      $('live-status').textContent = t('event_recovered');
      updateUI();
    }
    if (previousCheckpoint !== run.checkpoint || run.status === 'finished') {
      const result = run.checkpointResult;
      const hadSprint = garage.owns('sprint');
      result.newStamp = !rally.stamped(result.name);
      rally.stamp(result.name);
      if (result.newStamp) showStamp(result.name);
      result.sprintUnlocked = !hadSprint && garage.owns('sprint');
      const reward =
        !run.trial &&
        garage.clear(
          run.build,
          run.driveId,
          run.drive?.completed ?? result.index,
          result.newStamp,
        );
      if (reward) {
        result.awards = reward.awards;
        const state = garage.state(run.build.id);
        result.rebuildReady = reward.reachedGoal && state.choices.length > 0;
        // This finish can also be the instant a postcard is taken.
        if (state.build.crown && !run.build.crown)
          result.crown = run.build.crown = true;
      }
      club.finish(run, result);
      if (run.japan) {
        const before = japan.gallery();
        japan.settle(run, result);
        const photos = japan.gallery();
        const songs = unlockedIds(photos);
        result.photos = photos.length - before.length;
        if (result.photos > 0) {
          result.photo = photos.findLast(
            ({ region, goal }) =>
              !before.some((p) => p.region === region && p.goal === goal),
          );
          planner.remember(result.photo);
        }
        result.songs = songs.length - unlockedIds(before).length;
        sound.unlockTracks(songs);
      } else if (['CHOFU', 'SHIBUYA'].includes(result.name)) {
        const first = run.ledger.cities[result.index - 1];
        if (first) {
          const time = splitSeconds(0, first.time + result.time);
          void rally
            .finishTrial(
              result.name,
              run.tank,
              time,
              navigator.locks,
              run.build,
            )
            .then(() => {
              if (garageDialog.open) updateGarage();
            });
        }
      }
      const transfer = advanceDrive(run, japan);
      applyEquipment();
      if (run.status !== 'finished') {
        enterCity();
        storeCheckpoint();
      }
      if (transfer) updateUI();
    } else if (run.status === 'running' && !run.voyage)
      storeRoad(previousTurn !== run.turn || previousFork !== run.routeEvent);
    if (run.status === 'finished' || run.status === 'crashed') {
      const record = Math.max(
        tourBest(),
        readBest(run.tuned ? tunedBestKey : BEST_KEY),
        Math.floor(run.score),
      );
      highScores[run.tuned ? 'tuned' : 'stock'] = record;
      try {
        storage?.setItem(run.tuned ? tunedBestKey : BEST_KEY, String(record));
      } catch {}
      if (run.status === 'finished') {
        try {
          storage?.removeItem(SAVE_KEY);
        } catch {}
        saved = null;
        run.endingTitle = tour.state().ending;
        startArrival();
        hideStamp();
        run.duel = null;
      }
      effects.pause();
      clearInput();
      showOverlay(run.status === 'finished' ? null : run.status);
      updateUI();
    }
  }
  if (
    run.status === 'finished' &&
    // Let the car pull in while the cover loads. Start the results clock
    // only once the complete picture can be shown.
    (run.arrivalTime !== undefined || !loadingEnding) &&
    !$('jp-dialog').open &&
    !shareDialog.open &&
    !overlay &&
    !document.hidden
  ) {
    if (run.arrivalTime !== undefined) {
      run.arrivalTime += dt;
      if (run.reducedMotion || run.arrivalTime >= ARRIVAL_END) {
        run.arrivalTime = undefined;
        updateArrival();
      }
      needsDraw = true;
    } else if (!run.showEndingResults) {
      if (run.japan && !run.reducedMotion) {
        run.endingElapsed += dt;
        needsDraw = true;
      }
    } else {
      const state = endingPresentation(
        run.endingElapsed,
        resultsRows(run).length,
      );
      if (state.phase !== 'total') run.endingElapsed += dt;
      const at = endingPresentation(run.endingElapsed, resultsRows(run).length),
        frame = `${at.phase}:${at.phase === 'cities' ? Math.floor(at.y) : 0}`;
      if (frame !== lastEndingFrame) {
        needsDraw = true;
        lastEndingFrame = frame;
      }
    }
  }
  if (
    renderer &&
    (needsDraw || run.status === 'running') &&
    now - drawingAt >= (run.reducedMotion ? 1000 / 30 : 1000 / 50)
  ) {
    drawingAt = now;
    const state =
      overlay === 'menu' && !run.resumedRoad
        ? { ...run, progress: 8, elapsed: 8 }
        : run;
    if (state.status !== 'paused' || state.musicTime === undefined) {
      const playback = sound.playback;
      state.musicTime = playback?.time ?? state.elapsed;
      state.crewPlayback = playback;
    }
    renderer.draw(state);
    needsDraw = false;
  }
  if (now - uiAt >= 100) {
    uiAt = now;
    updateUI();
  }
  requestAnimationFrame(loop);
}
async function load() {
  $('reload-art').hidden = true;
  try {
    renderer = await makeRenderer(canvas);
    ready = true;
    if (garageDialog.open) updateGarage();
    updateOverlay();
    requestAnimationFrame(loop);
  } catch (error) {
    console.error('Happy Retro artwork:', error);
    $('load-status').textContent = t('error');
    $('reload-art').hidden = false;
  }
}
$('reload-art').addEventListener('click', load);
localize();
void load();
