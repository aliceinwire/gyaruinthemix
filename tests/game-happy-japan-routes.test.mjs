import assert from 'node:assert/strict';
import test from 'node:test';
import { JAPAN_ROUTES } from '../src/games/happy/japan-routes.js';
import data from '../src/games/happy/japan-routes.json' with { type: 'json' };

const prefectures = {
  hokkaido: 'Hokkaido',
  tohoku: 'Aomori Iwate Miyagi Akita Yamagata Fukushima',
  kanto: 'Ibaraki Tochigi Gunma Saitama Chiba Tokyo Kanagawa',
  chubu: 'Niigata Toyama Ishikawa Fukui Yamanashi Nagano Gifu Shizuoka Aichi',
  kansai: 'Mie Shiga Kyoto Osaka Hyogo Nara Wakayama',
  chugoku: 'Tottori Shimane Okayama Hiroshima Yamaguchi',
  shikoku: 'Tokushima Kagawa Ehime Kochi',
  kyushu: 'Fukuoka Saga Nagasaki Kumamoto Oita Miyazaki Kagoshima',
  okinawa: 'Okinawa',
};
const stops = Object.values(JAPAN_ROUTES).flat();
const byName = (name) => stops.find((city) => city.name === name);

function meters([x, y], [u, v]) {
  return (
    Math.hypot((x - u) * Math.cos(((y + v) * Math.PI) / 360), y - v) * 111195
  );
}

test('the nine chapters cover all 47 prefectures with distinct local stages', () => {
  assert.deepEqual(Object.keys(JAPAN_ROUTES), Object.keys(prefectures));
  assert.equal(new Set(stops.map((stop) => stop.name)).size, stops.length);
  assert.equal(new Set(stops.map((stop) => stop.prefecture)).size, 47);
  for (const [region, list] of Object.entries(JAPAN_ROUTES)) {
    assert.deepEqual(
      new Set(list.map((s) => s.prefecture)),
      new Set(prefectures[region].split(' ')),
    );
    assert.ok(list.every((stop) => stop.region === region));
  }
  assert.equal(JAPAN_ROUTES.tohoku.at(-1).name, 'AOMORI');
  assert.equal(JAPAN_ROUTES.hokkaido[0].name, 'HAKODATE');
  assert.deepEqual(
    JAPAN_ROUTES.okinawa.slice(-2).map((s) => s.name),
    ['NAHA', 'ISHIGAKI'],
  );
});

test('local driving lines are attributed, nondegenerate and never take a sea transfer as a road', () => {
  assert.match(data.attribution, /OpenStreetMap contributors/);
  assert.match(data.license, /odbl\/1.0/);
  assert.equal(data.type, 'FeatureCollection');
  for (const {
    name,
    place,
    road,
    points,
    shore,
    shoreSide,
    grade,
    urban,
  } of stops) {
    assert.match(name, /^[A-Z]+$/);
    assert.match(place, /^[A-Z0-9 ]+$/);
    assert.match(road, /^[RE][0-9]+$/);
    assert.equal(Math.abs(shoreSide), shore);
    assert.ok(grade > 0 && urban >= 0 && urban <= 1);
    assert.ok(points.length >= 6, name);
    assert.equal(
      new Set(points.map((p) => p.join(','))).size,
      points.length,
      name,
    );
    let total = 0;
    for (const [i, [x, y]] of points.entries()) {
      assert.ok(x > 123 && x < 146 && y > 24 && y < 46, name);
      if (!i) continue;
      const segment = meters(points[i - 1], [x, y]);
      assert.ok(segment > 0 && segment < 4300, name);
      total += segment;
    }
    assert.ok(total > 1800 && total < 8000, name);
    assert.ok(meters(points[0], points.at(-1)) > total / 2, name);
  }
});

test('bridge decks match the crossing lengths along each highway', () => {
  for (const [city, road, kind, length] of [
    ['IMABARI', 'E76', 'suspension', 4105],
    ['KOBE', 'E28', 'suspension', 3911],
    ['NIIGATA', 'R7', 'river', 306.9],
    ['SENDAI', 'R48', 'river', 239],
  ]) {
    const stop = byName(city);
    assert.equal(stop.road, road);
    assert.equal(stop.bridge, kind);
    const [start, end] = stop.bridgeSpan;
    assert.ok(start > 0 && start < end && end < 1);
    const distance = stop.points
      .slice(1)
      .reduce((s, p, i) => s + meters(stop.points[i], p), 0);
    assert.ok(Math.abs(distance * (end - start) - length) < 1, city);
  }
  const imabari = byName('IMABARI').points;
  assert.ok(imabari[0][0] > 133.016 && imabari.at(-1)[0] < 132.98);
});
