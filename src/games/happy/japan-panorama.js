import { sceneryNoise } from './building-layout.js';
import { createCanvas } from './canvas.js';

// Heights along the skyline, followed by details in drawing order. These
// silhouettes belong to the far shore or the neighbourhood beyond the road.
// Mapped crossings are drawn independently by the road renderer.
const views = {
  HAKODATE: [
    [30, 39, 26, 14, 12, 6, 6, 9, 11, 19],
    (p) => {
      p.city(140, 170, 18);
      p.docks(56);
      p.gables(108, 145);
    },
  ],
  SAPPORO: [
    [26, 39, 34, 38, 18, 24, 16, 19, 15, 6, 13],
    (p) => {
      p.city(-20, 360, 24);
      p.highrise(91, 17, 42);
      p.highrise(230, 24, 35);
      p.pines(15, 87);
    },
  ],
  ASAHIKAWA: [
    [19, 28, 36, 23, 35, 32, 29, 31, 39, 43, 33, 37, 23, 26],
    (p) => {
      p.pines(-20, 362);
      p.silos(50);
      p.gables(206, 100);
    },
  ],
  WAKKANAI: [
    [17, 25, 27, 20, 13, 7, 4, 3, 3, 6, 4],
    (p) => {
      p.wind(48, 26);
      p.wind(85, 22);
      p.wind(115, 18);
      p.gables(60, 118);
      p.ferry(226);
    },
  ],
  FUKUSHIMA: [
    [27, 39, 33, 36, 29, 15, 22, 20, 34, 27, 36],
    (p) => {
      p.city(36, 210, 19);
      p.highrise(81, 22, 30);
      p.grove(174, 172, 16);
    },
  ],
  SENDAI: [
    [19, 24, 27, 20, 11, 16, 13, 7],
    (p) => {
      p.city(-20, 360, 20);
      p.highrise(197, 13, 45);
      p.highrise(217, 16, 32);
      p.grove(2, 170, 13);
    },
  ],
  YAMAGATA: [
    [42, 31, 33, 20, 24, 14, 17, 32, 36, 31, 35],
    (p) => {
      p.grove(-20, 360, 17);
      p.gables(10, 110);
      p.eaves(235, 48, 14);
    },
  ],
  AKITA: [
    [9, 13, 15, 11, 7, 15, 17, 26, 25, 16],
    (p) => {
      p.grove(-20, 170, 10);
      p.fields(102, 250);
      p.silos(211);
    },
  ],
  MORIOKA: [
    [22, 29, 24, 32, 23, 18, 26, 33, 45, 33, 29, 20],
    (p) => {
      p.grove(-20, 360, 19);
      p.eaves(56, 40, 12);
      p.gables(90, 220);
    },
  ],
  AOMORI: [
    [26, 32, 20, 15, 7, 4, 4, 9, 16, 18],
    (p) => {
      p.city(-20, 155, 22);
      p.docks(87);
      p.ferry(207);
      p.sails(282);
    },
  ],
  CHIBA: [
    [8, 6, 5, 5, 4, 6, 4, 5],
    (p) => {
      p.city(-20, 158, 14);
      p.works(37);
      p.docks(214);
      p.ship(279);
    },
  ],
  MISATO: [
    [6, 7, 5, 4, 5, 8, 7, 5, 6, 6],
    (p) => {
      p.city(-20, 225, 17);
      p.highrise(33, 21, 25);
      p.rail(89);
      p.power(235);
      p.fields(211, 129);
    },
  ],
  KASHIWA: [
    [11, 9, 13, 11, 9, 8, 10, 12, 9],
    (p) => {
      p.city(12, 286, 17);
      p.highrise(224, 16, 35);
      p.highrise(244, 21, 32);
      p.grove(-20, 153, 20);
      p.pines(256, 85, 15);
    },
  ],
  MORIYA: [
    [7, 6, 9, 7, 6, 11, 14, 12, 8, 6],
    (p) => {
      p.fields(-20, 185);
      p.gables(157, 163);
      p.grove(200, 76, 18);
      p.rail(64);
    },
  ],
  TSUKUBA: [
    [10, 12, 19, 34, 38, 32, 40, 27, 19, 13, 10, 9, 7, 8, 8],
    (p) => {
      p.grove(-20, 177, 12);
      p.fields(37, 191);
      p.city(206, 137, 15);
      p.highrise(248, 23, 21);
      p.pines(266, 76);
    },
  ],
  TSUCHIURA: [
    [27, 24, 17, 21, 16, 9, 6, 5, 5, 4, 4],
    (p) => {
      p.gables(-20, 160);
      p.city(98, 191, 17);
      p.highrise(186, 17, 29);
      p.fields(247, 96);
    },
  ],
  ISHIOKA: [
    [28, 31, 21, 24, 18, 17, 11, 16, 21, 14, 9],
    (p) => {
      p.pines(-20, 123, 19);
      p.gables(78, 140);
      p.grove(224, 114, 17);
      p.fields(154, 182);
    },
  ],
  MITO: [
    [13, 18, 21, 18, 16, 10, 8, 11],
    (p) => {
      p.city(67, 270, 21);
      p.grove(-20, 135, 19);
      p.rail(50);
    },
  ],
  UTSUNOMIYA: [
    [31, 30, 25, 28, 23, 14, 15, 8, 16, 17],
    (p) => {
      p.gables(-20, 360);
      p.pines(43, 108);
      p.eaves(87, 36, 11);
      p.pines(216, 105);
    },
  ],
  MAEBASHI: [
    [18, 30, 28, 32, 34, 23, 17, 12, 15, 18, 22],
    (p) => {
      p.fields(-20, 240);
      p.power(40);
      p.gables(196, 146);
    },
  ],
  SAITAMA: [
    [8, 11, 9, 6, 9, 6, 11, 13, 11],
    (p) => {
      p.city(-20, 360, 22);
      p.highrise(66, 26, 36);
      p.rail(153);
    },
  ],
  TOKYO: [
    [3, 4, 8, 6, 4, 7, 5],
    (p) => {
      p.city(-20, 360, 32);
      p.highrise(43, 14, 39);
      p.highrise(118, 24, 46);
      p.highrise(265, 27, 37);
      p.neon(77);
      p.neon(203);
    },
  ],
  YOKOHAMA: [
    [13, 17, 12, 9, 5, 5, 4, 8],
    (p) => {
      p.city(-20, 223, 25);
      p.highrise(102, 18, 49);
      p.highrise(70, 17, 33);
      p.gables(13, 146);
      p.docks(233);
    },
  ],
  SHIZUOKA: [
    [15, 24, 24, 17, 25, 21, 26, 32, 36, 28, 19],
    (p) => {
      p.grove(106, 242, 19);
      p.city(-20, 194, 22);
      p.fields(213, 134);
    },
  ],
  KOFU: [
    [34, 44, 35, 31, 26, 32, 23, 24, 33, 40, 30, 37],
    (p) => {
      p.gables(-20, 208);
      p.fields(116, 234);
      p.pines(34, 55);
    },
  ],
  NAGANO: [
    [32, 24, 41, 33, 48, 39, 27, 23, 33, 44, 36, 46, 27, 35],
    (p) => {
      p.pines(-20, 360, 22);
      p.gables(157, 70);
    },
  ],
  NIIGATA: [
    [7, 12, 11, 9, 4, 3, 4, 6, 5],
    (p) => {
      p.city(-20, 160, 29);
      p.highrise(89, 17, 41);
      p.gables(18, 130);
      p.docks(236);
    },
  ],
  TOYAMA: [
    [22, 23, 27, 31, 26, 34, 42, 39, 45, 30, 41, 48, 39, 33],
    (p) => {
      p.city(-20, 257, 16);
      p.highrise(46, 30, 29);
      p.pines(235, 112);
    },
  ],
  GIFU: [
    [13, 30, 40, 34, 24, 21, 16, 27, 31, 23, 25],
    (p) => {
      p.pines(-20, 190, 17);
      p.gables(97, 206);
      p.eaves(262, 39, 13);
    },
  ],
  NAGOYA: [
    [6, 10, 13, 10, 7, 8, 6, 6],
    (p) => {
      p.city(-20, 360, 25);
      p.highrise(52, 18, 33);
      p.highrise(190, 20, 40);
      p.highrise(215, 13, 49);
      p.rail(16);
    },
  ],
  FUKUI: [
    [31, 34, 24, 21, 17, 15, 23, 33, 22, 27],
    (p) => {
      p.gables(87, 113);
      p.fields(-20, 170);
      p.silos(223);
    },
  ],
  KANAZAWA: [
    [23, 26, 21, 17, 11, 19, 21, 23, 20, 27],
    (p) => {
      p.pines(-20, 360, 19);
      p.eaves(55, 45, 16);
      p.eaves(119, 38, 11);
      p.eaves(227, 51, 14);
    },
  ],
  TSU: [
    [9, 14, 18, 13, 11, 6, 4, 3, 4],
    (p) => {
      p.city(-20, 221, 21);
      p.highrise(97, 20, 31);
      p.sails(234);
      p.ship(279);
    },
  ],
  OTSU: [
    [32, 35, 29, 26, 20, 16, 22, 28, 31, 17],
    (p) => {
      p.sails(53);
      p.sails(115);
      p.city(206, 140, 18);
    },
  ],
  KYOTO: [
    [27, 32, 21, 24, 18, 22, 19, 23, 31, 23, 28],
    (p) => {
      p.pines(-20, 360);
      p.eaves(53, 38, 12);
      p.eaves(107, 40, 15);
      p.eaves(241, 59, 18);
    },
  ],
  KOBE: [
    [33, 25, 17, 12, 4, 3, 9, 16, 21, 22, 19],
    (p) => {
      p.city(-20, 103, 13);
      p.ship(102);
      p.ship(226);
    },
  ],
  WAKAYAMA: [
    [28, 19, 26, 24, 14, 9, 13, 20, 24, 31, 26],
    (p) => {
      p.fields(-20, 240);
      p.gables(104, 86);
      p.grove(192, 155, 18);
    },
  ],
  NARA: [
    [19, 26, 30, 22, 18, 13, 11, 16, 22, 24],
    (p) => {
      p.grove(-20, 360, 11);
      p.eaves(90, 66, 19);
      p.pines(219, 110, 20);
    },
  ],
  OSAKA: [
    [11, 15, 13, 8, 5, 5, 8, 10],
    (p) => {
      p.city(-20, 360, 33);
      p.highrise(81, 19, 42);
      p.highrise(237, 15, 44);
      p.neon(31);
      p.neon(189);
      p.grove(228, 120, 12);
    },
  ],
  OKAYAMA: [
    [15, 18, 20, 16, 9, 12, 13, 7, 15],
    (p) => {
      p.city(20, 330, 18);
      p.highrise(226, 20, 33);
      p.rail(45);
      p.grove(-20, 90, 17);
    },
  ],
  TOTTORI: [
    [28, 30, 23, 20, 14, 12, 18, 28, 24, 17],
    (p) => {
      p.fields(135, 210);
      p.grove(-20, 172, 21);
      p.gables(114, 81);
    },
  ],
  MATSUE: [
    [15, 18, 13, 10, 15, 20, 23, 21, 17],
    (p) => {
      p.sails(57);
      p.ship(105);
      p.gables(174, 170);
      p.eaves(232, 53, 17);
    },
  ],
  YAMAGUCHI: [
    [35, 42, 34, 30, 34, 17, 25, 39, 30, 42, 35],
    (p) => {
      p.pines(-20, 360, 22);
      p.eaves(74, 41, 11);
      p.grove(200, 157, 16);
    },
  ],
  HIROSHIMA: [
    [21, 34, 23, 20, 18, 17, 25, 29, 23, 30],
    (p) => {
      p.city(-20, 360, 24);
      p.highrise(65, 22, 38);
      p.highrise(252, 26, 32);
      p.grove(72, 125, 11);
    },
  ],
  ONOMICHI: [
    [31, 42, 37, 26, 15, 11, 5, 12, 17, 14],
    (p) => {
      p.terraces(-20, 143);
      p.docks(175);
      p.ship(249);
    },
  ],
  IMABARI: [
    [6, 17, 23, 13, 3, 12, 8, 3, 7, 16, 12, 6, 5, 14, 9],
    (p) => {
      p.ship(51);
      p.sails(238);
    },
  ],
  TAKAMATSU: [
    [15, 26, 27, 13, 9, 12, 10, 29, 29, 25, 12],
    (p) => {
      p.city(-20, 200, 21);
      p.highrise(94, 19, 36);
      p.ferry(215);
    },
  ],
  TOKUSHIMA: [
    [23, 33, 31, 23, 21, 17, 13, 12, 8],
    (p) => {
      p.gables(-20, 174);
      p.fields(143, 210);
      p.power(176);
    },
  ],
  KOCHI: [
    [31, 36, 27, 33, 20, 19, 32, 26, 35, 28, 33],
    (p) => {
      p.city(44, 310, 20);
      p.grove(-20, 147, 25);
      p.highrise(208, 24, 27);
    },
  ],
  MATSUYAMA: [
    [18, 20, 13, 14, 16, 31, 33, 16, 15, 22, 19],
    (p) => {
      p.eaves(79, 47, 15);
      p.grove(140, 206, 18);
      p.eaves(237, 42, 12);
    },
  ],
  FUKUOKA: [
    [18, 23, 15, 19, 15, 14, 10, 9, 6],
    (p) => {
      p.city(-20, 360, 23);
      p.highrise(62, 27, 34);
      p.neon(98);
      p.rail(177);
    },
  ],
  OITA: [
    [17, 19, 13, 10, 4, 6, 5, 4, 5],
    (p) => {
      p.city(-20, 154, 21);
      p.silos(105);
      p.works(193);
      p.ship(272);
    },
  ],
  MIYAZAKI: [
    [29, 32, 21, 17, 7, 5, 2, 2, 2, 2],
    (p) => {
      p.palms(8, 151);
      p.sails(245);
    },
  ],
  KAGOSHIMA: [
    [18, 21, 13, 9, 4, 10, 17, 34, 30, 39, 23, 16, 9],
    (p) => {
      p.city(-20, 136, 20);
      p.ferry(191);
    },
  ],
  KUMAMOTO: [
    [21, 25, 23, 15, 18, 11, 15, 20, 27, 31, 24],
    (p) => {
      p.city(-20, 360, 16);
      p.grove(28, 129, 19);
      p.eaves(241, 51, 17);
    },
  ],
  SAGA: [
    [14, 19, 16, 15, 8, 5, 7, 6, 10],
    (p) => {
      p.fields(-20, 360);
      p.power(72);
      p.silos(234);
    },
  ],
  NAGASAKI: [
    [33, 44, 38, 35, 22, 14, 21, 34, 32, 41, 35],
    (p) => {
      p.terraces(-20, 360);
      p.city(84, 147, 17);
      p.docks(221);
    },
  ],
  NAGO: [
    [2, 3, 4, 7, 11, 13, 23, 31, 24, 27],
    (p) => {
      p.sails(68);
      p.tiles(184, 155);
      p.palms(222, 72);
    },
  ],
  OKINAWA: [
    [12, 17, 11, 13, 22, 18, 11, 9],
    (p) => {
      p.city(-20, 360, 16);
      p.neon(57);
      p.tiles(117, 197);
      p.palms(195, 89);
    },
  ],
  NAHA: [
    [11, 17, 14, 9, 7, 6, 4, 5],
    (p) => {
      p.city(-20, 183, 20);
      p.tiles(17, 130);
      p.ferry(211);
      p.palms(62, 65);
    },
  ],
  ISHIGAKI: [
    [21, 24, 19, 14, 7, 3, 3, 6, 8, 4, 2],
    (p) => {
      p.tiles(-20, 112);
      p.palms(49, 96);
      p.sails(234);
      p.sails(271);
    },
  ],
};

