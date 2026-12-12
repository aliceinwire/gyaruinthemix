import { cityProfile } from './city-profiles.js';

export const CITY_BUILDING_VARIANTS = 9;

export function sceneryNoise(value) {
  let n = value | 0;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const districtVariants = { NAKANO: 2, AKASHI: 0 };
export const districtVariant = (name) => districtVariants[name];
const bags = new Map();
export function buildingVariant(name, ordinal, side = 0, row = 0) {
  const city = cityProfile(name),
    choices = Array.from(
      { length: CITY_BUILDING_VARIANTS },
      (_, i) => i,
    ).filter((i) =>
      row > 0 && row < 5 ? i >= 3 : i !== districtVariant(name),
    ),
    block = Math.floor(ordinal / choices.length),
    salt = city.index * 10739 + side * 593 + row * 2371,
    key = `${salt}/${block}`;
  const shuffle = (b) => {
    const out = [...choices];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(sceneryNoise(salt + b * 7919 + i * 1613) * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  if (!bags.has(key)) {
    const next = shuffle(block),
      previous = shuffle(block - 1);
    if (next[0] === previous.at(-1)) [next[0], next[1]] = [next[1], next[0]];
    bags.set(key, next);
  }
  return bags.get(key)[
    ((ordinal % choices.length) + choices.length) % choices.length
  ];
}

export function buildingSize(name, variant) {
  const city = cityProfile(name);
  if (variant < 3) return city.buildingSizes[variant];
  const neighborhood = Math.min(
    1.15,
    Math.max(0.85, city.buildingSizes[0] / 240),
  );
  return [165, 155, 200, 245, 190, 180][variant - 3] * neighborhood;
}

export function buildingKind(name, variant) {
  return cityProfile(name).index * CITY_BUILDING_VARIANTS + variant;
}

export function propDimensions(sprite, object, scale) {
  const unit = object.size
    ? object.size / (sprite.referenceWidth || sprite.width)
    : 1;
  return {
    w: Math.max(1, Math.round(sprite.width * unit * scale)),
    h: Math.max(
      1,
      Math.round(sprite.height * unit * scale * (object.heightScale || 1)),
    ),
  };
}

export function skylineBuildings(name) {
  const city = cityProfile(name),
    count = city.density > 0.75 ? 36 : city.density > 0.5 ? 20 : 8;
  return Array.from({ length: count }, (_, i) => {
    const seed = city.index * 10739 + i * 1399,
      urban = city.density > 0.75;
    return {
      variant: buildingVariant(name, i, 0, 5),
      x: Math.round((i * 480) / count + sceneryNoise(seed + 5) * 10),
      // At the horizon a home is only a few screen pixels high.
      height: Math.round(
        (urban ? 7 : 4) + sceneryNoise(seed + 1) * (urban ? 10 : 5),
      ),
      baseline: 119,
    };
  }).filter((_, i) => sceneryNoise(city.index * 10739 + i * 1399 + 7) > 0.2);
}
