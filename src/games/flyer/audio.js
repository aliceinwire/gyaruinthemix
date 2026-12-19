import { createPickupSound } from '../happy/pickup-sound.js';
import { createSound } from '../happy/sound.js';

export function music() {
  const clip = document.querySelector('#preview');
  let enabled = true,
    playing = false;
  const canPlay = () => enabled && playing && !document.hidden;
  const stream = clip
    ? null
    : createSound(document.querySelector('#radio'), canPlay, () => {});
  const effects = createPickupSound({
    canPlay,
    isMuted: () => !enabled,
    getVolume: () => 0.78,
  });
  if (clip) clip.volume = 0.8;
  const offset = 13.538;
  function play(restart = false) {
    playing = true;
    if (clip && restart) clip.currentTime = 0;
    if (!canPlay()) return;
    effects.unlock();
    if (clip) void clip.play().catch(() => {});
    else void stream.play(offset).catch(() => {});
  }
  function pause() {
    playing = false;
    effects.pause();
    clip?.pause();
    stream?.pause();
  }
  function toggle() {
    enabled = !enabled;
    stream?.mute(!enabled);
    for (const button of document.querySelectorAll('[data-sound]')) {
      button.setAttribute('aria-pressed', String(enabled));
      button
        .querySelector('use')
        .setAttribute('href', enabled ? '#i-audio' : '#i-mute');
      const text = button.querySelector('span');
      if (text) text.textContent = enabled ? 'SOUND ON' : 'SOUND OFF';
    }
    if (enabled) play();
    else pause();
  }
  return {
    play,
    pause,
    toggle,
    effects,
    time(elapsed) {
      if (canPlay() && clip && !clip.paused && clip.readyState >= 2)
        return clip.currentTime + offset;
      if (canPlay() && stream?.playback?.audible) return stream.playback.time;
      return elapsed + offset;
    },
  };
}
