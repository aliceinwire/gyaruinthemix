import { makeRenderer } from './renderer.js';
import {
  createRun,
  step,
  loadSave,
  saveRun,
  snapshot,
  cityAt,
  BEST_KEY,
  SAVE_KEY,
} from './simulation.js';
import { SCENES } from './route.js';
import { COPY } from './i18n.js';
import { createSound } from './sound.js';
import {
  installGestureInput,
  loadControlMode,
  saveControlMode,
} from './gestures.js';

const $ = (id) => document.getElementById(id);
let storage;
try {
  storage = window.localStorage;
} catch {
  /* Gameplay works without storage. */
}
let language = 'ja';
try {
  language = storage?.getItem('gyaruinthemix.happy.language') || 'ja';
} catch {}
if (!COPY[language]) language = 'ja';
const t = (key) => COPY[language][key] || COPY.en[key] || key;
let saved = loadSave(storage);
let best = 0;
try {
  best = Math.max(
    0,
    Math.min(10000000, Number(storage?.getItem(BEST_KEY)) || 0),
  );
} catch {}
let run = createRun();
run.reducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
).matches;
const canvas = $('happy-road');
let controlMode = loadControlMode(storage);
let gestureState = { steer: 0, boost: false, brake: false };
const gestures = installGestureInput(canvas, {
  enabled: () =>
    controlMode === 'gestures' &&
    run.status === 'running' &&
    !run.crash &&
    !overlay,
  getLane: () => run.lane,
});
const reduced = $('gentle-motion');
reduced.checked = run.reducedMotion;
let renderer = null,
  needsDraw = true,
  ready = false,
  overlay = 'menu',
  muted = false;
let audioState = 'idle',
  previousEvent = '',
  previousCity = '',
  savedCheckpoint = 0;
let keys = new Set();
const pointers = new Map();
let checkpointSave = null;

