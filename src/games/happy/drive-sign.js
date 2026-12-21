const STRAIGHT = [
  '00100',
  '01110',
  '11111',
  '00100',
  '00100',
  '00100',
  '00100',
];
const EXIT = [
  '011111',
  '000111',
  '001101',
  '011001',
  '110001',
  '110000',
  '110000',
];
const CHECK = [
  '000000',
  '000001',
  '000011',
  '100110',
  '111100',
  '011000',
  '000000',
];

export function drawDriveSign(ctx, sign, text, palette) {
  const right = sign.side === 1;
  const names = sign.committed
    ? [right ? sign.right : sign.left]
    : [sign.left, sign.right];
  const width = Math.min(
    154,
    Math.max(110, ...names.map((s) => s.length * 12 + 32)),
  );
  const start = sign.committed ? 160 - width / 2 : 158 - width;
  const span = 320 - start * 2;
  // Branches can share a next stop. Keep the through destination
  // on a separate line, without extending the board into the road.
  const extra = sign.directions ? 4 : 0;
  const y = 38 - extra;

  for (const x of [start + 12, start + span - 16]) {
    ctx.fillStyle = palette[32];
    ctx.fillRect(x, 32, 4, y - 32);
    ctx.fillStyle = palette[36];
    ctx.fillRect(x + 1, 32, 2, y - 32);
  }
  ctx.fillStyle = palette[32];
  ctx.fillRect(start - 2, y + 8, span + 4, 6);
  ctx.fillStyle = palette[36];
  ctx.fillRect(start - 2, y + 9, span + 4, 2);
  for (const [i, name] of names.entries()) {
    const selected = sign.committed || right === (i === 1);
    const x = start + i * (width + 4);
    const ink = selected ? 29 : 9;
    ctx.fillStyle = palette[32];
    ctx.fillRect(x, y, width, 26 + extra);
    ctx.fillStyle = palette[selected ? 29 : 52];
    ctx.fillRect(x + 1, y + 1, width - 2, 23 + extra);
    ctx.fillStyle = palette[selected ? 42 : 40];
    ctx.fillRect(x + 2, y + 2, width - 4, 21 + extra);
    ctx.fillStyle = palette[selected ? 44 : 41];
    ctx.fillRect(x + 3, y + 3, width - 6, 1);

    const direction = sign.directions?.[sign.committed ? Number(right) : i];
    const arrow = sign.committed ? CHECK : i ? EXIT : STRAIGHT;
    const size = name.length * 12 + 20 > width ? 1 : 2;
    const labelWidth = name.length * 6 * size;
    const ox = x + Math.floor((width - (labelWidth - size) - 16) / 2);
    const ax = i ? ox + labelWidth + 2 : ox;
    ctx.fillStyle = palette[ink];
    for (const [row, bits] of arrow.entries())
      for (let col = 0; col < bits.length; col++)
        if (bits[col] === '1')
          ctx.fillRect(ax + 2 * col, y + 6 + 2 * row, 2, 2);
    text(
      ctx,
      name,
      i ? ox : ox + 16,
      y + (direction ? 4 : 6) + (size === 1 ? 3 : 0),
      ink,
      size,
    );
    if (direction) {
      const label = 'TO ' + direction;
      text(ctx, label, x + width / 2 - label.length * 3, y + 19, ink, 1);
    }
    if (selected) {
      ctx.fillStyle = palette[ink];
      ctx.fillRect(x + 1, y + 24 + extra, width - 2, 1);
    }
  }
  if (sign.committed) return;
  const fraction = Math.max(0, Math.min(1, sign.remaining / 6));
  ctx.fillStyle = palette[32];
  ctx.fillRect(start, y + 26 + extra, span, 4);
  ctx.fillStyle = palette[sign.remaining <= 1 ? 20 : 29];
  ctx.fillRect(start + 1, y + 27 + extra, Math.round((span - 2) * fraction), 2);
}

// Paint underneath the traffic, using the same projected lane centres as the car.
export function drawExitRow(ctx, row, distanceToGate, sign, palette) {
  const { center, half, y, z } = row;
  if (distanceToGate < 0 || half < 8 || sign.committed) return;
  function stripe(left, right, color) {
    const x = Math.round(center + half * left);
    ctx.fillStyle = palette[color];
    ctx.fillRect(x, y, Math.max(1, Math.round(center + half * right) - x), 1);
  }
  // Widen the dashed lane line into a hatched island at the split.
  const taper = Math.max(0, 1 - distanceToGate / 480);
  const split = 1 / 3;
  const edge = 0.015 + 0.12 * taper;
  stripe(split - edge, split + edge, 9);
  if (edge * half > 3) {
    const inner = edge - 0.02;
    stripe(split - inner, split + inner, 34);
    const hatch = ((distanceToGate % 24) / 24) * 1.3;
    const a = inner * Math.max(0, hatch - 0.3);
    const b = inner * Math.min(1, hatch);
    stripe(split - b, split - a, 9);
    stripe(split + a, split + b, 9);
  }
  stripe(0.91, 0.95, sign.side === 1 ? 29 : 52);

  // Keep the arrows readable through bends and speed changes.
  if (z < 36 || z > 64) return;
  const depth = (64 - z) / 28;
  const head = depth < 0.42;
  const radius = head ? 0.19 * (depth / 0.42) : 0.055;
  for (const lane of [-2 / 3, 0])
    stripe(lane - radius, lane + radius, sign.side === 1 ? 9 : 29);
  const ink = sign.side === 1 ? 29 : 9;
  if (depth < 0.66) {
    const tip = 0.68 + 0.205 * (1 - Math.abs(depth / 0.33 - 1));
    stripe(0.68, tip, ink);
  }
  if (depth >= 0.24) {
    stripe(0.54, depth < 0.42 ? 0.73 : 0.65, ink);
  }
}
