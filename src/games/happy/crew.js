import { random } from './traffic.js';
import eightBeatCues from './crew-beats.json' with { type: 'json' };

const still = Object.freeze({ pose: 0, x: 0, y: 0, tilt: 0, height: 1 });
export const RESTING_CREW = Object.freeze({
  driver: still,
  passenger: still,
  pulse: 0,
});
const themePlayback = Object.freeze({ theme: true, audible: true });

// Each pair gives Arinee and Chana two counts, then the next pair answers.
const phrases = [
  [
    ['nod', 'nod'],
    ['sway', 'sway'],
  ],
  [
    ['turn', 'nod'],
    ['nod', 'raise'],
  ],
  [
    ['sway', 'raise'],
    ['double', 'double'],
  ],
  [
    ['nod', 'double'],
    ['turn', 'nod'],
  ],
  [
    ['double', 'double'],
    ['turn', 'raise'],
  ],
  [
    ['nod', 'raise'],
    ['turn', 'sway'],
  ],
  [
    ['turn', 'turn'],
    ['sway', 'raise'],
  ],
  [
    ['double', 'nod'],
    ['nod', 'double'],
  ],
];

const beatHit = (beat) => ((1 + Math.cos(2 * Math.PI * beat)) / 2) ** 2;

const phraseRandom = (seed, group) =>
  random(seed ^ Math.imul(group + 1, 0x9e3779b9) || 1);
let lastGroup;
function phraseAt(bar, seed) {
  const group = Math.floor(bar / phrases.length);
  if (lastGroup?.seed !== seed || lastGroup.group !== group) {
    const roll = phraseRandom(seed, group);
    const order = phrases.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(roll() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (group > 0) {
      // The first draw of the previous shuffle picked its closing phrase.
      const previous = Math.floor(
        phraseRandom(seed, group - 1)() * order.length,
      );
      if (order[0] === phrases[previous])
        [order[0], order[1]] = [order[1], order[0]];
    }
    lastGroup = {
      seed,
      group,
      bars: order.map((steps) => ({ steps, direction: roll() < 0.5 ? -1 : 1 })),
    };
  }
  return lastGroup.bars[bar % phrases.length];
}

function nextCue(cues, position) {
  let lo = 0,
    hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cues[mid] <= position) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Media-clock milliseconds at every eighth beat of Happy Retro Bounce Reactor.
export function soundtrackBeat(time) {
  const ms = time * 1000;
  const next = Math.max(
    1,
    Math.min(eightBeatCues.length - 1, nextCue(eightBeatCues, ms)),
  );
  const start = eightBeatCues[next - 1];
  return 8 * (next - 1 + (ms - start) / (eightBeatCues[next] - start));
}

function gesture(move, passenger, beat, strength, accent, direction) {
  const count = beat % 2;
  const hold = Math.min(1, count / 0.24, (2 - count) / 0.28);
  const sweep = Math.sin(count * Math.PI);
  const reach = Math.sin((count * Math.PI) / 2);
  const size = strength * (passenger ? 1 : 0.8);
  let pose = 0,
    lean = 0,
    lift = 0,
    dip = accent;
  switch (move) {
    case 'sway':
      lean = direction * sweep;
      lift = Math.abs(sweep) * 0.9;
      break;
    case 'turn':
      // Look across the cockpit and settle back into the seat.
      lean = (passenger ? 1 : -1) * reach * 0.88;
      pose = hold > 0.5 ? 1 : 0;
      break;
    case 'raise':
      pose = hold > 0.5 ? 2 : 0;
      lean = -reach * 0.62;
      lift = reach * (1.5 + accent);
      break;
    case 'double':
      if (count >= 1) dip = Math.max(dip, 0.86 * beatHit(beat - 0.5));
      lift = hold * (1 - dip) * 2.8;
      lean = sweep * direction * 0.55;
      break;
    default:
      lift = hold * (1 - dip) * 1.5;
      break;
  }
  if (!passenger && pose === 0 && lean > 0.52) pose = 2;
  return {
    pose,
    x: lean * size * 1.4,
    y: (dip * 1.65 - lift) * size,
    tilt: lean * size * 0.24,
    height: 1 - dip * size * 0.12,
  };
}

function dance(beat, bass, percussion, pulse, seed, fade = 1) {
  if (beat < 0 || fade <= 0) return RESTING_CREW;
  const { steps, direction } = phraseAt(Math.floor(beat / 4), seed);
  const [driver, passenger] = steps[Math.floor(beat / 2) % 2];
  const strength =
    fade * Math.min(1, 0.22 + bass * 0.65 + percussion * 0.35 + pulse * 0.25);
  const accent = Math.max(beatHit(beat), pulse * 0.8);
  return {
    pulse: pulse * fade,
    driver: gesture(driver, false, beat, strength, accent, direction),
    passenger: gesture(passenger, true, beat, strength, accent, direction),
  };
}

export function crewMotion(
  theme,
  {
    crewPlayback: playback = themePlayback,
    crewSeed: seed = 0,
    reducedMotion,
    crash,
  } = {},
) {
  if (reducedMotion || crash || !playback?.audible) return RESTING_CREW;
  if (playback.theme)
    return dance(
      soundtrackBeat(theme.musicTime),
      theme.bass,
      theme.percussion,
      theme.pulse,
      seed,
    );

  const { time, onsets, levels } = playback;
  if (!onsets?.length) {
    if (!levels?.active) return RESTING_CREW;
    // Live-only radio: dip to the bass and lift a shoulder with the treble.
    return {
      pulse: levels.bass,
      driver: { ...still, y: 1.6 * levels.bass, height: 1 - 0.1 * levels.bass },
      passenger: {
        ...still,
        y: -2 * levels.treble,
        tilt: 0.18 * (levels.bass - levels.treble),
      },
    };
  }
  const lo = nextCue(onsets, time);
  if (lo === 0) return RESTING_CREW;
  const index = lo - 1,
    age = time - onsets[index];
  const gap = (onsets[lo] ?? Infinity) - onsets[index];
  const duration = Math.min(0.75, gap);
  if (age >= duration) return RESTING_CREW;
  const fade = gap > duration ? Math.min(1, (duration - age) / 0.25) : 1;
  const hit = Math.exp(-age * 12);
  return dance(
    index + age / duration,
    levels?.active ? levels.bass : hit,
    levels?.active ? levels.treble : 0,
    hit,
    seed,
    fade,
  );
}

export function drawCrewMember(ctx, occupants, who, movement, x, waist) {
  const sprite = occupants[who * 3 + movement.pose];
  ctx.save();
  ctx.translate(Math.round(x + movement.x), Math.round(waist + movement.y));
  ctx.rotate(movement.tilt);
  ctx.scale(who === 0 && movement.pose === 1 ? -1 : 1, movement.height);
  ctx.drawImage(sprite.image, Math.round(-sprite.anchorX), -sprite.anchorY);
  ctx.restore();
}

export function drawCockpitCrew(ctx, occupants, crew, x, waist) {
  drawCrewMember(ctx, occupants, 1, crew.passenger, x - 10, waist);
  drawCrewMember(ctx, occupants, 0, crew.driver, x + 10, waist);
}
