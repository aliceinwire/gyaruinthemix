const coasts = ['north', 'south', 'hiroshima', 'motobu', 'flight'];

// Each leg gets a separate view of its destination. The ship, water, car
// and passengers are composited at the game's native pixel resolution.
export function drawTransfer(ctx, type, elapsed = 0, reduced = false, art) {
  const flight = type === 'flight' || type === 'okinawa';
  const tropical = flight || type === 'motobu';
  const t = reduced ? 1.75 : Math.max(0, Math.min(elapsed, 3.5));
  const { sin, cos, round } = Math;
  const dark = '#1f1737',
    white = '#fff4db',
    mint = '#84fce9',
    pink = '#ff5794',
    gold = '#ffce62';
  function rect(color, x, y, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(round(x), round(y), round(w), round(h));
  }
  function gradient(y, h, a, b) {
    const sky = ctx.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, a);
    sky.addColorStop(1, b);
    rect(sky, 0, y, 320, h);
  }
  function cloud(x, y) {
    rect('#fff8ea9e', x, y, 64, 2);
    for (const [left, w, h] of [
      [6, 18, 5],
      [15, 18, 10],
      [24, 16, 14],
      [34, 15, 7],
      [45, 12, 4],
    ]) {
      rect('#fff0d9', x + left, y - h, w, h);
      rect(white, x + left + 2, y - h - 2, w - 4, 4);
    }
    rect('#9285ae55', x + 12, y - 3, 28, 3);
    rect('#9285ae55', x + 30, y - 6, 5, 4);
  }
  function island(x, y) {
    for (let j = 0; j < 5; j++)
      rect(j < 3 ? '#254e50' : '#ffe399', x - j * 4, y + j * 2, 32 + 8 * j, 2);
    for (const offset of [7, 20]) {
      for (let k = 0; k < 19; k++)
        rect(dark, x + offset + (k * k) / 105, y + 1 - k, 2);
      for (const dir of [-1, 1]) {
        for (let k = 0; k < 12; k++) {
          rect(
            '#24444a',
            x + offset + 3 + dir * k,
            y - 17 - k * 0.8 + k * k * 0.08,
            2,
            3,
          );
          rect(
            '#357959',
            x + offset + 3 + dir * k * 0.7,
            y - 18 - k + k * k * 0.035,
            2,
            3,
          );
        }
      }
    }
  }
  function coast() {
    const cell = coasts.indexOf(type);
    if (art?.coasts && cell >= 0) {
      ctx.drawImage(art.coasts, 0, 140 * cell, 320, 140, 0, 0, 320, 140);
      for (let i = 0; i < 60; i++) {
        const y = 101 + ((i * 17) % 39);
        const x = (i * 73 + 3 * sin(2 * t + i)) % 320;
        const gleam = sin(3.5 * t + i * 13);
        if (gleam > 0)
          rect(gleam > 0.92 ? '#fff7cdbb' : '#e6faf855', x, y, 2 + (i % 4));
      }
      return;
    }
    gradient(
      0,
      85,
      tropical ? '#3687bd' : '#4d377b',
      tropical ? '#ffdfae' : '#ffa27b',
    );
    const sx = tropical ? 242 : 187;
    for (let i = -19; i <= 19; i++) {
      const w = round(Math.sqrt(19 * 19 - i * i));
      rect(white, sx - w, 49 + i, w * 2 + 1);
    }
    for (let i = 0; i < 5; i++)
      cloud(i * 76 - 22 - 3 * t, 40 + ((i * 43) % 29));
    for (let x = 0; x < 320; x++) {
      const h = round(
        15 + sin(x * 0.04) * 7 + sin(0.092 * x) * 4 + cos(0.33 * x),
      );
      rect(tropical ? '#64949f' : '#775d91', x, 85 - h, 1, h);
      if (!tropical && h > 19)
        rect('#efd3ec', x, 85 - h, 1, Math.max(1, h - 21));
      const near = round(7 + 6 * cos(x * 0.05) + sin(0.46 * x));
      rect(tropical ? '#357078' : '#493c69', x, 86 - near, 1, near);
    }
    if (tropical) {
      island(16, 76);
      island(275, 76);
    } else {
      rect(dark, 260, 69, 60, 16);
      rect(white, 278, 47, 9, 22);
      rect(pink, 278, 55, 9, 6);
      rect(dark, 276, 40, 13, 8);
      rect(gold, 278, 42, 9, 4);
      rect(dark, 279, 37, 7, 3);
      rect(dark, 282, 32, 1, 6);
      for (let i = 0; i < 5; i++) {
        const x = 37 + 36 * i + 10 * t,
          y = 17 + ((i * 17) % 23);
        for (let k = 0; k < 5; k++)
          for (const d of [-1, 1])
            rect(
              dark,
              x + d * k,
              y - sin(k * 0.5) - k * 0.45 * sin(4 * t + i),
              2,
            );
      }
    }
    gradient(
      85,
      55,
      tropical ? '#54d2ce' : '#a97aa0',
      tropical ? '#215570' : '#32335c',
    );
    for (let i = 0; i < 175; i++) {
      const y = 86 + ((i * 19) % 54),
        x = ((i * i * 13 + i * 41) % 325) + sin(i + 3 * t) * 3;
      const reflection = Math.abs(x - sx) < (y - 76) * 0.62;
      rect(
        reflection ? '#fff9bf' : i % 3 ? '#ffffff55' : '#20194c44',
        x,
        y,
        3 + (i % 9),
        1,
      );
    }
  }
  // The duo sit above the vehicle deck on the ferry, or together by the wing.
  function crew(x, y) {
    for (let i = 0; i < 2; i++) {
      const px = x + 11 * i;
      if (art?.portraits) {
        ctx.drawImage(art.portraits[i], px, y - 1, 10, 10);
        continue;
      }
      rect(dark, px, y, 10, 8);
      rect(i ? '#cf8455' : '#ffe88a', px + 2, y + 1, 6, 6);
      rect('#e49c75', px + 3, y + 3, 4, 4);
      rect(dark, px + 3, y + 4, 1, 1);
      rect(dark, px + 6, y + 4, 1, 1);
      rect(i ? mint : pink, px + 1, y + 1, 3, 2);
      rect(white, px + 5, y + 1, 2);
    }
  }
  function plane() {
    const x = round(5 + 65 * t),
      y = round(28 - 3.5 * t);
    for (let j = 0; j < 13; j++) {
      rect(pink, x + 4 + j * 0.6, y - 12 + j, 5 + j * 0.3);
      rect('#514374', x + 25 + j, y - 9 + j, 6);
      rect(white, x + 28 + j, y - 9 + j, 2);
    }
    rect(dark, x + 7, y + 1, 65, 12);
    rect(white, x + 6, y, 65, 10);
    for (let i = 0; i < 10; i++) rect(white, x + 70 + i * 0.8, y + i, 5);
    rect(pink, x + 10, y + 9, 65, 2);
    rect(dark, x + 66, y + 2, 8, 2);
    for (let j = 0; j < 4; j++) rect(dark, x + 14 + 5 * j, y + 3, 3, 3);
    crew(x + 38, y + 1);
    for (let j = 0; j < 14; j++) {
      rect('#7969a0', x + 37 - j, y + 8 + j, 10 - j * 0.4, 2);
      rect(white, x + 44 - j * 1.3, y + 8 + j, 3);
    }
    rect(dark, x + 36, y + 15, 10, 5);
    rect(pink, x + 37, y + 15, 9, 3);
    rect(white, x + 38, y + 15, 7);
  }
  function ship() {
    const x = round((flight ? 32 : 9) + (flight ? 35 : 47) * t);
    const y = round(113 + sin(3 * t));
    const steel = '#536185';
    // Wake, dark keel and red waterline.
    for (let i = 0; i < 41; i++) {
      const d = (i * 17 + 27 * t) % 68;
      rect(
        i % 3 ? white : mint,
        x + 13 - d,
        y - 1 + d * 0.08 + (i % 5),
        3 + (i % 9),
      );
    }
    for (let i = 0; i < 10; i++) {
      const spread = sin(4 * t + i * 3);
      rect(
        i % 3 === 0 ? '#ff68b58a' : '#16153088',
        x + 13 + spread * 4 + i * 2,
        y + 2 + 2 * i,
        102 - i * 6,
        1,
      );
    }
    rect('#18173977', x + 14, y, 107, 3);
    for (let i = 0; i < 15; i++)
      rect(i > 11 ? pink : dark, x + i * 0.6, y - 15 + i, 141 - i * 2);
    rect(mint, x, y - 16, 141, 2);
    for (let i = 0; i < 9; i++) rect(steel, x + 19 + 11 * i, y - 10, 4, 2);
    rect(white, x + 126, y - 23, 14);
    for (let i = 0; i < 4; i++) rect(white, x + 126 + i * 4, y - 23, 1, 7);
    for (let j = 0; j < 5; j++) rect(white, x + 120 + j * 3, y - 8 + j, 4, 3);
    // The car is tied down inside the hold.
    rect(steel, x + 8, y - 32, 117, 16);
    rect(dark, x + 47, y - 31, 45, 15);
    if (art?.sideCar) {
      rect('#9db0c6', x + 47, y - 18, 45, 2);
      ctx.drawImage(art.sideCar, x + 48, y - 31, 43, 14);
    } else {
      rect(pink, x + 52, y - 24, 35, 6);
      rect('#aa2367', x + 54, y - 20, 30, 2);
      rect(white, x + 54, y - 24, 30);
      for (let i = 0; i < 5; i++) rect(mint, x + 73 + i, y - 29 + i, 2);
      for (const dx of [57, 77]) {
        rect(dark, x + dx, y - 21, 6, 6);
        rect(white, x + dx + 1, y - 20, 4, 4);
        rect(steel, x + dx + 2, y - 19, 2, 2);
        rect('#864257', x + dx - 4, y - 28, 3, 4);
      }
    }
    for (const dx of [13, 22, 31, 100, 109, 118])
      rect(dark, x + dx, y - 27, 4, 5);
    rect(white, x + 6, y - 34, 122, 3);
    if (flight) {
      for (let i = 0; i < 4; i++) {
        const left = x + 9 + i * 24;
        rect(dark, left, y - 48, 24, 14);
        rect([pink, gold, mint, '#8470bd'][i], left + 1, y - 47, 22, 12);
        for (let k = 0; k < 5; k++)
          rect('#42265c5e', left + 4 + 4 * k, y - 45, 2, 8);
      }
    } else {
      rect(white, x + 11, y - 48, 111, 14);
      for (let i = 0; i < 6; i++) rect(dark, x + 16 + 7 * i, y - 45, 4, 7);
      crew(x + 59, y - 46);
      rect(pink, x + 11, y - 36, 111, 2);
    }
    const cabin = x + (flight ? 101 : 85);
    rect(white, cabin, y - 56, 26, 20);
    rect(dark, cabin - 1, y - 54, 30, 7);
    for (let j = 0; j < 4; j++) rect(mint, cabin + 2 + j * 6, y - 53, 4, 4);
    rect(steel, cabin + 3, y - 45, 6, 9);
    rect(mint, cabin + 4, y - 44, 4, 3);
    rect(pink, cabin + 14, y - 45, 6, 6);
    rect(white, cabin + 16, y - 43, 2, 2);
    rect(dark, cabin + 6, y - 66, 2, 10);
    rect(gold, cabin + 8, y - 65, 7, 4);
    rect(dark, x + 26, y - 60, 14, 12);
    rect(pink, x + 26, y - 58, 14, 5);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 320, 140);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  coast();
  if (type === 'south') {
    ctx.translate(320, 0);
    ctx.scale(-1, 1);
  }
  ship();
  if (flight) plane();
  ctx.restore();
}
