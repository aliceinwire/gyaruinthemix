import { REAR_LAMPS } from './vehicle-lights.js';
import { CHALLENGERS } from './rival-roster.js';
import { panelTones } from './rival-finish.js';

// The parked sprite includes the crew. The gaps between their legs and
// between the two figures still show the doors and rocker panel.
export const PARKED_CREW = [
  [18, 0, 35, 25],
  [26, 25, 9, 9],
  [40, 25, 10, 7],
  [24, 34, 10, 5],
  [22, 39, 12, 5],
  [38, 32, 13, 7],
  [36, 39, 15, 5],
];

// Native panel shades, from recessed seams to highlights. The Sprint shares
// the Roadster's metalwork. Its window trim and tail lights are separate.
const roadster = [
  0x49102f, 0x561a40, 0x730e49, 0x91124c, 0xae0a61, 0xd90a6d, 0xf61981,
  0xf5417f, 0xf86e8a,
];
const sprint = [
  0x172343, 0x183752, 0x17506d, 0x0f6c83, 0x0c8d95, 0x0ab3a6, 0x28dac1,
  0x62f4cd, 0xb2ffed,
];
const tones = (colors) => new Map(colors.map((color, tone) => [color, tone]));
const panels = {
  roadster: tones(roadster),
  sprint: tones(sprint),
  comet: new Map([
    [0x40205e, 1],
    [0x6128ae, 3],
    [0x934cff, 5],
    [0xc493ff, 7],
    [0xeafd39, 8],
  ]),
};
const paint = {
  ...Object.fromEntries(
    CHALLENGERS.map(({ id, color }) => [id, panelTones(color)]),
  ),
  sprint,
  miki: [
    0x320e34, 0x510f46, 0x7f0c48, 0xa80e54, 0xd71b62, 0xf73975, 0xff6992,
    0xff98b0, 0xffc9cf,
  ],
  aya: [
    0x0f1337, 0x132153, 0x143775, 0x08558d, 0x057fa1, 0x00b4bb, 0x20dfd0,
    0x79ffe3, 0xc7fff1,
  ],
  rin: [
    0x210e2c, 0x3e1435, 0x631c3b, 0x8f2535, 0xbb402a, 0xe76a1e, 0xffa323,
    0xffcf5c, 0xffe9a1,
  ],
};

// Apply once per cached variant. Never infer body paint from hue alone:
// the crew's clothes and the turn signals share colours with the body.
export function paintPanels(ctx, pose, model, finish) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const { data } = image;
  const colors = paint[finish];
  const shades = panels[model];
  const lamps = REAR_LAMPS[pose];
  // In motion, the crew are drawn separately on top of the mirrors and trim.
  const top = pose === 3 ? 18 : 0;
  for (let y = top; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!data[i + 3]) continue;
      const rgb = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      const shade = shades.get(rgb);
      if (shade === undefined) continue;
      if (
        pose === 3 &&
        PARKED_CREW.some(
          ([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h,
        )
      )
        continue;
      if (
        lamps?.some(
          (l) => x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h,
        )
      )
        continue;
      if (
        pose >= 3 &&
        y >= top + 12 &&
        (Math.abs(x - 13) < 6 || Math.abs(x - (pose === 3 ? 59 : 60)) < 6)
      )
        continue;
      const color = colors[shade];
      data[i] = color >>> 16;
      data[i + 1] = (color >>> 8) & 255;
      data[i + 2] = color & 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}