// Far ridge, sunlit slope, foothills, shade, midtone, wall, highlight,
// roof, foliage. Pair warm windows with cool shadows even on a rainy day.
const daylight = [
  '#8481a6',
  '#aaa5bc',
  '#656988',
  '#3c405f',
  '#575f7c',
  '#9394ac',
  '#ffdaa1',
  '#b16a6f',
  '#3a6362',
];
const colours = {
  clear: daylight,
  cloudy: [
    '#858096',
    '#a49bad',
    '#6b6b81',
    '#48455f',
    '#67617a',
    '#a39299',
    '#ffddae',
    '#a8626f',
    '#4f6866',
  ],
  rain: [
    '#62557c',
    '#897994',
    '#504467',
    '#2f2b4e',
    '#494162',
    '#746289',
    '#f6b884',
    '#985472',
    '#3a4d5c',
  ],
  sunset: [
    '#995886',
    '#dd8193',
    '#703f72',
    '#3c2951',
    '#6b3b6d',
    '#b56481',
    '#ffce8c',
    '#ea637c',
    '#462f54',
  ],
  twilight: [
    '#553c77',
    '#745084',
    '#3c2b63',
    '#241536',
    '#452955',
    '#714573',
    '#ffd579',
    '#ff6e9e',
    '#312546',
  ],
  snow: [
    '#878bae',
    '#b2afcb',
    '#686988',
    '#423753',
    '#68576e',
    '#ae9aac',
    '#ffdb94',
    '#a35069',
    '#3a5368',
  ],
};

