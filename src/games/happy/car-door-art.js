import { createCanvas } from './canvas.js';
import { finishes, signature } from './rival-finish.js';

// The door spans 31 by 10 pixels on the road. Work at garage scale so the
// metallic edges, petal veins and the fold in the flag survive a close-up.
function hibiscus(x, y) {
  const u = x - 46,
    v = y - 14;
  const radius = Math.hypot(u / 18, v / 15);
  const angle = Math.atan2(u, -v);
  const petal = Math.abs(Math.sin(2.5 * angle));
  const edge = 1 - 0.58 * petal ** 4;

  // The gold stamen arcs out of the centre over the top-right petal.
  if (u >= 0 && u < 16) {
    const stem = v + u * 0.86 - u * u * 0.018;
    if (u >= 10 && (u % 3 === 1 ? Math.abs(stem) < 3 : Math.abs(stem) < 1))
      return '#ffde32';
    if (u < 12 && Math.abs(stem) <= 1.4)
      return stem > 0.35 ? '#ff9718' : '#fff291';
  }
  if (radius < edge + 0.08) {
    if (radius > edge) return '#610938';
    if (radius > edge - 0.12) return '#fff7db';
    if (radius < 0.2) return '#820935';
    const streak = 0.08 * Math.sin(35 * angle + radius * 2);
    const shade = (radius + streak) / edge;
    if (shade < 0.43) return '#c50643';
    if (shade < 0.57) return '#ff3460';
    if (shade < 0.72) return '#ff849a';
    return '#ffcecc';
  }

  // Two pairs of leaves over swept pearl ribbons.
  const dx = Math.abs(u),
    dy = Math.abs(v);
  const vein = dy - 0.48 * dx + 2;
  if (dx < 30 && Math.abs(vein) < 5 * Math.sin(((dx - 9) * Math.PI) / 21)) {
    if (Math.abs(vein) < 0.8) return '#baffdf';
    return vein > 0 ? '#0bc09b' : '#12615c';
  }
  const stripe = v - 3 + (dx - 17) ** 2 / 70;
  if (stripe < -2 && stripe > -3.5) return '#ff748f';
  if (stripe >= 0 && stripe < 2) return '#fff1ca';
  if (stripe >= 2 && stripe < 5) return '#ed3964';
  if (stripe >= 5 && stripe < 6) return '#850635';
}

function checkers(x, y) {
  const u = x + Math.floor(y / 3);
  const v = y - Math.round(5 * Math.cos(x / 30));
  if (u < 7 || u >= 93 || v < 5 || v >= 25) return;
  if (v === 5 || v === 24) return '#55cdcc';
  const square = Math.floor(u / 9) + Math.floor((v - 6) / 9);
  if (square % 2) return v < 9 ? '#25446c' : '#0b1230';
  return v < 14 ? '#fffef2' : v < 21 ? '#c5fff4' : '#69ded8';
}

function gold(x, y) {
  const u = x + Math.floor(y * 1.1);
  const stripe = Math.abs(u - 62);
  if (stripe <= 19) {
    if (stripe === 18) return '#ffdf58';
    if (stripe < 4 || stripe > 14) return '#2b1030';
    if (stripe > 12) return '#a54319';
    if (stripe < 6 || y === 3) return '#fff9cd';
    return y < 8 ? '#ffe358' : y < 16 ? '#ffa312' : '#ffd840';
  }
  const edge = y - Math.floor(x / 14);
  if (edge === 4 || edge === 15) return '#ffe882';
  if (edge === 5 || edge === 14) return '#e37c22';
  if (edge > 5 && edge < 14) return edge === 9 ? '#8c2743' : '#4c1437';
}

const motifs = { miki: hibiscus, aya: checkers, rin: gold };

export function doorMotif(livery) {
  return motifs[livery] ?? ((x, y) => signature(finishes[livery], x, y));
}

export function paintDoor(sideCar, livery) {
  const motif = doorMotif(livery);
  const scale = 3;
  const closeup = createCanvas(sideCar.width * scale, sideCar.height * scale);
  const g = closeup.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(sideCar, 0, 0, closeup.width, closeup.height);
  const native = sideCar.getContext('2d');
  for (let y = 0; y < 10 * scale; y++) {
    for (let x = 0; x < 31 * scale; x++) {
      const color = motif(x, y);
      if (!color) continue;
      g.fillStyle = color;
      g.fillRect(21 * scale + x, 10 * scale + y, 1, 1);
      // Sample the centre of each native pixel without blurring its edges.
      if (x % scale === 1 && y % scale === 1) {
        native.fillStyle = color;
        native.fillRect(
          21 + Math.floor(x / scale),
          10 + Math.floor(y / scale),
          1,
          1,
        );
      }
    }
  }
  return closeup;
}
