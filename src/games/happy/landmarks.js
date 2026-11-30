import { createCanvas } from './canvas.js';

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
  ATSUGI: [
    ['IIYAMA KANNON', 'shrine', 4, 800],
    ['AYUMI BRIDGE', 'bridge', 1, 1200],
  ],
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
      'glob-tower',
      'glass',
      'kannon',
      'volcano',
    ].includes(kind),
  })),
);
export const landmarksFor = (city) =>
  LANDMARKS.map((s, index) => ({ ...s, index })).filter((s) => s.city === city);

export function createLandmarkSprites(palette, text) {
  return LANDMARKS.map((site) => {
    const canvas = createCanvas(128, 160),
      g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    const rect = (x, y, w, h, c) => {
      g.fillStyle = palette[c];
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const poly = (points, c) => {
      g.fillStyle = palette[c];
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
    };
    const line = (x1, y1, x2, y2, c, w = 1) => {
      g.strokeStyle = palette[c];
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    };
    const roof = (x, y, w, c = 2) => {
      poly(
        [
          [x - 7, y + 8],
          [x + w + 7, y + 8],
          [x + w - 2, y],
          [x + 2, y],
        ],
        1,
      );
      poly(
        [
          [x - 5, y + 5],
          [x + w + 5, y + 5],
          [x + w - 2, y - 2],
          [x + 2, y - 2],
        ],
        c,
      );
      line(x - 5, y + 5, x + w + 5, y + 5, 8);
    };
    const windows = (x, y, w, h, c = 10, dx = 7, dy = 8) => {
      for (let yy = y; yy < y + h; yy += dy)
        for (let xx = x; xx < x + w; xx += dx) {
          rect(xx, yy, 3, 4, c);
          rect(xx + 3, yy, 1, 4, 1);
        }
    };
    const water = () => {
      rect(2, 140, 124, 13, 13);
      for (let i = 0; i < 7; i++)
        rect(4 + i * 17, 144 + (i % 3) * 3, 11, 1, 10);
    };
    const shrine = (variant = 0) => {
      const body = [28, 23, 23, 28, 23, 28][variant % 6],
        cap = variant === 4 ? 31 : variant === 5 ? 29 : variant === 2 ? 2 : 28;
      rect(18, 91, 92, 54, 1);
      rect(21, 94, 86, 45, body);
      rect(24, 98, 80, 28, 9);
      for (const x of [25, 43, 61, 79, 97]) {
        rect(x, 94, 4, 48, body);
        rect(x + 1, 95, 1, 45, 29);
      }
      roof(18, 80, 92, cap);
      roof(35, 66, 58, cap);
      rect(49, 102, 31, 30, 1);
      rect(52, 105, 25, 22, 7);
      rect(53, 96, 22, 6, 29);
      for (const x of [18, 107]) {
        rect(x, 124, 3, 22, 8);
        rect(x - 2, 120, 7, 6, 29);
      }
      for (let i = 0; i < 3; i++)
        rect(18 - i * 5, 140 + i * 4, 92 + i * 10, 3, 8);
      if (variant === 3) {
        roof(38, 44, 52, 2);
        rect(47, 49, 34, 14, 28);
        roof(44, 29, 40, 2);
        rect(54, 33, 21, 10, 29);
      }
    };
    const castle = (variant) => {
      const dark = [7, 9, 9, 9, 9, 9, 9, 1, 9, 23, 9, 1][variant % 12],
        levels = [4, 3, 2, 3, 5, 5, 5, 4, 5, 5, 4, 5][variant % 12],
        cap = [2, 2, 2, 2, 31, 31, 8, 2, 2, 2, 2, 2][variant % 12];
      poly(
        [
          [17, 148],
          [111, 148],
          [104, 126],
          [24, 126],
        ],
        7,
      );
      for (let yy = 130; yy < 148; yy += 5)
        for (let xx = 20; xx < 109; xx += 11)
          rect(xx + (yy % 2) * 3, yy, 8, 1, 8);
      for (let level = 0; level < levels; level++) {
        const w = 78 - level * 11,
          x = 64 - w / 2,
          y = 119 - level * 21;
        rect(x, y - 10, w, 23, 1);
        rect(x + 2, y - 8, w - 4, 20, dark);
        roof(x - 1, y - 15, w + 2, cap);
        windows(x + 7, y - 4, w - 12, 5, dark === 1 ? 29 : 1, 12, 8);
        poly(
          [
            [x + 5, y - 9],
            [x + 18, y - 18],
            [x + 31, y - 9],
          ],
          9,
        );
      }
      if ([5, 6, 11].includes(variant))
        for (const x of [8, 93]) {
          rect(x, 113, 27, 24, dark);
          roof(x, 105, 27, cap);
          windows(x + 5, 118, 20, 5, 1, 10);
        }
      const top = 119 - (levels - 1) * 21 - 18;
      rect(57, top - 5, 2, 6, 29);
      rect(69, top - 5, 2, 6, 29);
      rect(56, top - 7, 4, 2, 29);
      rect(68, top - 7, 4, 2, 29);
    };
    const pagoda = (levels = 5, cap = 2) => {
      for (let i = 0; i < levels; i++) {
        const w = 75 - i * 10,
          y = 131 - i * 23;
        rect(64 - w / 2, y - 10, w, 18, 23);
        rect(58, y - 9, 12, 17, 1);
        roof(64 - w / 2, y - 15, w, cap);
      }
      line(64, 6, 64, 31, 29, 2);
      for (let y = 10; y < 30; y += 4) rect(59, y, 10, 1, 29);
      rect(21, 143, 86, 7, 8);
    };
    const torii = (stone = false) => {
      const c = stone ? 8 : 28;
      rect(22, 78, 8, 69, 1);
      rect(98, 78, 8, 69, 1);
      rect(24, 79, 5, 66, c);
      rect(99, 79, 5, 66, c);
      rect(17, 88, 94, 7, c);
      poly(
        [
          [9, 68],
          [119, 68],
          [110, 77],
          [18, 77],
        ],
        c,
      );
      poly(
        [
          [7, 65],
          [121, 65],
          [115, 71],
          [13, 71],
        ],
        1,
      );
      rect(59, 77, 12, 15, 29);
      rect(61, 79, 8, 11, 1);
    };
    const tower = (kind) => {
      rect(47, 32, 34, 112, 1);
      rect(49, 34, 30, 108, kind === 'act' ? 29 : 8);
      if (kind === 'act') {
        poly(
          [
            [49, 35],
            [51, 21],
            [64, 12],
            [77, 21],
            [79, 35],
          ],
          28,
        );
        rect(55, 36, 18, 102, 29);
        windows(56, 40, 16, 90, 28, 6, 7);
      } else if (kind === 'glass') {
        poly(
          [
            [48, 35],
            [64, 5],
            [80, 35],
          ],
          10,
        );
        rect(53, 36, 22, 104, 13);
        windows(54, 42, 20, 96, 10, 6, 7);
        line(64, 7, 64, 145, 8);
      } else {
        rect(39, 66, 50, 8, 8);
        rect(52, 26, 24, 8, 9);
        windows(52, 40, 24, 100, 10, 7, 8);
      }
      rect(34, 144, 60, 8, 7);
    };
    switch (site.kind) {
      case 'sunplaza':
        poly(
          [
            [30, 150],
            [94, 150],
            [94, 12],
            [30, 71],
          ],
          1,
        );
        poly(
          [
            [34, 146],
            [90, 146],
            [90, 17],
            [34, 74],
          ],
          9,
        );
        for (let y = 67; y < 144; y += 7) rect(40, y, 43, 3, 10);
        poly(
          [
            [34, 74],
            [90, 17],
            [90, 64],
          ],
          8,
        );
        rect(39, 137, 43, 10, 1);
        break;
      case 'metro':
        for (const x of [25, 70]) {
          rect(x, 25, 32, 123, 1);
          rect(x + 2, 28, 28, 117, 8);
          rect(x + 7, 12, 18, 16, 8);
          rect(x + 11, 6, 10, 8, 7);
          windows(x + 5, 34, 23, 103, 10, 7, 8);
        }
        rect(18, 139, 94, 11, 7);
        break;
      case '109':
        poly(
          [
            [35, 149],
            [94, 149],
            [90, 39],
            [83, 27],
            [44, 27],
            [36, 39],
          ],
          8,
        );
        rect(42, 37, 45, 106, 7);
        windows(45, 66, 41, 75, 10, 8, 9);
        rect(44, 41, 41, 18, 20);
        text(g, '109', 49, 46, 9, 2);
        break;
      case 'dog':
        rect(35, 132, 58, 17, 7);
        rect(40, 113, 48, 19, 8);
        poly(
          [
            [47, 114],
            [48, 95],
            [56, 89],
            [55, 75],
            [62, 65],
            [70, 67],
            [74, 79],
            [72, 92],
            [80, 108],
            [77, 116],
          ],
          23,
        );
        rect(62, 72, 3, 3, 1);
        poly(
          [
            [57, 71],
            [57, 59],
            [64, 66],
          ],
          23,
        );
        poly(
          [
            [68, 70],
            [74, 59],
            [75, 75],
          ],
          23,
        );
        line(48, 103, 40, 97, 23, 4);
        break;
      case 'skyscraper':
        poly(
          [
            [29, 149],
            [99, 149],
            [91, 30],
            [84, 25],
            [84, 16],
            [44, 16],
            [44, 25],
            [37, 30],
          ],
          1,
        );
        poly(
          [
            [33, 146],
            [95, 146],
            [87, 32],
            [41, 32],
          ],
          8,
        );
        rect(46, 19, 35, 12, 8);
        windows(41, 39, 48, 100, 10, 7, 7);
        rect(59, 33, 9, 109, 7);
        break;
      case 'act':
      case 'glass':
        tower(site.kind);
        break;
      case 'warehouse':
        for (const x of [8, 66]) {
          rect(x, 87, 53, 59, 1);
          rect(x + 2, 90, 49, 54, 28);
          roof(x, 82, 53, 23);
          for (let yy = 96; yy < 142; yy += 8) {
            for (let xx = x + 5; xx < x + 48; xx += 9)
              rect(xx + (yy % 3), yy, 6, 1, 23);
          }
          windows(x + 7, 96, 40, 43, 29, 12, 15);
        }
        break;
      case 'candle':
        rect(56, 65, 16, 83, 8);
        rect(59, 69, 3, 73, 9);
        poly(
          [
            [40, 64],
            [88, 64],
            [80, 34],
            [48, 34],
          ],
          9,
        );
        rect(39, 49, 50, 10, 13);
        rect(43, 37, 42, 7, 10);
        rect(48, 29, 32, 6, 7);
        rect(61, 11, 5, 18, 8);
        rect(40, 145, 48, 6, 7);
        break;
      case 'torii':
        torii(site.variant === 1);
        break;
      case 'shrine':
        shrine(site.variant);
        break;
      case 'castle':
        castle(site.variant);
        break;
      case 'checkpoint':
      case 'palace':
      case 'farmhouse':
        rect(12, 107, 104, 38, 23);
        rect(18, 110, 92, 31, 9);
        for (let x = 23; x < 108; x += 12) {
          rect(x, 111, 3, 29, 23);
          rect(x + 3, 114, 7, 21, 7);
        }
        roof(12, 91, 104, site.kind === 'farmhouse' ? 23 : 2);
        if (site.kind === 'farmhouse')
          poly(
            [
              [25, 92],
              [64, 42],
              [103, 92],
            ],
            23,
          );
        else roof(35, 77, 58, 2);
        rect(6, 145, 116, 5, 7);
        break;
      case 'watergate':
        for (const x of [20, 88]) {
          rect(x, 47, 20, 101, 8);
          rect(x + 3, 53, 14, 91, 7);
          rect(x + 2, 43, 16, 6, 9);
        }
        rect(18, 49, 92, 17, 8);
        rect(22, 53, 84, 9, 13);
        windows(23, 54, 82, 6, 10, 6, 9);
        water();
        break;
      case 'garden':
        water();
        rect(5, 134, 118, 6, 31);
        for (const x of [18, 104]) {
          rect(x, 103, 3, 31, 23);
          poly(
            [
              [x - 14, 111],
              [x - 3, 80],
              [x + 3, 72],
              [x + 14, 111],
            ],
            31,
          );
          poly(
            [
              [x - 12, 121],
              [x, 91],
              [x + 12, 121],
            ],
            30,
          );
        }
        rect(41, 113, 50, 21, 23);
        roof(38, 105, 56, 2);
        if (site.variant === 3)
          poly(
            [
              [38, 126],
              [64, 85],
              [91, 126],
            ],
            30,
          );
        if (site.variant === 1)
          for (let x = 7; x < 117; x += 11) {
            rect(x, 119, 2, 13, 23);
            rect(x - 3, 117, 11, 5, 21);
          }
        break;
      case 'pagoda':
        pagoda(site.variant);
        break;
      case 'gold':
        water();
        for (let i = 0; i < 3; i++) {
          const w = 83 - i * 15,
            x = 64 - w / 2,
            y = 125 - i * 25;
          rect(x, y - 14, w, 24, 29);
          windows(x + 6, y - 9, w - 10, 12, 1, 13, 12);
          roof(x - 4, y - 20, w + 8, 2);
        }
        rect(62, 33, 4, 10, 29);
        poly(
          [
            [62, 33],
            [52, 28],
            [60, 29],
            [66, 24],
            [72, 30],
            [80, 29],
            [66, 35],
          ],
          29,
        );
        break;
      case 'lattice': {
        const green = site.variant ? 31 : 8;
        line(64, 8, 64, 34, green, 3);
        poly(
          [
            [61, 34],
            [67, 34],
            [105, 147],
            [94, 147],
            [64, 56],
            [34, 147],
            [23, 147],
          ],
          green,
        );
        for (let y = 50; y < 142; y += 15) {
          const w = (y - 30) * 0.61;
          line(64 - w / 2, y, 64 + w / 2, y, green, 3);
          line(64 - w / 2, y, 64 + (w + 9) / 2, y + 15, green, 2);
          line(64 + w / 2, y, 64 - (w + 9) / 2, y + 15, green, 2);
        }
        rect(39, 42, 50, 15, 1);
        rect(41, 44, 46, 10, 29);
        if (site.variant) text(g, 'OSAKA', 48, 46, 1);
        break;
      }
      case 'porttower':
        for (let y = 27; y < 143; y += 5) {
          const w = 27 + ((y - 82) / 60) ** 2 * 36;
          rect(64 - w / 2, y, w, 3, 28);
          for (const side of [-1, 1])
            line(64 + (side * w) / 2, y, 64 - (side * w) / 2, y + 5, 28);
        }
        rect(34, 16, 60, 15, 28);
        rect(38, 20, 52, 6, 29);
        rect(39, 142, 50, 6, 7);
        break;
      case 'sails':
        rect(7, 135, 115, 13, 9);
        for (const [base, tip] of [
          [12, 49],
          [55, 94],
        ]) {
          poly(
            [
              [base, 136],
              [tip, 39],
              [tip + 20, 136],
            ],
            9,
          );
          for (let i = 1; i < 6; i++) line(tip, 39, base + i * 11, 136, 8);
        }
        break;
      case 'cliffhall':
        for (let x = 23; x < 108; x += 12) {
          rect(x, 104, 4, 43, 23);
          line(x, 141, x + 13, 104, 23, 2);
        }
        rect(17, 86, 94, 30, 23);
        rect(23, 89, 82, 21, 9);
        windows(27, 92, 73, 15, 1, 13, 12);
        roof(12, 73, 104, 2);
        roof(30, 61, 68, 2);
        poly(
          [
            [10, 148],
            [117, 148],
            [97, 134],
            [32, 136],
          ],
          7,
        );
        break;
      case 'bridge': {
        water();
        const n = site.variant === 5 ? 5 : 1;
        for (let i = 0; i < n; i++) {
          const x = 8 + (i * 112) / n,
            w = 112 / n;
          g.strokeStyle = palette[site.variant === 5 ? 23 : 8];
          g.lineWidth = 6;
          g.beginPath();
          g.moveTo(x, 140);
          g.quadraticCurveTo(
            x + w / 2,
            site.variant === 5 ? 100 : 73,
            x + w,
            140,
          );
          g.stroke();
          for (let j = 1; j < 5; j++) {
            const u = j / 5,
              y = 140 - (site.variant === 5 ? 20 : 34) * 4 * u * (1 - u);
            line(x + w * u, y, x + w * u, 143, 7, 2);
          }
        }
        break;
      }
      case 'floating':
        water();
        rect(43, 108, 45, 31, 23);
        rect(47, 112, 36, 24, 9);
        roof(35, 94, 60, 2);
        for (let x = 46; x < 91; x += 9) rect(x, 131, 3, 17, 23);
        for (let x = 5; x < 45; x += 8) rect(x, 135, 8, 3, 8);
        break;
      case 'lantern':
        poly(
          [
            [36, 149],
            [92, 149],
            [84, 123],
            [44, 123],
          ],
          7,
        );
        rect(49, 85, 30, 40, 8);
        rect(44, 65, 40, 25, 8);
        rect(50, 69, 28, 17, 29);
        rect(55, 69, 3, 17, 1);
        rect(70, 69, 3, 17, 1);
        roof(39, 56, 50, 7);
        rect(60, 46, 8, 10, 8);
        break;
      case 'dome':
        rect(18, 102, 91, 45, 7);
        rect(24, 107, 79, 36, 23);
        for (let x = 30; x < 103; x += 14) rect(x, 112, 7, 16, 1);
        rect(49, 80, 34, 25, 7);
        for (let x = 53; x < 80; x += 10) rect(x, 84, 4, 17, 1);
        g.strokeStyle = palette[7];
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(66, 79, 17, 24, 0, Math.PI, 0);
        g.stroke();
        for (const x of [55, 65, 76]) {
          line(66, 55, x, 79, 7, 2);
          line(x, 79, x, 84, 7, 2);
        }
        line(48, 79, 84, 79, 7, 2);
        rect(20, 99, 8, 7, 7);
        rect(93, 99, 12, 7, 7);
        break;
      case 'church':
        poly(
          [
            [13, 146],
            [16, 100],
            [53, 51],
            [56, 147],
          ],
          9,
        );
        poly(
          [
            [57, 147],
            [81, 39],
            [109, 105],
            [115, 147],
          ],
          8,
        );
        rect(57, 112, 13, 35, 13);
        windows(29, 104, 13, 35, 10, 7, 9);
        for (const [x, y] of [
          [53, 24],
          [81, 10],
        ]) {
          rect(x - 1, y, 3, 33, 9);
          rect(x - 8, y + 7, 17, 3, 9);
        }
        break;
      case 'glob-tower':
        rect(58, 51, 12, 96, 8);
        rect(61, 52, 3, 91, 9);
        g.fillStyle = palette[8];
        g.beginPath();
        g.ellipse(64, 47, 22, 15, 0, 0, Math.PI * 2);
        g.fill();
        rect(43, 41, 42, 9, 10);
        rect(48, 32, 31, 5, 9);
        rect(62, 15, 3, 17, 8);
        break;
      case 'ryugu':
        rect(19, 98, 90, 46, 28);
        rect(40, 112, 49, 32, 1);
        g.fillStyle = palette[9];
        g.beginPath();
        g.ellipse(64, 125, 20, 22, 0, Math.PI, 0);
        g.fill();
        rect(46, 126, 36, 19, 1);
        roof(13, 86, 102, 28);
        rect(35, 61, 58, 26, 28);
        windows(41, 68, 48, 15, 9, 11, 10);
        roof(26, 48, 76, 28);
        if (site.variant) text(g, 'SHURI', 47, 67, 29);
        break;
      case 'station':
        rect(9, 111, 110, 34, 31);
        rect(14, 114, 100, 27, 9);
        windows(18, 117, 94, 17, 1, 11, 10);
        roof(7, 101, 114, 2);
        rect(51, 71, 26, 69, 31);
        roof(47, 62, 34, 2);
        rect(62, 52, 4, 11, 8);
        g.fillStyle = palette[9];
        g.beginPath();
        g.arc(64, 85, 8, 0, Math.PI * 2);
        g.fill();
        line(64, 85, 64, 79, 1, 1);
        line(64, 85, 68, 87, 1, 1);
        break;
      case 'kannon':
        poly(
          [
            [41, 144],
            [87, 144],
            [78, 92],
            [76, 64],
            [70, 47],
            [58, 47],
            [52, 66],
            [50, 94],
          ],
          9,
        );
        rect(59, 31, 12, 19, 9);
        poly(
          [
            [57, 32],
            [64, 19],
            [72, 32],
          ],
          8,
        );
        line(59, 58, 70, 89, 8, 3);
        line(74, 67, 60, 91, 8, 3);
        line(64, 98, 55, 141, 8, 2);
        rect(31, 145, 66, 7, 7);
        break;
      case 'volcano':
        poly(
          [
            [0, 150],
            [20, 119],
            [41, 75],
            [54, 58],
            [66, 72],
            [79, 66],
            [107, 123],
            [128, 150],
          ],
          7,
        );
        poly(
          [
            [9, 150],
            [41, 88],
            [56, 73],
            [66, 94],
            [79, 81],
            [115, 150],
          ],
          4,
        );
        poly(
          [
            [39, 109],
            [54, 72],
            [65, 93],
            [77, 83],
            [86, 112],
            [68, 104],
            [54, 113],
          ],
          8,
        );
        for (let i = 0; i < 7; i++) rect(50 + i * 4, 45 - i * 4, 7, 4, 8);
        break;
      case 'chinese':
        water();
        rect(21, 101, 86, 40, 28);
        rect(27, 105, 74, 32, 9);
        for (const x of [28, 47, 76, 95]) rect(x, 103, 4, 35, 28);
        roof(13, 89, 102, site.variant ? 10 : 31);
        roof(33, 71, 62, site.variant ? 29 : 31);
        rect(52, 105, 25, 31, 29);
        rect(57, 111, 15, 20, 1);
        for (let x = 23; x < 108; x += 13) {
          rect(x, 84, 7, 4, 29);
          rect(x + 2, 80, 3, 4, 20);
        }
        if (!site.variant) {
          rect(53, 52, 22, 18, 28);
          roof(43, 44, 42, 31);
        }
        break;
      case 'okinawan':
        rect(15, 106, 98, 39, 23);
        rect(21, 110, 86, 28, 9);
        roof(9, 94, 110, 28);
        rect(47, 111, 35, 29, 1);
        for (const x of [27, 94]) {
          rect(x - 7, 117, 14, 23, 1);
          rect(x - 3, 122, 6, 12, 23);
          rect(x - 2, 118, 5, 5, 27);
          line(x - 4, 131, x + 4, 126, 23, 3);
        }
        break;
      default:
        shrine();
    }
    if (site.kind !== 'volcano') {
      const width = site.name.length * 6;
      rect((128 - width) / 2 - 2, 151, width + 4, 9, 23);
      text(g, site.name, Math.round((128 - width) / 2), 152, 9);
    }
    return canvas;
  });
}
