import { clamp, smooth } from './route.js';

export const ROLL_LIMIT = 1.88;
export const RETURN_AT = 2.2;
export const CRASH_SECONDS = 2.85;

/** All animation uses accident time, so pausing or stopping the road is safe. */
export function crashPose(crash, gentle = false) {
  const age = Math.max(0, crash.age),
    rolling = clamp(age / 1.25),
    reforming = !crash.fatal && age >= RETURN_AT,
    alpha = reforming
      ? smooth(RETURN_AT, CRASH_SECONDS, age)
      : 1 - smooth(1.8, RETURN_AT, age),
    direction = crash.direction,
    flight = clamp((age - 0.12) / 1.05);
  return {
    reforming,
    alpha,
    angle:
      direction *
      (gentle
        ? 0.3 * Math.sin(rolling * Math.PI)
        : Math.PI * 2 * smooth(0, 1, rolling)),
    lift: Math.sin(rolling * Math.PI) * (gentle ? 7 : 27),
    drift: direction * smooth(0, 1.3, age) * 9,
    dust: (1 - smooth(0.7, 1.8, age)) * smooth(0, 0.2, age),
    people: [0, 1].map((index) => ({
      x:
        (index ? 10 : -10) * (1 - flight) +
        (-direction * 56 + (index ? 20 : -20)) * flight,
      y:
        -Math.sin(flight * Math.PI) * (gentle ? 18 : 65 + index * 12) -
        index * 7 * flight,
      angle:
        direction * flight * (gentle ? 0.3 : (index ? -1 : 1) * Math.PI * 1.5),
      landed: flight >= 1,
    })),
  };
}