const aobayama = [
  [24, 40, 47, 36, 31, 18, 27, 23, 32, 42, 38, 46],
  (p) => {
    p.pines(-20, 360, 19);
    p.grove(-20, 108, 26);
    p.grove(88, 121, 12);
    p.grove(209, 131, 20);
  },
];

const width = 360,
  height = 64;
// Sample the bends of each municipal road for its horizon profile. Stable
// lots keep the same buildings on a retry or when seen from the ferry.
function localView(scene) {
  const { code, type, points } = scene;
  const rand = (n) => sceneryNoise(code * 37 + n);
  const pick = (n, range) => Math.floor(rand(n) * range);
  const left = pick(12, 95),
    right = 191 + pick(13, 76);
  const relief = type === 'mountain' ? 38 : type === 'city' ? 9 : 21;
  const ridge = Array.from({ length: 18 }, (_, i) => {
    const point = points[Math.floor((i * (points.length - 1)) / 17)];
    const rise = Math.abs(point[1] - points[0][1]) * 90;
    return (
      4 + Math.round(relief * (0.25 + 0.45 * rand(i) + 0.3 * Math.min(1, rise)))
    );
  });
  return [
    ridge,
    (p) => {
      if (type === 'city') {
        p.city(-20, 360, 15 + pick(22, 12));
        p.highrise(left, 18, 27 + pick(23, 16));
        p.highrise(right, 16 + pick(31, 10), 26 + pick(30, 15));
        if (rand(28) < 0.5) p.rail(60 + left);
        else p.neon(right - 52);
        p.grove(left + 22, 65, 10);
      } else if (type === 'coast' || type === 'tropical') {
        const port = scene.shoreSide > 0 ? 222 : 16;
        p.city(port === 16 ? 112 : -20, 224, 15 + pick(21, 8));
        if (type === 'tropical') {
          p.tiles(left, 114);
          p.palms(right - 30, 82);
          p.sails(port);
        } else {
          p.gables(left + 70, 132);
          p.docks(port);
          if (rand(31) < 0.5) p.ferry(port + 42);
          else p.ship(port + 47);
        }
      } else {
        p.pines(-20, 360, type === 'mountain' ? 21 : 12);
        p.fields(-20, 144 + left);
        p.gables(left + 40, 160);
        p.grove(right, 95, 16);
        if (type === 'traditional') {
          p.tiles(0, 125);
          p.eaves(105 + left, 44, 27);
        } else if (type === 'mountain') p.terraces(right - 54, 90);
        else if (rand(33) < 0.5) p.silos(right - 21);
        else p.power(left + 15);
      }
    },
  ];
}
// Draw in whole pixels, measured up from the horizon. Extend 20px beyond
// either edge to accommodate every bend without stretching the artwork.
export function paintPanorama(ctx, scene, sky, seed, view = views[scene.name]) {
  const [heights, details] = view ?? localView(scene);
  const district = scene.district ?? scene.region;
  const snow = district === 'hokkaido';
  const night = sky === 'twilight';
  const warm = night || sky === 'sunset';
  const [rock, face, foot, ink, shadow, wall, light, red, leaf] =
    (night && colours.twilight) ||
    (snow && colours.snow) ||
    colours[sky] ||
    colours.rain;
  const white = night ? '#ddb8ec' : warm ? '#ffc8b2' : '#ece7dc';
  const glass = night ? '#82cedd' : warm ? '#e285ac' : '#91b1ca';
  const tile = snow ? white : shadow;
  const { round, sin, cos } = Math;
  const rand = (i) => sceneryNoise(seed + i);
  function box(x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(
      20 + round(x),
      height - round(y) - round(h),
      round(w),
      round(h),
    );
  }
  function line(x, y, u, v, c) {
    const n = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))),
    );
    for (let i = 0; i <= n; i++)
      box(x + ((u - x) * i) / n, y + ((v - y) * i) / n, 1, 1, c);
  }
  const alps = ['KOFU', 'NAGANO', 'TOYAMA', 'GIFU'].includes(scene.name);
  const crest = (x) => {
    const q = ((x + 20) * (heights.length - 1)) / width,
      i = Math.floor(q);
    return heights[i] + (heights[i + 1] - heights[i]) * (q - i);
  };
  const slope = (x) => {
    const y = crest(x);
    return round(y * (0.63 + 0.1 * sin(x * 0.075)) + y * rand(x) * 0.09);
  };
  for (let x = -20; x < 340; x++) {
    const y = crest(x),
      summit = round(
        y +
          (rand(x + 49) - 0.5) * y * 0.075 +
          Math.min(1, y / 15) * sin(x * 0.33),
      );
    const contour = slope(x);
    box(x, 0, 1, summit, rock);
    const facet = round(
      (summit - contour) * (0.58 + 0.3 * sin(x * 0.18) + 0.11 * sin(x)),
    );
    if (facet > 0) box(x, summit - facet, 1, facet, face);
    if ((snow || alps) && summit > 26) {
      const cap = round(1 + (summit - 26) * (0.27 + rand(x) * 0.38));
      box(x, summit - cap, 1, cap, white);
    }
    box(x, 0, 1, contour, foot);
    if (contour > 8 && rand(x + 14) > 0.6) box(x, contour - 3, 1, 1, rock);
  }
  function highrise(x, w, h) {
    const side = Math.floor(w / 4);
    box(x, 0, w, h, ink);
    box(x + 1, 0, w - side - 1, h, shadow);
    box(x, h - 1, w - side, 1, wall);
    box(x + side, h, side + 2, 2, shadow);
    if (h > 20) {
      box(x + w - 4, h, 1, 5, ink);
      box(x + w - 4, h + 5, 1, 1, night ? red : light);
    }
    for (let y = 2; y < h - 2; y += 3) {
      box(x + 1, y, w - side - 1, 1, warm ? wall : glass);
      for (let j = 2; j < w - side - 1; j += 3) {
        if (rand(x + 11 * y + j) > 0.59) box(x + j, y, 2, 1, light);
        else box(x + j, y, 1, 1, shadow);
      }
      if (side > 1 && rand(x + y) > 0.45)
        box(x + w - side, y, side - 1, 1, wall);
    }
  }
  function ship(x) {
    box(x, 1, 34, 3, ink);
    box(x + 3, 0, 28, 1, shadow);
    box(x + 5, 4, 21, 2, red);
    box(x + 26, 4, 4, 5, white);
    box(x + 25, 6, 6, 1, shadow);
    box(x + 8, 4, 1, 6, ink);
    line(x + 9, 9, x + 13, 6, ink);
  }
  return details({
    highrise,
    ship,
    city(x, w, h) {
      const end = x + w;
      for (; x < end; ) {
        const size = 7 + Math.floor(rand(x + 89) * 8);
        highrise(x, size, round(h * (0.35 + rand(x) * 0.65)));
        x += size + Math.floor(rand(x + 49) * 3);
      }
    },
    neon(x) {
      for (let j = 0; j < 3; j++) {
        const u = x + 14 * j,
          h = [21, 30, 17][j],
          lit = [light, red, glass][j];
        box(u, 0, 13, h, ink);
        box(u + 1, h - 7, 11, 6, lit);
        box(u + 2, h - 6, 9, 4, shadow);
        for (let i = 0; i < 3; i++)
          box(u + 3 + i * 3, h - 5, 1 + (i % 2), 2, lit);
        for (let y = 2; y < h - 8; y += 4) box(u + 1, y, 11, 2, wall);
      }
    },
    gables(x, w) {
      for (let i = x; i < x + w - 12; i += 15) {
        const h = 5 + round(rand(i) * 5);
        box(i, 0, 14, h, ink);
        box(i + 1, 0, 10, h, wall);
        for (let j = 0; j < 6; j++)
          box(i + j, h + j, 14 - 2 * j, 1, j === 0 ? ink : snow ? white : red);
        for (let j = 0; j < 3; j++)
          box(i + 2 + j * 3, h - 4, 2, 3, j === 1 ? light : shadow);
      }
    },
    eaves(x, w, h) {
      for (let i = 0; i < 2; i++) {
        const y = i * h * 0.48,
          n = round((w * (1 - i * 0.32)) / 2);
        box(x - n + 5, y, 2 * n - 10, h * 0.48, ink);
        for (let j = 7; j < 2 * n - 6; j += 4)
          box(x - n + j, y, 2, h * 0.4, i ? wall : light);
        const base = y + h * 0.43;
        for (let j = -n; j <= n; j++) {
          const lift = Math.abs(j) > n - 4 ? Math.abs(j) - n + 4 : 0;
          const rise = round(4 * (1 - Math.abs(j) / n));
          box(x + j, base + lift, 1, 2 + rise, ink);
          box(x + j, base + lift + 2 + rise, 1, 1, tile);
        }
      }
    },
    tiles(x, w) {
      for (let u = x; u < x + w - 18; u += 19) {
        const h = 5 + round(rand(u) * 6);
        box(u, 0, 18, h, wall);
        for (let j = 0; j < 4; j++)
          box(u + j, h + j, 18 - 2 * j, 1, j === 3 ? light : red);
        for (let j = 0; j < 3; j++) box(u + j * 5 + 2, h - 4, 3, 3, shadow);
      }
    },
    terraces(x, w) {
      for (let i = x; i < x + w - 3; i += 4) {
        for (let j = 3; j < slope(i) + 3; j += 4) {
          if (rand(i * j + 17) < 0.28) continue;
          box(i, j, 4, 3, shadow);
          box(i, j + 2, 4, 1, warm ? wall : red);
          box(i + 1, j, 2, 1, rand(i + j) < 0.2 ? glass : light);
        }
      }
    },
    rail(x) {
      for (let i = 0; i < 5; i++) {
        const u = x + 23 * i;
        box(u, 0, 22, 9, shadow);
        box(u, 9, 22, 2, white);
        box(u, 1, 22, 2, red);
        for (let j = 0; j < 5; j++)
          box(u + 2 + 4 * j, 5, 3, 3, j % 2 ? glass : light);
      }
      for (const i of [0, 57, 114]) box(x + i, 0, 1, 18, ink);
      box(x, 16, 115, 1, ink);
    },
    pines(x, w, h = 14) {
      for (let u = x; u < x + w; u += 4) {
        const top = round(h * (0.55 + rand(u) * 0.6));
        for (let j = 0; j < top; j++) {
          const r = Math.floor((top - j) * 0.29);
          box(u - r, j, 2 * r + 1, 1, leaf);
          if (r > 1) box(u - r, j, r, 1, snow ? glass : ink);
          if (snow && j % 4 === 0) box(u - r, j, r + 2, 1, white);
        }
      }
    },
    grove(x, w, h) {
      const autumn = district === 'tohoku';
      for (let u = x; u < x + w; u += 5) {
        const t = Math.max(5, round(h * (0.4 + rand(u) * 0.48)));
        box(u - 4, 0, 9, t, ink);
        for (let j = -5; j <= 5; j++) {
          const r = round(Math.sqrt(29 - j * j));
          box(u + j, t - r, 1, 2 * r, autumn ? red : leaf);
          box(u + j, t + r - 2, 1, 2, autumn ? '#ffb265' : foot);
        }
        if (scene.name === 'MATSUYAMA' || scene.name === 'WAKAYAMA')
          box(u, t, 2, 2, '#ffa438');
      }
    },
    palms(x, w) {
      for (let u = x; u < x + w; u += 17) {
        const h = round(11 + rand(u) * 14);
        line(u - 2, 0, u, h, ink);
        line(u - 1, 0, u, h - 1, ink);
        for (const side of [-1, 1])
          for (let j = 0; j < 3; j++) {
            const dx = side * (3 + 3 * j);
            line(u, h, u + dx * 0.6, h + 4 - 2 * j, ink);
            line(u + dx * 0.6, h + 4 - 2 * j, u + dx, h + 2 - 3 * j, leaf);
            line(u + dx * 0.6, h + 3 - 2 * j, u + dx, h + 1 - 3 * j, ink);
          }
      }
    },
    fields(x, w) {
      for (let j = 0; j < 5; j++) {
        const y = 2 * j;
        for (let u = x; u < x + w; u++)
          box(
            u,
            y + round(1 + sin(u * 0.046)),
            1,
            2,
            j % 2 ? leaf : warm ? wall : '#90a17a',
          );
      }
    },
    power(x) {
      for (const i of [0, 53, 106]) {
        const u = x + i;
        for (const side of [-1, 1]) line(u + side * 5, 0, u, 28, ink);
        for (const y of [12, 18, 24]) {
          box(u - 6, y, 13, 1, ink);
          if (i < 106)
            for (let j = 0; j < 53; j++)
              box(u + j, y - round(sin((j * Math.PI) / 53) * 3), 1, 1, ink);
        }
      }
    },
    silos(x) {
      for (let j = 0; j < 3; j++) {
        const u = x + 11 * j;
        box(u, 0, 10, 15, shadow);
        box(u + 1, 0, 6, 15, wall);
        box(u + 1, 15, 8, 2, ink);
        box(u + 3, 17, 4, 1, ink);
      }
      box(x + 11, 0, 5, 24, ink);
      box(x + 8, 23, 11, 2, red);
    },
    wind(x, h) {
      box(x, 0, 2, h, shadow);
      for (let k = 0; k < 3; k++) {
        const a = (k * 2 * Math.PI) / 3 + 0.9 + h * 0.12;
        line(x, h, x + cos(a) * h * 0.55, h + sin(a) * h * 0.55, white);
      }
      box(x, h, 2, 2, red);
    },
    works(x) {
      for (const [dx, h] of [
        [0, 24],
        [14, 36],
        [35, 20],
        [44, 28],
      ]) {
        const u = x + dx;
        box(u, 0, 5, h, ink);
        for (let y = 12; y < h; y += 4) box(u, y, 4, 2, red);
        box(u, h, 5, 1, light);
      }
      box(x - 6, 0, 64, 10, shadow);
      for (let j = 0; j < 12; j++) box(x - 4 + 5 * j, 6, 2, 1, light);
      box(x - 6, 11, 64, 2, wall);
    },
    docks(x) {
      for (const [dx, h] of [
        [0, 28],
        [31, 21],
      ]) {
        const u = x + dx;
        box(u, 0, 3, h, ink);
        box(u - 6, h - 9, 33, 2, ink);
        box(u - 6, h - 8, 33, 1, red);
        line(u + 2, h, u + 25, h - 8, ink);
        line(u + 3, 2, u + 13, h - 8, ink);
        box(u + 21, h - 17, 1, 8, ink);
        box(u + 19, h - 18, 5, 2, wall);
      }
      for (let j = 0; j < 9; j++)
        box(x - 2 + 7 * j, 0, 6, ((3 * j) % 7) + 2, j % 2 ? shadow : red);
    },
    ferry(x) {
      box(x, 0, 45, 5, ink);
      box(x + 4, 5, 37, 5, white);
      box(x + 5, 2, 40, 2, red);
      box(x + 27, 10, 11, 3, white);
      box(x + 8, 10, 6, 7, shadow);
      box(x + 8, 14, 6, 2, red);
      box(x + 30, 12, 1, 7, ink);
      for (let i = 0; i < 9; i++)
        box(x + 6 + i * 4, 7, 2, 2, night ? light : shadow);
    },
    sails(x) {
      for (let j = 0; j < 2; j++) {
        const u = x + j * 17,
          h = 17 - 7 * j;
        box(u - 7, 0, 15, 2, ink);
        box(u, 2, 1, h, shadow);
        for (let i = 0; i < h - 1; i++)
          box(u + 1, 3 + i, Math.ceil((h - 1 - i) * 0.45), 1, white);
      }
    },
  });
}

