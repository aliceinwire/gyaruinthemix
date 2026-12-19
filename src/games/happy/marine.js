import { drawCrossingSea } from './japan-transfer.js';
import { streetProfile } from './japan-road.js';
import { landmarksFor } from './landmarks.js';
import { cityProfile } from './city-profiles.js';
import { portCityProp } from './city-scenery.js';
import * as dep0 from './ports.js';
import * as dep1 from './boat.js';
import * as dep2 from './markings.js';
import * as dep3 from './panels.js';
import * as dep4 from './harbour.js';
import * as dep5 from './finale.js';
import * as dep6 from './beach.js';
import * as canvasApi from './canvas.js';
import { visiblePickups } from './simulation.js';
import { WATER_LANE } from './controls.js';
import { drawCockpitCrew, drawCrewMember } from './crew.js';
const { createCanvas, Path2D } = canvasApi;
const P = dep0,
  B = dep1,
  MARK = dep2,
  PANELS = dep3,
  HARBOUR = dep4;
const { mix, smooth, clamp } = P;
const wrap = (x, m) => ((x % m) + m) % m;
function createMarine(ctx, palette, assets, pixelText, lights) {
  const color = (i) => (typeof i === 'string' ? i : palette[i]);
  let view,
    roadRows,
    clipCache,
    entryFade = 1;
  const finale = dep5.createFinale(ctx, palette, assets);
  const beach = dep6.createBeach(ctx, palette);
  const harbour = HARBOUR.createHarbour(ctx, palette);
  function rect(x, y, w, h, c) {
    ctx.fillStyle = color(c);
    ctx.fillRect(
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h)),
    );
  }
  function shape(screen, c, road = false) {
    if (screen.length < 3) return;
    ctx.fillStyle = color(c);
    ctx.beginPath();
    ctx.moveTo(screen[0].x, screen[0].y);
    for (const p of screen.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
    if (road) recordRoad(screen);
  }
  function poly(points, c, road = false) {
    shape(P.polygon(points, view), c, road);
  }
  function line(a, b, c, width = 1) {
    const points = P.polygon([a, b, b], view);
    if (points.length < 2) return;
    ctx.strokeStyle = color(c);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    ctx.lineTo(points[1].x, points[1].y);
    ctx.stroke();
  }
  function floor(x, z, y = 0) {
    return { x, z, y };
  }
  function quad(x1, x2, z1, z2, c, road = false, y = 0) {
    poly(
      [floor(x1, z1, y), floor(x2, z1, y), floor(x2, z2, y), floor(x1, z2, y)],
      c,
      road,
    );
  }
  function recordRoad(points) {
    const a = Math.max(106, Math.floor(Math.min(...points.map((p) => p.y)))),
      b = Math.min(281, Math.ceil(Math.max(...points.map((p) => p.y))));
    for (let y = a; y <= b; y++) {
      const yy = y + 0.5,
        xs = [];
      for (let i = 0; i < points.length; i++) {
        const p = points[i],
          q = points[(i + 1) % points.length];
        if ((p.y <= yy && q.y > yy) || (q.y <= yy && p.y > yy))
          xs.push(p.x + ((q.x - p.x) * (yy - p.y)) / (q.y - p.y));
      }
      if (xs.length >= 2) {
        const left = Math.max(0, Math.floor(Math.min(...xs))),
          right = Math.min(320, Math.ceil(Math.max(...xs)));
        if (left < right) roadRows[y].push([left, right]);
      }
    }
  }
  function clipScenery(depth, bounds) {
    if (bounds) {
      let hit = false;
      for (
        let y = Math.max(106, Math.floor(bounds.y));
        y <= Math.min(281, Math.ceil(bounds.y + bounds.h));
        y++
      ) {
        if ((P.F * (view.eyeHeight ?? P.H)) / (y - view.horizon) >= depth)
          continue;
        if (
          roadRows[y].some((r) => bounds.x < r[1] && bounds.x + bounds.w > r[0])
        ) {
          hit = true;
          break;
        }
      }
      if (!hit) return;
    }
    const bucket = Math.floor(Math.log2(Math.max(2, depth)) * 4),
      z = 2 ** (bucket / 4);
    let path = clipCache.get(bucket);
    if (!path) {
      path = new Path2D();
      path.rect(0, 32, 320, 250);
      for (let y = 106; y < 282; y++) {
        if ((P.F * (view.eyeHeight ?? P.H)) / (y - view.horizon) >= z) continue;
        const intervals = roadRows[y].slice().sort((a, b) => a[0] - b[0]);
        let last = null;
        for (const r of intervals) {
          if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
          else {
            if (last) path.rect(last[0], y, last[1] - last[0], 1);
            last = r.slice();
          }
        }
        if (last) path.rect(last[0], y, last[1] - last[0], 1);
      }
      clipCache.set(bucket, path);
    }
    ctx.clip(path, 'evenodd');
  }
  function shoreName(destination) {
    const { voyage, leg } = view;
    if (!voyage) return destination ? leg.destination : leg.origin;
    return streetProfile(
      destination ? (voyage.to === 'MOTOBU' ? 'NAGO' : voyage.to) : voyage.from,
    ).name;
  }
  function roadSurface(record, outer) {
    const points = record.shape.points,
      shift = record.shift,
      city = cityProfile(shoreName(!record.id.startsWith('origin'))),
      pavement = 1.2 + city.walk / 12;
    const left = [],
      right = [],
      outerLeft = [],
      outerRight = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(points.length - 1, i + 1)],
        p = points[i],
        dx = b.x - a.x,
        dz = b.z - a.z,
        l = Math.hypot(dx, dz) || 1,
        nx = dz / l,
        nz = -dx / l,
        w = p.half;
      left.push(floor(p.x - nx * w, p.z + shift - nz * w));
      right.push(floor(p.x + nx * w, p.z + shift + nz * w));
      outerLeft.push(
        floor(p.x - nx * (w + pavement), p.z + shift - nz * (w + pavement)),
      );
      outerRight.push(
        floor(p.x + nx * (w + pavement), p.z + shift + nz * (w + pavement)),
      );
    }
    if (outer) {
      if (record.border !== false)
        poly([...outerLeft, ...outerRight.reverse()], city.colors.paving);
    } else
      poly(
        [...left, ...right.reverse()],
        record.surface ?? city.colors.asphalt,
        true,
      );
  }
  function roadMarkings(roads, record) {
    if (record.marks === false) return;
    for (const segment of record.shape.segments) {
      const a = { ...segment.a, z: segment.a.z + record.shift },
        b = { ...segment.b, z: segment.b.z + record.shift },
        ca = P.cameraPoint(a, view),
        cb = P.cameraPoint(b, view);
      if (Math.max(ca.z, cb.z) < 1.5 || Math.min(ca.z, cb.z) > 1100) continue;
      if (
        Math.abs(ca.x) > Math.max(0, ca.z) * 3 + a.half + 10 &&
        Math.abs(cb.x) > Math.max(0, cb.z) * 3 + b.half + 10 &&
        Math.sign(ca.x) === Math.sign(cb.x)
      )
        continue;
      const draw = (lane, width, c) => {
        for (const [p, q] of MARK.markingPieces(
          roads,
          record,
          segment,
          lane,
          width,
        )) {
          const nx = (segment.nx * width) / 2,
            nz = (segment.nz * width) / 2;
          poly(
            [
              floor(p.x - nx, p.z - nz),
              floor(p.x + nx, p.z + nz),
              floor(q.x + nx, q.z + nz),
              floor(q.x - nx, q.z - nz),
            ],
            c,
          );
        }
      };
      for (const side of [-1, 1])
        draw(side * (1 - 0.4 / ((a.half + b.half) / 2)), 0.5, 9);
      if (
        Math.floor(
          (segment.a.s ?? segment.a.x) /
            (8 +
              cityProfile(shoreName(!record.id.startsWith('origin'))).dash /
                12),
        ) %
          2 ===
        0
      ) {
        const lanes = (a.half + b.half) / 2 > 23 ? [-1 / 3, 1 / 3] : [0];
        for (const lane of lanes) draw(lane, 0.44, lanes.length === 1 ? 28 : 9);
      }
    }
  }
  function roads() {
    const network = P.roadNetwork(view);
    for (const r of network) roadSurface(r, true);
    for (const r of network) roadSurface(r, false);
    for (const r of network) roadMarkings(network, r);
  }
  function channel() {
    // Fixed buoys pass in perspective on either side of the playable channel.
    const travel = view.b.distance * 16;
    for (
      let i = Math.floor((travel + 850) / 340);
      i > 0 && i * 340 > travel;
      i--
    ) {
      if (i * 340 > view.leg.totalDistance * 16 - 95) continue;
      for (const side of [-1, 1]) {
        const p = P.project(floor(side * 77, i * 340 - travel, 0), view);
        if (!p || p.x < -12 || p.x > 332 || p.y > 284) continue;
        const scale = Math.max(1, Math.round(p.scale * 3));
        const band = side < 0 ? '#50ffb7' : '#ff486b';
        const bar = (y, w, h, c) =>
          rect(p.x - (w * scale) / 2, p.y - y * scale, w * scale, h * scale, c);
        bar(0, 9, 1, 9);
        bar(3, 7, 3, 1);
        bar(4, 5, 3, band);
        bar(9, 3, 6, 1);
        bar(8, 1, 5, 9);
        bar(10, 3, 2, band);
        bar(10, 1, 1, 29);
      }
    }
  }
  function water(m) {
    if (view.voyage)
      drawCrossingSea(
        ctx,
        assets.crossings,
        view.voyage,
        view.navigation,
        view.openWater,
      );
    else {
      const rgb = (hex) =>
          [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16)),
        a = rgb(cityProfile(shoreName(false)).colors.water),
        b = rgb(cityProfile(shoreName(true)).colors.water),
        tropical = clamp(view.b.distance / (view.leg.totalDistance || 1)),
        dusk = view.ending
          ? smooth(704, 717, m.t) * m.weather.twilight * 0.75
          : 0;
      ctx.fillStyle = `rgb(${a.map((v, i) => Math.round(mix(mix(v, b[i], tropical), a[i], dusk))).join(',')})`;
      ctx.fillRect(0, 105, 320, 177);
    }
    const flow = view.waterFlow + m.t * 1.8;
    if (view.navigation) {
      for (let i = 0; i < 360; i++) {
        const z = 8 + wrap(i * 73.25 - flow, 620);
        const p = P.project(floor(Math.sin(i * 47.17) * 475, z, 0), view);
        if (!p || p.x < -23 || p.x > 322 || p.y > 282) continue;
        const size = Math.min(18, 1 + (5 + (i % 9)) * p.scale);
        rect(
          p.x,
          p.y,
          size,
          1,
          i % 7 === 0 ? '#ffffff90' : i % 3 === 0 ? '#09084055' : '#a0ecff55',
        );
      }
      channel();
    }
    for (let i = 0; i < 390; i++) {
      const z = 12 + wrap(i * 53.731 - flow, 4000),
        lateral = Math.sin(i * 47.17) * 1100 - (view.navigation?.x || 0),
        yaw = view.navigation?.yaw || 0,
        depth = lateral * Math.sin(yaw) + z * Math.cos(yaw);
      if (depth <= 1.5) continue;
      const p = P.F / depth,
        x = 160 + (lateral * Math.cos(yaw) - z * Math.sin(yaw)) * p,
        y = 105 + (view.eyeHeight ?? P.H) * p;
      if (y > 283 || x < -20 || x > 340) continue;
      rect(
        x,
        y,
        Math.max(1, (2.5 + Math.sin(i * 2.1)) * p),
        Math.max(1, p * 0.22),
        i % 6 === 0 ? 52 : i % 3 === 0 ? 51 : 50,
      );
    }
    if (m.weather.finale && !view.voyage) {
      for (let y = 108; y < 281; y += 3) {
        const width = 1 + (y - 105) * 0.12;
        rect(
          160 - width / 2 + Math.sin(y * 0.7 + m.t) * 2,
          y,
          width,
          1,
          m.weather.twilight > 0.7 ? 17 : 27,
        );
      }
    }
  }
  function land(m) {
    const shift = view.originShift,
      shore = view.shore;
    quad(
      -12000,
      12000,
      -12000 + shift,
      -35 + shift,
      view.originMaterial?.land ?? cityProfile(shoreName(false)).colors.land,
    );
    quad(
      -12000,
      12000,
      shore,
      shore + 12000,
      view.destinationMaterial?.land ??
        cityProfile(shoreName(true)).colors.land,
    );
    if (view.leg.destination === 'ISHIGAKI') {
      beach.land(view, m);
    }
    quad(-450, 450, -65 + shift, -35 + shift, 7);
    quad(-500, 500, shore, shore + 25, 7);
    quad(-450, 450, -36 + shift, -35 + shift, 4);
    quad(-500, 500, shore, shore + 1, 4);
    if (!view.voyage && view.leg.destination === 'NAHA') {
      const offset = P.NAHA_OFFSET,
        zOffset = shore - 143;
      quad(offset.x - 450, offset.x + 450, shore, shore + 30, 7);
    }
    roads();
    if (view.leg.destination === 'ISHIGAKI') beach.ground(view, m);
    if (!view.voyage && view.leg.destination === 'NAHA') {
      const offset = P.NAHA_OFFSET,
        zOffset = shore - 143;
      const mapped = (x, z, y = 0) =>
        floor(offset.x - x, offset.z - z + zOffset, y);
      poly(
        [
          mapped(-25, 0),
          mapped(25, 0),
          mapped(25, 111),
          mapped(20, 125),
          mapped(-20, 125),
          mapped(-25, 111),
        ],
        8,
        true,
      );
      poly(
        [
          mapped(-23, 1),
          mapped(23, 1),
          mapped(23, 110),
          mapped(18, 123),
          mapped(-18, 123),
          mapped(-23, 110),
        ],
        6,
      );
      poly(
        [mapped(-14, -35), mapped(14, -35), mapped(14, 0), mapped(-14, 0)],
        8,
        true,
      );
    }
    if (view.b.sternOpen > 0.99 && view.b.distance < 0.01) {
      quad(-14, 14, -35, 0, 8, true);
      for (let z = -33; z < 0; z += 3) quad(-13, 13, z, z + 0.45, 4);
      for (const side of [-1, 1])
        quad(side * 14 - 0.5, side * 14 + 0.5, -35, 0, 28);
    }
    if (view.b.bowOpen > 0.95) {
      quad(-14, 14, 125, shore, 8, true);
      for (let z = 126; z < shore; z += 2.5) quad(-13, 13, z, z + 0.4, 4);
      for (const side of [-1, 1])
        quad(side * 14 - 0.5, side * 14 + 0.5, 125, shore, 28);
    }
  }
  function boardingMarks(y) {
    // Place the arrows and the parking bay on the ramp and deck so that
    // they pass under the car and stay aligned through the turn.
    // Cap the joint where the ramp meets the vertical face of the stern.
    quad(-14, 14, -5, 2, 8, false, y);
    quad(-13, 13, -3, 1, 6, false, y);
    for (const side of [-1, 1]) {
      for (let z = -34; z < 0; z += 6)
        quad(side * 12 - 1, side * 12 + 1, z, z + 3, 29);
      for (let z = -28; z < 46; z += 14) {
        poly(
          [
            floor(0, z + 6, y),
            floor(side * 5, z, y),
            floor(side * 5, z + 3, y),
            floor(0, z + 9, y),
          ],
          10,
        );
      }
      quad(side * 10 - 0.5, side * 10 + 0.5, 56, 78, 29, false, y);
    }
    quad(-10, 10, 77, 78, 29, false, y);
  }
  function rampPosts(y) {
    // Paired steel uprights and a boarding light on each side of the opening.
    for (const side of [-1, 1]) {
      const p = (x, h, z = 1) => floor(side * x, z, y + h);
      const panel = (x, w, lo, hi, paint) =>
        poly([p(x, lo), p(x + w, lo), p(x + w, hi), p(x, hi)], paint);
      poly([p(16, 0), p(16, 17), p(16, 14, 6), p(16, 0, 12)], 35);
      panel(15, 6, 0, 18, 2);
      panel(16, 4, 1, 17, 8);
      for (let i = 1; i < 10; i += 4)
        poly([p(16, i), p(20, i + 2), p(20, i + 4), p(16, i + 2)], 4);
      panel(15, 6, 12, 18, 1);
      panel(16, 4, 13, 17, view.b.sternOpen > 0.99 ? '#69fbd4' : 20);
      panel(17, 2, 15, 17, 9);
    }
  }
  function boat(m) {
    const underway = view.navigation
        ? clamp(view.b.speed / 29)
        : view.b.sailing,
      y = Math.sin(m.t * 3.1) * 0.12 * underway;
    view.deckY = y;
    const outline = [
      floor(-25, 0, y - 2.6),
      floor(25, 0, y - 2.6),
      floor(25, 111, y - 2.6),
      floor(20, 125, y - 2.6),
      floor(-20, 125, y - 2.6),
      floor(-25, 111, y - 2.6),
    ];
    poly(outline, 1);
    const deck = [
      floor(-25, 0, y),
      floor(25, 0, y),
      floor(25, 111, y),
      floor(20, 125, y),
      floor(-20, 125, y),
      floor(-25, 111, y),
    ];
    poly(deck, 8, true);
    poly(
      [
        floor(-23.4, 1, y + 0.02),
        floor(23.4, 1, y + 0.02),
        floor(23.4, 110, y + 0.02),
        floor(18.8, 123, y + 0.02),
        floor(-18.8, 123, y + 0.02),
        floor(-23.4, 110, y + 0.02),
      ],
      6,
    );
    for (let z = 8; z < 123; z += 8)
      quad(-23, 23, z, z + 0.2, 7, false, y + 0.05);
    for (const x of [-11, 11])
      quad(x - 0.1, x + 0.1, 3, 120, 7, false, y + 0.05);
    if ((m.player || view.voyage) && m.t < view.leg.park)
      boardingMarks(y + 0.1);
    if (view.cam.z < 1) rampPosts(y);
    for (const side of [-1, 1]) {
      for (let z = 2; z < 116; z += 9) {
        const a = floor(side * 24, z, y),
          b = floor(side * 24, z, y + 3.5);
        line(a, b, 9, 1);
        if (z + 9 < 116) {
          line(b, floor(side * 24, z + 9, y + 3.5), 9, 1);
          line(
            floor(side * 24, z, y + 1.5),
            floor(side * 24, z + 9, y + 1.5),
            10,
            1,
          );
        }
      }
    }
    const sternHeight = 7 * (1 - view.b.sternOpen),
      bowHeight = 7 * (1 - view.b.bowOpen);
    if (sternHeight > 0.01)
      poly(
        [
          floor(-24, 0, y),
          floor(24, 0, y),
          floor(24, 0, y + sternHeight),
          floor(-24, 0, y + sternHeight),
        ],
        8,
      );
    if (bowHeight > 0.01)
      poly(
        [
          floor(-19, 125, y),
          floor(19, 125, y),
          floor(19, 125, y + bowHeight),
          floor(-19, 125, y + bowHeight),
        ],
        8,
      );
    if (view.b.secured) {
      for (const side of [-1, 1]) {
        line(
          floor(side * 7, 58, y + 0.3),
          floor(side * 19, 54, y + 0.2),
          28,
          1,
        );
        line(
          floor(side * 7, 75, y + 0.3),
          floor(side * 19, 80, y + 0.2),
          28,
          1,
        );
        quad(side * 7 - 1, side * 7 + 1, 57, 59, 28, false, y + 0.2);
      }
    }
    if (underway > 0.02)
      for (let i = 0; i < 75; i++)
        for (const side of [-1, 1]) {
          const q = wrap(i / 75 + view.b.distance * 0.1, 1),
            z = 125 - q * 150,
            x =
              side * (25 + q * q * 24) +
              q * q * (view.navigation?.yaw || 0) * 42,
            p = P.project(floor(x, z, -0.3), view);
          if (p && p.y < 285) {
            ctx.globalAlpha = underway * (1 - q * 0.25);
            if (view.navigation) {
              const spray = (2 + q * (i % 8)) * p.scale;
              rect(
                p.x - spray / 2,
                p.y,
                spray,
                Math.max(1, p.scale),
                '#ddffffaa',
              );
              rect(p.x + side * spray, p.y - 1, Math.max(1, p.scale), 1, 9);
            }
            rect(
              p.x,
              p.y,
              Math.max(1, 2 * p.scale),
              Math.max(1, 0.4 * p.scale),
              i % 4 === 0 ? 9 : 10,
            );
          }
        }
    ctx.globalAlpha = 1;
  }
  const signs = new Map();
  function signModel(o) {
    const forward = { x: Math.sin(o.yaw), z: Math.cos(o.yaw) },
      n = { x: forward.z, z: -forward.x },
      centre = {
        x: o.x + n.x * (o.panelOffset ?? 8),
        z: o.z + n.z * (o.panelOffset ?? 8),
        y: 13.25,
      };
    return {
      forward,
      centre,
      corners: PANELS.corners(centre, forward, 16, 6.5),
    };
  }
  function sign(label) {
    if (signs.has(label)) return signs.get(label);
    const c = createCanvas(54, 22),
      g = c.getContext('2d');
    g.fillStyle = color(13);
    g.fillRect(0, 0, 54, 22);
    g.strokeStyle = color(9);
    g.strokeRect(1, 1, 52, 20);
    pixelText(g, label, 5, 4, 9);
    g.fillStyle = color(9);
    g.fillRect(24, 14, 17, 2);
    g.beginPath();
    g.moveTo(24, 10);
    g.lineTo(18, 15);
    g.lineTo(24, 19);
    g.closePath();
    g.fill();
    signs.set(label, c);
    return c;
  }
  function portObjects() {
    const out = [],
      shift = view.originShift,
      shore = view.shore;
    for (let side = 0; side < 2; side++) {
      const destination = side === 1,
        base = destination ? shore : shift,
        city = shoreName(destination);
      for (let row = 0; row < 3; row++) {
        const step = row ? 83 : 53;
        for (let x = Math.ceil(-5000 / step) * step; x <= 5000; x += step) {
          const carry = !destination && view.leg.origin === 'NAHA',
            z = carry
              ? base - 137 - row * 120
              : base + (destination ? 102 + row * 120 : -145 - row * 120);
          const prop = portCityProp(city, Math.floor(x / step), row);
          const offset = x + row * 19 + prop.jitterX;
          if (
            view.voyage &&
            (Math.abs(offset) < 70 ||
              (destination && z + prop.jitterZ >= view.roadStart))
          )
            continue;
          out.push({
            ...prop,
            type: 'prop',
            x: carry ? P.NAHA_OFFSET.x - offset : offset,
            z: z + prop.jitterZ,
          });
        }
      }
      for (let x = -420; x <= 420; x += 32) {
        if (Math.abs(x) < 32) continue;
        out.push({ type: 'bollard', x, z: base + (destination ? 3 : -39) });
      }
      for (const x of [-176, 178])
        out.push({ type: 'crane', x, z: base + (destination ? 4 : -48) });
    }
    for (const destination of [false, true]) {
      if (view.voyage) continue;
      const city = shoreName(destination);
      for (const site of landmarksFor(city)) {
        let x = (destination ? -480 : -550) - site.order * 330;
        let z = destination ? shore + 190 + site.order * 18 : shift - 240;
        if (!destination && city === 'NAHA') {
          x = P.NAHA_OFFSET.x - (-480 - site.order * 330);
          z = shift + P.NAHA_OFFSET.z - (143 + 190 + site.order * 18);
        }
        if (!destination && site.kind === 'volcano') z = shift + 280;
        out.push({
          type: 'prop',
          family: 'cityLandmarks',
          kind: site.index,
          x,
          z,
          width: Math.min(
            site.kind === 'volcano' ? 360 : 180,
            site.width * 0.13,
          ),
        });
      }
    }
    out.push(...P.portSigns(view));
    out.push(...HARBOUR.containersAt(view));
    if (view.leg.destination === 'ISHIGAKI')
      for (const o of P.beachScenery)
        out.push({
          ...o,
          ...(o.type === 'prop'
            ? {
                family: 'cityScenery',
                kind:
                  cityProfile('ISHIGAKI').index * 3 + (o.kind === 3 ? 1 : 0),
              }
            : {}),
          z: o.z + shore - 143,
        });
    if (!view.voyage && view.leg.destination === 'NAHA') {
      const x0 = P.NAHA_OFFSET.x,
        z0 = shore - 143 + P.NAHA_OFFSET.z;
      for (const x of [-176, 178])
        out.push({ type: 'crane', x: x0 - x, z: z0 + 48, centreX: x0 });
      for (let x = -420; x <= 420; x += 32)
        if (Math.abs(x) >= 32)
          out.push({ type: 'bollard', x: x0 - x, z: z0 + 39 });
    }
    return out
      .map((o) => {
        const centre = o.type === 'container' ? HARBOUR.geometry(o).centre : o;
        return {
          ...o,
          depth: P.cameraPoint(centre, view).z,
          radial: (centre.x - view.cam.x) ** 2 + (centre.z - view.cam.z) ** 2,
        };
      })
      .filter((o) => o.depth > 2 && o.depth < 2200)
      .sort((a, b) => b.depth - a.depth || b.radial - a.radial);
  }
  function prop(o) {
    if (o.type === 'container') {
      harbour.draw(o, view);
      return;
    }
    const p = P.project(o, view);
    if (!p) return;
    if (o.type === 'prop') {
      const s = assets[o.family][o.kind],
        w = o.width * p.scale,
        h = (s.height * w) / s.width;
      if (p.x + w / 2 < -2 || p.x - w / 2 > 322) return;
      ctx.globalAlpha = entryFade * (1 - smooth(1550, 2200, o.depth));
      ctx.drawImage(
        s,
        Math.round(p.x - w / 2),
        Math.round(p.y - h),
        Math.max(1, Math.round(w)),
        Math.max(1, Math.round(h)),
      );
      ctx.globalAlpha = entryFade;
    } else if (o.type === 'beach-lantern')
      beach.lantern(o, view, currentMotion);
    else if (o.type === 'bollard') {
      quad(o.x - 1, o.x + 1, o.z - 1, o.z + 1, 1, false, 2);
      const top = P.project({ ...o, y: 2 }, view);
      if (top) rect(top.x - 2 * p.scale, top.y, 4 * p.scale, p.scale, 8);
    } else if (o.type === 'sign') {
      const model = signModel(o),
        top = { ...o, y: 10 };
      line(o, top, 8, Math.max(1, p.scale * 0.4));
      line(top, { ...model.centre, y: 10 }, 8, Math.max(1, p.scale * 0.3));
      PANELS.draw(
        ctx,
        sign(o.label),
        model.corners,
        model.forward,
        (v) => P.project(v, view),
        palette,
        P.worldCamera(view),
      );
    } else if (o.type === 'crane') {
      const tip = {
        x: o.x + (o.x < (o.centreX || 0) ? 28 : -28),
        z: o.z,
        y: 48,
      };
      line(o, { ...o, y: 48 }, 7, Math.max(1, p.scale * 1.7));
      line({ ...o, y: 48 }, tip, 7, Math.max(1, p.scale * 1.3));
      line(tip, { ...tip, y: 20 }, 8, Math.max(1, p.scale * 0.3));
      line({ ...o, y: 34 }, tip, 8, Math.max(1, p.scale * 0.3));
    }
  }
  function car(m) {
    if (m.hidePortCar) return;
    const pos = view.car,
      p = P.project(
        {
          ...pos,
          y:
            view.b.phase === 'port-approach' || view.b.phase === 'port-exit'
              ? 0
              : view.deckY || 0,
        },
        view,
      );
    if (!p || p.x < -100 || p.x > 420) return;
    const turning = view.steer,
      index = turning < -0.015 ? 1 : turning > 0.015 ? 2 : 0,
      s = assets.cars[index],
      w = P.CAR_WIDTH * p.scale,
      h = (s.height * w) / s.width,
      x = p.x,
      y = p.y - (view.b.carOccupied ? m.crew.pulse * 0.65 : 0),
      top = y - h,
      cut = Math.round(s.height * 0.3),
      q = w / 56;
    rect(x - w * 0.4, y - 1, w * 0.8, 2, 1);
    ctx.drawImage(
      s,
      Math.round(x - w / 2),
      Math.round(top),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h)),
    );
    if (view.b.carOccupied) {
      ctx.save();
      ctx.translate(x, top);
      ctx.scale(q, q);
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
    if (
      view.b.carOccupied &&
      Math.abs(turning) > 0.002 &&
      view.velocity > 0.1 &&
      !m.noIndicators
    )
      lights.draw(index, Math.sign(turning), m.t, {
        x: x - w / 2,
        y: top,
        w,
        h,
      });
  }
  function consoleAndWheel(m) {
    const y = view.deckY;
    poly(
      [
        floor(9, 40, y),
        floor(23, 40, y),
        floor(23, 44, y + 5),
        floor(9, 44, y + 5),
      ],
      4,
    );
    poly(
      [
        floor(9, 40, y + 4.7),
        floor(23, 40, y + 4.7),
        floor(23, 45, y + 5.3),
        floor(9, 45, y + 5.3),
      ],
      8,
    );
    quad(10, 13, 41, 44, 3, false, y + 5.35);
    quad(10.5, 12, 41.5, 43, 10, false, y + 5.4);
    quad(12.3, 12.8, 41.5, 43, 29, false, y + 5.4);
    const theta =
        m.player?.control === 'boat'
          ? m.player.velocity * 0.85
          : Math.sin(m.t * 1.3) * 0.2,
      centre = { x: 16, z: 40, y: y + 5.8 },
      ring = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i * Math.PI * 2) / 18;
      ring.push({
        x: centre.x + Math.cos(a) * 1.5,
        z: centre.z + Math.sin(a) * 0.25,
        y: centre.y + Math.sin(a) * 1.5,
      });
      if (i) line(ring[i - 1], ring[i], 1, 2);
    }
    for (let i = 0; i < 3; i++) {
      const a = theta + (i * Math.PI * 2) / 3;
      line(
        centre,
        {
          x: centre.x + Math.cos(a) * 1.3,
          z: centre.z + Math.sin(a) * 0.2,
          y: centre.y + Math.sin(a) * 1.3,
        },
        9,
        1,
      );
    }
    const knob = P.project({ x: 21, z: 40, y: y + 6 }, view);
    if (knob) rect(knob.x, knob.y, 2, 2, 19);
  }
  function crew(m, who) {
    const b = view.b;
    if (b.carOccupied) return;
    const side = who === 0 ? 1 : -1,
      walking = b.walking,
      progress = b.walk;
    const world = {
      x: mix(side * 10, who === 0 ? 16 : 9, progress),
      z: mix(58, 39, progress),
      y: view.deckY,
    };
    const p = P.project(world, view);
    if (!p) return;
    const height = 10.5 * p.scale;
    if (walking) {
      const frame = who * 3 + ((Math.floor(m.beat) % 2) + 1),
        s = (b.walkingBack ? assets.deckWalk : assets.deckWalkFront)[frame],
        w = (s.width * height) / s.height;
      ctx.drawImage(
        s,
        Math.round(p.x - w / 2),
        Math.round(p.y - height),
        Math.max(1, Math.round(w)),
        Math.max(1, Math.round(height)),
      );
      return;
    }
    const body = assets.deckWalk[who * 3],
      w = (body.width * height) / body.height,
      cut = Math.round(body.height * 0.62),
      part = ((body.height - cut) * height) / body.height;
    ctx.drawImage(
      body,
      0,
      cut,
      body.width,
      body.height - cut,
      Math.round(p.x - w / 2),
      Math.round(p.y - part),
      Math.round(w),
      Math.round(part),
    );
    if (who === 0) {
      for (const sign of [-1, 1]) {
        line(
          { x: 16 + sign * 1.7, z: 39, y: view.deckY + 6 },
          { x: 16 + sign * 1.35, z: 40, y: view.deckY + 5.8 },
          4,
          2,
        );
        const hand = P.project(
          { x: 16 + sign * 1.35, z: 40, y: view.deckY + 5.8 },
          view,
        );
        if (hand) rect(hand.x, hand.y, 2, 2, 27);
      }
    }
    const waist = P.project({ ...world, y: world.y + 3.8 }, view),
      size = 5.1 * p.scale;
    ctx.save();
    ctx.translate(Math.round(waist.x), Math.round(waist.y));
    ctx.scale(size / 24, size / 24);
    drawCrewMember(
      ctx,
      assets.occupants,
      who,
      who === 0 ? m.crew.driver : m.crew.passenger,
      0,
      0,
    );
    ctx.restore();
  }
  let currentMotion;
  function pickups(m) {
    if (!m.player || m.player.control === 'automatic' || m.player.crash) return;
    const sailing = m.player.control === 'boat';
    view.worldSpace = sailing;
    for (const o of visiblePickups(m.player)) {
      const future = P.viewAt(o.time);
      if (!future || future.leg !== view.leg) continue;
      const pos = sailing
        ? {
            x: o.lane * WATER_LANE,
            z: 132 + (future.b.distance - view.b.distance) * 16,
            y: 4,
          }
        : {
            x:
              future.car.x +
              ((Math.cos(future.car.yaw) * future.car.half * 2) / 3) * o.lane,
            z:
              future.car.z -
              ((Math.sin(future.car.yaw) * future.car.half * 2) / 3) * o.lane,
            y: 3,
          };
      const p = P.project(pos, view);
      if (!p || p.x < -25 || p.x > 345 || p.y > 282) continue;
      const size = Math.max(
        1,
        Math.min(3, Math.round(p.scale * (sailing ? 3 : 1))),
      );
      const rows = [
        '0110110',
        '1111111',
        '1111111',
        '0111110',
        '0011100',
        '0001000',
      ];
      ctx.fillStyle = palette[20];
      for (let y = 0; y < rows.length; y++)
        for (let x = 0; x < 7; x++)
          if (rows[y][x] === '1')
            ctx.fillRect(
              Math.round(p.x + (x - 3) * size),
              Math.round(p.y + (y - 5) * size),
              size,
              size,
            );
    }
    view.worldSpace = false;
  }
  return function marine(m, drawArrival) {
    currentMotion = m;
    view = m.port || P.viewAt(m.t);
    if (!view) return;
    view.worldSpace = true;
    roadRows = Array.from({ length: 282 }, () => []);
    clipCache = new Map();
    entryFade =
      view.leg.origin === 'KAGOSHIMA'
        ? smooth(view.leg.start, view.leg.start + 2, m.t)
        : 1;
    if (view.leg.destination === 'ISHIGAKI') beach.sky(view, m);
    water(m);
    if (view.leg.destination === 'ISHIGAKI') beach.water(view, m);
    land(m);
    drawArrival?.();
    view.worldSpace = false;
    boat(m);
    view.worldSpace = true;
    for (const o of portObjects()) {
      const p = P.project(o, view);
      if (!p && o.type !== 'container') continue;
      let bounds;
      if (o.type === 'container') {
        bounds = HARBOUR.bounds(o, view);
        if (!bounds) continue;
      } else if (o.type === 'prop') {
        const s = assets[o.family][o.kind],
          w = o.width * p.scale,
          h = (s.height * w) / s.width;
        bounds = { x: p.x - w / 2, y: p.y - h, w, h };
      } else if (o.type === 'sign') {
        const points = [o, ...signModel(o).corners]
          .map((v) => P.project(v, view))
          .filter(Boolean);
        const x = Math.min(...points.map((p) => p.x)),
          y = Math.min(...points.map((p) => p.y));
        bounds = {
          x: x - 2,
          y: y - 2,
          w: Math.max(...points.map((p) => p.x)) - x + 4,
          h: Math.max(...points.map((p) => p.y)) - y + 4,
        };
      } else {
        const width = (o.type === 'crane' ? 76 : 20) * p.scale,
          height = (o.type === 'crane' ? 70 : 12) * p.scale;
        bounds = {
          x: p.x - width / 2,
          y: p.y - height,
          w: width,
          h: height + 2,
        };
      }
      if (
        bounds.x + bounds.w < 0 ||
        bounds.x > 320 ||
        bounds.y > 282 ||
        bounds.y + bounds.h < 32
      )
        continue;
      ctx.save();
      ctx.globalAlpha = entryFade;
      ctx.beginPath();
      ctx.rect(
        Math.floor(bounds.x) - 2,
        Math.floor(bounds.y) - 2,
        Math.ceil(bounds.w) + 4,
        Math.ceil(bounds.h) + 4,
      );
      ctx.clip();
      if (o.type !== 'container') clipScenery(o.depth, bounds);
      prop(o);
      ctx.restore();
    }
    view.worldSpace = false;
    pickups(m);
    if (view.ending) {
      finale(m, view, () => car(m));
      return;
    }
    const items = [
      { z: P.cameraPoint(view.car, view).z, draw: () => car(m) },
      {
        z: P.cameraPoint({ x: 16, z: 42 }, view).z,
        draw: () => consoleAndWheel(m),
      },
    ];
    if (!view.b.carOccupied)
      for (let who = 0; who < 2; who++) {
        const z = mix(58, 39, view.b.walk);
        items.push({
          z: P.cameraPoint({ x: who === 0 ? 16 : 9, z }, view).z,
          draw: () => crew(m, who),
        });
      }
    ctx.globalAlpha = 1 - m.park;
    items
      .filter((o) => o.z > 1.5)
      .sort((a, b) => b.z - a.z)
      .forEach((o) => o.draw());
    ctx.globalAlpha = 1;
  };
}
export { createMarine };
