import assert from 'node:assert/strict';
import test from 'node:test';
import { SCENES } from '../src/games/happy/itinerary.js';
import { formatDuration } from '../src/games/happy/results.js';
import { COPY } from '../src/games/happy/i18n.js';
import { drawScoreCard } from '../src/games/happy/ending-results.js';
import { createScoreShare, scorePost } from '../src/games/happy/score-share.js';

function finishedRun(score = 42680.9, elapsed = 754.32) {
  const last = SCENES.at(-1);
  const points = Math.floor(Math.floor(score) / SCENES.length);
  const cities = SCENES.map((city) => ({
    index: city.index,
    time: city === last ? elapsed - city.start : city.duration,
    score: city === last ? Math.floor(score) - city.index * points : points,
  }));
  return {
    status: 'finished',
    score,
    elapsed,
    checkpoint: last.index,
    ledger: { cities, earlierTime: 0, earlierScore: 0 },
  };
}
const finish = finishedRun();
const png = new Blob(['score image'], { type: 'image/png' });

function setup(platform = {}) {
  const elements = new Map();
  const dialog = new EventTarget();
  dialog.open = false;
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
    dialog.dispatchEvent(new Event('close'));
  };
  const el = (id) => {
    if (!elements.has(id))
      elements.set(
        id,
        Object.assign(new EventTarget(), {
          setAttribute(key, value) {
            this[key] = value;
          },
          removeAttribute(key) {
            delete this[key];
          },
          click() {
            this.dispatchEvent(new Event('click'));
            this.onclick?.();
          },
          focus() {
            this.focused = true;
          },
          select() {
            this.selected = true;
          },
        }),
      );
    return elements.get(id);
  };
  dialog.querySelector = (selector) => el(selector.slice(1));
  const encodings = [];
  el('score-card').toBlob = (callback, type) => {
    assert.equal(type, 'image/png');
    encodings.push(callback);
  };
  const share = createScoreShare(dialog, platform);
  const open = (run = finish, language = 'en') =>
    share.open(run, language, (card, game, result) => {
      assert.equal(card, el('score-card'));
      assert.equal(game, run);
      assert.deepEqual(result, scorePost(run, language).result);
    });
  return {
    dialog,
    el,
    share,
    open,
    encode: (blob = png) => encodings.shift()(blob),
  };
}

test('only a finished run produces a shareable card or opens the share dialog', () => {
  const { dialog, open } = setup();
  for (const status of ['ready', 'running', 'paused', 'crashed']) {
    const game = { ...finish, status };
    assert.equal(scorePost(game, 'en'), null);
    open(game);
    assert.equal(dialog.open, false);
  }
});

test('a localized finish post includes the route totals and every recorded city in order', () => {
  for (const language of ['ja', 'en', 'it']) {
    const { caption, intent, description, result } = scorePost(
      finish,
      language,
    );
    const url = new URL(intent);
    assert.equal(result.score, 42680);
    assert.equal(result.city, 'ISHIGAKI');
    assert.equal(result.time, '12:34.32');
    assert.equal(result.rows.length, 34);
    assert.equal(
      result.rows.reduce((sum, row) => sum + row.score, 0),
      result.score,
    );
    assert.deepEqual(
      result.rows,
      finish.ledger.cities.map(({ index, time, score }) => ({
        name: SCENES[index].name,
        time: formatDuration(time),
        score,
      })),
    );
    assert.deepEqual(
      description.split('\n').slice(1),
      result.rows.map(
        (row) =>
          `${row.name} / ${row.time} / ${row.score.toLocaleString(language)}`,
      ),
    );
    assert.ok(caption.includes(result.score.toLocaleString(language)));
    assert.ok(caption.includes(result.time));
    assert.ok(caption.includes('34'));
    assert.ok(
      caption.includes(
        language === 'ja' ? '#ギャルインザミックス' : '#GYARUINTHEMIX',
      ),
    );
    assert.ok(caption.includes('#HappyRetroBounceReactor'));
    assert.equal(url.origin + url.pathname, 'https://x.com/intent/tweet');
    assert.equal(
      url.searchParams.get('url'),
      'https://gyaruinthemix.com/game/',
    );
    assert.equal(url.searchParams.get('lang'), language);
    assert.equal(
      url.searchParams.get('text') + '\n' + url.searchParams.get('url'),
      caption,
    );
  }
});

test('one tap hands off one labeled PNG and the complete caption after encoding', async () => {
  const seen = [];
  let resolveShare;
  const { dialog, el, open, encode } = setup({
    canShare: (data) => data.files.length === 1 && Boolean(data.text),
    share: (data) => {
      seen.push(data);
      return new Promise((resolve) => {
        resolveShare = resolve;
      });
    },
  });
  open();
  assert.equal(dialog.open, true);
  assert.equal(el('share-score-file').hidden, true);
  encode();
  assert.equal(el('share-score-file').hidden, false);
  assert.equal(seen.length, 0);
  const url = el('save-score-card').href;
  el('share-score-file').click();
  el('share-score-file').click();
  assert.equal(seen.length, 1);
  const {
    files: [file],
    text,
  } = seen[0];
  assert.equal(file.name, 'happy-retro-score-42680.png');
  assert.equal(file.type, 'image/png');
  assert.deepEqual(await file.bytes(), await png.bytes());
  assert.equal(text, scorePost(finish, 'en').caption);
  resolveShare();
  await Promise.resolve();
  assert.equal(dialog.open, false);
  await assert.rejects(fetch(url));
});

