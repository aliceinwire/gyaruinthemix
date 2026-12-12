export function createPickupSound({
  canPlay = () => true,
  isMuted = () => false,
  getVolume = () => 1,
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext,
} = {}) {
  let context = null,
    destroyed = false;
  const voices = new Set();
  const silence = () => {
    for (const voice of voices) {
      try {
        voice.stop();
      } catch {
        /* The short tone may already have ended. */
      }
      voice.disconnect();
    }
    voices.clear();
  };
  function playTone(shape, startHz, endHz) {
    const volume = Math.max(0, Math.min(1, Number(getVolume()) || 0));
    if (
      !context ||
      context.state !== 'running' ||
      destroyed ||
      isMuted() ||
      !volume ||
      !canPlay() ||
      voices.size >= 4
    )
      return false;
    const now = context.currentTime;
    const tone = context.createOscillator(),
      gain = context.createGain();
    tone.type = shape;
    tone.frequency.setValueAtTime(startHz, now);
    tone.frequency.setValueAtTime(endHz, now + 0.045);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.11 * volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    tone.connect(gain);
    gain.connect(context.destination);
    voices.add(tone);
    tone.onended = () => {
      voices.delete(tone);
      tone.disconnect();
      gain.disconnect();
    };
    tone.start(now);
    tone.stop(now + 0.125);
    return true;
  }
  return {
    unlock() {
      if (destroyed || isMuted() || !AudioContextClass) return;
      try {
        context ??= new AudioContextClass();
        if (context.state === 'suspended')
          void context.resume().catch(() => {});
      } catch {
        /* Browsers without Web Audio still run the game. */
      }
    },
    pickup() {
      return playTone('triangle', 880, 1320);
    },
    burst() {
      return playTone('triangle', 660, 1760);
    },
    impact(scrape) {
      return scrape
        ? playTone('sawtooth', 140, 75)
        : playTone('triangle', 105, 42);
    },
    pause() {
      silence();
    },
    destroy() {
      destroyed = true;
      silence();
      if (context) void context.close().catch(() => {});
    },
  };
}
