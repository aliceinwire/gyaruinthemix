import { shipAt, NAV } from './route.js';

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
const rng = random(0x6a19e7);
export const TRAFFIC = [];
for (
  let passTime = 5.4, id = 0;
  passTime < 630;
  id++, passTime += 1.35 + rng() * 0.55
) {
  if (
    Math.max(shipAt(passTime - 1.5), shipAt(passTime), shipAt(passTime + 1.5)) >
      0.01 ||
    NAV.FORKS.some((f) => Math.abs(passTime - f.time) < 3.5)
  )
    continue;
  TRAFFIC.push({
    id,
    passTime,
    lane: Math.floor(rng() * 3) - 1,
    kind: Math.floor(rng() * 6),
    relative: 110 + rng() * 45,
  });
}
export function trafficAt(t) {
  if (t >= 630) return [];
  return TRAFFIC.map((o) => ({
    ...o,
    z: 22 + o.relative * (o.passTime - t),
  })).filter((o) => o.z > 10 && o.z < 1800);
}
