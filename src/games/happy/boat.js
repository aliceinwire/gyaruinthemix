const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, t) => {
  const q = clamp((t - a) / (b - a));
  return q * q * (3 - 2 * q);
};
const LEGS = [
  {
    origin: 'KAGOSHIMA',
    destination: 'NAHA',
    start: 630,
    board: 639,
    park: 642,
    helm: 645,
    cruise: 648,
    slow: 658,
    dock: 662,
    return: 664,
    unload: 665,
    end: 671,
    exit: 675,
    startX: -1100,
    endX: -940,
  },
  {
    origin: 'NAHA',
    destination: 'ISHIGAKI',
    start: 678,
    board: 682,
    park: 684,
    helm: 686,
    cruise: 687.5,
    slow: 690,
    dock: 693,
    return: 694.5,
    unload: 695,
    end: 701,
    exit: 704,
    startX: -600,
    endX: -765,
  },
];
function knots(leg, t) {
  return (
    (29 + 1.8 * Math.sin(t * 1.1) + 0.8 * Math.sin(t * 2.7)) *
    smooth(leg.helm, leg.cruise, t) *
    (1 - smooth(leg.slow, leg.dock, t))
  );
}
for (const leg of LEGS) {
  leg.waterDistances = [0];
  let d = 0;
  for (let i = 1; i <= Math.ceil((leg.exit - leg.start) * 50); i++) {
    d += knots(leg, leg.start + (i - 0.5) / 50) / 50;
    leg.waterDistances.push(d);
  }
  leg.totalDistance = d;
}
function state(t) {
  const leg = LEGS.find((s) => t >= s.start && t < s.exit);
  if (!leg) {
    if (t >= LEGS[0].exit && t < LEGS[1].start)
      return {
        ...state(LEGS[0].exit - 0.001),
        link: true,
        phase: 'coastal-link',
        carOccupied: true,
        walking: false,
        helm: 0,
        secured: false,
      };
    if (t >= LEGS[1].exit && t <= 718)
      return {
        ...state(LEGS[1].exit - 0.001),
        outro: true,
        phase: 'coastal-outro',
        carOccupied: true,
        walking: false,
        helm: 0,
        secured: false,
      };
    return {
      active: false,
      weight: 0,
      speed: 0,
      phase: 'road',
      helm: 0,
      walk: 0,
      unload: 0,
      sailing: 0,
    };
  }
  const depart = smooth(leg.helm, leg.cruise, t),
    arrival = smooth(leg.slow, leg.dock, t);
  const speed = knots(leg, t),
    fi = clamp((t - leg.start) * 50, 0, leg.waterDistances.length - 1),
    ii = Math.floor(fi),
    distance =
      leg.waterDistances[ii] +
      ((leg.waterDistances[ii + 1] || leg.waterDistances[ii]) -
        leg.waterDistances[ii]) *
        (fi - ii);
  const walkingOut = t >= leg.park && t < leg.helm,
    walkingBack = t >= leg.dock && t < leg.return;
  const walk = walkingOut
    ? smooth(leg.park, leg.helm, t)
    : walkingBack
      ? 1 - smooth(leg.dock, leg.return, t)
      : t >= leg.helm && t < leg.dock
        ? 1
        : 0;
  const helm =
    smooth(leg.helm - 0.3, leg.helm, t) *
    (1 - smooth(leg.dock, leg.dock + 0.3, t));
  const phase =
    t < leg.board
      ? 'port-approach'
      : t < leg.park
        ? 'boarding'
        : t < leg.helm
          ? 'to-helm'
          : t < leg.slow
            ? 'sailing'
            : t < leg.dock
              ? 'docking'
              : t < leg.return
                ? 'to-car'
                : t < leg.unload
                  ? 'ready'
                  : t < leg.end
                    ? 'unloading'
                    : 'port-exit';
  return {
    active: true,
    weight: 1,
    leg,
    speed,
    distance,
    depart,
    arrival,
    sailing: depart * (1 - arrival),
    board: smooth(leg.board, leg.park, t),
    walk,
    helm,
    walking: walkingOut || walkingBack,
    walkingBack,
    unload: smooth(leg.unload, leg.end, t),
    phase,
    secured: t >= leg.park && t < leg.return,
    carOccupied: t < leg.park || t >= leg.return,
    sternOpen: 1 - smooth(leg.helm - 0.8, leg.helm, t),
    bowOpen: smooth(leg.dock, leg.dock + 0.6, t),
  };
}
export { LEGS, state, knots };
