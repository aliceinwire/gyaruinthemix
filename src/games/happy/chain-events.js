// Each exit offers a different bonus in the next city. Keep the bonus tied to
// the destination so a resumed trip and a live junction preview agree.
const events = new Map([
  ['SHIBUYA', 'mountain'],
  ['CHOFU', 'express'],
  ['FUJISAWA', 'coast'],
  ['KAMAKURA', 'mountain'],
  ['HAKONE', 'mountain'],
  ['FUJIEDA', 'mountain'],
  ['SHIMADA', 'express'],
  ['OSAKA', 'express'],
  ['UJI', 'mountain'],
  ['HIMEJI', 'express'],
  ['AKASHI', 'coast'],
  ['FUKUYAMA', 'mountain'],
  ['ONOMICHI', 'coast'],
  ['YAMAGUCHI', 'mountain'],
  ['KURUME', 'express'],
  ['HITA', 'mountain'],
]);

export const eventCopy = {
  ja: {
    chainCoast: 'ハート +1',
    chainMountain: '追い抜き +1',
    chainExpress: '加速 +0.5秒',
  },
  en: {
    chainCoast: 'Heart +1',
    chainMountain: 'Pass +1',
    chainExpress: 'Burst +0.5s',
  },
  it: {
    chainCoast: 'Cuore +1',
    chainMountain: 'Sorpasso +1',
    chainExpress: 'Turbo +0,5s',
  },
};

export function cityEvent(cityName) {
  return events.get(cityName) || '';
}

const labels = {
  coast: 'chainCoast',
  mountain: 'chainMountain',
  express: 'chainExpress',
};

export function eventLabel(event, t) {
  return Object.hasOwn(labels, event) ? t(labels[event]) : '';
}

export function forkEvents(fork, t) {
  if (!fork?.alternate) return '';
  const left = eventLabel(cityEvent(fork.left[1]), t);
  const right = eventLabel(cityEvent(fork.right[1]), t);
  return left && right && left !== right ? `← ${left} · ${right} →` : '';
}