test('the full PNG draws the totals and a distinct, unclipped time and score on each city row', () => {
  const large = finishedRun(Number.MAX_SAFE_INTEGER, 80000);
  large.ledger.cities.forEach((row) => {
    row.score = 0;
  });
  large.ledger.cities[0].score = Number.MAX_SAFE_INTEGER;
  large.ledger.cities[1].score = -Number.MAX_SAFE_INTEGER;
  large.ledger.cities[2].score = Number.MAX_SAFE_INTEGER;
  for (const run of [finish, large, finishedRun(0)]) {
    const { result } = scorePost(run, 'en');
    const scene = {},
      labels = [];
    const ctx = {
      scale(x, y) {
        this.zoom = x;
        assert.equal(x, y);
      },
      fillRect() {},
      drawImage(source, sx, sy, sw, sh, x, y, w, h) {
        assert.equal(source, scene);
        assert.equal(sw / sh, w / h);
        assert.ok(sy + sh <= 282);
      },
    };
    const canvas = { getContext: () => ctx };
    drawScoreCard(
      canvas,
      scene,
      result,
      (_ctx, value, x, y, _color, scale = 1) => {
        labels.push({ value, x, y, width: (value.length * 6 - 1) * scale });
        assert.ok(
          scale >= 1 &&
            x >= 0 &&
            x + (value.length * 6 - 1) * scale <= canvas.width / ctx.zoom &&
            y + 7 * scale <= canvas.height / ctx.zoom,
        );
      },
    );
    assert.ok(canvas.width >= 960 && canvas.height > canvas.width);
    assert.equal(ctx.imageSmoothingEnabled, false);
    const values = labels.map((p) => p.value);
    for (const label of [
      'TOTAL SCORE',
      String(result.score),
      'TOTAL TIME',
      result.time,
      'FINISH',
    ])
      assert.ok(values.includes(label));
    let previousY = 0;
    for (const [i, row] of result.rows.entries()) {
      const { y } = labels.findLast((p) => p.value === row.name);
      assert.ok(y > previousY);
      previousY = y;
      const line = labels.filter((p) => p.y === y);
      assert.deepEqual(
        line.map((p) => p.value),
        [String(i + 1).padStart(2, '0'), row.name, row.time, String(row.score)],
      );
      for (let j = 1; j < line.length; j++)
        assert.ok(line[j - 1].x + line[j - 1].width < line[j].x);
    }
  }
});

test('older saves retain the combined carry and leave missing city splits unrecorded', () => {
  const game = finishedRun();
  const ledger = game.ledger;
  for (const row of ledger.cities.slice(0, 2)) {
    ledger.earlierTime += row.time;
    ledger.earlierScore += row.score;
    ledger.cities[row.index] = null;
  }
  const { result, description } = scorePost(game, 'it');
  assert.equal(result.rows.length, SCENES.length + 1);
  for (const [i, row] of result.rows.slice(0, 2).entries()) {
    assert.deepEqual(row, {
      name: SCENES[i].name,
      time: '--:--.--',
      score: null,
    });
    assert.ok(description.includes(COPY.it.notRecorded));
  }
  assert.deepEqual(result.rows.at(-1), {
    name: 'EARLIER SAVE',
    time: formatDuration(ledger.earlierTime),
    score: ledger.earlierScore,
  });
  assert.ok(description.includes(COPY.it.earlierSave));
  assert.equal(
    result.rows.reduce((sum, row) => sum + (row.score ?? 0), 0),
    result.score,
  );
});

test('cancelling keeps the card available and a rejected handoff offers manual attachment', async () => {
  let error = new DOMException('Cancelled', 'AbortError');
  const { dialog, el, share, open, encode } = setup({
    canShare: () => true,
    share: async () => {
      throw error;
    },
  });
  open();
  encode();
  el('share-score-file').click();
  await Promise.resolve();
  assert.equal(dialog.open, true);
  assert.equal(el('share-score-file').hidden, false);
  assert.equal(el('share-score-file').disabled, false);
  error = new DOMException('Unavailable', 'NotAllowedError');
  el('share-score-file').click();
  await Promise.resolve();
  assert.equal(el('share-status').textContent, COPY.en.shareManualHint);
  assert.equal(el('share-score-file').hidden, true);
  assert.equal(el('save-score-card').hidden, false);
  assert.equal(el('open-x-draft').hidden, false);
  share.close();
});

test('download and draft follow the latest run, including after a failed export and retry', async () => {
  const { dialog, el, share, open, encode } = setup();
  open({ ...finish, status: 'paused' });
  assert.equal(dialog.open, false);
  open();
  share.close();
  const nextFinish = finishedRun(7654);
  open(nextFinish, 'it');
  encode();
  assert.equal(
    el('save-score-card').hidden,
    true,
    'Discard an export from a closed run',
  );
  encode(null);
  assert.equal(el('retry-score-card').hidden, false);
  el('retry-score-card').click();
  encode();
  const save = el('save-score-card');
  assert.equal(save.download, 'happy-retro-score-7654.png');
  assert.equal(save.hidden, false);
  assert.equal(el('retry-score-card').hidden, true);
  assert.equal(el('share-score-file').hidden, true);
  assert.equal(el('open-x-draft').href, scorePost(nextFinish, 'it').intent);
  assert.equal(el('share-status').textContent, COPY.it.shareManualHint);
  const downloaded = await (await fetch(save.href)).blob();
  assert.equal(downloaded.type, 'image/png');
  assert.deepEqual(await downloaded.bytes(), await png.bytes());
  el('copy-score-caption').click();
  assert.equal(el('share-caption').selected, true);
  assert.equal(el('share-caption').value, scorePost(nextFinish, 'it').caption);
  share.close();
});
