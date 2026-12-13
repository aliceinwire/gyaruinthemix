import routes from './japan-routes.json' with { type: 'json' };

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
