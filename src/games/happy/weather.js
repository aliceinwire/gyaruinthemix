import dep0 from './journey.json' with { type: 'json' };
const journey = dep0;
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, t) => {
  const v = clamp((t - a) / (b - a));
  return v * v * (3 - 2 * v);
};
const lerp = (a, b, v) => a + (b - a) * v;
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
const DEFINITIONS = {
  clear: {
    palette: [12, 13, 14, 15, 10, 9],
    cloud: 0.25,
    cloudSprite: 0,
    rain: 0,
    wet: 0.08,
    wind: 0.3,
    dark: 0,
    fog: 0.05,
  },
  cloudy: {
    palette: [12, 14, 6, 7, 8, 9],
    cloud: 0.7,
    cloudSprite: 2,
    rain: 0,
    wet: 0.15,
    wind: 0.5,
    dark: 0.03,
    fog: 0.12,
  },
  overcast: {
    palette: [2, 3, 4, 5, 6, 7],
    cloud: 0.97,
    cloudSprite: 1,
    rain: 0,
    wet: 0.35,
    wind: 0.65,
    dark: 0.1,
    fog: 0.25,
  },
  showers: {
    palette: [11, 12, 3, 5, 7, 8],
    cloud: 0.85,
    cloudSprite: 2,
    rain: 0.52,
    wet: 0.85,
    wind: 0.8,
    dark: 0.12,
    fog: 0.32,
  },
  rain: {
    palette: [11, 12, 3, 4, 5, 6],
    cloud: 1,
    cloudSprite: 1,
    rain: 0.85,
    wet: 1,
    wind: 1,
    dark: 0.16,
    fog: 0.4,
  },
  sunset: {
    palette: [11, 14, 16, 17, 19, 28],
    cloud: 0.2,
    cloudSprite: 0,
    rain: 0,
    wet: 0.2,
    wind: 0.3,
    dark: 0.02,
    fog: 0.06,
  },
  twilight: {
    palette: [0, 11, 12, 16, 17, 25],
    cloud: 0.17,
    cloudSprite: 0,
    rain: 0,
    wet: 0.12,
    wind: 0.25,
    dark: 0.1,
    fog: 0.06,
  },
};
const rng = random(journey.weather.seed),
  WEATHER_SEGMENTS = [];
let start = 0,
  last = null;
while (start < journey.finale.arrivalStartSeconds) {
  const bag = ['clear', 'cloudy', 'overcast', 'rain', 'showers'];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (bag[0] === last) [bag[0], bag[1]] = [bag[1], bag[0]];
  for (const kind of bag) {
    if (start >= journey.finale.arrivalStartSeconds) break;
    const end = Math.min(
      journey.finale.arrivalStartSeconds,
      start + 13 + rng() * 8,
    );
    WEATHER_SEGMENTS.push({ start, end, kind });
    start = end;
    last = kind;
  }
}
export function blendWeather(from, to, mix) {
  const a = DEFINITIONS[from],
    b = DEFINITIONS[to],
    r = { from, to, mix, finale: false, sunAlpha: 0, twilight: 0 };
  for (const k of ['cloud', 'rain', 'wet', 'wind', 'dark', 'fog'])
    r[k] = lerp(a[k], b[k], mix);
  return r;
}
function normalWeatherAt(t) {
  const i = WEATHER_SEGMENTS.findIndex((s) => t >= s.start && t < s.end),
    n = i < 0 ? WEATHER_SEGMENTS.length - 1 : i,
    s = WEATHER_SEGMENTS[n],
    prev = WEATHER_SEGMENTS[Math.max(0, n - 1)];
  return blendWeather(
    prev.kind,
    s.kind,
    n === 0 ? 1 : smooth(s.start, s.start + 2.8, t),
  );
}
function weatherAt(t) {
  const f = journey.finale;
  if (t < f.arrivalStartSeconds) return normalWeatherAt(t);
  const previous = normalWeatherAt(f.arrivalStartSeconds - 0.001),
    arrival = smooth(f.arrivalStartSeconds, f.arrivalStartSeconds + 6, t);
  const twilight = smooth(
    f.twilightStartSeconds,
    journey.fullDurationSeconds,
    t,
  );
  const state =
    t < f.arrivalStartSeconds + 6
      ? blendWeather(previous.to, 'sunset', arrival)
      : blendWeather('sunset', 'twilight', twilight);
  return {
    ...state,
    finale: true,
    sunAlpha: arrival * (1 - twilight * 0.1),
    sunDrop: smooth(f.arrivalStartSeconds, journey.fullDurationSeconds, t),
    twilight,
    sunFacesRoad: true,
  };
}
export { weatherAt, DEFINITIONS, WEATHER_SEGMENTS };
