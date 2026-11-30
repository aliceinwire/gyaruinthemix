export const END = 718;

const itinerary = [
  ['NAKANO', 12, 'local', 130, 0.5, null, 0, 'hills', 'LOCAL'],
  ['SHINJUKU', 15, 'city', 190, 1, null, 0, 'hills', 'R20'],
  ['SHIBUYA', 15, 'city', 170, 1, null, 0, 'hills', 'R246'],
  ['KAWASAKI', 17, 'city', 140, 0.8, 'river', 0, 'hills', 'R1'],
  ['YOKOHAMA', 23, 'city', 210, 0.9, 'flyover', 1, 'bay', 'K1'],
  ['FUJISAWA', 17, 'coast', 160, 0.4, null, 1, 'bay', 'R134'],
  ['ATSUGI', 17, 'country', 380, 0.4, 'river', 0, 'hills', 'R129'],
  ['ODAWARA', 21, 'coast', 430, 0.25, null, 1, 'hills', 'R1'],
  ['HAKONE', 26, 'mountain', 1450, 0.05, null, 0, 'mountains', 'R1'],
  ['MISHIMA', 17, 'country', 640, 0.2, null, 0, 'mountains', 'R1'],
  ['NUMAZU', 17, 'coast', 350, 0.4, null, 1, 'mountains', 'R1'],
  ['SHIZUOKA', 21, 'coast', 260, 0.55, 'river', 1, 'mountains', 'R1'],
  ['FUJIEDA', 17, 'traditional', 350, 0.25, null, 0, 'hills', 'R1'],
  ['HAMAMATSU', 21, 'country', 310, 0.3, 'viaduct', 1, 'hills', 'E1'],
  ['TOYOHASHI', 17, 'country', 690, 0.2, null, 0, 'hills', 'R1'],
  ['NAGOYA', 23, 'city', 230, 1, 'flyover', 0, 'hills', 'E1'],
  ['OTSU', 19, 'coast', 450, 0.4, null, 1, 'hills', 'R1'],
  ['KYOTO', 23, 'traditional', 340, 0.35, 'river', 0, 'hills', 'R1'],
  ['OSAKA', 23, 'city', 230, 1, 'flyover', 0, 'hills', 'E1'],
  ['KOBE', 22, 'coast', 380, 0.75, 'flyover', 0, 'hills', 'E2'],
  ['HIMEJI', 21, 'traditional', 410, 0.25, null, 0, 'hills', 'R2'],
  ['OKAYAMA', 19, 'country', 490, 0.25, 'river', 0, 'hills', 'R2'],
  ['FUKUYAMA', 17, 'traditional', 380, 0.3, null, 0, 'hills', 'R2'],
  ['HIROSHIMA', 23, 'city', 280, 0.8, 'river', 1, 'hills', 'E2'],
  ['IWAKUNI', 21, 'country', 720, 0.15, 'river', 0, 'mountains', 'R2'],
  ['YAMAGUCHI', 22, 'mountain', 900, 0.15, null, 0, 'mountains', 'E2A'],
  ['SHIMONOSEKI', 22, 'coast', 310, 0.5, 'suspension', 1, 'bay', 'E2A'],
  ['KITAKYUSHU', 20, 'city', 260, 0.8, 'flyover', 1, 'bay', 'E3'],
  ['FUKUOKA', 22, 'city', 240, 0.85, null, 0, 'hills', 'R3'],
  ['KURUME', 18, 'country', 390, 0.3, null, 0, 'hills', 'R3'],
  ['KUMAMOTO', 24, 'country', 800, 0.3, null, 0, 'mountains', 'E3'],
  ['KAGOSHIMA', 48, 'coast', 510, 0.4, null, 1, 'bay', 'LOCAL'],
  ['NAHA', 30, 'tropical', 140, 0.4, null, 1, 'islands', 'R58'],
  ['ISHIGAKI', 28, 'tropical', 100, 0.08, null, 1, 'islands', 'P79'],
];
let cursor = 0;
export const SCENES = itinerary.map((s, index) => {
  const start = cursor;
  cursor += s[1];
  return Object.freeze({
    index,
    start,
    end: cursor,
    name: s[0],
    duration: s[1],
    type: s[2],
    grade: s[3],
    urban: s[4],
    bridge: s[5],
    shore: s[6],
    landscape: s[7],
    road: s[8],
    width: s[2] === 'mountain' ? 132 : s[2] === 'city' ? 150 : 140,
  });
});
if (cursor !== END) throw new Error('Journey timing does not reach the beach');

export function cityIndexAt(t) {
  let low = 0,
    high = SCENES.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (SCENES[middle].start <= t) low = middle;
    else high = middle - 1;
  }
  return low;
}
export const sceneAt = (t) => SCENES[cityIndexAt(t)];
export const cityNamed = (name) => SCENES.find((city) => city.name === name);
export const OLD_CITY_NAMES = [
  'NAKANO',
  'SHINJUKU',
  'YOKOHAMA',
  'ODAWARA',
  'HAKONE',
  'MISHIMA',
  'SHIZUOKA',
  'HAMAMATSU',
  'TOYOHASHI',
  'NAGOYA',
  'KYOTO',
  'OSAKA',
  'KOBE',
  'HIMEJI',
  'OKAYAMA',
  'HIROSHIMA',
  'IWAKUNI',
  'SHIMONOSEKI',
  'KITAKYUSHU',
  'FUKUOKA',
  'KUMAMOTO',
  'KAGOSHIMA',
  'NAHA',
  'ISHIGAKI',
];
