import { makeRenderer } from './renderer.js';
import {
  createRun,
  createForkTrial,
  isTunedCar,
  step,
  loadSave,
  saveRun,
  snapshot,
  cityAt,
  BEST_KEY,
  SAVE_KEY,
} from './simulation.js';
import { SCENES, NAV } from './route.js';
import { cityIndexAt, sceneForStage } from './itinerary.js';
import { TITLE_WINS } from './rivals.js';
import { rivalCue } from './rival-ui.js';
import { shinjuku } from './tokyo-roads.js';
import { cityPlaceAt } from './world.js';
import { createTour } from './tour.js';
import { forkEvents } from './chain-events.js';
import { chainDisplay } from './chain-ui.js';
import { createGarage } from './garage.js';
import { createJapan } from './japan.js';
import { unlockedIds } from './japan-records.js';
import { drawJapanStamp } from './japan-stamps.js';
import { japanPlanner, crossingControls } from './japan-ui.js';
import { createClub } from './club.js';
import { clubControls } from './club-ui.js';
import { garageControls, tuningGoal } from './garage-ui.js';
import { createRally, makeTank } from './rally.js';
import { COPY } from './i18n.js';
import { controlAt } from './controls.js';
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
const crossing = crossingControls();
const refreshClub = clubControls(club, t, updateGarage);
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
if (saved) rally.importJourney(createRun(saved));
const garageDialog = $('garage-dialog');
let trialReturn = null;
const refreshCars = garageControls({
  garage,
  tour,
  rally,
  t,
  locks: navigator.locks,
  changed() {
    if (!run.trial) applyEquipment(garage.active());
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
  if (run.japan) return run.japan.best;
  return highScores[run.tuned ? 'tuned' : 'stock'];
}
let run = createRun(null, rally.equipment(), equippedBuild());
run.reducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
).matches;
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
    controlAt(run.progress).kind !== 'automatic' &&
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
  drive: startRegion,
  original: () => start(Boolean(saved)),
});
function refreshObjective() {
  if (!run.japan) return;
  const j = run.japan;
  const item = japan.options(j.objective, t)[j.goal];
  j.hint = [item.objective, item.progress].filter(Boolean).join(' · ');
  j.label = [item.title, item.progress].filter(Boolean).join(' · ');
}
function updateArrival() {
  const trip = run.japan;
  const ending = trip?.ending;
  $('jp-arrival').hidden = !ending || !!overlay;
  $('ending-sunset').textContent = t(trip ? 'jpMovie' : 'sunset');
  $('view-sunset').textContent = t(trip ? 'jpMovie' : 'sunset');
  $('ending-restart').hidden = !!trip;
  $('ending-sunset').hidden = !!trip && !run.showEndingResults;
  if (!ending) return;
  planner.reward(trip);
  const option = japan.options(ending.region, t)[ending.goal];
  $('jp-achievement').textContent = option.title;
  $('jp-caption').textContent = option.scene;
  $('jp-achievement-perk').textContent = [
    option.perk,
    !trip.achieved
      ? t('jpKeep')
      : trip.objective === trip.region
        ? ''
        : '✓ ' + japan.options(trip.objective, t)[trip.goal].title,
  ]
    .filter(Boolean)
    .join(' · ');
  $('jp-show').textContent =
    t(trip.homecoming ? 'jpHome' : 'jpAlbumButton') +
    (trip.added ? ' +' + trip.added : '');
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
  radioSets.hidden = !!run.trial;
  radioSets.disabled = !ready;
  if (!overlay) return;
  const trialEnded =
    run.trial && (overlay === 'trialComplete' || overlay === 'crashed');
  const titleKey = trialEnded
    ? overlay === 'trialComplete'
      ? 'trialComplete'
      : 'trialCrash'
    : overlay === 'menu'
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
  if (overlay === 'paused' && !run.trial) {
    const state = garage.state();
    $('overlay-copy').textContent = state.choices.length
      ? t('rebuildReady')
      : tuningGoal(state, t);
  }
  if (run.japan && overlay === 'paused')
    $('overlay-copy').textContent = run.japan.hint;
  if (run.japan?.ending && overlay === 'finished') {
    $('overlay-heading').textContent = $('jp-achievement').textContent;
    $('overlay-copy').textContent = $('jp-caption').textContent;
  }
  $('jp-open').hidden = !!run.trial;
  $('jp-open').disabled = !ready;
  if (trialEnded) {
    $('overlay-copy').textContent =
      overlay === 'trialComplete'
        ? run.checkpointResult.name + ' · ' + formatDuration(run.elapsed)
        : t('forkTrial');
  }
  $('trial-reward').hidden = overlay !== 'trialComplete';
  if (overlay === 'trialComplete')
    $('trial-reward').textContent = rewardText(run.checkpointResult);
  $('retry-trial').hidden = !trialEnded;
  $('leave-trial').hidden = !run.trial;
  $('start').hidden = overlay !== 'menu';
  $('resume').hidden = overlay !== 'menu' || !saved;
  $('continue').hidden = overlay !== 'paused';
  $('retry-checkpoint').hidden = run.trial || overlay !== 'crashed';
  $('restart').hidden = run.trial || overlay === 'menu' || !!run.japan;
  $('view-sunset').hidden = overlay !== 'finished';
  $('replay-results').hidden = overlay !== 'finished';
  $('result-share').hidden = overlay !== 'finished';
  $('city-results-report').hidden = overlay !== 'finished';
  $('result').hidden = !['finished', 'crashed'].includes(overlay);
  $('result').textContent =
    overlay === 'crashed'
      ? `${t('runScore')} ${finalScore(run).toLocaleString(language)}`
      : `${t('score')} ${Math.floor(run.score).toLocaleString(language)} / ${t(run.tuned && !run.japan ? 'tunedBest' : 'best')} ${Math.floor(tourBest()).toLocaleString(language)}`;
  if (run.trial) {
    $('result').hidden = overlay !== 'trialComplete' || !run.trialBest;
    $('result').textContent =
      t('trialBest') + ' · ' + formatDuration(run.trialBest);
  }
  $('load-status').hidden = overlay !== 'menu';
  $('load-status').textContent = t(ready ? 'ready' : 'loading');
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
          : run.trial && (mode === 'crashed' || mode === 'trialComplete')
            ? $('retry-trial')
            : mode === 'crashed'
              ? $('retry-checkpoint')
              : mode === 'finished'
                ? $(run.japan ? 'jp-open' : 'restart')
                : $('open-garage');
      target.focus({ preventScroll: true });
    });
}
function storeCheckpoint(recover = false) {
  if (run.japan) {
    japan.save(recover ? { ...run, health: 100 } : run);
    return;
  }
  const checkpointRun = recover ? { ...run, health: 100 } : run;
  checkpointSave = snapshot(checkpointRun);
  if (saveRun(storage, checkpointRun)) saved = checkpointSave;
  else $('live-status').textContent = t('savingOff');
}
function start(continueSaved = false) {
  if (!ready) return;
  scoreShare.close();
  run = createRun(
    continueSaved ? saved : null,
    rally.equipment(),
    equippedBuild(),
  );
  beginDrive();
  storeCheckpoint();
}
function startRegion(request) {
  if (!ready) return;
  if (
    request.resume &&
    run.status === 'paused' &&
    run.japan?.region === request.region
  )
    return resume();
  const drive = japan.open(request, rally.equipment(), equippedBuild());
  if (!drive) return;
  scoreShare.close();
  run = drive;
  beginDrive();
  storeCheckpoint();
  if (
    !request.resume &&
    run.checkpoint === 0 &&
    run.japan.region === 'hokkaido' &&
    japan.visited().includes('tohoku')
  )
    crossing.start(run, t);
}
function enterCity() {
  if (run.japan) {
    japan.begin(run, club);
    refreshObjective();
  } else club.begin(run);
}
function beginDrive() {
  hideStamp();
  crossing.stop();
  updateLineup();
  enterCity();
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
  crossing.stop();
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
  if (run.crash || controlAt(run.progress).kind === 'automatic')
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
    (run.club?.id === 'show' &&
      run.club.state.ramp?.started &&
      duel.ended === null) ||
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
  const city = cityAt(run),
    index = run.crash?.fatal ? run.checkpoint : cityIndexAt(run.progress),
    control = controlAt(run.progress),
    playable =
      run.status === 'running' && !run.crash && control.kind !== 'automatic';
  const place =
    ['running', 'paused'].includes(run.status) &&
    !run.crash &&
    control.kind === 'car'
      ? run.japan
        ? sceneForStage(index, run.routeChoices).place
        : cityPlaceAt(sceneForStage(index, run.routeChoices), run.progress)
      : '';
  if ($('city-place').textContent !== place)
    $('city-place').textContent = place;
  if (document.body.dataset.japan !== run.japan?.region) {
    if (run.japan) document.body.dataset.japan = run.japan.region;
    else delete document.body.dataset.japan;
  }
  document.body.dataset.control = control.kind;
  const fork = NAV.upcoming(run.progress, NAV.routeChoicesAt(run));
  updateChain(run, fork, control.kind === 'car');
  updateRivalCall(playable, fork);
  const checkpoint = run.checkpointResult;
  $('checkpoint-result').hidden =
    !checkpoint ||
    run.status !== 'running' ||
    run.elapsed - checkpoint.at >= 4 ||
    Boolean(run.crash);
  const checkpointKey = checkpoint
    ? `${language}:${checkpoint.index}:${checkpoint.at}:${checkpoint.score}`
    : '';
  if (checkpoint && checkpointCopyKey !== checkpointKey) {
    $('checkpoint-city').textContent =
      `${checkpoint.name} / ${t('cityClear')}${checkpoint.tankUnlocked ? ' · ' + t('tankUnlocked') : ''}`;
    // Keep the route call visible while the previous city's prizes are shown.
    const bonus = checkpoint.clubReward;
    const reward = [
      rewardText(checkpoint),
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
  $('next-city').textContent =
    sceneForStage(index + 1, NAV.routeChoicesAt(run))?.name ||
    (run.japan ? t('jpMovie') : 'TWILIGHT BEACH');
  $('city-count').textContent =
    `${String(index + 1).padStart(2, '0')} / ${run.japan?.length ?? SCENES.length}`;
  $('score').textContent = Math.floor(run.score).toLocaleString();
  $('best-label').textContent = t(
    run.tuned && !run.japan ? 'tunedBest' : 'best',
  );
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
  const begin = run.japan ? SCENES[run.japan.start].start : 0;
  $('journey-progress').max = (run.japan?.end ?? SCENES.at(-1).end) - begin;
  $('journey-progress').value = run.progress - begin;
  $('combo').textContent = `×${run.combo}`;
  $('pause').disabled = !ready || !['running', 'finished'].includes(run.status);
  $('pause').textContent = t(run.status === 'finished' ? 'results' : 'pause');
  $('drive-controls').inert = !playable;
  const gestureCopy =
    playable && gestureState.brake
      ? 'gestureBraking'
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
  $('road-message').hidden = !$('checkpoint-result').hidden && !fork?.alternate;
  if (city !== previousCity) {
    previousCity = city;
    const trip = run.japan;
    $('route-heading').textContent = trip
      ? t('jp_' + trip.region) +
        ' · ' +
        sceneForStage(trip.length - 1, run.routeChoices).name
      : t('route');
    $('route-goal').textContent = trip ? trip.hint : t('routeCopy');
    $('route-save').textContent = t(trip ? 'jpSave' : 'checkpointCopy');
    canvas.setAttribute(
      'aria-label',
      `GYARUINTHEMIX / ${city}. ${t('guideCopy')}`,
    );
    $('live-status').textContent = `${t('now')}: ${city}`;
  }
  if (run.event === 'checkpoint' && run.event !== previousEvent)
    $('live-status').textContent =
      `${city} / ${t(checkpoint?.tankUnlocked ? 'tankUnlocked' : 'event_checkpoint')}`;
  if (fork?.alternate && playable) {
    const side = run.routeChoices[fork.id];
    const cue = fork.id + (side || 0);
    if (cue !== previousForkCue) {
      previousForkCue = cue;
      $('live-status').textContent =
        side && fork.id !== shinjuku.id
          ? `${t('next')} ${fork.selected[1]}`
          : [
              $('road-message').textContent,
              !side && !run.trial && forkEvents(fork, t),
            ]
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
  if ($('jp-dialog').open || shareDialog.open || garageDialog.open) return;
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
    controlAt(run.progress).kind !== 'automatic'
  )
    blockedKeys.delete(event.code);
  if (
    run.crash ||
    controlAt(run.progress).kind === 'automatic' ||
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
      controlAt(run.progress).kind === 'automatic'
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
    spec = rally.equipment();
  const trialDriving =
    run.trial && !['crashed', 'trialComplete'].includes(run.status);
  $('jp-garage').hidden = run.trial;
  refreshCars(renderer, trialDriving);
  refreshClub(run, renderer, garage.state().build, tour.state().livery);
  const driveKey = run.trial
    ? 'backToTour'
    : overlay === 'paused'
      ? 'continue'
      : overlay === 'crashed'
        ? 'checkpoint'
        : overlay === 'menu' && saved
          ? 'resume'
          : 'start';
  $('garage-drive').textContent = t(run.japan?.ending ? 'jpNext' : driveKey);
  $('garage-drive').disabled = !ready;
  const rebuilt = rally.rebuilt(),
    marks = rally.marks();
  const unlocked = cities.size >= 3;
  const stamps = garageDialog.querySelectorAll('[data-stamp]');
  $('stamp-count').textContent = cities.size + ' / ' + stamps.length;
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
  $('tank-guide').textContent = t(unlocked ? 'tankGuide' : 'tankLocked');
  $('tank-select-label').hidden = !unlocked;
  for (const option of $('tank-setup').options) {
    option.hidden =
      option.value === 'base'
        ? rebuilt
        : ['touring', 'traffic'].includes(option.value) && !rebuilt;
    option.disabled = option.hidden;
  }
  $('tank-setup').value = spec.tune;
  $('tank-setup').disabled = trialDriving;
  const goal = rebuilt ? 1 : 3;
  $('tank-marks').hidden = !unlocked;
  $('tank-marks').textContent =
    t('tankProgress')
      .replace('{marks}', Math.min(goal, marks))
      .replace('{goal}', goal)
      .replace('{capacity}', rally.capacity()) +
    (rebuilt
      ? ' ' + t('tunesGuide')
      : marks >= goal
        ? ' ' + t('rebuildOffer') + ' ' + t('tunesGuide')
        : '');
  $('tank-rebuild').hidden = rebuilt || marks < 3 || trialDriving;
  const canReplay = cities.has('SHIBUYA') || cities.has('CHOFU');
  $('trial-guide').textContent = t(canReplay ? 'trialGuide' : 'trialLocked');
  $('launch-trial').disabled = !ready || !canReplay || trialDriving;
  const trialSpec = trialDriving ? run.tank : spec;
  const trialBuild = trialDriving ? run.build : garage.state().build;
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
  $('trial-records').hidden = !canReplay;
  for (const label of $('trial-records').querySelectorAll('[data-exit]')) {
    const time = rally.trialBest(label.dataset.exit, trialSpec, trialBuild);
    label.textContent = formatDuration(time || null);
  }
}
function applyEquipment(car = run.build.id) {
  // Touring and Traffic are permanent unlocks; an active trial keeps its starting spec.
  if (run.trial || !['ready', 'paused', 'running'].includes(run.status)) return;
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
  const spec = rally.equipment();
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
  if (!ready || run.trial) return;
  pause();
  $('car-stereo').querySelector('[data-action="list"]').click();
  planner.showRadio();
};
$('jp-open').onclick = () => planner.show(run.japan?.region);
$('jp-garage').onclick = () => {
  garageDialog.close();
  planner.show(run.japan?.region);
};
$('jp-show').onclick = () => {
  const { region, objective, goal, homecoming, achieved, ending } = run.japan;
  const card = achieved ? { region: objective, goal } : ending;
  planner.show(region, homecoming ? { region: 'tokyo', goal: 0 } : card);
};
$('jp-next').onclick = () => planner.show(japan.onward(run.japan.region));
$('garage-drive').addEventListener('click', () => {
  if (!ready) return;
  garageDialog.close();
  if (run.trial) $('leave-trial').click();
  else if (overlay === 'paused') resume();
  else if (overlay === 'crashed') $('retry-checkpoint').click();
  else if (run.japan) planner.show(japan.onward(run.japan.region));
  else start(overlay === 'menu' && Boolean(saved));
});
$('open-garage').addEventListener('click', () => {
  updateGarage();
  garageDialog.showModal();
});
$('tank-setup').addEventListener('change', () => {
  rally.select($('tank-setup').value);
  applyEquipment();
  updateGarage();
  updateUI();
});
$('tank-rebuild').addEventListener('click', () => {
  if (rally.rebuild()) {
    applyEquipment();
    updateGarage();
    updateUI();
  }
});
function launchTrial() {
  if (!trialReturn) trialReturn = { run, overlay };
  if (garageDialog.open) garageDialog.close();
  run = createForkTrial(rally.equipment(), {
    ...garage.state().build,
    livery: tour.state().livery,
  });
  beginDrive();
}
$('launch-trial').addEventListener('click', launchTrial);
$('retry-trial').addEventListener('click', launchTrial);
$('leave-trial').addEventListener('click', () => {
  const previous = trialReturn;
  run = previous.run;
  trialReturn = null;
  clearInput();
  previousCity = '';
  checkpointCopyKey = '';
  showOverlay(previous.overlay);
  updateUI();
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
$('start').addEventListener('click', () => start());
$('resume').addEventListener('click', () => start(true));
$('restart').addEventListener('click', () => start());
$('continue').addEventListener('click', resume);
$('retry-checkpoint').addEventListener('click', () => {
  if (run.japan) {
    startRegion({ region: run.japan.region, resume: true });
    return;
  }
  saved = checkpointSave;
  start(true);
});
$('pause').addEventListener('click', () => {
  if (run.status === 'finished') showOverlay('finished');
  else pause();
});
const sunset = () => {
  run.showEndingResults = false;
  showOverlay(null);
  updateUI();
};
$('view-sunset').addEventListener('click', sunset);
$('ending-sunset').addEventListener('click', sunset);
$('ending-restart').addEventListener('click', () => start());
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
reduced.addEventListener('change', () => {
  run.reducedMotion = reduced.checked;
  if (reduced.checked && !stampNotice.hidden)
    stampImage.src = '/game/art/city-stamp.png';
  needsDraw = true;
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
  if (run.status === 'running' && crossing.active()) {
    crossing.tick(run, dt);
    clearInput();
    requestAnimationFrame(loop);
    return;
  }
  if (run.status === 'running') {
    const wasCrashing = Boolean(run.crash);
    const previousHearts = run.hearts;
    const previousBursts = run.chain.count;
    const previousImpact = run.duel?.impactAt;
    const previousCheckpoint = run.checkpoint;
    const epoch = run.controlEpoch;
    step(run, input(now), dt);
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
      updateUI();
    }
    if (!wasCrashing && run.crash) {
      if (run.crash.fatal && !run.trial) storeCheckpoint(true);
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
      rally.complete(result, run.tank);
      if (result.newStamp) showStamp(result.name);
      result.sprintUnlocked = !hadSprint && garage.owns('sprint');
      const reward = garage.clear(
        run.build,
        run.driveId,
        result.index,
        result.newStamp,
      );
      if (reward) {
        result.awards = reward.awards;
        const state = garage.state(run.build.id);
        result.rebuildReady = !state.target && state.choices.length > 0;
      }
      result.tankUnlocked = result.newStamp && rally.cities.length === 3;
      club.finish(run, result);
      if (run.japan) {
        japan.settle(run, result);
        sound.unlockTracks(unlockedIds(japan.gallery()));
      }
      applyEquipment();
      if (run.status !== 'finished') enterCity();
      if (run.japan?.region === 'okinawa' && result.name === 'NAHA') {
        clearInput();
        crossing.start(run, t);
      }
      if (!run.trial && run.status !== 'finished') storeCheckpoint();
    }
    if (run.trial && ['trialComplete', 'crashed'].includes(run.status)) {
      effects.pause();
      clearInput();
      showOverlay(run.status);
      if (run.status === 'trialComplete') {
        const attempt = run;
        void rally
          .finishTrial(
            run.checkpointResult.name,
            run.tank,
            splitSeconds(0, run.elapsed),
            navigator.locks,
            run.build,
          )
          .then((best) => {
            attempt.trialBest = best;
            if (run === attempt) {
              updateOverlay();
              if (garageDialog.open) updateGarage();
            }
          });
      }
      updateUI();
    } else if (run.status === 'finished' || run.status === 'crashed') {
      if (!run.japan) {
        const record = Math.max(
          tourBest(),
          readBest(run.tuned ? tunedBestKey : BEST_KEY),
          Math.floor(run.score),
        );
        highScores[run.tuned ? 'tuned' : 'stock'] = record;
        try {
          storage?.setItem(run.tuned ? tunedBestKey : BEST_KEY, String(record));
          if (run.status === 'finished') storage?.removeItem(SAVE_KEY);
        } catch {}
        if (run.status === 'finished') {
          saved = null;
          run.endingTitle = tour.state().ending;
        }
      } else if (run.status === 'finished') {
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
    run.japan &&
    run.status === 'finished' &&
    !run.showEndingResults &&
    !run.reducedMotion &&
    !$('jp-dialog').open &&
    !shareDialog.open &&
    !overlay &&
    !document.hidden
  ) {
    run.endingElapsed += dt;
    needsDraw = true;
  }
  if (
    run.status === 'finished' &&
    run.showEndingResults &&
    !overlay &&
    !document.hidden
  ) {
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
  if (
    renderer &&
    (needsDraw || run.status === 'running') &&
    now - drawingAt >= (run.reducedMotion ? 1000 / 30 : 1000 / 50)
  ) {
    drawingAt = now;
    const state =
      overlay === 'menu' ? { ...run, progress: 8, elapsed: 8 } : run;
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
