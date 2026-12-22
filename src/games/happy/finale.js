import * as dep0 from './ports.js';
import { createCanvas } from './canvas.js';
import { drawCockpitCrew } from './crew.js';
import * as dep1 from './panels.js';
const P = dep0,
  PANELS = dep1;
const { mix, smooth } = P;
// A fixed side view for the regional overlooks. Keep the same seats, doors,
// walk and final pose as the camera that swings around on the beach.
function overlookAt(t) {
  const { turn, stop, sideLength } = P.BEACH;
  const ending = P.beachAt(t);
  ending.side = 1;
  const { car } = ending;
  const drive = P.hermite(0, 1, 0.36, 0, t - turn, stop - turn);
  const x = mix(-42, 168, drive);
  const scale = (76 * (2 + smooth(turn, stop + 1, t))) / sideLength;
  return {
    ending,
    car,
    wheelAngle: (x - 168) / 15,
    cam: { x: car.x + (x - 160) / scale, z: car.z + P.F / scale, yaw: Math.PI },
    horizon: 196,
    eyeHeight: (mix(236, 268, drive) - 196) / scale,
  };
}
const DOOR = {
  x: 22,
  y: 9,
  w: 30,
  h: 11,
  hinge: 52,
  maxAngle: (Math.PI * 65) / 180,
};
function doorGeometry(amount) {
  const angle = Math.max(0, Math.min(1, amount)) * DOOR.maxAngle,
    x = DOOR.hinge - DOOR.w * Math.cos(angle),
    drop = 2.5 * Math.sin(angle);
  return [
    { x, y: DOOR.y + drop },
    { x: DOOR.hinge, y: DOOR.y },
    { x: DOOR.hinge, y: DOOR.y + DOOR.h },
    { x, y: DOOR.y + DOOR.h + drop },
  ];
}
function createFinale(ctx, palette, assets) {
  const door = createCanvas(DOOR.w, DOOR.h),
    doorCtx = door.getContext('2d');
  doorCtx.imageSmoothingEnabled = false;
  doorCtx.drawImage(
    assets.sideCar,
    DOOR.x,
    DOOR.y,
    DOOR.w,
    DOOR.h,
    0,
    0,
    DOOR.w,
    DOOR.h,
  );
  function image(sprite, x, y, w, h) {
    ctx.drawImage(
      sprite,
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h)),
    );
  }
  function actor(m, view, a, alpha) {
    const p = P.project(a, view);
    if (!p) return;
    const walking = a.exit > 0 && a.walk < 1,
      frame =
        a.who * 3 + (walking ? 1 + (Math.floor(m.beat / 2 + a.who) % 2) : 0),
      sprite = assets.deckWalkFront[frame];
    const height = a.height * p.scale,
      width = (sprite.width * height) / sprite.height,
      stand = smooth(0.12, 0.75, a.exit),
      sit = smooth(0, 0.5, view.ending.pose);
    ctx.globalAlpha = alpha;
    image(
      sprite,
      p.x - width / 2,
      p.y - height + height * (0.24 * (1 - stand) + 0.09 * sit),
      width,
      height * (1 - 0.09 * sit),
    );
  }
  function seated(m, view, a, p, width, height) {
    const sprite = assets.deckWalkFront[a.who * 3],
      cut = Math.round(sprite.height * 0.46),
      q = width / 76,
      waist = p.y - height + (10 * height) / assets.sideCar.height,
      head = 21 * q,
      w = (sprite.width * head) / cut,
      seat = P.project(a, view);
    if (!seat) return;
    ctx.drawImage(
      sprite,
      0,
      0,
      sprite.width,
      cut,
      Math.round(seat.x - w / 2),
      Math.round(waist - head),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(head)),
    );
  }
  function sideCar(m, view, p, width, alpha, heightOverride) {
    const sprite = assets.sideCar,
      height = heightOverride ?? (sprite.height * width) / sprite.width,
      x = p.x - width / 2,
      y = p.y - height;
    ctx.globalAlpha = alpha;
    image(sprite, x, y, width, height);
    if (view.wheelAngle) {
      const q = width / sprite.width;
      for (const hub of [13, 60]) {
        ctx.save();
        ctx.translate(x + (hub + 0.5) * q, y + 17.5 * q);
        ctx.rotate(view.wheelAngle);
        ctx.drawImage(
          sprite,
          hub - 3,
          14,
          7,
          7,
          -3.5 * q,
          -3.5 * q,
          7 * q,
          7 * q,
        );
        ctx.restore();
      }
    }
    if (view.ending.doors > 0.001 && !m.noOpenDoor) {
      const q = width / 76,
        sy = height / assets.sideCar.height;
      ctx.fillStyle = palette[1];
      ctx.fillRect(
        Math.round(x + (DOOR.x + 1) * q),
        Math.round(y + (DOOR.y + 0.8) * sy),
        Math.max(1, Math.round((DOOR.w - 1) * q)),
        Math.max(1, Math.round((DOOR.h - 1) * sy)),
      );
      ctx.fillStyle = palette[3];
      ctx.fillRect(
        Math.round(x + (DOOR.x + 2) * q),
        Math.round(y + (DOOR.y + DOOR.h - 2) * sy),
        Math.round((DOOR.w - 3) * q),
        Math.max(1, Math.round(sy)),
      );
    }
  }
  function openDoor(m, view, p, width, height) {
    if (view.ending.doors <= 0.001 || m.noOpenDoor) return;
    const q = width / 76,
      sy = height / assets.sideCar.height,
      x = p.x - width / 2,
      y = p.y - height,
      points = doorGeometry(view.ending.doors).map((v) => ({
        x: x + v.x * q,
        y: y + v.y * sy,
      }));
    PANELS.texture(ctx, door, points);
    ctx.strokeStyle = palette[4];
    ctx.lineWidth = Math.max(0.7, q * 0.65);
    ctx.beginPath();
    points.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)));
    ctx.closePath();
    ctx.stroke();
  }
  function combined(m, p, width, alpha) {
    const sprite = assets.cars[3],
      height = (sprite.height * width) / sprite.width,
      q = width / 76,
      x = p.x - width / 2,
      y = p.y + 2 * q - height,
      head = 16,
      split = Math.round(sprite.width * 0.54);
    ctx.globalAlpha = alpha;
    ctx.drawImage(
      sprite,
      0,
      head,
      sprite.width,
      sprite.height - head,
      Math.round(x),
      Math.round(y + head * q),
      Math.round(width),
      Math.round((sprite.height - head) * q),
    );
    for (const [sx, sw, phase] of [
      [0, split, 0],
      [split, sprite.width - split, 0.9],
    ])
      ctx.drawImage(
        sprite,
        sx,
        0,
        sw,
        head,
        Math.round(x + sx * q),
        Math.round(y + Math.sin(m.t * 3 + phase) * 0.45),
        Math.round(sw * q),
        Math.round(head * q),
      );
  }
  function rear(m, view, p) {
    const e = view.ending,
      index =
        e.side > 0.2 ? 2 : view.steer < -0.015 ? 1 : view.steer > 0.015 ? 2 : 0,
      s = assets.cars[index];
    const width = mix(P.CAR_WIDTH, P.BEACH.sideLength, e.side) * p.scale,
      height =
        mix(
          (s.height * P.CAR_WIDTH) / s.width,
          (assets.sideCar.height * P.BEACH.sideLength) / assets.sideCar.width,
          e.side,
        ) * p.scale;
    const cut = Math.round(s.height * 0.3),
      y = p.y - m.crew.pulse * 0.65 * (1 - smooth(710.4, 710.7, m.t));
    image(s, p.x - width / 2, y - height, width, height);
    ctx.save();
    ctx.translate(p.x, y - height);
    ctx.scale(width / s.width, height / s.height);
    drawCockpitCrew(ctx, assets.occupants, m.crew, 0, cut + 3);
    ctx.drawImage(
      s,
      0,
      cut,
      s.width,
      s.height - cut,
      -s.width / 2,
      cut,
      s.width,
      s.height - cut,
    );
    ctx.restore();
  }
  return function finale(m, view, rearCar) {
    const e = view.ending,
      p = P.project(view.car, view);
    if (!p) return;
    const width = P.BEACH.sideLength * p.scale;
    if (e.pose >= 0.5) combined(m, p, width, 1);
    else if (e.side < 0.75) {
      if (e.side === 0) rearCar();
      else rear(m, view, p);
    } else {
      const shownWidth = mix(P.CAR_WIDTH, P.BEACH.sideLength, e.side) * p.scale,
        shownHeight =
          mix(
            (assets.cars[2].height * P.CAR_WIDTH) / assets.cars[2].width,
            (assets.sideCar.height * P.BEACH.sideLength) / assets.sideCar.width,
            e.side,
          ) * p.scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 32, 320, Math.max(0, p.y - shownHeight * 0.45 - 32));
      ctx.clip();
      for (const a of e.actors.filter((a) => a.exit < 0.12))
        seated(m, view, a, p, shownWidth, shownHeight);
      ctx.restore();
      sideCar(m, view, p, shownWidth, 1, shownHeight);
      ctx.save();
      ctx.beginPath();
      const q = shownWidth / 76,
        sy = shownHeight / assets.sideCar.height,
        left = p.x - shownWidth / 2,
        top = p.y - shownHeight;
      ctx.rect(0, 32, 320, Math.max(0, top + DOOR.y * sy - 32));
      ctx.rect(left + DOOR.x * q, top + DOOR.y * sy, DOOR.w * q, DOOR.h * sy);
      ctx.clip();
      for (const a of e.actors.filter((a) => a.exit >= 0.12 && a.exit < 0.75))
        actor(m, view, a, 1);
      ctx.restore();
      openDoor(m, view, p, shownWidth, shownHeight);
      for (const a of e.actors.filter((a) => a.exit >= 0.75))
        actor(m, view, a, 1);
    }
    ctx.globalAlpha = 1;
  };
}
export { DOOR, doorGeometry, createFinale, overlookAt };
