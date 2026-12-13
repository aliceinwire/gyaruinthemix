// Each ending gets a die-cut sticker based on the moment on its postcard.
// The song rack uses its own sleeves so a shared recording keeps its design.
const endings = {
  hokkaido: ['coffee', 'screen', 'pit'],
  tohoku: ['ship', 'convoy', 'flag'],
  kanto: ['wheel', 'cup', 'magazine'],
  chubu: ['rain', 'garage', 'keys'],
  kansai: ['octopus', 'park', 'flash'],
  chugoku: ['bridge', 'invite', 'echo'],
  shikoku: ['sunset', 'lights', 'van'],
  kyushu: ['moon', 'yen', 'car'],
  okinawa: ['palm', 'party', 'film'],
  tokyo: ['tower'],
};
const singles = {
  hokkaido: 'magnet',
  tohoku: 'bass',
  chubu: 'arrows',
  kansai: 'fire',
  shikoku: 'reactor',
  kyushu: 'bolt',
  okinawa: 'flower',
  tokyo: 'home',
  secret: 'crown',
};

// Seven rows per sticker. The light second ink picks out enamel details.
const stickers = {
  coffee: '.#.#.../..#.#../......./#####../#***###/#***#.#/.#####.',
  screen: '#######/#.*...#/#.**..#/#.***.#/#.**..#/#.*...#/#######',
  pit: '..###../..#*#../###*###/#*****#/###*###/..#*#../..###..',
  ship: '...#.../..###../.#*#*#./#######/.#***#./..###../**..***',
  convoy: '.##.##./.**.**./.##.##./......./..###../.#***#./.##.##.',
  flag: '##**##*/#*##**#/##**##*/#*##**#/#....../#....../#......',
  wheel: '..###../.#.*.#./#.*.*.#/#**#**#/#.#.#.#/.##.##./..#.#..',
  cup: '.#####./##***##/#.#*#.#/.#####./...#.../..###../.#####.',
  magazine: '.#####./.#***#./.#####./.#*#*#./.#***#./.###.#./.#####.',
  rain: '...#.../..###../.#####./.##**#./.##**#./..###../**...**',
  garage: '...#.../.#####./#######/#.....#/#*****#/#.....#/#######',
  keys: '.##.##./#.*#.*#/.##.##./.#..#../.##.##./.#..#../.##.##.',
  octopus: '..###../.#####./.#*#*#./.##*##./#######/#.#.#.#/.*...*.',
  park: '.#####./.#***#./.#***#./.#####./.#...../.#...../.#.....',
  flash: '..##.*./###*###/#..#..#/#.#*#.#/#..#..#/#######/.......',
  bridge: '.#...#./.##.##./##.#.##/.#...#./#######/.#...#./**..***',
  invite: '......./#######/#*...*#/#.*.*.#/#..*..#/#######/.......',
  echo: '.##.##./##*####/#######/.#####./..###../...#.../*.....*',
  sunset: '...#.../.#...#./..###../.##**#./#######/..***../...*...',
  lights: '.*...*./..###../.#...#./#######/#**#**#/#######/.#...#.',
  van: '######./#...#*#/#.*.#*#/#***###/#.*...#/#######/.#...#.',
  moon: '..##.../.##..*./##..***/##...*./###...#/.#####./..###..',
  yen: '#.....#/.#...#./..#.#../.#####./...#.../.#####./...#...',
  car: '......./..###../.#*#*#./#######/#*###*#/#######/##...##',
  palm: '.##.##./..###../##.#.##/#.#*#.#/...#.../...#.../.#####.',
  party: '.*.#.*./..#*#../.#***#./##***##/...#.../.#.*.#./#..*..#',
  film: '#######/#.#.#.#/#######/#**#**#/#**#**#/#######/#.#.#.#',
  tower: '...#.../...#.../..###../...#.../..#*#../.#####./##...##',
  magnet: '##...##/**...**/##...##/##...##/##...##/.#####./..###..',
  bass: '..#..../..#..#./#.#..#./#.##.#./#.##.##/#######/*******',
  arrows: '.#..#../.##.##./..##.##/***#**#/..##.##/.##.##./.#..#..',
  fire: '...#.../...##../.#.###./.#####./##**###/##***##/.##*##.',
  reactor: '...#.../.#.#.#./..###../###*###/..###../.#.#.#./...#...',
  bolt: '...###./..###../.###.../######./..###../..##.../.#.....',
  flower: '..###../#.#*#.#/###*###/#**#**#/.##*##./.#***#./.##.##.',
  home: '...#.../..###../.#####./#######/.#***#./.#.#.#./.##.##.',
  crown: '...*.../#..#..#/#*###*#/#######/.#####./......./.#####.',
  lock: '..###../.#...#./.#...#./#######/###*###/###*###/#######',
  mystery: '.#####./##...##/....##./...##../...#.../......./...*...',
};

const ink = '#170e28',
  white = '#fff8df',
  steel = '#827493';
