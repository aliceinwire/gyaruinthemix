import {
  newDrive,
  advance,
  scoreOf,
  numberText,
  timeText,
  fraction,
  locationName,
  recordKey,
  moveLane,
} from './course.js';
import { loadArt, makeScene } from './scene.js';
import { music } from './audio.js';
import { buildCard, shareCard } from './share.js';

const byId = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const canvas = byId('road');
const audio = music();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const cells = all('.cells i');
const notice = byId('notice');
const pauseMenu = byId('break');
let run,
  scene,
  ticket,
  artwork,
  frame,
  previous,
  countdown,
  wasPlaying = false,
  startPending = false,
  displayUntil = 0,
  drag = null;
let best = 0;
try {
  const saved = Number(localStorage.getItem(recordKey));
  if (Number.isSafeInteger(saved) && saved > 0) best = saved;
} catch {}
function updateBest() {
  all('[data-best]').forEach((el) => (el.textContent = numberText(best)));
}
updateBest();

function preload() {
  artwork ??= loadArt().catch(() => {
    artwork = null;
    return null;
  });
  return artwork;
}
void preload();

all('.sky i').forEach((star, i) => {
  star.style.setProperty('--x', ((i * 19 + 6) % 94) + '%');
  star.style.setProperty('--y', ((i * 37 + 4) % 44) + '%');
  star.style.setProperty('--delay', -0.49 * i + 's');
});

function view(id) {
  document.body.dataset.view = id;
  for (const name of ['cover', 'game', 'finish'])
    byId(name).hidden = id !== name;
}
function closeDialog() {
  document.querySelector('dialog[open]')?.close();
}
for (const b of all('[data-open]'))
  b.onclick = () => byId(b.dataset.open).showModal();
for (const b of all('[data-close]')) b.onclick = closeDialog;
for (const d of all('dialog')) {
  d.addEventListener('click', (e) => {
    if (e.target !== d || d === pauseMenu) return;
    const box = d.getBoundingClientRect();
    if (
      e.clientX < box.left ||
      e.clientX > box.right ||
      e.clientY < box.top ||
      e.clientY > box.bottom
    )
      d.close();
  });
}
for (const b of all('[data-sound]')) b.onclick = audio.toggle;

