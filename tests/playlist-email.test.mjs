import assert from 'node:assert/strict';
import test from 'node:test';
import { mountSongRequest } from '../src/scripts/playlist-request.mjs';

const endpoint = 'https://formsubmit.co/ajax/arisut@riseup.net';
const request = {
  title: '推し曲 + #1',
  artist: 'DJ A & B',
  url: 'https://example.org/track?a=1&b=2',
  reason: 'どっちも！',
  _subject: 'ギャル曲研究家 曲のリクエスト',
  _url: 'https://gyaruinthemix.com/playlist/',
};

function renderForm(send) {
  const values = { ...request };
  const fields = { disabled: false };
  const button = { disabled: false };
  const status = { textContent: '' };
  const form = {
    dataset: {
      ajax: endpoint,
      pending: 'sending',
      success: 'accepted',
      error: 'retry',
    },
    elements: { namedItem: (name) => ({ value: values[name] }) },
    querySelector(selector) {
      return {
        '.request-fields': fields,
        '[type="submit"]': button,
        '[role="status"]': status,
      }[selector];
    },
    reset() {
      for (const key of ['title', 'artist', 'url', 'reason']) values[key] = '';
    },
    addEventListener(event, handler) {
      this[event] = handler;
    },
  };
  mountSongRequest(form, send);
  return {
    values,
    fields,
    status,
    button,
    submit: () => form.submit({ preventDefault() {} }),
  };
}

test('sends every song field once and clears the form only after acceptance', async () => {
  const { promise, resolve } = Promise.withResolvers();
  const calls = [];
  const ui = renderForm((...args) => {
    calls.push(args);
    return promise;
  });
  ui.values.title = '  ' + request.title + '　';
  const submission = ui.submit();
  await ui.submit();
  assert.equal(ui.status.textContent, 'sending');
  assert.equal(ui.button.disabled, true);
  assert.equal(ui.fields.disabled, true);
  assert.equal(calls.length, 1);
  const [[url, options]] = calls;
  assert.equal(url, endpoint);
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(options.body), request);
  resolve(Response.json({ success: 'true' }));
  await submission;
  assert.equal(ui.status.textContent, 'accepted');
  assert.equal(ui.values.title, '');
  assert.equal(ui.values.reason, '');
  assert.equal(ui.button.disabled, false);
  assert.equal(ui.fields.disabled, false);
});

test('keeps all fields and the selected category available for retry', async () => {
  for (const fail of [
    () => new Response(null, { status: 429 }),
    () => Response.json({ success: 'false' }),
    () => Response.json({}),
    () => new Response('<html>Unavailable</html>'),
    () => {
      throw new Error('connection unavailable');
    },
  ]) {
    let deliver = fail;
    const ui = renderForm(() => deliver());
    await ui.submit();
    assert.deepEqual(ui.values, request);
    assert.equal(ui.status.textContent, 'retry');
    assert.equal(ui.button.disabled, false);
    assert.equal(ui.fields.disabled, false);
    deliver = () => Response.json({ success: true });
    await ui.submit();
    assert.equal(ui.status.textContent, 'accepted');
    assert.equal(ui.values.url, '');
  }
});
