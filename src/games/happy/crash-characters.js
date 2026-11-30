import { createCanvas } from './canvas.js';

/** Full-body recovery poses share the driver's and passenger's clothing colours. */
export function createCrashCharacters(palette) {
  const make = (actor, seated) => {
    const canvas = createCanvas(seated ? 42 : 40, seated ? 38 : 48),
      g = canvas.getContext('2d');
    canvas.anchorX = Math.floor(canvas.width / 2);
    canvas.anchorY = canvas.height - 2;
    const rect = (x, y, w, h, color) => {
      g.fillStyle = palette[color];
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const poly = (points, color) => {
      const low = Math.ceil(Math.min(...points.map((p) => p[1]))),
        high = Math.floor(Math.max(...points.map((p) => p[1])));
      for (let y = low; y < high; y++) {
        const xs = [];
        for (let i = 0; i < points.length; i++) {
          const a = points[i],
            b = points[(i + 1) % points.length];
          if (
            (a[1] <= y + 0.5 && b[1] > y + 0.5) ||
            (b[1] <= y + 0.5 && a[1] > y + 0.5)
          )
            xs.push(a[0] + ((y + 0.5 - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i < xs.length; i += 2)
          rect(
            Math.ceil(xs[i]),
            y,
            Math.max(1, Math.ceil(xs[i + 1]) - Math.ceil(xs[i])),
            1,
            color,
          );
      }
    };
    const chain = (points, shade = 29) => {
      for (const [x, y] of points) {
        rect(x, y, 2, 2, 1);
        rect(x, y, 1, 1, shade);
      }
    };
    const head = (cx, top, back = false) => {
      // Layered curls, dark roots and fine light strands keep the face readable.
      const hair = actor ? 27 : 28;
      if (back) {
        poly(
          [
            [cx - 7, top + 1],
            [cx - 3, top - 1],
            [cx + 5, top],
            [cx + 9, top + 4],
            [cx + 10, top + 14],
            [cx + 8, top + 24],
            [cx + 4, top + 26],
            [cx - 8, top + 22],
            [cx - 10, top + 12],
            [cx - 9, top + 4],
          ],
          1,
        );
        poly(
          [
            [cx - 7, top + 2],
            [cx - 3, top],
            [cx + 5, top + 1],
            [cx + 8, top + 5],
            [cx + 8, top + 16],
            [cx + 6, top + 24],
            [cx - 7, top + 21],
            [cx - 9, top + 11],
          ],
          25,
        );
        poly(
          [
            [cx - 6, top + 1],
            [cx + 3, top + 1],
            [cx + 7, top + 5],
            [cx + 7, top + 14],
            [cx + 5, top + 22],
            [cx - 6, top + 21],
            [cx - 8, top + 12],
            [cx - 8, top + 6],
          ],
          hair,
        );
        return;
      }
      rect(cx - 4, top + 3, 10, 13, 26);
      rect(cx - 4, top + 4, 9, 10, 27);
      rect(cx - 3, top + 4, 7, 8, 28);
      rect(cx - 2, top + 6, 6, 7, 27);
      // Eyeliner, lashes, blush and a small open-mouthed surprised expression.
      for (const x of [cx - 3, cx + 2]) {
        rect(x, top + 7, 3, 2, 1);
        rect(x - 1, top + 6, 1, 2, 1);
        rect(x + 1, top + 8, 1, 1, 9);
      }
      rect(cx - 1, top + 10, 1, 1, 26);
      rect(cx - 3, top + 10, 2, 1, 25);
      rect(cx + 3, top + 10, 2, 1, 25);
      rect(cx, top + 12, 3, 2, 23);
      rect(cx + 1, top + 12, 1, 1, 22);
      rect(cx - 2, top + 15, 5, 3, 26);
      rect(cx - 1, top + 15, 3, 2, 27);
      // Swept fringe and bright sections never cover both eyes.
      poly(
        [
          [cx - 7, top + 3],
          [cx - 3, top],
          [cx + 4, top + 1],
          [cx + 7, top + 5],
          [cx + 5, top + 6],
          [cx + 1, top + 3],
          [cx - 2, top + 4],
          [cx - 5, top + 8],
        ],
        hair,
      );
      rect(cx - 6, top + 3, 2, 4, 29);
      rect(cx - 3, top + 1, 2, 2, 29);
      rect(cx + 3, top + 2, 2, 2, 29);
      for (const [side, phase] of [
        [-1, 0],
        [1, 2],
      ])
        for (let y = top + 9; y < top + 23; y += 4) {
          const x = cx + side * (7 + ((Math.floor(y / 4) + phase) % 2));
          rect(x - 1, y, 3, 3, hair);
          rect(x, y, 1, 2, 29);
          rect(x - 1, y + 3, 2, 1, 25);
        }
      rect(cx - 6, top + 11, 1, 4, 29);
      rect(cx + 6, top + 11, 1, 4, 29);
      if (actor) {
        rect(cx + 6, top + 1, 3, 3, 1);
        rect(cx + 8, top + 3, 2, 2, 9);
        rect(cx + 5, top + 4, 2, 1, 9);
      } else {
        rect(cx - 5, top + 1, 3, 1, 23);
        rect(cx - 7, top + 13, 1, 5, 9);
      }
    };
    const bodice = (cx, y) => {
      poly(
        [
          [cx - 6, y],
          [cx + 5, y],
          [cx + 7, y + 10],
          [cx + 5, y + 14],
          [cx - 6, y + 14],
          [cx - 8, y + 8],
        ],
        1,
      );
      rect(cx - 5, y + 1, 10, 11, actor ? 8 : 2);
      rect(cx - 3, y + 2, 6, 7, 1);
      rect(cx - 5, y + 1, 2, 8, actor ? 9 : 6);
      rect(cx + 4, y + 2, 2, 8, actor ? 7 : 3);
      rect(cx - 5, y + 9, 11, 3, 1);
      for (let x = cx - 5; x <= cx + 5; x += 3) rect(x, y + 11, 2, 1, 8);
      rect(cx - 1, y + 10, 3, 2, 29);
      rect(cx - 1, y + 10, 1, 1, 9);
      chain(
        [
          [cx + 3, y + 12],
          [cx + 5, y + 13],
          [cx + 7, y + 12],
        ],
        actor ? 8 : 29,
      );
      rect(cx - 3, y - 1, 6, 2, 27);
      chain(
        [
          [cx - 2, y],
          [cx, y + 1],
          [cx + 2, y],
        ],
        8,
      );
    };
    const skirt = (cx, y) => {
      poly(
        [
          [cx - 6, y],
          [cx + 6, y],
          [cx + 9, y + 6],
          [cx - 9, y + 6],
        ],
        1,
      );
      rect(cx - 6, y + 1, 12, 4, actor ? 7 : 23);
      if (actor) {
        for (const x of [cx - 5, cx - 1, cx + 3]) rect(x, y + 1, 2, 4, 9);
        rect(cx - 7, y + 3, 14, 1, 3);
      } else {
        for (const [x, yy] of [
          [-4, 1],
          [2, 1],
          [-1, 3],
          [5, 3],
        ]) {
          rect(cx + x, y + yy, 2, 2, 1);
          rect(cx + x, y + yy, 1, 1, 28);
        }
      }
    };
    head(seated ? 21 : 20, seated ? 1 : 3, true);
    if (seated) {
      // Bent thighs and upright torso form a broad seated silhouette.
      poly(
        [
          [18, 25],
          [10, 25],
          [5, 30],
          [7, 34],
          [16, 34],
          [21, 29],
        ],
        1,
      );
      poly(
        [
          [19, 26],
          [11, 26],
          [7, 30],
          [9, 32],
          [16, 32],
          [20, 29],
        ],
        26,
      );
      poly(
        [
          [20, 27],
          [26, 25],
          [33, 28],
          [36, 33],
          [32, 35],
          [24, 32],
        ],
        1,
      );
      poly(
        [
          [22, 27],
          [26, 26],
          [31, 29],
          [33, 32],
          [30, 33],
          [25, 31],
        ],
        27,
      );
      rect(7, 31, 8, 5, 1);
      rect(8, 32, 6, 2, actor ? 9 : 6);
      rect(6, 35, 11, 2, 0);
      rect(29, 32, 7, 4, 1);
      rect(29, 33, 6, 1, actor ? 8 : 6);
      rect(27, 35, 11, 2, 0);
      rect(9, 32, 2, 1, 9);
      rect(32, 33, 1, 2, 8);
      bodice(21, 16);
      skirt(21, 26);
      // Braced hands, bent elbows and bracelets sit on the road beside the hips.
      for (const side of [-1, 1]) {
        poly(
          [
            [21 + side * 5, 17],
            [21 + side * 8, 18],
            [21 + side * 12, 27],
            [21 + side * 15, 31],
            [21 + side * 12, 33],
            [21 + side * 8, 28],
          ],
          1,
        );
        poly(
          [
            [21 + side * 6, 18],
            [21 + side * 8, 19],
            [21 + side * 11, 27],
            [21 + side * 13, 31],
            [21 + side * 11, 32],
            [21 + side * 8, 27],
          ],
          26,
        );
        rect(21 + side * 12 - 1, 30, 3, 2, 29);
        rect(21 + side * 13 - 2, 32, 5, 2, 27);
        rect(21 + side * 13 - 2, 34, 5, 1, 25);
      }
      head(21, 1);
    } else {
      // One knee lifts while the other boot trails; the shoulders stay distinct.
      poly(
        [
          [14, 29],
          [19, 31],
          [14, 36],
          [8, 39],
          [5, 36],
          [11, 32],
        ],
        1,
      );
      poly(
        [
          [15, 31],
          [17, 32],
          [12, 36],
          [8, 37],
          [7, 36],
        ],
        27,
      );
      poly(
        [
          [21, 30],
          [27, 30],
          [28, 38],
          [25, 44],
          [20, 43],
          [22, 37],
        ],
        1,
      );
      poly(
        [
          [23, 31],
          [26, 31],
          [26, 37],
          [24, 40],
          [22, 40],
        ],
        26,
      );
      poly(
        [
          [4, 34],
          [9, 36],
          [8, 41],
          [3, 42],
          [1, 39],
        ],
        1,
      );
      rect(3, 37, 4, 3, actor ? 9 : 6);
      rect(2, 40, 7, 2, 0);
      rect(21, 38, 6, 7, 1);
      rect(22, 39, 4, 4, actor ? 9 : 6);
      rect(20, 44, 9, 2, 0);
      rect(23, 40, 1, 2, 8);
      bodice(20, 19);
      skirt(20, 29);
      poly(
        [
          [14, 20],
          [10, 20],
          [7, 14],
          [6, 10],
          [2, 11],
          [3, 17],
          [9, 25],
          [14, 25],
        ],
        1,
      );
      poly(
        [
          [13, 21],
          [11, 22],
          [6, 16],
          [5, 12],
          [3, 12],
          [5, 17],
          [10, 24],
          [13, 23],
        ],
        27,
      );
      rect(3, 10, 4, 3, 27);
      rect(4, 14, 3, 1, 29);
      poly(
        [
          [25, 20],
          [29, 19],
          [32, 23],
          [35, 20],
          [38, 22],
          [34, 27],
          [29, 27],
          [25, 24],
        ],
        1,
      );
      poly(
        [
          [26, 21],
          [29, 21],
          [31, 25],
          [34, 22],
          [36, 23],
          [33, 26],
          [29, 25],
          [26, 23],
        ],
        26,
      );
      rect(35, 20, 4, 3, 27);
      rect(34, 23, 3, 1, 29);
      head(20, 3);
    }
    return canvas;
  };
  return [0, 1].map((actor) => ({
    flight: make(actor, false),
    seated: make(actor, true),
  }));
}
