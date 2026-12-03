import * as dep0 from './route.js';
import * as dep1 from './markings.js';
import * as dep2 from './panels.js';
const R = dep0,
  M = dep1,
  P = dep2;
const FORWARD = Object.freeze({ x: 0, z: 1 }),
  fixtures = new Map();
const DIMENSIONS = {
  gantry: { width: 260, height: 65, lift: 205 },
  route: { width: 100, height: 30, lift: 90 },
  curve: { width: 30, height: 30, lift: 65 },
  signal: { width: 36, height: 12, lift: 170 },
};
function project(v, m) {
  if (v.z <= 2) return null;
  const scale = 22 / v.z;
  return {
    x: 160 + v.x * scale,
    y: m.horizon + (m.camHeight - v.y) * scale,
    z: v.z,
    scale,
  };
}
function fixture(world, kind = 'route', choices) {
  const forkChoice = R.NAV.forkAt(world);
  const profile = R.profileAt(world, choices);
  const route = R.NAV.routeAtTime(world / R.RATE, choices);
  const key =
    kind +
    ':' +
    world +
    ':' +
    [
      forkChoice ? R.NAV.selectedSide(forkChoice, choices) : 0,
      profile.from.name,
      profile.to.name,
      ...route,
    ].join('/');
  if (fixtures.has(key)) return fixtures.get(key);
  const fork = forkChoice,
    cross = M.section(
      { center: 0, half: profile.width },
      fork,
      fork ? R.NAV.branchOffset(fork, world, 1, choices) : 0,
    ),
    { width, height, lift } = DIMENSIONS[kind];
  let side = kind === 'curve' ? 1 : -1;
  if (!cross.exposed(side * (profile.width + 5), 'main', 1)) side = -side;
  const y = R.heightAt(world, choices),
    feet = (kind === 'gantry' ? [-1, 1] : [side]).map((s) =>
      Object.freeze({ x: s * (profile.width + 5), z: 0, y }),
    );
  const centre = Object.freeze({
    x:
      kind === 'gantry'
        ? 0
        : kind === 'signal'
          ? side * profile.width * 0.2
          : feet[0].x - side * (width / 2 + 1),
    z: 0,
    y: y + lift + height / 2,
  });
  const value = Object.freeze({
    world,
    kind,
    width,
    height,
    lift,
    side,
    forward: FORWARD,
    feet: Object.freeze(feet),
    centre,
    corners: Object.freeze(
      P.corners(centre, FORWARD, width, height).map(Object.freeze),
    ),
    sceneType: profile.scene.type,
    route: Object.freeze(route.slice()),
  });
  fixtures.set(key, value);
  return value;
}
function mountAt(world, m, kind = 'route') {
  const fixed = fixture(world, kind, m.routeChoices),
    z = world - m.travel,
    road = R.point(z, m),
    x = (road.center - 160) / road.scale;
  const place = (p) => ({ x: x + p.x, z: z + p.z, y: p.y });
  return {
    ...fixed,
    fixture: fixed,
    feet: fixed.feet.map(place),
    centre: place(fixed.centre),
    corners: fixed.corners.map(place),
    road,
  };
}
function mount(z, m, kind = 'route') {
  return mountAt(m.travel + z, m, kind);
}
export { project, fixture, mountAt, mount };
