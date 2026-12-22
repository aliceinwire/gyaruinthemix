import { createCanvas } from './canvas.js';
import { loadImage } from './assets.js';
import { PHOTO_SIZE } from './arrival-art.js';
import { crewSprite, drawCrew, drawSunset } from './arrival-crew.js';
import { RIVALS } from './rival-roster.js';

export const covers = {
  hokkaido: ['hokkaido', 'hokkaido-replay', 'hokkaido-pit'],
  tohoku: ['tohoku', 'tohoku-deck', 'tohoku-pole'],
  kanto: ['kanto', 'kanto-podium', 'kanto-cover'],
  chubu: ['chubu', 'chubu-workshop', 'chubu-keys'],
  kansai: ['kansai', 'kansai-meet', 'kansai-portraits'],
  chugoku: ['chugoku', 'chugoku-invitation', 'chugoku-wake'],
  shikoku: ['shikoku', 'shikoku-relay', 'shikoku-pit'],
  kyushu: ['kyushu', 'kyushu-prize', 'kyushu-custom'],
  okinawa: ['ishigaki', 'ishigaki-friends', 'ishigaki-journey'],
  tokyo: ['tokyo'],
};

// Retain the current finish and a couple of recent album choices. A decoded
// painting uses about 6 MB. The other destinations stay off the network.
export function coverLibrary(load = loadImage) {
  const recent = new Map();
  let title;
  const read = (name) => load('/game/art/endings/' + name + '.webp');
  return (region, goal = 0) => {
    const name = covers[region][goal];
    let entry = recent.get(name);
    if (!entry) {
      title ??= read('logo').catch(() => null);
      entry = { name };
      entry.ready = Promise.all([read(name), title])
        .then(([view, logo]) => {
          entry.view = view;
          entry.logo = logo;
        })
        .catch(() => {
          // A missing painting must never block the original arcade finish.
        })
        .finally(() => {
          entry.loaded = true;
        });
    }
    recent.delete(name);
    recent.set(name, entry);
    if (recent.size > 3) recent.delete(recent.keys().next().value);
    return entry;
  };
}

// Carry the fitted finish into the painted car while keeping the reflected
// sky, white highlights, black tyres and headlamps in the original light.
function lacquer(ctx, car) {
  const paint =
    ['#ff6f9f', '#61e7ff', '#ffcf4e'][car?.project?.model] ??
    RIVALS.find((r) => r.id === car?.livery)?.color ??
    { sprint: '#17d5c2', comet: '#954fff' }[car?.id];
  if (!paint) return;
  const tint = [1, 3, 5].map((i) => parseInt(paint.slice(i, i + 2), 16) / 255);
  const max = Math.max(...tint);
  const frame = ctx.getImageData(0, 640, 800, 570);
  const p = frame.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i],
      g = p[i + 1],
      b = p[i + 2];
    const chroma = Math.min(r - g, (r - b) * 2, (b - g) * 4);
    if (chroma <= 12) continue;
    const amount =
      Math.min(1, (chroma - 12) / 65) *
      Math.min(1, Math.floor(i / (4 * frame.width)) / 96);
    for (let c = 0; c < 3; c++)
      p[i + c] += amount * (g + ((r - g) * tint[c]) / max - p[i + c]);
  }
  ctx.putImageData(frame, 0, 640);
}

function compose({ name, view, logo }, crew, car, model) {
  const frame = createCanvas(PHOTO_SIZE, PHOTO_SIZE);
  const ctx = frame.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(view, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  if (name === 'ishigaki') drawSunset(ctx, crew.image);
  lacquer(ctx, car);
  const shade = ctx.createLinearGradient(0, 0, 0, PHOTO_SIZE);
  shade.addColorStop(0, '#0f052c70');
  shade.addColorStop(0.3, '#0f052c00');
  shade.addColorStop(0.88, '#0f052c00');
  shade.addColorStop(1, '#0f052cb8');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  drawCrew(ctx, crew, name);
  const custom = Boolean(
    car?.generation ||
      car?.project ||
      (car?.livery && car.livery !== 'stock') ||
      (car?.id && car.id !== 'roadster'),
  );
  if (logo) {
    ctx.drawImage(logo, 0, 184, 1536, 484, 16, 0, 1248, 333);
    const margin = custom ? 225 : 114;
    ctx.drawImage(logo, 0, 850, 1536, 108, margin, 1188, 1280 - 2 * margin, 74);
  }
  if (custom) ctx.drawImage(model, 16, 1188, 195, 66);
  return frame;
}

export function coverPainter(image) {
  const crew = crewSprite(image);
  let last, previous, frame;
  return (ctx, entry, car, body, model, time, reduced) => {
    if (entry !== last || previous !== body) {
      frame = compose(entry, crew, car, model);
      last = entry;
      previous = body;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(frame, 0, 0, 320, 320);
    if (!reduced) {
      // Keep light off faces and out of the result scroll.
      for (const [x, y, delay] of [
        [42, 62, 0],
        [151, 72, 2],
        [231, 20, 4],
        [73, 308, 1],
      ]) {
        const intensity = Math.max(0, Math.sin(time * 2 + delay)) ** 16;
        if (intensity < 0.01) continue;
        ctx.globalAlpha = intensity;
        ctx.fillStyle = '#fff9dc';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? 7 * intensity : 0.8;
          ctx.lineTo(
            x + r * Math.cos((i * Math.PI) / 4),
            y + r * Math.sin((i * Math.PI) / 4),
          );
        }
        ctx.fill();
      }
    }
    ctx.restore();
  };
}
