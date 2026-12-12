import { createCanvas } from './canvas.js';
import { LANDMARK_ART, LANDMARK_SHEETS } from './landmark-art.js';

const places = {
  NAKANO: [
    ['SUNPLAZA', 'sunplaza', 0, 1100],
    ['ARAI YAKUSHI', 'shrine', 2, 700],
  ],
  SHINJUKU: [
    ['TOKYO CITY HALL', 'metro', 0, 2000],
    ['HANAZONO JINJA', 'shrine', 0, 800],
  ],
  SHIBUYA: [
    ['SHIBUYA 109', '109', 0, 1100],
    ['HACHIKO', 'dog', 0, 210],
  ],
  KAWASAKI: [
    ['KAWASAKI DAISHI', 'shrine', 3, 1100],
    ['NIHON MINKA EN', 'farmhouse', 0, 650],
  ],
  YOKOHAMA: [
    ['LANDMARK TOWER', 'skyscraper', 0, 1800],
    ['RED BRICK', 'warehouse', 0, 1000],
  ],
  FUJISAWA: [
    ['SEA CANDLE', 'candle', 0, 700],
    ['ENOSHIMA JINJA', 'torii', 0, 650],
  ],
  ATSUGI: [['IIYAMA KANNON', 'shrine', 4, 800]],
  ODAWARA: [
    ['ODAWARA CASTLE', 'castle', 0, 1100],
    ['HOTOKU NINOMIYA', 'torii', 1, 650],
  ],
  HAKONE: [
    ['HAKONE JINJA', 'torii', 0, 850],
    ['HAKONE SEKISHO', 'checkpoint', 0, 900],
  ],
  MISHIMA: [
    ['MISHIMA TAISHA', 'shrine', 1, 900],
    ['RAKUJUEN', 'garden', 0, 800],
  ],
  NUMAZU: [
    ['VIEW-O', 'watergate', 0, 1300],
    ['NUMAZU GOYOTEI', 'palace', 0, 800],
  ],
  SHIZUOKA: [
    ['SUNPU CASTLE', 'castle', 1, 900],
    ['KUNOZAN TOSHOGU', 'shrine', 5, 900],
  ],
  FUJIEDA: [
    ['TANAKA CASTLE', 'castle', 2, 650],
    ['RENGEJIIKE', 'garden', 1, 850],
  ],
  HAMAMATSU: [
    ['HAMAMATSU CASTLE', 'castle', 3, 1000],
    ['ACT TOWER', 'act', 0, 1500],
  ],
  TOYOHASHI: [
    ['YOSHIDA CASTLE', 'castle', 2, 850],
    ['FUTAGAWA HONJIN', 'checkpoint', 1, 850],
  ],
  NAGOYA: [
    ['NAGOYA CASTLE', 'castle', 4, 1500],
    ['MIRAI TOWER', 'lattice', 0, 1000],
  ],
  OTSU: [
    ['MIIDERA', 'shrine', 2, 1000],
    ['UKIMIDO', 'floating', 0, 900],
  ],
  KYOTO: [
    ['TOJI', 'pagoda', 5, 1000],
    ['KINKAKUJI', 'gold', 0, 1000],
  ],
  OSAKA: [
    ['OSAKA CASTLE', 'castle', 5, 1500],
    ['TSUTENKAKU', 'lattice', 1, 900],
  ],
  KOBE: [
    ['PORT TOWER', 'porttower', 0, 900],
    ['MARITIME MUSEUM', 'sails', 0, 1200],
  ],
  HIMEJI: [
    ['HIMEJI CASTLE', 'castle', 6, 1600],
    ['ENGYOJI', 'cliffhall', 0, 1200],
  ],
  OKAYAMA: [
    ['OKAYAMA CASTLE', 'castle', 7, 1300],
    ['KORAKUEN', 'garden', 2, 900],
  ],
  FUKUYAMA: [
    ['FUKUYAMA CASTLE', 'castle', 8, 1400],
    ['TOMONOURA JOYATO', 'lantern', 0, 500],
  ],
  HIROSHIMA: [
    ['GENBAKU DOME', 'dome', 0, 1100],
    ['HIROSHIMA CASTLE', 'castle', 9, 1300],
  ],
  IWAKUNI: [
    ['KINTAIKYO', 'bridge', 5, 1600],
    ['IWAKUNI CASTLE', 'castle', 3, 1100],
  ],
  YAMAGUCHI: [
    ['RURIKOJI', 'pagoda', 5, 1000],
    ['XAVIER CHURCH', 'church', 0, 1200],
  ],
  SHIMONOSEKI: [
    ['AKAMA JINGU', 'ryugu', 0, 1100],
    ['KAIKYO YUME', 'glob-tower', 0, 1100],
  ],
  KITAKYUSHU: [
    ['KOKURA CASTLE', 'castle', 10, 1200],
    ['MOJIKO STATION', 'station', 0, 1100],
  ],
  FUKUOKA: [
    ['FUKUOKA TOWER', 'glass', 0, 1000],
    ['KUSHIDA JINJA', 'shrine', 1, 900],
  ],
  KURUME: [
    ['NARITASAN KANNON', 'kannon', 0, 750],
    ['KORA TAISHA', 'shrine', 0, 900],
  ],
  KUMAMOTO: [
    ['KUMAMOTO CASTLE', 'castle', 11, 1500],
    ['SUIZENJI', 'garden', 3, 1000],
  ],
  KAGOSHIMA: [
    ['SAKURAJIMA', 'volcano', 0, 5000],
    ['SENGAN EN', 'palace', 1, 1000],
  ],
  NAHA: [
    ['SHUREIMON', 'ryugu', 1, 900],
    ['FUKUSHUEN', 'chinese', 0, 1000],
  ],
  ISHIGAKI: [
    ['TORINJI', 'okinawan', 0, 850],
    ['TOJINBAKA', 'chinese', 1, 850],
  ],
  CHOFU: [
    ['JINDAIJI SANMON', 'gate', 0, 630],
    ['AJINOMOTO STADIUM', 'stadium', 0, 1350],
  ],
  KAMAKURA: [
    ['GREAT BUDDHA', 'bronze', 0, 580],
    ['TSURUGAOKA HACHIMANGU', 'shrine', 0, 900],
  ],
  SHIMADA: [
    ['OIGAWA STEAM TRAIN', 'locomotive', 0, 560],
    ['SUWAHARA RUINS', 'earthworks', 0, 950],
  ],
  ONOMICHI: [
    ['SENKOJI', 'cliffhall', 0, 720],
    ['JODOJI TAHOTO', 'pagoda', 0, 680],
  ],
  HITA: [
    ['KANGIEN SHUFUAN', 'school', 0, 590],
    ['KUSANO RESIDENCE', 'merchant', 0, 650],
  ],
  UJI: [
    ['BYODOIN PHOENIX HALL', 'palace', 0, 925],
    ['UJI BRIDGE', 'bridge', 0, 1080],
  ],
  AKASHI: [
    ['AKASHI PLANETARIUM', 'clocktower', 0, 670],
    ['AKASHI CASTLE', 'castle', 0, 995],
  ],
};
export const LANDMARKS = Object.entries(places).flatMap(([city, entries]) =>
  entries.map(([name, kind, variant, width], order) => ({
    city,
    name,
    kind,
    variant,
    width,
    order,
    tall: [
      'sunplaza',
      'metro',
      '109',
      'skyscraper',
      'candle',
      'act',
      'lattice',
      'porttower',
      'clocktower',
      'glob-tower',
      'glass',
      'kannon',
      'volcano',
    ].includes(kind),
  })),
);
export const landmarksFor = (city) =>
  LANDMARKS.map((s, index) => ({ ...s, index })).filter((s) => s.city === city);