function pen(ctx) {
  return (color, x, y, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
}

function drawTape(canvas, tint, sticker, side) {
  const draw = pen(canvas.getContext('2d'));
  const locked = sticker === 'lock' || sticker === 'mystery';
  const b = side === 'B';
  const body = locked ? '#423d51' : b ? '#633363' : '#452f56';
  const label = locked ? '#968ca7' : tint;
  const trim = locked ? '#655b78' : b ? '#ff7bac' : '#94e4ee';
  draw(ink, 0, 0, 60, 38);
  draw(body, 1, 1, 58, 36);
  draw(steel, 2, 1, 56);
  draw(ink, 2, 36, 56);
  for (const x of [2, 56])
    for (const y of [3, 32]) {
      draw(ink, x, y, 2, 3);
      draw(steel, x, y, 2);
    }
  draw(ink, 4, 2, 52, 29);
  draw(label, 5, 3, 50, 27);
  draw(white, 5, 3, 50);
  for (let i = 0; i < 14; i++) {
    const offset = b ? 13 - i : i;
    for (const x of [7, 11, 37, 41]) draw(ink, x + (offset >> 1), 4 + i, 2);
  }
  draw(b ? ink : label, 21, 3, 18, 15);
  const stickerColor = b ? label : ink;
  const detail = locked ? body : white;
  stickers[sticker].split('/').forEach((line, y) => {
    for (const [x, color] of [...line].entries()) {
      if (color !== '.')
        draw(
          color === '#' ? stickerColor : detail,
          23 + x * 2,
          3 + y * 2,
          2,
          2,
        );
    }
  });
  if (side) {
    draw(ink, 5, 4, 11, 12);
    const marks = b
      ? ['##.', '#.#', '##.', '#.#', '##.']
      : ['.#.', '#.#', '###', '#.#', '#.#'];
    marks.forEach((line, y) => {
      for (let x = 0; x < 3; x++)
        if (line[x] === '#') draw(white, 7 + 2 * x, 5 + 2 * y, 2, 2);
    });
  }
  draw(ink, 7, 18, 46, 10);
  draw(ink, 9, 17, 8, 12);
  draw(ink, 43, 17, 8, 12);
  for (const x of [13, 47]) {
    draw(white, x - 4, 20, 8, 6);
    draw(white, x - 3, 19, 6, 8);
    draw(ink, x - 3, 22, 6, 2);
    draw(ink, x - 1, 20, 2, 6);
  }
  draw(body, 20, 20, 20, 6);
  draw(trim, b ? 33 : 20, 20, 7, 6);
  draw(white, b ? 33 : 26, 20, 1, 6);
  draw(ink, 14, 31, 32, 6);
  draw(steel, 16, 31, 28, 5);
  draw(body, 17, 32, 26, 4);
  for (const x of [18, 39]) draw(ink, x, 33, 3, 2);
  for (const x of [25, 32]) draw(label, x, 32, 3, 3);
}

export function endingTape(canvas, region, goal, flipped, tint) {
  const sticker = region === 'secret' ? singles.secret : endings[region][goal];
  drawTape(canvas, tint, sticker, flipped ? 'B' : 'A');
}

export function songTape(canvas, song, tint) {
  const sticker = song.won
    ? singles[song.key]
    : song.key === 'secret'
      ? 'mystery'
      : 'lock';
  drawTape(canvas, tint, sticker);
}

// The three edge lights match the earned slots in the selected mix.
const sleeves = {
  arinee: '#ff5595',
  chana: '#8bb6ff',
  miki: '#ffa7d4',
  aya: '#65f6df',
  rin: '#ffdb69',
};
export function mixCover(canvas, name, tracks, image) {
  const ctx = canvas.getContext('2d');
  const draw = pen(ctx);
  const color = sleeves[name];
  ctx.imageSmoothingEnabled = false;
  const disc = (r, tint) => {
    for (let y = -r; y <= r; y++) {
      const w = Math.round(Math.sqrt(r * r - y * y));
      draw(tint, 48 - w, 24 + y, w * 2 + 1);
    }
  };
  disc(21, steel);
  disc(20, ink);
  disc(17, '#4a3959');
  disc(16, ink);
  disc(14, '#60406e');
  disc(13, ink);
  disc(9, color);
  disc(6, ink);
  disc(2, white);
  draw(ink, 0, 0, 48, 48);
  draw(color, 1, 1, 46, 46);
  draw('#322044', 2, 2, 44, 44);
  for (let i = 0; i < 11; i++) {
    draw(color, 2, 2 + i * 2, 21 - i * 2, 2);
    draw(color, 25 + i * 2, 44 - i * 2, 21 - i * 2, 2);
  }
  if (image) ctx.drawImage(image, 4, 4, 40, 40);
  tracks.forEach(({ source }, i) => {
    draw(ink, 1 + i * 16, 46, 14, 6);
    draw(source ? color : '#57455f', 2 + i * 16, 47, 12, 4);
    if (source) draw(white, 2 + i * 16, 47, 12);
  });
}
