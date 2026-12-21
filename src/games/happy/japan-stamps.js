import { prefectures, roadLine } from './road-atlas.js';

export const MUNICIPAL_STAMPS = new Map(
  prefectures.flatMap(({ cities }) => cities.map((city) => [city.name, city])),
);
// Souvenirs for the regional stops without a stamp on the original drive.
// These motifs belong to the album, independent of the roadside scenery.
export const JAPAN_STAMPS = {
  HAKODATE: 'GORYOKAKU',
  SAPPORO: 'CLOCK TOWER',
  ASAHIKAWA: 'ASAHI BRIDGE',
  WAKKANAI: 'NORTH DOME',
  FUKUSHIMA: 'MOMO',
  SENDAI: 'TANABATA',
  YAMAGATA: 'SAKURANBO',
  AKITA: 'KANTO MATSURI',
  MORIOKA: 'AKARENGA',
  AOMORI: 'ASPAM',
  CHIBA: 'PORT TOWER',
  MISATO: 'EDOGAWA HANABI',
  KASHIWA: 'KASHIWA LEAF',
  MORIYA: 'MILK SOFT CREAM',
  TSUKUBA: 'H-II ROCKET',
  TSUCHIURA: 'LOTUS',
  ISHIOKA: 'SHISHIGASHIRA',
  MITO: 'KAIRAKUEN',
  UTSUNOMIYA: 'GYOZA',
  MAEBASHI: 'ROSE GARDEN',
  SAITAMA: 'OMIYA BONSAI',
  TOKYO: 'TOKYO TOWER',
  KOFU: 'BUDO',
  NAGANO: 'ZENKOJI',
  NIIGATA: 'BANDAI BRIDGE',
  TOYAMA: 'TATEYAMA',
  GIFU: 'UKAI',
  FUKUI: 'DINOSAUR',
  KANAZAWA: 'TSUZUMIMON',
  TSU: 'ISE BAY',
  WAKAYAMA: 'MIKAN',
  NARA: 'NARA PARK',
  TOTTORI: 'SAND DUNES',
  MATSUE: 'MATSUE CASTLE',
  IMABARI: 'KURUSHIMA',
  TAKAMATSU: 'SANUKI UDON',
  TOKUSHIMA: 'AWA ODORI',
  KOCHI: 'HARIMAYABASHI',
  MATSUYAMA: 'DOGO ONSEN',
  OITA: 'TAKASAKIYAMA',
  MIYAZAKI: 'AOSHIMA',
  SAGA: 'SAGA BALLOON',
  NAGASAKI: 'MEGANE BRIDGE',
  NAGO: 'PINEAPPLE',
  OKINAWA: 'KOZA ROCK',
};

const ink = '#241630',
  plum = '#703256',
  red = '#db3e4f',
  pink = '#ff72b3',
  blush = '#ffb8c0',
  cream = '#ffedbc',
  white = '#fff9ed',
  gold = '#ffbd51',
  amber = '#db7132',
  wood = '#a04831',
  green = '#248365',
  lime = '#a7d64b',
  pine = '#18494b',
  mint = '#82efcf',
  aqua = '#339fc4',
  sea = '#345884',
  slate = '#494765',
  violet = '#8e76a8',
  lilac = '#c2c3eb';

