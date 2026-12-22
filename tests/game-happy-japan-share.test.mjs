import assert from 'node:assert/strict';
import test from 'node:test';
import { JAPAN_SCENES } from '../src/games/happy/itinerary.js';
import { COPY } from '../src/games/happy/i18n.js';
import {
  drawEndingResults,
  drawScoreCard,
} from '../src/games/happy/ending-results.js';
import { scorePost } from '../src/games/happy/score-share.js';

function finish(region, start = 0, goal = 1) {
  const scenes = JAPAN_SCENES[region];
  const length = scenes.length - start;
  return {
    japan: {
      region,
      start,
      length: scenes.length,
      goal: 2,
      ending: { region, goal },
    },
    routeChoices: { japan: region },
    checkpoint: scenes.length - 1,
    status: 'finished',
    score: length * 360,
    elapsed: length * 20,
    ledger: {
      earlierTime: 0,
      earlierScore: 0,
      cities: scenes.map((_, index) =>
        index < start ? null : { index, time: 20, score: 360 },
      ),
    },
  };
}
test('regional shares credit the earned ending, the cities driven and no skipped stages', () => {
  for (const [region, scenes] of Object.entries(JAPAN_SCENES)) {
    for (const language of ['ja', 'en', 'it']) {
      const game = finish(region, 1, 0);
      const { caption, intent, result, description } = scorePost(
        game,
        language,
      );
      assert.equal(result.city, scenes.at(-1).name);
      assert.deepEqual(
        result.rows.map((r) => r.name),
        scenes.slice(1).map((s) => s.name),
      );
      assert.equal(description.split('\n').length, scenes.length);
      assert.equal(
        result.rows.reduce((n, r) => n + r.score, 0),
        game.score,
      );
      assert.equal(result.ending, COPY[language]['jpEnd_' + region + 0]);
      assert.ok(result.ending && caption.includes(result.ending));
      for (const value of [
        scenes[1].name,
        result.city,
        game.score.toLocaleString(language),
        result.time,
      ])
        assert.ok(caption.includes(value));
      assert.doesNotMatch(caption, /Nakano|中野|undefined/);
      if (region !== 'okinawa') assert.doesNotMatch(caption, /Ishigaki|石垣/i);
      const query = new URL(intent).searchParams;
      assert.equal(query.get('lang'), language);
      assert.equal(query.get('text') + '\n' + query.get('url'), caption);
    }
  }
});

test('a departure at the last hub has a one-stage share and its own complete postcard', () => {
  const start = JAPAN_SCENES.hokkaido.length - 1;
  const game = finish('hokkaido', start, 1);
  const { result, caption } = scorePost(game, 'en');
  assert.match(caption, /WAKKANAI · 1 stage · /);
  assert.match(scorePost(game, 'it').caption, /1 tappa · /);
  assert.match(scorePost(game, 'ja').caption, /全1区間/);
  assert.doesNotMatch(caption, /→|1 stages/);
  const scene = { width: 1280, height: 1280 };
  const images = [],
    words = [];
  const ctx = {
    scale() {},
    fillRect() {},
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(...args) {
      images.push(args);
    },
    fillText(value) {
      words.push(value);
    },
  };
  const text = (_, value) => words.push(value);
  const canvas = { getContext: () => ctx };
  drawScoreCard(canvas, scene, result, text);
  assert.deepEqual(images, [[scene, 0, 29, 320, 320]]);
  assert.ok(canvas.height > canvas.width && canvas.width === 1280);
  for (const word of [
    result.city,
    result.ending,
    'JAPAN TOUR',
    result.time,
    String(result.score),
  ])
    assert.ok(words.includes(word));
  words.length = 0;
  drawEndingResults(
    ctx,
    { ...game, endingElapsed: 60, showEndingResults: true },
    text,
  );
  assert.ok(words.includes('JAPAN TOUR / WAKKANAI'));
  assert.ok(!words.includes('SUNSET RUN COMPLETE'));
});
