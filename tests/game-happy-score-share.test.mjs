import assert from 'node:assert/strict';
import test from 'node:test';
import { cityNamed } from '../src/games/happy/itinerary.js';
import { COPY } from '../src/games/happy/i18n.js';
import { drawScoreCard } from '../src/games/happy/ending-results.js';
import { createScoreShare, scorePost } from '../src/games/happy/score-share.js';

const finish = {
  status: 'finished',
  score: 42680.9,
  elapsed: 754.32,
  checkpoint: cityNamed('ISHIGAKI').index,
};
const crash = {
  status: 'crashed',
  score: 0,
  elapsed: 121.25,
  checkpoint: cityNamed('HAKONE').index,
  crash: { scoreAtImpact: 7654 },
};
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

test('a localized X draft includes the exact score, time, hashtags and canonical play link', () => {
  for (const language of ['ja', 'en', 'it']) {
    for (const run of [finish, crash]) {
      const { caption, intent, result } = scorePost(run, language);
      const url = new URL(intent),
        expected = run === finish ? 42680 : 7654;
      assert.equal(result.score, expected);
      assert.equal(result.city, run === finish ? 'ISHIGAKI' : 'HAKONE');
      assert.equal(result.time, run === finish ? '12:34.32' : '02:01.25');
      assert.ok(caption.includes(expected.toLocaleString(language)));
      assert.ok(caption.includes(result.time));
      if (run === crash) assert.ok(caption.includes('HAKONE'));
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
  }
  for (const status of ['ready', 'running', 'paused'])
    assert.equal(scorePost({ ...crash, status }, 'en'), null);
  assert.equal(
    scorePost({ ...crash, crash: { scoreAtImpact: 0 } }, 'en').result.score,
    0,
  );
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

test('the card draws the exact score, city and time inside the image for short and long results', () => {
  for (const run of [
    finish,
    crash,
    { ...finish, score: Number.MAX_SAFE_INTEGER, elapsed: 80000 },
    { ...finish, score: 0 },
  ]) {
    const { result } = scorePost(run, 'en');
    const scene = {},
      labels = [];
    const ctx = {
      scale(x, y) {
        assert.deepEqual([x, y], [3, 3]);
      },
      fillRect() {},
      drawImage(source, sx, sy, sw, sh, x, y, w, h) {
        assert.equal(source, scene);
        assert.equal(sw / sh, w / h);
        assert.ok(sy + sh <= 282 && y + h <= 320);
      },
    };
    const canvas = { getContext: () => ctx };
    drawScoreCard(
      canvas,
      scene,
      result,
      (_ctx, value, x, y, _color, scale = 1) => {
        labels.push(value);
        assert.ok(
          scale >= 1 &&
            x >= 0 &&
            x + (value.length * 6 - 1) * scale <= 320 &&
            y + 7 * scale <= 320,
        );
      },
    );
    assert.equal(canvas.width, 960);
    assert.equal(canvas.height, 960);
    assert.equal(ctx.imageSmoothingEnabled, false);
    for (const label of [
      String(result.score),
      result.time,
      result.city,
      result.finished ? 'FINISH' : 'GAME OVER',
    ])
      assert.ok(labels.includes(label));
  }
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
  open(crash, 'it');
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
  assert.equal(el('open-x-draft').href, scorePost(crash, 'it').intent);
  assert.equal(el('share-status').textContent, COPY.it.shareManualHint);
  const downloaded = await (await fetch(save.href)).blob();
  assert.equal(downloaded.type, 'image/png');
  assert.deepEqual(await downloaded.bytes(), await png.bytes());
  el('copy-score-caption').click();
  assert.equal(el('share-caption').selected, true);
  assert.equal(el('share-caption').value, scorePost(crash, 'it').caption);
  share.close();
});
