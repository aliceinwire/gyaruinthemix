import { clamp, smooth } from './route.js';

export const ROLL_LIMIT = 1.88;
export const RETURN_AT = 2.2;
export const CRASH_SECONDS = 2.85;

/** All animation uses accident time, so pausing or stopping the road is safe. */
export function crashPose(crash, gentle = false) {
  const age = Math.max(0, crash.age),
    rolling = clamp((age - 0.12) / 1.13),
    reforming = !crash.fatal && age >= RETURN_AT,
    alpha = crash.fatal
      ? 1
      : reforming
        ? smooth(RETURN_AT, CRASH_SECONDS, age)
        : 1 - smooth(1.8, RETURN_AT, age),
    direction = crash.direction,
    flight = age >= 1.17 ? 1 : clamp((age - 0.12) / 1.05),
    ejection = smooth(0, 1, flight),
    seat = smooth(0.68, 0.96, flight),
    landing = smooth(0.76, 1, flight),
    spread = smooth(0, 0.45, flight),
    compression =
      !gentle && age >= 1.17 && age < 1.41
        ? Math.sin(((age - 1.17) / 0.24) * Math.PI) * 0.08
        : 0;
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
      // The driver leaves the right seat; both silhouettes have room to land.
      x: (index ? -1 : 1) * (10 + 11 * spread) - direction * 76 * ejection,
      y:
        flight >= 1
          ? 0
          : -Math.sin(flight * Math.PI) * (gentle ? 18 : 65 + index * 12),
      angle:
        direction *
        (index ? -1 : 1) *
        Math.sin(flight * Math.PI) *
        (1 - smooth(0.45, 0.88, flight)) *
        (gentle ? 0.18 : 0.9),
      seat,
      landing,
      landed: flight >= 1,
      frame: flight < 0.23 ? 0 : flight < 0.56 ? 1 : flight < 0.88 ? 2 : 3,
      scaleX: 1 + compression * 0.4,
      scaleY: 1 - compression,
    })),
  };
}
