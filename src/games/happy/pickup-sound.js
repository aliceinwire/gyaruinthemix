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
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(880, now);
      tone.frequency.setValueAtTime(1320, now + 0.045);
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