function cue(text, seconds = 1) {
  notice.textContent = text;
  displayUntil = run.elapsed + seconds;
}
const tip = byId('tip');
const meter = document.querySelector('.meter');
const distance = byId('distance');
function write(el, value) {
  const str = String(value);
  if (el.textContent !== str) el.textContent = str;
}
function update() {
  write(byId('score'), numberText(scoreOf(run)));
  write(byId('hearts'), run.hearts);
  write(byId('speed'), Math.round(run.speed / 2));
  write(byId('district'), locationName(run));
  distance.style.width = (fraction(run) * 100).toFixed(1) + '%';
  cells.forEach((cell, i) =>
    cell.classList.toggle('on', run.chain.active || i < run.chain.points),
  );
  if (tip.hidden !== run.elapsed > 4) {
    tip.hidden = run.elapsed > 4;
    meter.hidden = !tip.hidden;
  }
  if (countdown > 0) write(notice, Math.ceil(countdown / 0.55));
  else if (run.elapsed >= displayUntil && notice.textContent)
    notice.textContent = '';
}
function loop(now) {
  if (!wasPlaying) return;
  let dt = Math.min(1, Math.max(0, (now - previous) / 1000));
  previous = now;
  if (countdown > 0) {
    countdown -= dt;
    if (countdown <= 0) {
      notice.classList.remove('start');
      cue('GO!', 0.65);
    }
  } else {
    const { hearts, collision, duel, chain } = run;
    const bursts = chain.count;
    const phase = duel?.phase;
    while (dt > 1e-7 && run.status === 'running') {
      const tick = Math.min(dt, 1 / 120);
      advance(run, tick);
      dt -= tick;
    }
    if (run.hearts > hearts) {
      audio.effects.pickup();
      cue('HEART × ' + run.hearts, 0.67);
    }
    if (run.chain.count > bursts) {
      audio.effects.burst();
      cue('CHAIN BOOST!', 1.05);
    }
    if (run.duel?.phase === 'ready' && phase !== 'ready')
      cue('真ん中から追い抜こう', 1.65);
    if (run.duel?.phase === 'won' && phase !== 'won') cue('NICE PASS!', 1.3);
    if (run.collision > collision) {
      audio.effects.impact(false);
      cue('BUMP!', 0.45);
    }
  }
  scene.draw(run, audio.time(run.elapsed));
  update();
  if (run.status === 'finished') {
    finish();
    return;
  }
  frame = requestAnimationFrame(loop);
}
function go() {
  drag = null;
  previous = performance.now();
  wasPlaying = true;
  canvas.focus({ preventScroll: true });
  frame = requestAnimationFrame(loop);
}
async function start() {
  if (startPending || wasPlaying) return;
  startPending = true;
  closeDialog();
  audio.play(true);
  const art = await preload();
  startPending = false;
  byId('load-error').hidden = !!art;
  if (!art) {
    home();
    return;
  }
  run = newDrive(reduced.matches);
  ticket = null;
  view('game');
  scene ??= makeScene(canvas, art);
  countdown = reduced.matches ? 0.85 : 1.65;
  displayUntil = 0;
  scene.resize();
  scene.draw(run, audio.time(0));
  notice.classList.add('start');
  update();
  go();
  if (document.hidden) pause();
}
function stop() {
  wasPlaying = false;
  drag = null;
  cancelAnimationFrame(frame);
  audio.pause();
}
function pause() {
  if (!wasPlaying) return;
  stop();
  pauseMenu.showModal();
}
function resume() {
  if (!pauseMenu.open || document.hidden) return;
  pauseMenu.close();
  audio.play();
  go();
}
function home() {
  stop();
  closeDialog();
  view('cover');
  byId('cover').querySelector('[data-race]').focus({ preventScroll: true });
}
function finish() {
  stop();
  const score = scoreOf(run);
  byId('new').hidden = score <= best;
  if (score > best) {
    best = score;
    try {
      localStorage.setItem(recordKey, String(best));
    } catch {}
    updateBest();
  }
  byId('final-score').textContent = numberText(score);
  byId('final-hearts').textContent = run.hearts;
  byId('time').textContent = timeText(run.elapsed);
  view('finish');
  byId('finish').querySelector('[data-open]').focus({ preventScroll: true });
}
for (const b of all('[data-race]')) b.onclick = start;
byId('pause').onclick = pause;
pauseMenu.oncancel = (e) => {
  e.preventDefault();
  resume();
};
byId('resume').onclick = resume;
byId('leave').onclick = home;
byId('home').onclick = home;
byId('share').onclick = () => shareCard(run, (ticket ??= buildCard(run)));
window.addEventListener('resize', () => {
  if (!scene || byId('game').hidden) return;
  scene.resize();
  scene.draw(run, audio.time(run.elapsed));
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (wasPlaying) pause();
  else audio.pause();
});
window.addEventListener('pagehide', () => {
  if (wasPlaying) pause();
  else audio.pause();
});
function steer(direction) {
  if (!wasPlaying) return;
  run.target = moveLane(run.target, direction);
  const b = byId(direction < 0 ? 'left' : 'right');
  b.classList.add('lit');
  setTimeout(() => b.classList.remove('lit'), 135);
}
byId('left').onclick = () => steer(-1);
byId('right').onclick = () => steer(1);
canvas.addEventListener('pointerdown', (e) => {
  if (!wasPlaying || e.button !== 0 || drag) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, shifted: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId) return;
  const dx = e.clientX - drag.x;
  const threshold = Math.min(76, Math.max(30, canvas.clientWidth * 0.12));
  if (Math.abs(dx) < threshold) return;
  const steps = Math.trunc(dx / threshold);
  steer(steps);
  drag.shifted = true;
  drag.x += steps * threshold;
});
canvas.addEventListener('pointerup', (e) => {
  if (drag?.id !== e.pointerId) return;
  if (!drag.shifted && Math.abs(e.clientY - drag.y) < 65) {
    const dx = e.clientX - drag.x;
    steer(
      Math.abs(dx) > 14
        ? Math.sign(dx)
        : e.clientX < canvas.clientWidth / 2
          ? -1
          : 1,
    );
  }
  drag = null;
});
canvas.addEventListener('lostpointercapture', () => {
  drag = null;
});
canvas.oncontextmenu = (e) => e.preventDefault();
window.addEventListener('keydown', (e) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.repeat ||
    document.querySelector('dialog[open]')
  )
    return;
  if (wasPlaying) {
    const key = e.key.toLowerCase();
    if (['arrowleft', 'a', 'arrowright', 'd'].includes(key)) {
      e.preventDefault();
      steer(key === 'a' || key === 'arrowleft' ? -1 : 1);
    } else if (
      key === 'escape' ||
      key === 'p' ||
      (key === ' ' && e.target === canvas)
    ) {
      e.preventDefault();
      pause();
    }
  } else if (
    document.body.dataset.view === 'cover' &&
    e.target === document.body &&
    (e.key === 'Enter' || e.key === ' ')
  ) {
    e.preventDefault();
    start();
  }
});
