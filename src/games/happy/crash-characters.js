import { createCanvas } from './canvas.js';

export const CRASH_CHARACTER_SIZE = 48;
export const CRASH_CHARACTER_POSES = Object.freeze([
  'launch',
  'tuck',
  'brace',
  'seated',
]);
export const CRASH_HEAD_FRAMES = Object.freeze([0, 2, 1, 0]);
export const CRASH_HEAD_ROWS = 19;

/** The same heads and tops used in the cockpit stay at their original pixel scale. */
export function createCrashCharacters(palette, occupants) {
  if (!occupants || occupants.length < 6 || occupants.some((p) => !p?.image))
    throw new Error('Crash crew artwork unavailable');
  return [0, 1].map((actor) =>
    Object.fromEntries(
      CRASH_CHARACTER_POSES.map((pose, frame) => {
        const canvas = createCanvas(CRASH_CHARACTER_SIZE, 56),
          g = canvas.getContext('2d'),
          cx = 24,
          head = occupants[actor * 3 + CRASH_HEAD_FRAMES[frame]],
          headX = cx + Math.round(-head.anchorX);
        const rect = (x, y, w, h, c) => {
          g.fillStyle = palette[c];
          g.fillRect(
            Math.round(x),
            Math.round(y),
            Math.round(w),
            Math.round(h),
          );
        };
        const poly = (points, c) => {
          for (
            let y = Math.ceil(Math.min(...points.map((p) => p[1])));
            y < Math.max(...points.map((p) => p[1]));
            y++
          ) {
            const xs = [];
            for (let i = 0; i < points.length; i++) {
              const a = points[i],
                b = points[(i + 1) % points.length];
              if (
                (a[1] <= y + 0.5 && b[1] > y + 0.5) ||
                (b[1] <= y + 0.5 && a[1] > y + 0.5)
              )
                xs.push(
                  a[0] + ((y + 0.5 - a[1]) * (b[0] - a[0])) / (b[1] - a[1]),
                );
            }
            xs.sort((a, b) => a - b);
            for (let i = 0; i < xs.length; i += 2)
              rect(
                Math.ceil(xs[i]),
                y,
                Math.max(1, Math.ceil(xs[i + 1]) - Math.ceil(xs[i])),
                1,
                c,
              );
          }
        };
        const stroke = (a, b, width, c) => {
          const steps = Math.max(
            Math.abs(b[0] - a[0]),
            Math.abs(b[1] - a[1]),
            1,
          );
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            rect(
              a[0] + (b[0] - a[0]) * u - width / 2,
              a[1] + (b[1] - a[1]) * u - width / 2,
              width,
              width,
              c,
            );
          }
        };
        const limb = (a, b, c, width = 4) => {
          stroke(a, b, width + 2, 1);
          stroke(a, b, width, c);
          stroke(
            [a[0] - 1, a[1]],
            [b[0] - 1, b[1]],
            1,
            c === 26 ? 27 : c === 6 ? 8 : 3,
          );
        };
        const boot = (x, y, side = 1) => {
          poly(
            [
              [x - 4, y - 2],
              [x + 3, y - 2],
              [x + 3, y + 3],
              [x + side * 6, y + 4],
              [x + side * 6, y + 6],
              [x - 4, y + 6],
            ],
            1,
          );
          rect(x - 2, y - 1, 4, 5, 2);
          rect(x - 2, y, 1, 3, 6);
          rect(x - 3, y + 5, side > 0 ? 10 : 6, 1, 0);
          rect(x, y, 2, 1, 8);
          rect(x, y + 2, 2, 1, 7);
        };
        const hand = (x, y) => {
          rect(x - 2, y - 1, 6, 4, 1);
          rect(x - 1, y - 1, 4, 3, 26);
          rect(x - 1, y - 1, 3, 1, 27);
          rect(x + 3, y, 2, 2, 27);
          rect(x - 1, y + 2, 1, 1, 25);
          rect(x + 1, y + 2, 1, 1, 25);
        };
        const poses = [
            {
              hip: 33,
              knees: [
                [14, 37],
                [31, 39],
              ],
              feet: [
                [8, 44],
                [34, 46],
              ],
              elbows: [
                [9, 22],
                [38, 26],
              ],
              hands: [
                [5, 16],
                [43, 21],
              ],
            },
            {
              hip: 31,
              knees: [
                [14, 34],
                [30, 33],
              ],
              feet: [
                [12, 39],
                [32, 40],
              ],
              elbows: [
                [11, 27],
                [36, 27],
              ],
              hands: [
                [15, 22],
                [33, 22],
              ],
            },
            {
              hip: 31,
              knees: [
                [14, 34],
                [33, 34],
              ],
              feet: [
                [9, 39],
                [38, 39],
              ],
              elbows: [
                [11, 29],
                [37, 29],
              ],
              hands: [
                [7, 36],
                [41, 36],
              ],
            },
            {
              hip: 29,
              knees: [
                [13, 31],
                [35, 31],
              ],
              feet: [
                [10, 36],
                [38, 36],
              ],
              elbows: [
                [10, 30],
                [38, 30],
              ],
              hands: [
                [5, 39],
                [43, 39],
              ],
            },
          ],
          p = poses[frame],
          shirt = actor ? 6 : 2;
        for (let side = 0; side < 2; side++) {
          limb([cx + (side ? 4 : -4), p.hip], p.knees[side], 26, 5);
          limb(p.knees[side], p.feet[side], 26, 4);
          rect(p.knees[side][0] - 2, p.knees[side][1] - 2, 4, 3, 27);
          boot(...p.feet[side], side ? 1 : -1);
        }
        poly(
          [
            [17, 19],
            [30, 19],
            [32, p.hip - 2],
            [28, p.hip + 2],
            [18, p.hip + 2],
            [15, p.hip - 2],
          ],
          1,
        );
        poly(
          [
            [18, 20],
            [29, 20],
            [30, p.hip - 2],
            [27, p.hip],
            [19, p.hip],
            [17, p.hip - 2],
          ],
          shirt,
        );
        rect(18, 21, 2, p.hip - 23, actor ? 8 : 17);
        rect(28, 22, 2, p.hip - 23, actor ? 5 : 3);
        if (actor) {
          rect(22, 22, 2, 5, 8);
          rect(24, 23, 1, 1, 9);
          rect(24, 26, 1, 1, 9);
        } else {
          rect(20, 24, 7, 3, 1);
          rect(20, 25, 1, 2, 17);
        }
        // Denim folds, belt hardware and a short waist chain use the cockpit palette.
        rect(17, p.hip - 2, 14, 5, 1);
        rect(18, p.hip - 1, 12, 3, 5);
        rect(19, p.hip - 1, 4, 1, 7);
        rect(26, p.hip - 1, 3, 1, 6);
        rect(17, p.hip - 3, 14, 2, 1);
        rect(23, p.hip - 3, 3, 2, 8);
        for (const [x, y] of [
          [29, p.hip],
          [31, p.hip + 1],
          [33, p.hip],
        ])
          rect(x, y, 1, 1, 29);
        for (let side = 0; side < 2; side++) {
          const shoulder = [side ? 31 : 16, 21],
            elbow = p.elbows[side],
            palm = p.hands[side];
          limb(shoulder, elbow, shirt, 4);
          limb(elbow, palm, 26, 3);
          rect(palm[0] - 2, palm[1] - 3, 4, 1, actor ? 8 : 29);
          hand(...palm);
        }
        // Copy the actual cockpit artwork, including its face, hair and collar.
        g.clearRect(headX, 0, 24, CRASH_HEAD_ROWS);
        g.imageSmoothingEnabled = false;
        g.drawImage(
          head.image,
          0,
          0,
          24,
          CRASH_HEAD_ROWS,
          headX,
          0,
          24,
          CRASH_HEAD_ROWS,
        );
        g.drawImage(
          head.image,
          7,
          CRASH_HEAD_ROWS,
          12,
          4,
          headX + 7,
          CRASH_HEAD_ROWS,
          12,
          4,
        );
        const pixels = g.getImageData(0, 0, 48, 56).data;
        let bottom = 0;
        for (let y = 0; y < 56; y++)
          for (let x = 0; x < 48; x++)
            if (pixels[(y * 48 + x) * 4 + 3] > 128) bottom = y;
        canvas.anchorX = cx;
        canvas.anchorY = bottom + 1;
        return [pose, canvas];
      }),
    ),
  );
}
