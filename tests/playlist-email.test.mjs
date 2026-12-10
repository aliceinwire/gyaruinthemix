import assert from 'node:assert/strict';
import test from 'node:test';
import { songRequestMailto } from '../src/data/playlist-email.mjs';

test('both playlist pages address a draft to the curator with a localized prompt', () => {
  for (const [locale, subject, prompt] of [
    [
      'ja',
      'ギャル曲研究家 曲のリクエスト',
      '曲名とアーティスト名、または曲のリンク：',
    ],
    [
      'en',
      'Gyaru Song Researcher: song suggestion',
      'Song title and artist, or a listening link:',
    ],
  ]) {
    const draft = new URL(songRequestMailto(locale));
    assert.equal(draft.protocol, 'mailto:');
    assert.equal(draft.pathname, 'arisut@riseup.net');
    assert.equal(draft.searchParams.get('subject'), subject);
    assert.equal(draft.searchParams.get('body'), prompt);
  }
});

test('the complete suggestion and track URL stay in the email body', () => {
  const song = '推し曲 + DJ A & B #1\nhttps://example.org/track?a=1&b=2';
  const draft = new URL(songRequestMailto('ja', song));
  assert.deepEqual([...draft.searchParams.keys()], ['subject', 'body']);
  assert.equal(draft.searchParams.get('body'), song.replace('\n', '\r\n'));
  assert.equal(draft.hash, '');
});