export function landmarkArtCell(site) {
  const art = LANDMARK_ART.get(`${site.city}/${site.name}`);
  if (!art)
    throw new Error(`Missing landmark artwork: ${site.city}/${site.name}`);
  return art.sheetIndex * 16 + art.cell;
}

export function createLandmarkSprites(sheets) {
  return LANDMARKS.map((site) => {
    const cellIndex = landmarkArtCell(site),
      sheetIndex = Math.floor(cellIndex / 16),
      cell = cellIndex % 16,
      layout = LANDMARK_SHEETS[sheetIndex],
      sheet = sheets?.[sheetIndex];
    if (!sheet?.width || !sheet?.height)
      throw new Error(`Artwork unavailable: ${layout.src}`);
    const canvas = createCanvas(128, 160),
      g = canvas.getContext('2d'),
      width = sheet.width / layout.columns,
      height = sheet.height / layout.rows;
    g.imageSmoothingEnabled = false;
    g.drawImage(
      sheet,
      (cell % layout.columns) * width,
      Math.floor(cell / layout.columns) * height,
      width,
      height,
      0,
      18,
      128,
      128,
    );
    return cropLandmarkSprite(canvas);
  });
}

function cropLandmarkSprite(canvas) {
  const g = canvas.getContext('2d');
  const image = g.getImageData(0, 0, 128, 160);
  let left = 128,
    top = 160,
    right = -1,
    bottom = -1;
  for (let y = 0; y < 160; y++)
    for (let x = 0; x < 128; x++) {
      if (image.data[(y * 128 + x) * 4 + 3] < 128) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  if (right < left) return canvas;
  const cropped = createCanvas(right - left + 3, bottom - top + 3);
  cropped.referenceWidth = 128;
  cropped
    .getContext('2d')
    .drawImage(
      canvas,
      left,
      top,
      right - left + 1,
      bottom - top + 1,
      1,
      1,
      right - left + 1,
      bottom - top + 1,
    );
  return cropped;
}