function localize() {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll('[data-copy]'))
    element.textContent = t(element.dataset.copy);
  for (const element of document.querySelectorAll('[data-copy-label]'))
    element.setAttribute('aria-label', t(element.dataset.copyLabel));
  $('language').value = language;
  updateControlMode();
  previousCity = '';
  updateOverlay();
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
  $('soundtrack'),
  () => run.status === 'running',
  (state) => {
    audioState = state.status;
    updateSound();
  },
);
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
  const menu = $('overlay');
  menu.hidden = !overlay;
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
  $('start').hidden = overlay !== 'menu';
  $('resume').hidden = overlay !== 'menu' || !saved;
  $('continue').hidden = overlay !== 'paused';
  $('retry-checkpoint').hidden = overlay !== 'crashed';
  $('restart').hidden = overlay === 'menu';
  $('view-sunset').hidden = overlay !== 'finished';
  $('result').hidden = !['finished', 'crashed'].includes(overlay);
  $('result').textContent =
    `${t('score')} ${Math.floor(run.score).toLocaleString()} / ${t('best')} ${Math.floor(best).toLocaleString()}`;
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
          : mode === 'crashed'
            ? $('retry-checkpoint')
            : mode === 'finished'
              ? $('restart')
              : $('start');
      target.focus({ preventScroll: true });
    });
}
function storeCheckpoint() {
  checkpointSave = snapshot(run);
  if (saveRun(storage, run)) saved = checkpointSave;
  else $('live-status').textContent = t('savingOff');
}
function start(continueSaved = false) {
  if (!ready) return;
  const gentle = reduced.checked;
  run = createRun(continueSaved ? saved : null);
  run.reducedMotion = gentle;
  run.status = 'running';
  savedCheckpoint = run.checkpoint;
  checkpointSave = snapshot(run);
  clearInput();
  previousEvent = '';
  previousCity = '';
  showOverlay(null);
  canvas.focus({ preventScroll: true });
  storeCheckpoint();
  if (!muted) void sound.play(run.elapsed);
  updateUI();
}
function pause() {
  if (run.status !== 'running') return;
  run.status = 'paused';
  clearInput();
  sound.pause();
  showOverlay('paused');
  updateUI();
}
function resume() {
  if (run.status !== 'paused') return;
  clearInput();
  run.status = 'running';
  showOverlay(null);
  canvas.focus({ preventScroll: true });
  if (!muted) void sound.play(run.elapsed);
}
function input(now) {
  if (run.crash) return { steer: 0, boost: false, brake: false };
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
function updateUI() {
  const city = cityAt(run),
    index = Math.min(23, Math.floor(run.progress / 30));
  $('city').textContent = city;
  $('next-city').textContent =
    index < 23 ? SCENES[index + 1].name : 'TWILIGHT BEACH';
  $('city-count').textContent = `${String(index + 1).padStart(2, '0')} / 24`;
  $('score').textContent = Math.floor(run.score).toLocaleString();
  $('best').textContent = Math.floor(best).toLocaleString();
  $('health').value = run.health;
  $('health-value').textContent = Math.ceil(run.health);
  $('boost').value = run.boost;
  $('boost-value').textContent = Math.floor(run.boost);
  $('journey-progress').value = run.progress;
  $('combo').textContent = `×${run.combo}`;
  $('pause').disabled = !ready || !['running', 'finished'].includes(run.status);
  $('pause').textContent = t(run.status === 'finished' ? 'results' : 'pause');
  $('drive-controls').inert = run.status !== 'running' || Boolean(run.crash);
  const gestureCopy =
    run.status === 'running' &&
    !run.crash &&
    run.progress < 630 &&
    gestureState.brake
      ? 'gestureBraking'
      : run.status === 'running' &&
          gestureState.boost &&
          !run.crash &&
          run.boost >= 1 &&
          run.progress < 630
        ? 'gestureBoosting'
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
    : run.progress > 704
      ? 'finale'
      : run.progress >= 630
        ? 'boat'
        : run.eventTime > 0
          ? `event_${run.event}`
          : '';
  $('road-message').textContent = event ? t(event) : '';
  if (city !== previousCity) {
    previousCity = city;
    canvas.setAttribute(
      'aria-label',
      `GYARUINTHEMIX / ${city}. ${t('guideCopy')}`,
    );
    $('live-status').textContent = `${t('now')}: ${city}`;
  }
  if (run.event === 'checkpoint' && run.event !== previousEvent)
    $('live-status').textContent = `${city} / ${t('event_checkpoint')}`;
  previousEvent = run.event;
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
  if (event.target.closest('select,input,a,button') && event.code !== 'Escape')
    return;
  if (['Escape', 'KeyP'].includes(event.code) && !event.repeat) {
    event.preventDefault();
    run.status === 'running' ? pause() : resume();
    return;
  }
  if (run.status !== 'running' || !keymap[event.code]) return;
  event.preventDefault();
  if (!event.repeat && !run.crash) blockedKeys.delete(event.code);
  if (run.crash || blockedKeys.has(event.code)) {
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
    if (run.status !== 'running' || run.crash) return;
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
$('start').addEventListener('click', () => start());
$('resume').addEventListener('click', () => start(true));
$('restart').addEventListener('click', () => start());
$('continue').addEventListener('click', resume);
$('retry-checkpoint').addEventListener('click', () => {
  saved = checkpointSave;
  start(true);
});
$('pause').addEventListener('click', () => {
  if (run.status === 'finished') showOverlay('finished');
  else pause();
});
$('view-sunset').addEventListener('click', () => showOverlay(null));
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
reduced.addEventListener('change', () => {
  run.reducedMotion = reduced.checked;
  needsDraw = true;
});
$('music').addEventListener('click', () => {
  if (['unavailable', 'empty', 'tap-to-play'].includes(audioState) && !muted) {
    if (run.status === 'running') void sound.play(run.elapsed);
  } else {
    muted = !muted;
    sound.mute(muted);
    if (muted) sound.pause();
    else if (run.status === 'running') void sound.play(run.elapsed);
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
window.addEventListener('resize', clearInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    physicallyHeld.clear();
    pause();
  }
});
window.addEventListener('pagehide', (event) => {
  pause();
  if (!event.persisted) sound.destroy();
});
let last = 0,
  uiAt = 0,
  drawingAt = 0;
function loop(now) {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  if (run.status === 'running') {
    const wasCrashing = Boolean(run.crash);
    step(run, input(now), dt);
    if (!wasCrashing && run.crash) {
      for (const code of physicallyHeld) blockedKeys.add(code);
      clearInput();
      $('live-status').textContent = t('event_rollover');
      updateUI();
    } else if (wasCrashing && !run.crash) {
      clearInput();
      $('live-status').textContent = t('event_recovered');
      updateUI();
    }
    if (run.checkpoint !== savedCheckpoint) {
      savedCheckpoint = run.checkpoint;
      storeCheckpoint();
    }
    if (run.status === 'finished' || run.status === 'crashed') {
      best = Math.max(best, Math.floor(run.score));
      try {
        storage?.setItem(BEST_KEY, String(best));
        if (run.status === 'finished') storage?.removeItem(SAVE_KEY);
      } catch {}
      if (run.status === 'finished') saved = null;
      sound.pause();
      clearInput();
      showOverlay(run.status);
      updateUI();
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
    state.musicTime = sound.time ?? state.elapsed;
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
