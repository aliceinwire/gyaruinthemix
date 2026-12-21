// Each badge uses the same pixel grid on the trunk and the enlarged garage door.
// The three hair shades also color the loose strands above the driver's seat.
export const finishes = {
  yui: {
    lamps: [0.16, 0.68],
    accent: '#ffe2a2',
    hair: ['#541319', '#aa4e23', '#f19647'],
    badge: [
      'ww     ww',
      'wgg   ggw',
      ' wggwggw ',
      '  wgggw  ',
      '  gg gg  ',
      ' wg   gw ',
      'w       w',
    ],
  },
  sora: {
    lamps: [0.18, 0.6],
    accent: '#91f3ff',
    hair: ['#34336a', '#939cdb', '#f1f8ff'],
    badge: [
      'ww     ww',
      'wgw   wgw',
      ' wgw wgw ',
      'wwggwggww',
      '  wgggw  ',
      '   wgw   ',
      '    w    ',
    ],
  },
  nao: {
    lamps: [0.14, 0.63],
    accent: '#efff66',
    hair: ['#101022', '#34354a', '#abe824'],
    badge: [
      '    wwwg ',
      '   wggg  ',
      '  wgg    ',
      ' wgggggw ',
      '    ggw  ',
      '   ggw   ',
      '  gw     ',
    ],
  },
  miu: {
    lamps: [0.22, 0.62],
    accent: '#f0b2ff',
    hair: ['#491459', '#ba60d5', '#ffdaff'],
    badge: [
      'ww     ww',
      'wgg w ggw',
      ' gggwggg ',
      '  wgggw  ',
      ' gggwggg ',
      ' wg w gw ',
      '    g    ',
    ],
  },
  rei: {
    lamps: [0.2, 0.66],
    accent: '#fc1948',
    hair: ['#100d29', '#2b2757', '#7774a0'],
    badge: [
      '  wgggw  ',
      ' gggwggg ',
      ' ggwggwg ',
      '  gwggg  ',
      'w  ggg  w',
      ' gggwggg ',
      '    w    ',
    ],
  },
  mei: {
    lamps: [0.15, 0.7],
    accent: '#fff631',
    hair: ['#6a2013', '#db5817', '#ffb354'],
    badge: [
      '    g    ',
      ' gwgggwg ',
      '  gkkkg  ',
      'gggkwkggg',
      '  gkkkg  ',
      ' gwgggwg ',
      '    g    ',
    ],
  },
  kira: {
    lamps: [0.19, 0.72],
    accent: '#ffcb33',
    hair: ['#7a103f', '#f93788', '#ffb6ce'],
    badge: [
      '    w    ',
      '   wgw   ',
      'wwwgggwww',
      ' wgggggw ',
      '  ggggg  ',
      '  gw wg  ',
      ' w     w ',
    ],
  },
  runa: {
    lamps: [0.24, 0.59],
    accent: '#ffd050',
    hair: ['#071e36', '#098384', '#66ffe1'],
    badge: [
      '   wgg   ',
      '  wg     ',
      ' wg    w ',
      ' gg   wgw',
      ' gg    w ',
      '  ggw  g ',
      '   wggg  ',
    ],
  },
};

export const badgeInk = (finish) => ({
  w: '#fffada',
  k: '#271634',
  g: finish.accent,
});

// Interpolate the nine native body shades in two ramps, keeping the vivid
// base coat below the highlights.
export function panelTones(color) {
  const rgb = color.match(/[a-f0-9]{2}/gi).map((c) => parseInt(c, 16));
  return Array.from({ length: 9 }, (_, i) =>
    rgb.reduce((n, c, channel) => {
      const ink = [17, 10, 42][channel];
      const value =
        i <= 5 ? ink + ((c - ink) * i) / 5 : c + ((255 - c) * (i - 5)) / 3.45;
      return n * 256 + Math.round(value);
    }, 0),
  );
}

export function signature(finish, x, y) {
  const u = Math.abs(x - 46);
  const row = Math.floor((y - 4) / 3);
  const column = Math.floor((x - 33) / 3);
  const shape = finish.badge[row]?.[column];
  if (shape && shape !== ' ') return badgeInk(finish)[shape];
  // Two swept fins and a dark enamel shield behind the central badge.
  const diamond = u + Math.abs(y - 14) * 1.25;
  if (diamond < 16)
    return diamond > 14 ? '#fff7cd' : y < 13 ? '#432247' : '#201532';
  const edge = y + Math.floor(u / 4);
  if (edge === 18 || edge === 30) return finish.accent;
  if (edge === 20) return '#fff6da';
  if (edge >= 21 && edge < 28) {
    if ((x + y) % 13 < 3) return '#b9a5ce';
    return edge < 24 ? '#352046' : '#190f32';
  }
}
