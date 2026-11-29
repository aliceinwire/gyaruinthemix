const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, t) => {
  const q = clamp((t - a) / (b - a));
  return q * q * (3 - 2 * q);
};
// The time-compressed journey uses these connected road corridors.
const FORKS = [
  {
    time: 85,
    name: 'ATSUGI IC',
    left: ['E85', 'ODAWARA'],
    right: ['E1', 'NAGOYA'],
    choose: -1,
  },
  {
    time: 135,
    name: 'MIYANOSHITA',
    left: ['R1', 'MISHIMA'],
    right: ['R138', 'GOTEMBA'],
    choose: -1,
  },
  {
    time: 288,
    name: 'KOMAKI JCT',
    left: ['E1', 'KYOTO'],
    right: ['E19', 'NAGANO'],
    choose: -1,
  },
  {
    time: 348,
    name: 'SUITA JCT',
    left: ['E26', 'WAKAYAMA'],
    right: ['E2A', 'KOBE'],
    choose: 1,
  },
  {
    time: 389,
    name: 'KOBE JCT',
    left: ['E2', 'HIMEJI'],
    right: ['E2A', 'TSUYAMA'],
    choose: -1,
  },
  {
    time: 448,
    name: 'OKAYAMA JCT',
    left: ['E2', 'HIROSHIMA'],
    right: ['E73', 'YONAGO'],
    choose: -1,
  },
  {
    time: 512,
    name: 'SHIMONOSEKI IC',
    left: ['R2', 'CITY'],
    right: ['E2A', 'KITAKYUSHU'],
    choose: 1,
  },
  {
    time: 562,
    name: 'KITAKYUSHU JCT',
    left: ['E10', 'OITA'],
    right: ['E3', 'FUKUOKA'],
    choose: 1,
  },
  {
    time: 593,
    name: 'TOSU JCT',
    left: ['E3', 'KUMAMOTO'],
    right: ['E34', 'NAGASAKI'],
    choose: -1,
  },
  {
    time: 624,
    name: 'KUMAMOTO IC',
    left: ['R57', 'ASO'],
    right: ['E3', 'KAGOSHIMA'],
    choose: 1,
  },
];
const SIGNALS = [
  12, 24, 40, 54, 100, 116, 159, 171, 252, 328, 402, 416, 577, 637, 678, 697,
].map((time, i) => ({ time, id: i }));
const ROAD_ROUTES = [
  ['LOCAL', 'SHINJUKU'],
  ['R246', 'YOKOHAMA'],
  ['E1', 'ODAWARA'],
  ['R1', 'HAKONE'],
  ['R1', 'MISHIMA'],
  ['R1', 'SHIZUOKA'],
  ['E1', 'HAMAMATSU'],
  ['E1', 'TOYOHASHI'],
  ['R1', 'NAGOYA'],
  ['E1', 'KYOTO'],
  ['R1', 'OSAKA'],
  ['E2A', 'KOBE'],
  ['E2', 'HIMEJI'],
  ['R2', 'OKAYAMA'],
  ['E2', 'HIROSHIMA'],
  ['E2', 'IWAKUNI'],
  ['E2', 'SHIMONOSEKI'],
  ['E2A', 'KITAKYUSHU'],
  ['E3', 'FUKUOKA'],
  ['R3', 'KUMAMOTO'],
  ['E3', 'KAGOSHIMA'],
  ['LOCAL', 'PORT'],
  ['R58', 'PORT'],
  ['P79', 'WEST COAST'],
];
let ready = false;
function configure(distanceAt, playerZ) {
  if (ready) return;
  for (const f of FORKS) {
    f.world = distanceAt(f.time) + playerZ;
    f.selected = f.choose < 0 ? f.left : f.right;
  }
  for (const s of SIGNALS) s.world = distanceAt(s.time) + playerZ;
  ready = true;
}
function upcoming(t) {
  return FORKS.find((f) => t >= f.time - 7 && t < f.time + 1.5) || null;
}
function around(travel) {
  return FORKS.filter(
    (f) => f.world > travel - 8000 && f.world < travel + 8000,
  );
}
function forkAt(world, nearby) {
  return (
    (nearby || FORKS).find((f) => world >= f.world && world < f.world + 8000) ||
    null
  );
}
function branchOffset(f, world, scale) {
  const d = world - f.world,
    q = Math.max(0, d - 1600);
  return -f.choose * (d * 3.4 + (q * q) / 350) * scale;
}
function routeAtTime(t) {
  if (t >= 85 && t < 90) return ['E85', 'ODAWARA'];
  if (t >= 593 && t < 600) return ['E3', 'KUMAMOTO'];
  return ROAD_ROUTES[Math.max(0, Math.min(23, Math.floor(t / 30)))];
}
function onBranchSide(world, side) {
  return FORKS.some(
    (f) => world > f.world - 30 && world < f.world + 1400 && side === -f.choose,
  );
}
function turnOffset(travel, z) {
  let x = 0;
  for (const f of around(travel)) {
    const d = f.world - travel;
    x +=
      f.choose *
      85 *
      (smooth(-1050, 520, z - d) - smooth(-1050, 520, 23.75 - d)) *
      Math.pow(clamp(1 - 22 / z), 1.2);
  }
  return x;
}
function signalColor(s, t) {
  const dt = t - s.time;
  return dt < -3.2
    ? 'red'
    : dt < -2.65
      ? 'amber'
      : dt < 1.25
        ? 'green'
        : dt < 1.8
          ? 'amber'
          : 'red';
}
function cityAt(t, fallback) {
  for (const [a, b, name] of [
    [80, 90, 'ATSUGI'],
    [280, 294, 'KOMAKI'],
    [340, 354, 'SUITA'],
    [586, 600, 'TOSU'],
  ])
    if (t >= a && t < b) return name;
  return fallback;
}
function objects(travel) {
  const out = [];
  for (const f of FORKS) {
    for (const lead of [800, 235]) {
      const z = f.world - lead - travel;
      if (z > 3 && z < 1400)
        out.push({ type: 'sign', world: f.world - lead, z, f, lead });
    }
    const a = Math.max(0, Math.ceil((travel + 10 - f.world) / 39)),
      b = Math.min(205, Math.floor((travel + 1500 - f.world) / 39));
    for (let k = a; k <= b; k++) {
      const world = f.world + k * 39;
      if (world >= f.world && world < f.world + 8000)
        out.push({ type: 'forkRail', z: world - travel, f, world });
    }
  }
  for (const s of SIGNALS) {
    const z = s.world - travel;
    if (z > 3 && z < 900) out.push({ type: 'signal', world: s.world, z, s });
  }
  for (let k = Math.ceil(travel / 1250); k * 1250 < travel + 1200; k++) {
    const z = k * 1250 - travel;
    if (z > 3) out.push({ type: 'routeSign', world: k * 1250, z });
  }
  for (let k = Math.ceil(travel / 1900); k * 1900 < travel + 900; k++) {
    const z = k * 1900 - travel;
    if (z > 3) out.push({ type: 'curveSign', world: k * 1900, z });
  }
  return out;
}
export {
  FORKS,
  SIGNALS,
  ROAD_ROUTES,
  configure,
  upcoming,
  around,
  forkAt,
  branchOffset,
  onBranchSide,
  turnOffset,
  signalColor,
  cityAt,
  objects,
  routeAtTime,
};
