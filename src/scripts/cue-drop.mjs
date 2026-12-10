const tempos = [145, 160, 175];
const hitRadius = 30;

// At the start the marker sits opposite the cue. One revolution is four beats.
export function cuePosition(elapsed, bpm) {
  const beats = 2 + (Math.max(0, elapsed) * bpm) / 60000;
  return { angle: (beats % 4) * 90, beat: Math.floor(beats) };
}

export function cuePoints(angle) {
  const distance = Math.min(angle, 360 - angle);
  if (distance <= 10) return 100;
  return distance <= hitRadius ? 60 : 0;
}

export function mountCueDeck(deck) {
  const pad = deck.querySelector('[data-pad]');
  const action = deck.querySelector('[data-action]');
  const round = deck.querySelector('[data-round]');
  const tempo = deck.querySelector('[data-tempo]');
  const score = deck.querySelector('[data-score]');
  const feedback = deck.querySelector('[data-feedback]');
  const sound = deck.querySelector('[data-sound]');
  const nextSong = deck.querySelector('[data-next-song]');
  const en = document.documentElement.lang === 'en';
  const t = (ja, english) => (en ? english : ja);
  let completed = 0;
  let total = 0;
  let started = null;
  let lastBeat = -1;
  let frame;
  let audio;
  let soundOn = false;

  function strike(accent) {
    if (!soundOn || audio?.state !== 'running') return;
    const at = audio.currentTime;
    const kick = audio.createOscillator();
    const gain = audio.createGain();
    kick.frequency.setValueAtTime(accent ? 210 : 120, at);
    kick.frequency.exponentialRampToValueAtTime(55, at + 0.08);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.24 : 0.16, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
    kick.connect(gain);
    gain.connect(audio.destination);
    kick.start(at);
    kick.stop(at + 0.13);
    kick.onended = () => {
      kick.disconnect();
      gain.disconnect();
    };
  }
  function position(now) {
    const cue = cuePosition(now - started, tempos[completed]);
    deck.style.setProperty('--cue-angle', cue.angle + 'deg');
    if (cue.beat !== lastBeat) {
      lastBeat = cue.beat;
      strike(cue.beat % 4 === 0);
    }
    return cue.angle;
  }
  function tick(now) {
    if (started === null) return;
    position(now);
    frame = requestAnimationFrame(tick);
  }
  function halt() {
    cancelAnimationFrame(frame);
    started = null;
    delete deck.dataset.playing;
  }
  function play() {
    if (started !== null) {
      const points = cuePoints(position(performance.now()));
      halt();
      completed++;
      total += points;
      score.textContent = String(total).padStart(3, '0');
      const hit =
        points === 100
          ? t('ど真ん中！', 'Perfect!')
          : points
            ? t('ナイスキュー！', 'Nice cue!')
            : t('惜しい！', 'Just missed!');
      const ended = completed === tempos.length;
      const result = ended
        ? t('セット終了', 'Set complete')
        : t('ラウンド', 'Round') + ' ' + completed;
      const tally = ended ? `${total}/300` : String(total);
      feedback.textContent = `${result} · ${hit} +${points} · ${t('合計', 'Total')} ${tally}`;
      nextSong.hidden = !ended;
      action.textContent = ended
        ? t('もう1セット！', 'Play another set')
        : t('次のラウンド', 'Spin next round');
      return;
    }
    if (completed === tempos.length) {
      completed = 0;
      total = 0;
      score.textContent = '000';
      nextSong.hidden = true;
    }
    round.textContent = `${completed + 1}/${tempos.length}`;
    tempo.textContent = String(tempos[completed]);
    feedback.textContent =
      t('ラウンド', 'Round') +
      ' ' +
      (completed + 1) +
      ' · ' +
      tempos[completed] +
      ' BPM';
    action.textContent = t('ここでストップ！', 'Stop on the cue');
    deck.dataset.playing = '';
    lastBeat = -1;
    started = performance.now();
    tick(started);
  }
  function interrupt() {
    if (started === null) return;
    halt();
    deck.style.setProperty('--cue-angle', '180deg');
    feedback.textContent = t(
      'このラウンド、もう一回いこ！',
      'Your round is paused. Spin to start it again.',
    );
    action.textContent = t('もう一度スピン', 'Restart round');
  }
  if (window.AudioContext) {
    sound.hidden = false;
    sound.addEventListener('click', async () => {
      soundOn = !soundOn;
      sound.setAttribute('aria-pressed', String(soundOn));
      if (!soundOn) return;
      try {
        audio ??= new AudioContext();
        await audio.resume();
        if (started === null) strike(true);
      } catch {
        soundOn = false;
        sound.setAttribute('aria-pressed', 'false');
      }
    });
  }
  pad.disabled = false;
  for (const element of deck.querySelectorAll('[data-controls]'))
    element.hidden = false;
  pad.addEventListener('click', play);
  pad.addEventListener('keydown', (event) => {
    if (event.repeat && ['Enter', ' '].includes(event.key))
      event.preventDefault();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupt();
  });
  window.addEventListener('pagehide', interrupt);
}
