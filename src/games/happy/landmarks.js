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

const ART_CELLS = Object.freeze({
  cliffhall: 3,
  bridge: 4,
  garden: 5,
  pagoda: 6,
  ryugu: 7,
  dome: 8,
  metro: 9,
  skyscraper: 10,
  109: 11,
  warehouse: 12,
  porttower: 13,
  torii: 14,
  shrine: 15,
});
export function landmarkArtCell(site) {
  if (site.kind === 'castle')
    return [4, 5].includes(site.variant)
      ? 2
      : [7, 9, 11].includes(site.variant)
        ? 1
        : 0;
  return ART_CELLS[site.kind];
}

export function createLandmarkSprites(palette, sheet) {
  return LANDMARKS.map((site) => {
    const canvas = createCanvas(128, 160),
      g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    const cell = landmarkArtCell(site);
    if (sheet?.width > 0 && sheet?.height > 0 && cell !== undefined) {
      const width = sheet.width / 4,
        height = sheet.height / 4;
      g.drawImage(
        sheet,
        (cell % 4) * width,
        Math.floor(cell / 4) * height,
        width,
        height,
        0,
        18,
        128,
        128,
      );
      return cropLandmarkSprite(canvas);
    }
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
      for (let xx = x; xx < x + w; xx += 5) {
        line(xx, y + 1, xx - 2, y + 4, c === 2 ? 5 : 7);
        rect(xx - 2, y + 5, 3, 1, 1);
      }
      line(x + 3, y - 2, x + w - 3, y - 2, c === 2 ? 6 : 8);
      rect(x - 6, y + 3, 3, 2, c);
      rect(x + w + 3, y + 3, 3, 2, c);
    };
    const windows = (x, y, w, h, c = 10, dx = 7, dy = 8) => {
      for (let yy = y; yy < y + h; yy += dy)
        for (let xx = x; xx < x + w; xx += dx) {
          rect(xx - 1, yy - 1, 5, 6, 1);
          rect(xx, yy, 3, 4, c);
          rect(xx, yy, 1, 3, c === 10 ? 9 : 8);
          rect(xx + 3, yy, 1, 4, 1);
          rect(xx - 1, yy + 4, 5, 1, 7);
        }
    };
    const clipped = (points, draw) => {
      g.save();
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.clip();
      draw();
      g.restore();
    };
    const paving = (x, y, w, h) => {
      rect(x, y, w, h, 7);
      for (let yy = y; yy < y + h; yy += 3) {
        line(x, yy, x + w, yy, 8);
        for (let xx = x + (yy % 2) * 4; xx < x + w; xx += 9)
          rect(xx, yy + 1, 1, 2, 5);
      }
    };
    const pine = (x, y, scale = 1) => {
      line(x, y, x - 3 * scale, y - 26 * scale, 23, 3 * scale);
      for (const [dx, dy, w] of [
        [-5, -21, 21],
        [5, -30, 18],
        [-4, -38, 16],
      ]) {
        line(
          x - 2 * scale,
          y - 14 * scale,
          x + dx * scale,
          y + dy * scale,
          23,
          scale,
        );
        g.fillStyle = palette[30];
        g.beginPath();
        g.ellipse(
          x + dx * scale,
          y + dy * scale,
          w * scale,
          5 * scale,
          -0.05,
          0,
          Math.PI * 2,
        );
        g.fill();
        for (let i = 0; i < 5; i++)
          rect(
            x + (dx - w + 3 + i * 6) * scale,
            y + (dy - 3 + (i % 2)) * scale,
            5 * scale,
            2 * scale,
            31,
          );
        rect(
          x + (dx - w * 0.5) * scale,
          y + (dy + 3) * scale,
          w * scale,
          scale,
          1,
        );
      }
    };
    const water = () => {
      poly(
        [
          [2, 143],
          [18, 137],
          [47, 140],
          [79, 137],
          [108, 139],
          [126, 146],
          [118, 153],
          [9, 153],
        ],
        13,
      );
      for (let y = 141; y < 154; y += 3)
        for (let x = 6 + (y % 3) * 9; x < 122; x += 19)
          rect(x, y, 5 + ((x + y) % 7), 1, (x + y) % 4 ? 10 : 15);
    };
    const shrine = (variant = 0) => {
      const body = ['SHINJUKU', 'SHIZUOKA'].includes(site.city) ? 24 : 23,
        cap = site.city === 'SHIZUOKA' ? 30 : 2;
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
      rect(54, 106, 21, 22, 23);
      for (let x = 56; x < 75; x += 4) rect(x, 107, 1, 19, 1);
      line(64, 105, 64, 128, 28);
      rect(51, 128, 27, 3, 8);
      rect(53, 96, 22, 6, 29);
      for (const x of [18, 107]) {
        rect(x, 124, 3, 22, 8);
        rect(x - 2, 120, 7, 6, 29);
      }
      for (let i = 0; i < 3; i++)
        rect(18 - i * 5, 140 + i * 4, 92 + i * 10, 3, 8);
      for (let x = 29; x < 104; x += 18) {
        line(x, 92, x, 100, 1);
        rect(x - 3, 101, 6, 8, 28);
        rect(x - 2, 102, 2, 6, 29);
        line(x - 3, 109, x + 3, 109, 1);
      }
      for (let x = 24; x < 108; x += 12) line(x, 144, x - 3, 150, 7);
      for (let x = 30; x < 101; x += 18) {
        rect(x, 92, 5, 2, 8);
        rect(x + 1, 94, 3, 3, 23);
        line(x - 2, 114, x + 7, 114, 28);
      }
      line(38, 103, 89, 103, 28, 2);
      for (let x = 40; x < 89; x += 12) {
        line(x, 104, x + 2, 108, 9);
        line(x + 2, 108, x, 112, 8);
      }
      if (variant === 3) {
        roof(38, 44, 52, 2);
        rect(47, 49, 34, 14, 28);
        roof(44, 29, 40, 2);
        rect(54, 33, 21, 10, 29);
      }
    };
    const masonry = (points, color = 7) => {
      g.save();
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.clip();
      rect(0, 0, 128, 160, color);
      for (let y = 108; y < 152; y += 5)
        for (let x = -8 + (Math.floor(y / 5) % 2) * 6; x < 130; x += 11) {
          line(x, y, x + 10, y, 1);
          line(x, y, x, y + 4, 4);
          line(x + 1, y + 1, x + 7, y + 1, (x + y) % 3 ? 8 : 6);
        }
      g.restore();
    };
    const castle = (variant) => {
      const spec = [
        [3, 9, 2],
        [2, 9, 2],
        [2, 9, 2],
        [3, 9, 2],
        [5, 9, 30],
        [5, 9, 30],
        [5, 9, 2],
        [3, 1, 2],
        [4, 9, 2],
        [4, 1, 2],
        [4, 9, 2],
        [4, 1, 2],
      ][variant % 12];
      const [levels, plaster, tiles] = spec;
      const keep = (cx, base, width, floors, step, body = plaster) => {
        masonry([
          [cx - width / 2 - 7, base + 21],
          [cx + width / 2 + 9, base + 21],
          [cx + width / 2 + 3, base - 2],
          [cx - width / 2, base - 2],
        ]);
        for (let level = 0; level < floors; level++) {
          const w = width - level * (width / (floors + 2)),
            x = cx - w / 2,
            y = base - level * step,
            side = Math.max(5, w * 0.19);
          poly(
            [
              [x, y - 16],
              [x + w - side, y - 16],
              [x + w, y - 11],
              [x + w, y + 5],
              [x + w - side, y + 9],
              [x, y + 6],
            ],
            1,
          );
          rect(x + 1, y - 14, w - side - 1, 19, body);
          poly(
            [
              [x + w - side, y - 14],
              [x + w - 1, y - 10],
              [x + w - 1, y + 4],
              [x + w - side, y + 7],
            ],
            body === 1 ? 3 : 7,
          );
          rect(x + 1, y + 2, w - side - 1, 3, body === 1 ? 7 : 8);
          if (body !== 1) {
            line(x + 2, y - 13, x + w - side - 2, y - 13, 8);
            for (let xx = x + 4; xx < x + w - side - 2; xx += 6)
              rect(xx, y - 1, 1, 3, 7);
          }
          for (let xx = x + 5; xx < x + w - side - 3; xx += 9) {
            rect(xx, y - 9, 4, 7, 1);
            rect(xx, y - 9, 1, 7, body === 1 ? 8 : 7);
            rect(xx - 1, y - 10, 6, 1, body === 1 ? 9 : 8);
          }
          if (body === 1)
            for (let yy = y - 12; yy < y + 2; yy += 3)
              line(x + 1, yy, x + w - side, yy, 3);
          roof(x - 3, y - 22, w + 6, tiles);
          poly(
            [
              [x + w - side - 3, y - 23],
              [x + w + 6, y - 17],
              [x + w + 9, y - 14],
              [x + w - side, y - 16],
            ],
            tiles === 2 ? 3 : 30,
          );
          line(x - 7, y - 16, x + w + 7, y - 16, 8);
          line(x - 6, y - 14, x + w + 6, y - 14, 1);
          for (let xx = x; xx < x + w; xx += 6)
            line(xx, y - 15, xx - 1, y - 12, tiles === 2 ? 6 : 31);
          if (level < floors - 1 && level % 2 === 0) {
            const centre = x + w * 0.36;
            poly(
              [
                [centre - 12, y - 16],
                [centre, y - 29],
                [centre + 13, y - 16],
              ],
              1,
            );
            poly(
              [
                [centre - 9, y - 17],
                [centre, y - 26],
                [centre + 10, y - 17],
              ],
              body,
            );
            line(centre - 11, y - 17, centre, y - 29, 8);
            line(centre, y - 29, centre + 12, y - 17, 7);
            rect(centre - 2, y - 22, 4, 5, 1);
          }
          for (let xx = x + 1; xx < x + w + 4; xx += 5) {
            line(xx, y - 20, xx + 2, y - 17, tiles === 2 ? 5 : 31);
            rect(xx, y - 16, 3, 1, 1);
          }
        }
        const y = base - (floors - 1) * step - 26;
        const crown = width - (floors - 1) * (width / (floors + 2));
        poly(
          [
            [cx - crown / 2 - 4, y + 10],
            [cx, y - 3],
            [cx + crown / 2 + 4, y + 10],
          ],
          1,
        );
        poly(
          [
            [cx - crown / 2, y + 8],
            [cx, y - 1],
            [cx + crown / 2, y + 8],
          ],
          body,
        );
        line(cx - crown / 2 - 4, y + 10, cx, y - 3, 8);
        line(cx, y - 3, cx + crown / 2 + 4, y + 10, 7);
        rect(cx - 2, y + 3, 4, 5, 1);
        for (const side of [-1, 1]) {
          const x = cx + side * 8;
          poly(
            [
              [x - 2, y + 4],
              [x + 2, y + 4],
              [x + side * 4, y - 3],
              [x + side * 6, y - 5],
              [x + side * 6, y - 8],
              [x + side * 2, y - 6],
            ],
            29,
          );
        }
      };
      poly(
        [
          [3, 151],
          [124, 151],
          [114, 142],
          [15, 141],
        ],
        30,
      );
      if ([5, 6, 11].includes(variant)) {
        keep(
          variant === 6 ? 27 : 22,
          132,
          variant === 6 ? 38 : 29,
          variant === 6 ? 3 : 2,
          20,
        );
        keep(106, 133, 29, 2, 20);
        rect(17, 126, 96, 13, plaster);
        roof(15, 121, 99, tiles);
      }
      keep(
        variant === 11 ? 73 : 66,
        125,
        variant === 11 ? 70 : 74,
        levels,
        levels === 3 ? 28 : 22,
      );
      if (variant === 11) keep(25, 132, 35, 3, 22, 1);
      if (variant === 6) keep(112, 135, 20, 2, 14, 9);
      for (const x of [9, 117]) {
        rect(x, 143, 2, 7, 23);
        for (const [dx, dy, w] of [
          [-6, 0, 13],
          [-4, -5, 10],
          [-1, -9, 6],
        ])
          rect(x + dx, 139 + dy, w, 5, 30);
        rect(x - 4, 136, 6, 2, 31);
      }
      for (let i = 0; i < 3; i++) {
        rect(48 - i * 3, 143 + i * 2, 29 + i * 6, 2, 8);
        line(49 - i * 3, 143 + i * 2, 75 + i * 3, 143 + i * 2, 9);
      }
    };
    const pagoda = (levels = 5) => {
      const cap = site.city === 'YAMAGUCHI' ? 30 : 2;
      masonry(
        [
          [19, 150],
          [111, 150],
          [103, 140],
          [27, 140],
        ],
        7,
      );
      for (let i = 0; i < levels; i++) {
        const w = 79 - i * 11,
          y = 132 - i * 23,
          x = 64 - w / 2;
        rect(x + 5, y - 15, w - 10, 18, 1);
        rect(x + 7, y - 13, w - 14, 15, 23);
        for (let xx = x + 10; xx < x + w - 6; xx += 8) {
          rect(xx, y - 13, 2, 17, 28);
          rect(xx + 2, y - 10, 4, 9, 1);
          rect(xx - 1, y - 4, 4, 2, 7);
        }
        roof(x, y - 18, w, cap);
        for (let xx = x - 3; xx < x + w + 4; xx += 5)
          line(xx, y - 15, xx + 2, y - 12, cap === 2 ? 6 : 31);
        line(x + 3, y + 3, x + w - 3, y + 3, 8);
        rect(61, y - 14, 7, 12, 1);
      }
      line(64, 2, 64, 25, 8, 2);
      for (let y = 5; y < 24; y += 3) line(60, y, 68, y, 29);
      rect(62, 0, 5, 3, 29);
      if (site.city === 'YAMAGUCHI') {
        for (const x of [11, 108]) {
          rect(x, 127, 2, 21, 23);
          poly(
            [
              [x - 9, 135],
              [x - 3, 116],
              [x + 3, 112],
              [x + 11, 135],
            ],
            30,
          );
          line(x - 5, 127, x + 6, 127, 31, 2);
        }
      }
    };
    const torii = (stone = false) => {
      const c = stone ? 8 : 24,
        shade = stone ? 6 : 23,
        light = stone ? 9 : 28;
      for (const x of [25, 100]) {
        poly(
          [
            [x - 7, 147],
            [x + 7, 147],
            [x + 5, 137],
            [x - 5, 137],
          ],
          7,
        );
        rect(x - 5, 78, 10, 63, 1);
        rect(x - 3, 79, 6, 61, c);
        rect(x - 3, 80, 2, 58, light);
        rect(x + 2, 81, 2, 60, shade);
        rect(x - 5, 136, 10, 5, 1);
        rect(x - 4, 140, 8, 3, 8);
        if (stone) for (let y = 93; y < 135; y += 16) rect(x - 3, y, 6, 1, 7);
      }
      rect(17, 89, 94, 7, shade);
      rect(17, 89, 94, 3, c);
      rect(17, 89, 94, 1, light);
      poly(
        [
          [8, 67],
          [27, 70],
          [100, 70],
          [120, 66],
          [116, 74],
          [102, 78],
          [25, 78],
          [12, 74],
        ],
        c,
      );
      poly(
        [
          [7, 63],
          [29, 66],
          [99, 66],
          [121, 62],
          [119, 68],
          [100, 72],
          [28, 72],
          [9, 68],
        ],
        stone ? 7 : 1,
      );
      line(12, 64, 30, 67, stone ? 9 : 6);
      line(31, 67, 99, 67, stone ? 9 : 7);
      rect(59, 77, 12, 15, shade);
      rect(61, 79, 8, 10, light);
      rect(62, 80, 6, 8, 1);
      line(31, 99, 94, 99, 28, 2);
      for (const x of [40, 55, 72, 87]) {
        line(x, 99, x + 2, 104, 9);
        line(x + 2, 104, x, 109, 8);
        rect(x - 1, 109, 3, 4, 9);
      }
    };
    const tower = (kind) => {
      paving(36, 145, 57, 7);
      if (kind === 'act') {
        poly(
          [
            [44, 145],
            [44, 37],
            [48, 20],
            [57, 10],
            [73, 10],
            [83, 23],
            [88, 39],
            [88, 145],
          ],
          23,
        );
        poly(
          [
            [47, 145],
            [47, 38],
            [52, 22],
            [61, 13],
            [70, 13],
            [80, 27],
            [84, 41],
            [84, 145],
          ],
          28,
        );
        poly(
          [
            [72, 15],
            [82, 28],
            [86, 42],
            [86, 145],
            [72, 145],
          ],
          25,
        );
        for (let x = 51; x < 81; x += 7) {
          const top = 20 + Math.abs(x - 65) * 0.9;
          rect(x, top, 4, 142 - top, 29);
          rect(x + 3, top, 2, 142 - top, 24);
          for (let y = top + 10; y < 136; y += 7) rect(x, y, 3, 3, 23);
        }
        rect(48, 116, 35, 2, 8);
        rect(49, 137, 32, 7, 1);
        windows(52, 138, 25, 5, 10, 7, 8);
      } else if (kind === 'glass') {
        const body = [
          [45, 145],
          [47, 25],
          [64, 9],
          [82, 24],
          [86, 145],
        ];
        poly(body, 1);
        clipped(body, () => {
          rect(45, 10, 19, 135, 13);
          rect(64, 10, 22, 135, 10);
          poly(
            [
              [48, 26],
              [63, 15],
              [63, 145],
              [57, 145],
            ],
            14,
          );
          poly(
            [
              [65, 14],
              [78, 28],
              [82, 145],
              [73, 145],
            ],
            15,
          );
          for (let y = 26; y < 145; y += 6) line(45, y, 87, y, 8);
          for (let x = 48; x < 87; x += 6)
            line(x, 22, x + 2, 145, x < 64 ? 10 : 13);
          for (let y = 24; y < 135; y += 18) {
            line(48, y, 63, y + 18, 10);
            line(64, y + 18, 81, y, 8);
          }
          for (const y of [42, 54, 64]) {
            rect(47, y, 36, 3, 7);
            rect(49, y, 32, 1, 9);
          }
          rect(49, 137, 31, 8, 1);
        });
        line(64, 10, 64, 145, 9);
        line(48, 25, 46, 145, 8);
        line(81, 25, 85, 145, 7);
        rect(63, 2, 2, 8, 8);
      } else {
        rect(47, 32, 34, 112, 1);
        rect(49, 34, 30, 108, 8);
        rect(39, 66, 50, 8, 8);
        rect(52, 26, 24, 8, 9);
        windows(52, 40, 24, 100, 10, 7, 8);
      }
    };
    switch (site.kind) {
      case 'sunplaza': {
        const front = [
          [19, 145],
          [19, 90],
          [87, 12],
          [91, 145],
        ];
        poly(
          [
            [15, 149],
            [15, 89],
            [89, 6],
            [109, 21],
            [109, 149],
          ],
          1,
        );
        poly(
          [
            [88, 11],
            [105, 23],
            [105, 146],
            [90, 146],
          ],
          7,
        );
        poly(front, 9);
        clipped(front, () => {
          for (let y = 28; y < 143; y += 6) {
            rect(18, y, 73, 2, 8);
            rect(24, y + 2, 60, 2, 13);
            for (let x = 26; x < 84; x += 8) rect(x, y + 2, 2, 2, 10);
          }
          rect(84, 14, 5, 129, 9);
        });
        for (let y = 32; y < 142; y += 6) {
          line(92, y, 104, y + 1, 5);
          rect(96, y + 2, 5, 2, 11);
        }
        line(19, 90, 87, 12, 9, 2);
        rect(10, 112, 69, 35, 1);
        rect(13, 114, 64, 27, 8);
        rect(15, 115, 60, 3, 9);
        for (let x = 18; x < 73; x += 9) {
          rect(x, 121, 6, 15, 13);
          rect(x + 1, 122, 2, 10, 10);
        }
        rect(12, 139, 66, 3, 9);
        paving(5, 146, 110, 6);
        break;
      }
      case 'metro': {
        paving(13, 143, 103, 9);
        rect(20, 79, 88, 65, 1);
        rect(23, 81, 81, 61, 7);
        windows(26, 85, 75, 54, 13, 6, 6);
        rect(57, 88, 16, 53, 3);
        for (const x of [25, 72]) {
          const silhouette = [
            [x, 143],
            [x, 39],
            [x + 5, 33],
            [x + 5, 18],
            [x + 11, 18],
            [x + 11, 7],
            [x + 25, 7],
            [x + 25, 18],
            [x + 31, 18],
            [x + 31, 33],
            [x + 36, 39],
            [x + 36, 143],
          ];
          poly(silhouette, 1);
          clipped(silhouette, () => {
            rect(x + 2, 8, 25, 135, 8);
            rect(x + 27, 19, 8, 124, 6);
            for (let y = 21; y < 143; y += 5) {
              rect(x + 2, y, 32, 1, 9);
              for (let xx = x + 4; xx < x + 32; xx += 6) {
                rect(xx, y + 1, 3, 3, xx < x + 23 ? 13 : 11);
                if ((xx + y) % 4) rect(xx, y + 1, 1, 2, 10);
              }
            }
            for (const xx of [x + 2, x + 13, x + 24]) rect(xx, 19, 2, 124, 9);
            rect(x + 9, 43, 18, 3, 7);
            rect(x + 8, 45, 20, 8, 13);
            for (let xx = x + 9; xx < x + 28; xx += 4) rect(xx, 45, 1, 8, 9);
          });
        }
        rect(20, 133, 88, 4, 8);
        for (let x = 25; x < 106; x += 9) {
          rect(x, 137, 5, 7, 1);
          rect(x, 137, 1, 7, 9);
        }
        break;
      }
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
        for (let x = 49; x < 79; x += 9) rect(x, 45, 6, 10, 9);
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
      case 'skyscraper': {
        const body = [
          [29, 145],
          [36, 34],
          [43, 29],
          [43, 17],
          [84, 17],
          [84, 29],
          [92, 34],
          [100, 145],
        ];
        poly(body, 1);
        clipped(body, () => {
          rect(28, 17, 73, 129, 8);
          poly(
            [
              [78, 18],
              [85, 30],
              [92, 35],
              [100, 145],
              [79, 145],
            ],
            6,
          );
          for (let y = 23; y < 142; y += 5) {
            const half = 22 + Math.max(0, y - 33) * 0.08;
            rect(64 - half, y, half * 2, 1, 9);
            for (let x = 37; x < 96; x += 5) {
              rect(x, y + 1, 3, 3, x < 79 ? 13 : 11);
              if ((x + y) % 3) rect(x, y + 1, 1, 2, 10);
            }
          }
          for (const x of [42, 55, 72, 85]) rect(x, 32, 2, 112, 8);
          rect(59, 31, 9, 113, 7);
          rect(60, 32, 2, 109, 9);
          for (const y of [59, 91, 121]) rect(32, y, 66, 2, 7);
        });
        rect(10, 139, 109, 8, 7);
        rect(14, 139, 100, 2, 9);
        windows(17, 142, 93, 5, 10, 8, 7);
        paving(5, 148, 119, 5);
        break;
      }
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
        water();
        rect(56, 65, 16, 83, 8);
        rect(59, 69, 3, 73, 9);
        rect(68, 68, 3, 76, 6);
        for (let y = 74; y < 139; y += 9) {
          line(57, y, 70, y + 5, 7);
          rect(61, y + 1, 2, 5, 10);
        }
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
        for (let x = 43; x < 85; x += 6) rect(x, 37, 1, 22, 8);
        rect(40, 47, 48, 2, 9);
        rect(42, 59, 44, 2, 7);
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
      case 'farmhouse': {
        const farm = site.kind === 'farmhouse',
          cap = farm ? 23 : 2;
        poly(
          [
            [12, 143],
            [12, 107],
            [22, 101],
            [115, 106],
            [119, 143],
          ],
          1,
        );
        poly(
          [
            [104, 108],
            [115, 110],
            [115, 140],
            [104, 143],
          ],
          6,
        );
        rect(15, 109, 89, 30, 9);
        rect(15, 131, 89, 8, 23);
        for (let x = 20; x < 105; x += 12) {
          rect(x, 109, 3, 32, 23);
          rect(x + 1, 110, 1, 27, 28);
          rect(x + 3, 113, 8, 18, 7);
          for (let xx = x + 4; xx < x + 11; xx += 3) rect(xx, 114, 1, 16, 1);
          line(x + 3, 121, x + 10, 121, 23);
        }
        rect(52, 113, 20, 25, 1);
        for (let x = 55; x < 70; x += 4) rect(x, 114, 1, 23, 24);
        rect(9, 139, 109, 4, 8);
        line(13, 142, 114, 142, 1);
        roof(12, 99, 104, cap);
        if (farm) {
          poly(
            [
              [11, 100],
              [61, 41],
              [67, 41],
              [117, 100],
            ],
            1,
          );
          poly(
            [
              [17, 97],
              [62, 45],
              [66, 45],
              [111, 97],
            ],
            23,
          );
          poly(
            [
              [63, 45],
              [66, 45],
              [111, 97],
              [76, 97],
            ],
            24,
          );
          for (let y = 54; y < 97; y += 5) {
            const half = (y - 45) * 0.85;
            line(64 - half, y, 64 + half, y, y % 3 ? 25 : 28);
            for (let x = 64 - half + 3; x < 64 + half; x += 8)
              line(x, y, x + 2, y + 3, 23);
          }
          rect(58, 39, 14, 5, 23);
          rect(60, 40, 9, 1, 28);
          poly(
            [
              [49, 96],
              [64, 75],
              [79, 96],
            ],
            9,
          );
          for (let x = 56; x < 74; x += 4) rect(x, 90, 2, 7, 1);
        } else {
          rect(21, 97, 85, 2, 8);
          if (site.kind === 'palace') {
            roof(42, 86, 42, 2);
            rect(49, 92, 28, 7, 9);
            for (let x = 51; x < 75; x += 6) rect(x, 94, 2, 4, 23);
          } else {
            rect(19, 83, 91, 15, 9);
            for (let x = 23; x < 108; x += 15) rect(x, 86, 10, 9, 1);
            roof(14, 79, 102, 2);
            for (const x of [12, 114]) {
              rect(x, 113, 2, 30, 23);
              roof(x - 3, 109, 8, 2);
            }
          }
        }
        paving(6, 145, 116, 6);
        break;
      }
      case 'watergate': {
        water();
        for (const x of [17, 90]) {
          poly(
            [
              [x, 145],
              [x, 47],
              [x + 5, 42],
              [x + 22, 45],
              [x + 22, 145],
            ],
            1,
          );
          rect(x + 2, 48, 15, 96, 8);
          poly(
            [
              [x + 17, 48],
              [x + 21, 46],
              [x + 21, 143],
              [x + 17, 145],
            ],
            6,
          );
          rect(x + 3, 49, 3, 92, 9);
          for (let y = 72; y < 140; y += 17) line(x + 2, y, x + 17, y, 7);
          rect(x + 8, 72, 5, 65, 3);
          line(x + 9, 74, x + 9, 135, 7);
          rect(x + 2, 43, 18, 5, 9);
        }
        rect(15, 50, 101, 21, 1);
        rect(18, 51, 96, 17, 8);
        rect(22, 55, 88, 9, 13);
        for (let x = 24; x < 108; x += 6) {
          rect(x, 55, 3, 8, 10);
          rect(x + 3, 54, 1, 11, 9);
        }
        rect(19, 66, 94, 2, 7);
        line(18, 51, 114, 51, 9);
        rect(35, 74, 59, 3, 7);
        for (let x = 39; x < 92; x += 6) line(x, 74, x, 129, 6);
        rect(30, 135, 69, 4, 13);
        for (let x = 24; x < 111; x += 15) rect(x, 147, 10, 1, 9);
        break;
      }
      case 'garden': {
        water();
        poly(
          [
            [3, 135],
            [16, 128],
            [43, 132],
            [61, 130],
            [91, 127],
            [122, 134],
            [117, 141],
            [9, 141],
          ],
          30,
        );
        poly(
          [
            [7, 135],
            [35, 132],
            [60, 136],
            [72, 131],
            [111, 134],
            [117, 137],
            [94, 139],
            [37, 137],
          ],
          31,
        );
        if (site.variant === 3) {
          poly(
            [
              [36, 132],
              [41, 117],
              [56, 91],
              [67, 85],
              [79, 101],
              [94, 133],
            ],
            30,
          );
          poly(
            [
              [56, 108],
              [67, 89],
              [77, 106],
              [81, 119],
              [69, 116],
            ],
            31,
          );
          for (let y = 109; y < 133; y += 5)
            line(42 + (133 - y) * 0.4, y, 89 - (133 - y) * 0.3, y, 31);
        } else {
          rect(44, 116, 43, 17, 23);
          rect(48, 119, 35, 10, 1);
          for (const x of [49, 59, 71, 81]) rect(x, 117, 2, 17, 28);
          roof(39, 108, 53, 2);
          line(46, 127, 85, 127, 8);
        }
        pine(18, 137, 0.6);
        pine(108, 135, 0.55);
        for (const [x, y, w] of [
          [8, 138, 11],
          [31, 140, 8],
          [91, 139, 13],
          [111, 143, 9],
        ]) {
          poly(
            [
              [x, y],
              [x + 2, y - 4],
              [x + w - 3, y - 5],
              [x + w, y],
              [x + w - 1, y + 2],
            ],
            6,
          );
          line(x + 3, y - 3, x + w - 4, y - 4, 8);
        }
        line(45, 141, 84, 141, 8, 2);
        line(49, 139, 81, 139, 28);
        if (site.variant === 1)
          for (let x = 7; x < 119; x += 13) {
            rect(x, 124, 2, 11, 23);
            g.fillStyle = palette[21];
            g.beginPath();
            g.ellipse(x + 1, 122, 6, 3, 0, 0, Math.PI * 2);
            g.fill();
            rect(x - 1, 119, 4, 2, 22);
          }
        break;
      }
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
          poly(
            [
              [x + w - 12, y - 14],
              [x + w, y - 10],
              [x + w, y + 9],
              [x + w - 12, y + 10],
            ],
            28,
          );
          windows(x + 6, y - 9, w - 10, 12, 1, 13, 12);
          roof(x - 4, y - 20, w + 8, 2);
          line(x + 2, y + 5, x + w - 1, y + 5, 23);
          for (let xx = x + 3; xx < x + w - 3; xx += 6)
            rect(xx, y + 2, 1, 5, 23);
          line(x + 3, y + 7, x + w - 2, y + 7, 8);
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
        for (let y = 143; y < 152; y += 3)
          rect(43 + (y % 3) * 4, y, 35 - (y - 143) * 2, 1, 28);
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
        for (let x = 46; x < 81; x += 7) rect(x, 45, 3, 7, 1);
        break;
      }
      case 'porttower': {
        rect(31, 138, 67, 11, 7);
        rect(35, 140, 59, 5, 8);
        const radius = (y) => 13 + ((y - 84) / 58) ** 2 * 16;
        for (let i = 0; i < 12; i++) {
          const phase = (i * Math.PI) / 6;
          let previous;
          for (let y = 34; y <= 139; y += 4) {
            const r = radius(y),
              angle = phase + ((y - 34) / 105) * 0.9,
              x = 64 + Math.cos(angle) * r;
            if (previous)
              line(
                previous[0],
                previous[1],
                x,
                y,
                Math.sin(angle) > 0 ? 28 : 18,
                1,
              );
            previous = [x, y];
          }
        }
        for (let y = 39; y < 138; y += 13)
          line(64 - radius(y), y, 64 + radius(y), y, 18);
        rect(35, 12, 58, 24, 18);
        rect(38, 13, 52, 3, 28);
        rect(37, 18, 54, 7, 1);
        rect(37, 28, 54, 4, 28);
        for (let x = 40; x < 90; x += 6) rect(x, 19, 4, 5, 10);
        rect(41, 8, 46, 4, 28);
        line(45, 7, 83, 7, 9);
        rect(42, 138, 45, 3, 18);
        break;
      }
      case 'sails': {
        rect(6, 137, 117, 11, 7);
        poly(
          [
            [9, 131],
            [102, 131],
            [119, 139],
            [20, 145],
          ],
          9,
        );
        rect(19, 128, 89, 9, 13);
        for (let x = 23; x < 106; x += 7) rect(x, 129, 4, 7, 10);
        const sail = (left, tip, right, high) => {
          const at = (u, v) => ({
            x: left + (right - left) * u,
            y: 135 - high * Math.sin(Math.PI * u) * (0.3 + 0.7 * v),
          });
          for (let v = 0.1; v <= 1.01; v += 0.15) {
            let last = at(0, v);
            for (let u = 0.05; u <= 1.01; u += 0.05) {
              const p = at(u, v);
              line(last.x, last.y, p.x, p.y, v > 0.95 ? 9 : 8);
              last = p;
            }
          }
          for (let u = 0.06; u < 1; u += 0.095) {
            const p = at(u, 1);
            line(left, 135, p.x, p.y, 9);
            line(p.x, p.y, right, 135, 8);
          }
          line(tip, 135, tip, 135 - high, 9, 2);
        };
        sail(5, 51, 95, 48);
        sail(40, 85, 124, 66);
        line(10, 136, 121, 136, 9, 2);
        break;
      }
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
          const x = 6 + (i * 116) / n,
            w = 116 / n,
            rise = site.variant === 5 ? (i === 0 || i === 4 ? 10 : 19) : 32;
          for (let j = 0; j < 10; j++) {
            const u = j / 10,
              v = (j + 1) / 10,
              y = 140 - rise * 4 * u * (1 - u),
              yy = 140 - rise * 4 * v * (1 - v);
            line(x + w * u, y, x + w * v, yy, 23, 5);
            line(x + w * u, y - 2, x + w * v, yy - 2, 28, 2);
            line(x + w * u, y + 2, x + w * v, yy + 2, 8);
            line(x + w * u, y - 3, x + w * u, y - 7, 7);
            line(x + w * u, y - 7, x + w * v, yy - 7, 29);
            if (j % 2 === 0) line(x + w * u, y + 2, x + w * v, yy + 6, 7);
          }
          masonry(
            [
              [x - 2, 149],
              [x + 4, 149],
              [x + 3, 140],
              [x - 1, 140],
            ],
            7,
          );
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
        paving(10, 144, 108, 8);
        rect(19, 98, 90, 46, 24);
        rect(21, 100, 4, 41, 28);
        rect(103, 100, 4, 41, 23);
        rect(40, 112, 49, 32, 1);
        g.fillStyle = palette[9];
        g.beginPath();
        g.ellipse(64, 125, 20, 22, 0, Math.PI, 0);
        g.fill();
        rect(46, 126, 36, 19, 1);
        roof(13, 86, 102, 24);
        rect(24, 97, 78, 3, 9);
        rect(35, 61, 58, 26, 24);
        windows(41, 68, 48, 15, 9, 11, 10);
        roof(26, 48, 76, 24);
        rect(55, 67, 18, 9, 23);
        for (let x = 29; x < 102; x += 10) {
          rect(x, 99, 2, 8, 9);
          rect(x + 3, 100, 4, 3, 28);
        }
        for (let y = 107; y < 142; y += 7) {
          line(27, y, 39, y, 23);
          line(89, y, 102, y, 23);
        }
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
        roof(9, 94, 110, 24);
        for (let x = 11; x < 117; x += 5) {
          line(x, 93, x - 2, 98, 28);
          rect(x - 2, 99, 3, 1, 9);
        }
        rect(47, 111, 35, 29, 1);
        for (let x = 50; x < 81; x += 5) rect(x, 113, 1, 25, 24);
        rect(17, 138, 94, 3, 23);
        paving(9, 145, 110, 7);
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
