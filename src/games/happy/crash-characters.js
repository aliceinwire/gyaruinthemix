// Each frame registers the underside of the pelvis to the same pixel.
// The feet and bracing hands are free to move around that point.
export const CRASH_ART = Object.freeze({
  src: '/game/art/rollover-crew.png',
  width: 72,
  height: 64,
  hipX: 36,
  hipY: 36,
  poses: ['launch', 'tuck', 'brace', 'seated'],
});
