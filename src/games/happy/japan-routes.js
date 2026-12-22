import routes from './japan-routes.json' with { type: 'json' };
import { localRoutes } from './road-atlas.js';

const terrain = {
  city: [190, 0.95, 'hills'],
  country: [380, 0.32, 'hills'],
  traditional: [330, 0.55, 'hills'],
  coast: [260, 0.42, 'bay'],
  mountain: [1050, 0.12, 'mountains'],
  tropical: [135, 0.35, 'islands'],
};

const water = {
  WAKKANAI: 1,
  AOMORI: 1,
  CHIBA: 1,
  OTSU: -1,
  KOBE: 1,
  MATSUE: 1,
  ONOMICHI: 1,
  IMABARI: -1,
  KAGOSHIMA: -1,
  NAGO: 1,
  NAHA: 1,
  MIYAZAKI: -1,
  ISHIGAKI: 1,
};

export const JAPAN_ROUTES = {};
for (const { id, properties, geometry } of routes.features) {
  const { region, type, bridge } = properties;
  const [grade, urban, landscape] = terrain[type];
  const shoreSide = water[id] || 0;
  const stops = (JAPAN_ROUTES[region] ??= []);
  stops.push({
    ...properties,
    name: id,
    grade,
    urban,
    landscape: type === 'city' && shoreSide ? 'bay' : landscape,
    shore: Number(shoreSide !== 0),
    shoreSide,
    bridge: bridge ?? null,
    points: geometry.coordinates,
  });
}

// Keep the nine regional endings independent of the local roads. Each
// section reuses at most twenty land stages of the arcade clock.
export const cityRoutes = new Map();
for (const prefecture of localRoutes) {
  const { cities, name, district, entry, exit } = prefecture;
  const route = 'local-' + (prefecture.id ?? name) + '-';
  const sections = Math.ceil(cities.length / 20);
  const size = Math.ceil(cities.length / sections);
  for (let i = 0; i < sections; i++) {
    const path = route + i;
    const stops = cities.slice(i * size, (i + 1) * size);
    cityRoutes.set(path, {
      entry: i === 0 ? entry : null,
      exit:
        i === sections - 1
          ? exit
          : [route + (i + 1), cities[(i + 1) * size].name],
      district,
      prefecture: name,
      stops: stops.map((city) => {
        const { type, road, code } = city;
        const [grade, urban, landscape] = terrain[type];
        return {
          name: city.name,
          prefecture: name,
          district,
          code,
          type,
          road,
          place: city.ja + ' · ' + (city.street ?? road),
          grade,
          urban,
          landscape,
          shore: Number(!!city.shore),
          shoreSide: city.shore ?? 0,
          bridge: null,
          line: city.line,
        };
      }),
    });
  }
}