// Only the current skyline and nearby approaches need live canvases.
const cache = new Map();
function panorama(m, view) {
  const key = view ?? m.scene;
  if (!cache.has(key)) {
    const art = createCanvas(width, height);
    paintPanorama(
      art.getContext('2d'),
      m.scene,
      m.japan.weather.to,
      m.japan.seed,
      view,
    );
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    cache.set(key, art);
  }
  return cache.get(key);
}

export function drawPanorama(ctx, m, horizon) {
  const x = Math.round(-20 - m.bend * 0.14),
    y = Math.round(horizon) - height;
  const { scene } = m;
  if (scene.name !== 'SENDAI') {
    ctx.drawImage(panorama(m), x, y);
    return;
  }
  const [entry, exit] = scene.tunnelSpans[0];
  const fraction = (m.t - scene.start) / scene.duration;
  const west = Math.min(1, Math.max(0, (fraction - entry) / (exit - entry)));
  const alpha = ctx.globalAlpha;
  if (west < 1) {
    ctx.globalAlpha = alpha * (1 - west);
    ctx.drawImage(panorama(m), x, y);
  }
  if (west > 0) {
    ctx.globalAlpha = alpha * west;
    ctx.drawImage(panorama(m, aobayama), x, y);
  }
  ctx.globalAlpha = alpha;
}