// Draw once, on first opening an earned stamp. Two canvas pixels per dot.
export function drawJapanStamp(target, city) {
  const ctx = target.getContext('2d');
  const { round, sqrt, sin, cos, PI } = Math;
  function box(color, x, y, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(2 * round(x), 2 * round(y), 2 * round(w), 2 * round(h));
  }
  function line(color, x, y, u, v, size = 1) {
    const steps = Math.max(1, Math.abs(x - u), Math.abs(y - v));
    for (let i = 0; i <= steps; i++)
      box(
        color,
        x + ((u - x) * i) / steps,
        y + ((v - y) * i) / steps,
        size,
        size,
      );
  }
  function oval(color, x, y, rx, ry = rx) {
    for (let i = -ry; i <= ry; i++) {
      const r = round(rx * sqrt(1 - (i / (ry + 0.25)) ** 2));
      box(color, x - r, y + i, 2 * r + 1);
    }
  }
  function shine(x, y) {
    box(gold, x - 2, y, 5);
    box(gold, x, y - 2, 1, 5);
    box(white, x - 1, y, 3);
  }
  function water() {
    box(sea, 4, 25, 32, 4);
    box(aqua, 2, 25, 36, 2);
    for (let i = 0; i < 11; i++)
      box(i % 3 ? mint : white, 4 + i * 3, 25 + ((i * 5) % 6), 2 + (i % 3));
  }
  function foliage(x, y, r) {
    oval(pine, x, y, r, r - 1);
    oval(green, x, y - 1, r - 1, r - 2);
    box(lime, x - r + 2, y - r + 1, r, 2);
    box(lime, x + 2, y - 1, 2);
  }
  function fruit(x, y, r, shade, base, light) {
    oval(shade, x, y, r);
    oval(base, x - 1, y - 1, r - 1);
    box(light, x - round(r * 0.6), y - round(r * 0.6), round(r * 0.8), 2);
    box(white, x - round(r * 0.6) - 1, y - round(r * 0.6) + 2, 2);
  }
  function roof(y, half, paint) {
    for (let i = 0; i < 5; i++) {
      const w = half + i * 2 - 8;
      box(i === 0 ? lilac : paint, 20 - w, y + i, w * 2 + 1);
      if (i > 1) box(slate, 20 - w, y + i, 4);
    }
    box(ink, 20 - half, y + 5, half * 2 + 1, 2);
    box(gold, 20 - half, y + 5, half * 2 + 1);
    for (const s of [-1, 1]) box(gold, 20 + s * half, y + 3, 1, 3);
  }
  function stoneArches(count, r) {
    water();
    const span = 2 * r * count;
    for (let i = 0; i < span; i++) {
      const d = (i % (2 * r)) - r,
        arc = round(sqrt(r * r - d * d));
      const x = 20 - span / 2 + i;
      box(slate, x, 21 - r, 1, r + 4 - arc);
      box(lilac, x, 20 - r, 1, r + 3 - arc);
      if (i % 3 !== 0) box(cream, x, 19 - r, 1, r + 2 - arc);
      if (arc > 0) box(aqua, x, 25 + round(arc / 2));
      if (i % 4 === 0) box(cream, x, 15 - r, 1, 4);
    }
    box(white, 20 - span / 2, 16 - r, span);
    box(wood, 19 - span / 2, 18 - r, span + 2, 2);
    box(gold, 19 - span / 2, 18 - r, span + 2);
  }
  // A route stamp shows the actual approach to city hall and the city's
  // five-digit municipal code, including leading zeros for northern Japan.
  const stop = MUNICIPAL_STAMPS.get(city);
  if (stop) {
    const points = roadLine(stop);
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const east = Math.cos((points[0][1] * PI) / 180);
    const w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...ys) - Math.min(...ys);
    const scale = Math.min(25 / (w * east), 14 / h);
    const path = points.map(([x, y]) => [
      round(19 + (x - Math.min(...xs) - w / 2) * scale * east),
      round(12 - (y - Math.min(...ys) - h / 2) * scale),
    ]);
    const colors = {
      mountain: mint,
      city: pink,
      coast: aqua,
      tropical: lime,
      country: gold,
      traditional: lilac,
    };
    const colour = colors[stop.type];
    box(ink, 2, 3, 36, 19);
    box(colour, 4, 1, 32, 23);
    box(colour, 2, 3, 36, 19);
    box(ink, 4, 3, 32, 19);
    for (let x = 6; x < 35; x += 4)
      for (let y = 5; y < 22; y += 4) box(slate, x, y);
    for (const [paint, size] of [
      [plum, 3],
      [colour, 1],
    ])
      for (let i = 1; i < path.length; i++)
        line(paint, ...path[i - 1], ...path[i], size);
    box(white, ...path[0], 2, 2);
    const [x, y] = path.at(-1);
    oval(pink, x, y, 2);
    box(white, x, y);
    const digits = [
      0x7b6f, 0x2492, 0x73e7, 0x73cf, 0x5bc9, 0x79cf, 0x79ef, 0x7249, 0x7bef,
      0x7bcf,
    ];
    for (const [i, digit] of String(stop.code)
      .padStart(5, '0')
      .split('')
      .entries())
      for (let n = 0; n < 15; n++)
        if (digits[digit] & (1 << (14 - n)))
          box(cream, 10 + 4 * i + (n % 3), 26 + Math.floor(n / 3));
    return;
  }
  switch (city) {
    case 'HAKODATE':
      for (const [radius, color] of [
        [18, aqua],
        [16, mint],
        [14, green],
        [12, lime],
      ]) {
        for (let i = 0; i < 10; i++) {
          const angle = (i * PI) / 5 - PI / 2,
            next = angle + PI / 5;
          const a = i % 2 ? radius * 0.54 : radius,
            b = i % 2 ? radius : radius * 0.54;
          for (let j = 1; j <= 40; j++) {
            const x = a * cos(angle) * (1 - j / 40) + (b * cos(next) * j) / 40;
            const y = a * sin(angle) * (1 - j / 40) + (b * sin(next) * j) / 40;
            line(color, 20, 17, round(20 + x), round(17 + y * 0.82));
          }
        }
      }
      box(cream, 16, 16, 9, 5);
      box(slate, 15, 15, 11, 2);
      box(slate, 18, 13, 5, 3);
      box(red, 19, 18, 3, 3);
      for (const x of [6, 12, 27, 32]) oval(pink, x, x % 2 ? 24 : 12, 2);
      break;
    case 'SAPPORO':
      box(slate, 5, 15, 30, 14);
      box(cream, 6, 17, 28, 11);
      for (let x = 7; x <= 31; x += 4) box(sea, x, 20, 2, 5);
      box(red, 4, 13, 32, 5);
      box(white, 4, 13, 32, 2);
      box(wood, 13, 10, 14, 19);
      box(white, 14, 8, 12, 21);
      for (let i = 0; i < 7; i++)
        box(i < 2 ? gold : red, 19 - i, i + 1, 3 + 2 * i);
      box(cream, 12, 8, 17);
      oval(ink, 20, 14, 5);
      oval(cream, 20, 14, 4);
      box(ink, 20, 11, 1, 4);
      box(ink, 20, 14, 3);
      box(wood, 17, 21, 7, 8);
      box(sea, 18, 22, 5, 6);
      box(gold, 20, 22, 1, 6);
      break;
    case 'ASAHIKAWA':
      water();
      for (const x of [4, 31]) box(lilac, x, 19, 5, 7);
      for (let i = 0; i <= 32; i++) {
        const y = round(6 + 14 * ((i - 16) / 16) ** 2);
        if (i % 4 === 0) {
          box(mint, i + 4, y, 1, 21 - y);
          if (i < 32) line(aqua, 4 + i, y, 8 + i, 19);
        }
        box(green, i + 4, y, 1, 4);
        box(mint, i + 4, y);
        if (i % 3 === 0) box(pine, i + 4, y + 2);
      }
      box(pine, 2, 20, 36, 3);
      box(mint, 2, 20, 36);
      shine(6, 6);
      break;
    case 'WAKKANAI':
      water();
      for (let i = 0; i < 31; i++) {
        const x = 4 + i,
          y = 5 + round(i * 0.3);
        box(slate, x, y, 1, 24 - y);
        box(lilac, x, y, 1, 4);
        box(cream, x, y, 1, 2);
        box(white, x, y);
      }
      for (const x of [4, 12, 19, 25, 30, 34]) {
        const y = round(8 + (x - 4) * 0.3),
          w = x < 18 ? 4 : 2;
        box(lilac, x, y, w, 25 - y);
        box(white, x, y, 1, 25 - y);
        box(cream, x - 1, y, w + 2, 2);
      }
      box(cream, 3, 23, 34, 2);
      line(white, 23, 4, 26, 6);
      line(white, 26, 6, 30, 3);
      break;
    case 'FUKUSHIMA':
      foliage(10, 21, 7);
      foliage(29, 22, 7);
      fruit(15, 17, 10, red, pink, blush);
      oval(red, 24, 17, 10);
      oval(blush, 23, 16, 9);
      line(pink, 22, 8, 21, 4, 2);
      line(blush, 21, 4, 14, 11, 3);
      line(cream, 25, 11, 28, 14, 2);
      box(white, 29, 16, 2);
      break;
    case 'SENDAI':
      for (const [x, y, c, h] of [
        [8, 10, pink, blush],
        [30, 9, aqua, mint],
        [19, 6, amber, gold],
      ]) {
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 16; j++)
            box(
              (i + j) % 4 ? c : h,
              x - 5 + i * 3 + 2 * sin(j * 0.45 + i * 0.3),
              y + 4 + j,
              2,
            );
        fruit(x, y, 5, plum, c, h);
        box(cream, x - 4, y + 4, 9, 2);
      }
      break;
    case 'YAMAGATA':
      line(green, 11, 18, 20, 4, 2);
      line(lime, 20, 4, 28, 20, 2);
      oval(green, 13, 5, 7, 3);
      line(lime, 7, 4, 20, 6);
      fruit(11, 19, 8, plum, red, blush);
      fruit(28, 22, 7, plum, red, blush);
      shine(33, 7);
      break;
    case 'AKITA':
      line(gold, 12, 30, 20, 3, 2);
      for (let j = 0; j < 4; j++) {
        const y = 3 + 6 * j;
        box(amber, 4, y, 32);
        for (let k = 0; k < 6; k++) {
          const x = 5 + k * 5;
          box(red, x, y + 1, 4, 5);
          box(gold, x, y + 1, 4, 4);
          box(cream, x + 1, y + 1, 2, 3);
          box(wood, x + 1, y + 5, 2);
        }
      }
      break;
    case 'MORIOKA':
      box(wood, 4, 11, 32, 18);
      box(slate, 4, 9, 32, 4);
      oval(pine, 13, 10, 7);
      oval(green, 12, 9, 5);
      box(mint, 10, 5, 2, 4);
      box(cream, 12, 1, 2, 3);
      box(red, 6, 11, 14, 18);
      for (const y of [11, 19, 27]) box(cream, 4, y, 32);
      for (let i = 0; i < 5; i++)
        for (const y of [13, 21]) {
          const x = 7 + 6 * i;
          box(cream, x, y, 4, 5);
          box(sea, x + 1, y + 1, 2, 4);
        }
      break;
    case 'AOMORI':
      water();
      for (let i = 0; i <= 23; i++) {
        const w = round(i * 0.68);
        box(i % 3 ? aqua : mint, 20 - w, 2 + i, w * 2 + 1);
        box(i % 3 ? sea : lilac, 20, 2 + i, w + 1);
        box(cream, 20 - w, 2 + i);
        box(white, 20 + w, 2 + i);
      }
      box(slate, 5, 24, 31, 2);
      box(gold, 16, 22, 9, 4);
      shine(9, 6);
      break;
    case 'CHIBA':
      water();
      for (let i = 0; i <= 23; i++) {
        box(i % 4 ? sea : violet, 14, 5 + i * 0.84, 7, 3);
        box(i % 4 ? aqua : mint, 21, 3 + i * 0.94, 6, 2);
      }
      line(white, 14, 5, 21, 1, 2);
      line(mint, 21, 1, 27, 4, 2);
      box(cream, 21, 2, 1, 25);
      box(gold, 13, 10, 15, 2);
      box(white, 14, 14, 1, 11);
      shine(31, 15);
      break;
    case 'MISATO':
      water();
      for (const [x, y, r, c] of [
        [13, 12, 10, pink],
        [29, 15, 7, aqua],
      ]) {
        line(cream, x, 24, x + 1, y + 4);
        for (let i = 0; i < 14; i++) {
          const angle = (i * PI) / 7;
          const dx = cos(angle),
            dy = sin(angle);
          line(c, x + dx * 3, y + dy * 3, x + dx * (r - 2), y + dy * (r - 2));
          box(i % 2 ? gold : white, x + dx * r, y + dy * r, 2, 2);
        }
        shine(x, y);
        box(c, x - 3, 26, 6);
        box(c, x, 29, 4);
      }
      break;
    case 'KASHIWA':
      line(amber, 7, 29, 28, 7, 3);
      for (const [x, y, r] of [
        [13, 18, 5],
        [20, 21, 5],
        [15, 12, 5],
        [26, 17, 5],
        [21, 9, 5],
        [30, 11, 5],
        [28, 7, 5],
      ])
        foliage(x, y, r);
      for (let i = 0; i < 4; i++) {
        line(mint, 13 + i * 4, 23 - i * 4, 11 + i * 4, 16 - i * 3);
        line(lime, 13 + i * 4, 23 - i * 4, 20 + i * 4, 23 - i * 4);
      }
      line(cream, 10, 27, 30, 6);
      shine(8, 9);
      break;
    case 'MORIYA':
      for (let i = 0; i < 13; i++) {
        const w = 7 - Math.floor(i / 2);
        box(wood, 20 - w, 18 + i, 2 * w);
        box(i % 3 === 0 ? amber : gold, 21 - w, 18 + i, w + 1);
      }
      box(amber, 11, 17, 18, 3);
      box(cream, 12, 18, 13);
      for (const [x, y, r] of [
        [20, 15, 10],
        [19, 11, 8],
        [21, 8, 6],
        [20, 5, 4],
        [18, 3, 2],
      ]) {
        oval(aqua, x, y, r, 3);
        oval(white, x - 1, y - 1, r - 1, 2);
        box(cream, x + 1, y, r - 1);
      }
      shine(31, 7);
      shine(7, 21);
      break;
    case 'TSUKUBA':
      for (const x of [11, 20, 30]) {
        oval(lilac, x, 28, 7, 3);
        oval(white, x - 1, 27, 6, 2);
      }
      oval(red, 20, 23, 4, 7);
      oval(gold, 20, 23, 2, 5);
      box(amber, 16, 7, 9, 15);
      box(gold, 17, 7, 4, 15);
      box(ink, 16, 18, 9, 2);
      for (let i = 0; i < 6; i++) box(white, 20 - i, 1 + i, 1 + i * 2);
      box(white, 15, 7, 11, 3);
      box(red, 18, 12, 3, 3);
      for (const x of [12, 25]) {
        box(lilac, x, 12, 4, 12);
        box(white, x, 11, 3, 11);
        box(slate, x, 21, 4, 2);
      }
      shine(7, 10);
      shine(31, 5);
      break;
    case 'TSUCHIURA':
      water();
      oval(pine, 20, 24, 16, 4);
      oval(green, 20, 23, 15, 3);
      for (const d of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = 20 + d * (11 - 4 * i),
            y = 17 - 3 * i;
          oval(plum, x, y, 5, 6);
          oval(pink, x, y - 1, 4, 5);
          line(white, x, y - 5, 20, 21, 2);
        }
      }
      oval(blush, 20, 11, 4, 9);
      oval(white, 20, 12, 2, 6);
      oval(gold, 20, 21, 7, 2);
      break;
    case 'ISHIOKA':
      oval(pine, 20, 20, 16, 10);
      oval(wood, 20, 14, 15, 11);
      oval(red, 20, 12, 14, 10);
      box(ink, 9, 19, 23, 8);
      for (let i = 0; i < 5; i++) box(cream, 11 + 4 * i, 20, 3, 3);
      box(gold, 12, 25, 17);
      for (const d of [-1, 1]) {
        const x = 20 + d * 8;
        oval(ink, x, 11, 6, 5);
        oval(gold, x, 12, 5, 3);
        oval(ink, x - d, 12, 2);
        box(white, x - d, 11);
        line(cream, x + 5 * d, 4, x - d * 3, 8, 2);
        oval(amber, 20 + d * 4, 17, 5, 3);
        oval(plum, 20 + d * 4, 17, 2, 1);
      }
      shine(20, 6);
      break;
    case 'MITO':
      line(wood, 4, 28, 25, 14, 3);
      line(wood, 16, 22, 11, 7, 2);
      line(amber, 23, 16, 35, 12, 2);
      line(wood, 21, 18, 25, 24, 2);
      for (const [x, y] of [
        [9, 9],
        [16, 18],
        [25, 10],
        [31, 17],
        [26, 25],
      ]) {
        for (let i = 0; i < 5; i++)
          oval(
            x === 16 ? cream : pink,
            x + round(3 * cos(i * 1.257)),
            y + round(3 * sin(i * 1.257)),
            2,
          );
        oval(red, x, y, 2);
        box(gold, x - 1, y - 1, 2, 2);
      }
      break;
    case 'UTSUNOMIYA':
      oval(sea, 20, 22, 18, 7);
      oval(white, 20, 21, 17, 6);
      oval(mint, 20, 21, 15, 4);
      for (const [x, y] of [
        [4, 8],
        [18, 9],
        [11, 15],
      ]) {
        oval(wood, x + 9, y + 6, 9, 5);
        oval(cream, x + 9, y + 5, 9, 5);
        box(amber, x + 1, y + 7, 17, 3);
        box(gold, x + 2, y + 7, 14);
        for (let i = 0; i < 4; i++)
          line(
            i % 2 ? gold : white,
            x + 2 + i * 4,
            y + 1,
            x + 5 + i * 4,
            y + 5,
            2,
          );
      }
      break;
    case 'MAEBASHI':
      foliage(9, 22, 7);
      foliage(29, 21, 7);
      for (const [x, y, c] of [
        [11, 12, pink],
        [27, 10, red],
        [20, 20, red],
      ]) {
        oval(plum, x, y, 9);
        for (let i = 0; i < 58; i++) {
          const a = i * 0.285,
            r = 7 - i * 0.112;
          box(
            i % 10 < 6 ? c : blush,
            x - 1 + r * cos(a),
            y - 1 + r * sin(a),
            2,
            2,
          );
        }
        box(cream, x - 1, y - 1, 2, 2);
      }
      break;
    case 'SAITAMA':
      line(wood, 16, 23, 23, 15, 3);
      line(amber, 23, 15, 16, 8, 2);
      line(wood, 20, 15, 8, 12, 2);
      line(amber, 23, 16, 30, 12, 2);
      for (const [x, y, r] of [
        [9, 12, 6],
        [29, 11, 7],
        [18, 7, 6],
        [23, 8, 5],
        [13, 16, 4],
      ])
        foliage(x, y, r);
      box(wood, 9, 23, 22, 5);
      box(red, 7, 22, 26, 3);
      box(gold, 7, 22, 26);
      for (const x of [10, 26]) box(amber, x, 28, 4, 2);
      break;
    case 'TOKYO':
      for (let i = 0; i < 28; i++) {
        const w = round(10 * (i / 27) ** 3);
        for (const side of [-1, 1])
          box(i < 10 && i % 4 < 2 ? white : red, 19 + side * w, i + 2, 2);
        if (i % 3 === 0) box(gold, 19 - w, i + 2, w * 2 + 2);
        if (i > 11) {
          const k = round(w * sin(i * 0.72));
          box(cream, 19 + k, i + 2, 2);
          box(red, 19 - k, i + 2, 2);
        }
      }
      box(red, 14, 16, 12, 4);
      box(cream, 14, 17, 12, 2);
      box(gold, 17, 10, 6, 2);
      shine(8, 12);
      shine(31, 6);
      break;
    case 'KOFU':
      line(wood, 18, 8, 24, 2, 2);
      oval(green, 12, 6, 7, 4);
      line(lime, 6, 6, 18, 7);
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4 - j; i++)
          fruit(9 + j * 4 + i * 7, 11 + j * 5, 4, plum, violet, lilac);
      shine(32, 20);
      break;
    case 'NAGANO':
      box(wood, 6, 15, 29, 14);
      box(cream, 7, 16, 27, 5);
      for (let x = 7; x <= 33; x += 5) {
        box(amber, x, 15, 2, 14);
        box(ink, x + 2, 22, 3, 7);
      }
      roof(10, 18, slate);
      roof(7, 13, pine);
      box(slate, 13, 5, 15, 5);
      box(gold, 14, 4, 13, 2);
      for (const x of [15, 24]) box(cream, x, 6, 2, 3);
      box(ink, 18, 6, 5, 4);
      box(gold, 19, 7, 3, 2);
      box(cream, 10, 27, 21, 2);
      box(lilac, 8, 29, 25);
      break;
    case 'NIIGATA':
      for (let x = 6; x < 35; x += 4) {
        const h = 6 + ((x * 5) % 9);
        box(x % 8 === 2 ? sea : violet, x, 17 - h, 4, h);
        box(gold, x + 1, 18 - h, 2, 3);
      }
      stoneArches(6, 3);
      break;
    case 'TOYAMA':
      for (const [x, y, base] of [
        [10, 10, violet],
        [28, 7, sea],
        [19, 3, aqua],
      ]) {
        for (let i = 0; i < 26 - y; i++) {
          const w = round(i * 0.57);
          box(i < 7 ? white : base, x - w, y + i, w + 1);
          box(i < 8 ? lilac : sea, x - w / 3, y + i, w + round(w / 3) + 1);
          if (i >= 7 && i < 12) box(white, x - w + 1, y + i, 2);
        }
      }
      for (let i = 0; i < 8; i++) {
        const x = 5 + i * 4;
        for (let j = 0; j < 7; j++)
          box(
            i % 2 ? pine : green,
            x - j * 0.45,
            21 + (i % 3) + j,
            1 + j * 0.9,
          );
      }
      break;
    case 'GIFU':
      water();
      oval(gold, 28, 7, 5);
      line(amber, 16, 18, 6, 9);
      oval(red, 6, 10, 3, 4);
      box(gold, 5, 7, 3, 6);
      box(cream, 6, 9, 2, 4);
      line(wood, 13, 11, 27, 24);
      box(aqua, 15, 13, 5, 9);
      oval(cream, 17, 10, 2);
      box(amber, 13, 9, 9, 2);
      for (let i = 0; i < 5; i++)
        box(i ? wood : gold, 3 + i, 21 + i, 32 - i * 2);
      oval(slate, 32, 24, 4, 2);
      box(slate, 29, 18, 2, 7);
      box(cream, 26, 18, 5, 2);
      break;
    case 'FUKUI':
      for (let i = 0; i < 14; i++)
        box(green, 2 + i, 11 + i * 0.55, 3, 1 + i * 0.45);
      oval(green, 16, 18, 10, 6);
      line(green, 19, 14, 23, 8, 6);
      oval(green, 28, 9, 8, 6);
      box(lime, 27, 7, 11, 5);
      box(ink, 27, 12, 11, 3);
      for (let x = 28; x < 37; x += 3) box(white, x, 12, 2, 2);
      box(gold, 24, 6, 4, 4);
      box(ink, 25, 7, 2, 3);
      box(ink, 35, 9, 2);
      line(lime, 22, 18, 28, 19, 2);
      for (const x of [10, 18]) {
        box(pine, x, 21, 4, 8);
        box(lime, x, 27, 7, 2);
      }
      for (let i = 0; i < 4; i++) box(lime, 9 + i * 3, 13 - (i % 2), 2, 2);
      break;
    case 'KANAZAWA':
      for (const x of [10, 29]) {
        for (let i = 0; i < 21; i++) {
          const w = round(5 - 2 * sin((i * PI) / 20));
          box(wood, x - w, 9 + i, w * 2 + 1);
          for (let j = 0; j < 4; j++)
            box(j % 2 ? gold : red, x + w * sin(i * 0.16 + j * 0.81), 9 + i);
        }
      }
      for (let i = -18; i <= 18; i++) {
        const y = round(7 - 5 * (i / 18) ** 2);
        box(wood, i + 20, y, 1, 5);
        box(gold, i + 20, y + 1);
        if (i % 2 === 0) box(amber, i + 20, y + 3);
      }
      break;
    case 'TSU':
      water();
      oval(gold, 30, 8, 5);
      box(wood, 19, 2, 2, 20);
      box(red, 20, 2, 7, 3);
      for (let i = 0; i < 16; i++) {
        const w = round(i * 0.75);
        box(white, 18 - w, 5 + i, w + 1);
        box(i % 6 < 2 ? pink : cream, 22, 5 + i, w + 1);
      }
      box(sea, 6, 22, 28, 3);
      box(white, 5, 22, 30);
      box(red, 8, 24, 24);
      break;
    case 'WAKAYAMA':
      fruit(19, 18, 11, amber, gold, cream);
      box(wood, 18, 5, 3, 5);
      oval(green, 26, 6, 7, 4);
      line(lime, 21, 8, 31, 5);
      for (let i = 0; i < 7; i++) box(amber, 14 + i * 2, 20 + (i % 3));
      shine(6, 9);
      break;
    case 'NARA':
      for (const side of [-1, 1]) {
        line(amber, 19 + side * 4, 12, 19 + side * 7, 2, 2);
        line(amber, 19 + side * 6, 7, 19 + side * 11, 4, 2);
        oval(wood, 20 + side * 11, 13, 6, 4);
        oval(blush, 20 + side * 11, 13, 4, 2);
      }
      oval(wood, 20, 19, 10, 11);
      oval(amber, 20, 19, 9, 10);
      for (const x of [14, 24]) {
        box(ink, x, 17, 3, 4);
        box(white, x, 17);
        box(cream, x + 1, 14, 2);
        box(cream, x + 2, 12);
      }
      oval(cream, 20, 25, 6, 4);
      oval(ink, 20, 23, 3, 2);
      box(wood, 20, 25, 1, 2);
      break;
    case 'TOTTORI':
      oval(pink, 26, 10, 8);
      oval(gold, 26, 12, 7, 6);
      box(mint, 5, 16, 30, 3);
      for (let x = 2; x < 38; x++) {
        const y = round(16 - 5 * cos((x - 8) * 0.15));
        box(amber, x, y, 1, 28 - y);
        box(gold, x, y, 1, 5);
        box(cream, x, y, 1, 2);
        const z = round(23 - 4 * cos((x - 30) * 0.13));
        box(gold, x, z, 1, 29 - z);
        box(cream, x, z);
      }
      for (let i = 0; i < 5; i++) box(wood, 12 + 3 * i, 26 - i + (i % 2), 2);
      break;
    case 'MATSUE':
      box(lilac, 6, 24, 29, 5);
      for (let i = 0; i < 3; i++) {
        const y = 16 - i * 7,
          w = 13 - i * 3;
        box(slate, 20 - w, y + 5, w * 2 + 1, 5);
        for (let j = 2; j < w * 2 - 1; j += 4)
          box(cream, 20 - w + j, y + 6, 2, 3);
        roof(y, w + 3, pine);
      }
      foliage(6, 25, 4);
      foliage(33, 24, 5);
      break;
    case 'IMABARI':
      water();
      for (let x = 2; x < 38; x++) {
        const y =
          x < 10
            ? 18 - (x - 2) * 1.75
            : x > 30
              ? 4 + 2 * (x - 30)
              : 4 + 10 * (1 - ((x - 20) / 10) ** 2);
        if (x % 3 === 0) box(lilac, x, y, 1, 21 - y);
        box(white, x, y, 1, 2);
      }
      for (const x of [9, 29]) {
        box(lilac, x, 4, 3, 22);
        box(white, x, 4, 1, 22);
        box(pink, x, 2, 3, 2);
        box(slate, x - 1, 24, 5, 3);
      }
      box(slate, 2, 19, 36, 4);
      box(mint, 2, 19, 36);
      box(gold, 2, 21, 36);
      break;
    case 'TAKAMATSU':
      for (const i of [0, 4]) line(amber, 11, 9 + i, 34, 1 + i, 2);
      for (let i = 0; i < 4; i++)
        line(cream, 12 + i * 2, 9 - i, 14 + i * 2, 17, 2);
      for (let i = 0; i < 12; i++) {
        const w = 15 - round((i * i) / 14);
        box(i % 4 === 0 ? white : sea, 20 - w, i + 17, w * 2 + 1);
      }
      oval(white, 20, 17, 16, 4);
      oval(amber, 20, 17, 14, 3);
      for (let i = 0; i < 8; i++) box(cream, 8 + i * 2, 16 + (i % 3), 5);
      oval(white, 26, 15, 5, 3);
      oval(gold, 26, 15, 3, 2);
      for (let i = 0; i < 5; i++) box(green, 12 + i * 2, 14 + (i % 2), 2, 2);
      break;
    case 'TOKUSHIMA':
      for (const side of [-1, 1]) {
        const x = side < 0 ? 4 : 33;
        line(cream, 19 + side * 7, 20, x, side < 0 ? 9 : 4, 3);
        box(pink, x, 13, 4, 10);
        box(white, x, 19, 4);
      }
      for (let i = 0; i < 13; i++) {
        const w = round(4 + i * 0.8);
        box(i < 8 ? pink : plum, 20 - w, 16 + i, w * 2 + 1);
      }
      line(white, 15, 16, 22, 23, 2);
      line(cream, 25, 16, 18, 23, 2);
      box(gold, 11, 24, 19, 4);
      oval(ink, 20, 13, 8, 6);
      oval(cream, 20, 14, 5, 5);
      for (const x of [17, 22]) box(ink, x, 14, 2, 2);
      box(red, 19, 17, 3);
      for (let i = 0; i < 10; i++) {
        const w = round(i * 1.1);
        box(i === 9 ? red : gold, 18 - w + i * 0.5, i + 2, w * 2 + 1);
        line(cream, 18, 2, round(18 - w + i * 0.5), i + 2);
      }
      break;
    case 'KOCHI':
      water();
      foliage(7, 11, 5);
      foliage(32, 10, 6);
      for (let i = -17; i <= 17; i++) {
        const y = round(15 + 6 * (i / 17) ** 2);
        if (i % 5 === 0) {
          box(red, 19 + i, y - 8, 2, 10);
          box(gold, 19 + i, y - 10, 2, 2);
        }
        box(red, 20 + i, y, 1, 4);
        box(amber, 20 + i, y - 5);
        box(pink, 20 + i, y - 7, 1, 2);
        box(cream, 20 + i, y);
      }
      break;
    case 'MATSUYAMA':
      box(wood, 5, 16, 31, 13);
      for (let i = 0; i < 7; i++) box(gold, 7 + 4 * i, 19, 2, 7);
      box(cream, 12, 9, 16, 9);
      box(red, 17, 5, 7, 6);
      roof(1, 9, slate);
      roof(8, 12, pine);
      roof(14, 18, slate);
      box(ink, 16, 20, 9, 9);
      box(red, 16, 20, 9, 4);
      box(cream, 19, 20, 2, 9);
      break;
    case 'OITA':
      for (const x of [8, 32]) {
        oval(wood, x, 17, 5);
        oval(blush, x, 17, 3);
      }
      oval(wood, 20, 16, 12, 13);
      for (const x of [15, 25]) oval(blush, x, 14, 5, 6);
      oval(pink, 20, 21, 8, 6);
      for (const x of [14, 24]) {
        box(ink, x, 13, 3, 4);
        box(white, x, 13);
      }
      box(red, 17, 18, 7, 3);
      box(ink, 17, 23, 7);
      break;
    case 'MIYAZAKI':
      water();
      oval(gold, 29, 9, 6);
      oval(cream, 19, 26, 17, 2);
      line(wood, 7, 25, 12, 10, 3);
      for (let i = 0; i < 8; i++) {
        const x = 12 + (i % 2 ? 1 : -1) * (10 - (i % 3));
        line(green, 12, 9, x, 3 + i * 2, 2);
        line(lime, 12, 9, x, 3 + i * 2);
      }
      for (const x of [20, 30]) box(red, x, 15, 3, 11);
      box(red, 16, 14, 21, 3);
      box(red, 18, 19, 17, 2);
      box(ink, 15, 13, 23, 2);
      break;
    case 'SAGA':
      line(cream, 15, 20, 18, 27);
      line(cream, 25, 20, 22, 27);
      for (let i = 0; i < 22; i++) {
        const w =
          round(11 * sqrt(1 - ((i - 10) / 12) ** 2)) - (i > 17 ? i - 17 : 0);
        for (const [scale, c] of [
          [1, red],
          [0.8, gold],
          [0.6, aqua],
          [0.42, mint],
          [0.2, pink],
        ])
          box(
            i === 0 || i === 13 || i === 21 ? cream : c,
            20 - round(w * scale),
            i + 2,
            2 * round(w * scale) + 1,
          );
      }
      box(wood, 17, 26, 7, 4);
      box(gold, 17, 26, 7);
      shine(5, 15);
      shine(34, 5);
      break;
    case 'NAGASAKI':
      foliage(8, 9, 5);
      foliage(31, 9, 5);
      stoneArches(2, 8);
      for (let i = -7; i <= 7; i++)
        for (const x of [12, 28])
          box(mint, x + i, 24 + 4 * sqrt(1 - (i / 8) ** 2));
      break;
    case 'NAGO':
      for (let i = 0; i < 7; i++) {
        const x = 7 + i * 4;
        line(i % 2 ? lime : green, 19, 12, x, 2 + Math.abs(i - 3) * 2, 3);
      }
      oval(amber, 20, 20, 10, 10);
      oval(gold, 19, 19, 8, 9);
      for (let j = -2; j <= 2; j++) {
        const n = Math.abs(j) === 2 ? 1 : 2;
        for (let i = -n; i <= n; i++) {
          const x = 19 + 4 * i + 2 * (j % 2);
          box(amber, x, 20 + 3 * j, 2);
          box(cream, x, 19 + 3 * j);
        }
      }
      break;
    case 'OKINAWA':
      oval(red, 12, 22, 9, 7);
      oval(pink, 16, 21, 8, 5);
      oval(pink, 12, 16, 5, 5);
      line(cream, 10, 24, 21, 16, 4);
      line(wood, 14, 20, 32, 3, 4);
      line(gold, 14, 20, 32, 3);
      line(cream, 16, 22, 34, 5);
      line(red, 30, 5, 34, 1, 4);
      for (let i = 0; i < 4; i++)
        line(white, 20 + i * 3, 14 - i * 3, 23 + i * 3, 17 - i * 3);
      box(ink, 8, 23, 5, 2);
      box(gold, 15, 25, 2, 2);
      shine(10, 5);
      shine(31, 21);
      break;
  }
}
