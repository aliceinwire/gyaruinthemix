import { canonicalUrl } from '../../data/urls.mjs';
import { COPY } from './i18n.js';
import { finalScore, formatDuration } from './results.js';
import { SCENES } from './itinerary.js';

export function scorePost(run, language) {
  const finished = run.status === 'finished';
  if (!finished && run.status !== 'crashed') return null;
  const score = finalScore(run);
  const result = {
    finished,
    score,
    city: SCENES[run.checkpoint].name,
    time: formatDuration(run.elapsed),
  };
  const copy = COPY[language];
  const summary = (finished ? copy.shareFinish : copy.shareGameOver)
    .replace('{score}', score.toLocaleString(language))
    .replace('{time}', result.time)
    .replace('{city}', result.city);
  const artistTag =
    language === 'ja' ? '#ギャルインザミックス' : '#GYARUINTHEMIX';
  const text = `${summary}\n${artistTag} #HappyRetroBounceReactor`;
  const url = canonicalUrl('/game/');
  const intent = new URL('https://x.com/intent/tweet');
  intent.search = new URLSearchParams({ text, url, lang: language }).toString();
  return { result, caption: `${text}\n${url}`, intent: intent.href };
}

export function createScoreShare(dialog, platform = globalThis.navigator) {
  const find = (id) => dialog.querySelector('#' + id);
  const card = find('score-card'),
    caption = find('share-caption'),
    save = find('save-score-card'),
    draft = find('open-x-draft'),
    native = find('share-score-file'),
    retry = find('retry-score-card'),
    status = find('share-status');
  let revision = 0,
    imageUrl,
    payload,
    copy;

  function clear() {
    revision++;
    payload = null;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    save.removeAttribute('href');
    native.hidden = save.hidden = draft.hidden = retry.hidden = true;
    native.disabled = false;
    retry.onclick = null;
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open) clear();
  });

  native.addEventListener('click', async () => {
    if (!payload || native.disabled) return;
    const current = revision;
    native.disabled = true;
    try {
      await platform.share(payload);
      if (current === revision && dialog.open) dialog.close();
    } catch (error) {
      if (current === revision && error?.name !== 'AbortError') {
        native.hidden = true;
        status.textContent = copy.shareManualHint;
      }
    } finally {
      if (current === revision) native.disabled = false;
    }
  });
  find('copy-score-caption').addEventListener('click', async () => {
    const current = revision;
    try {
      await platform.clipboard.writeText(caption.value);
      if (current === revision) status.textContent = copy.shareCopied;
    } catch {
      if (current !== revision) return;
      caption.focus();
      caption.select();
      status.textContent = copy.shareSelectText;
    }
  });

  function open(game, language, render) {
    const post = scorePost(game, language);
    if (!post) return;
    clear();
    const current = revision;
    copy = COPY[language];
    caption.value = post.caption;
    draft.href = post.intent;
    const filename = `happy-retro-score-${post.result.score}.png`;
    save.download = filename;
    card.setAttribute('aria-label', post.caption.split('\n')[0]);
    status.textContent = copy.sharePreparing;
    if (!dialog.open) dialog.showModal();
    function failed() {
      if (current !== revision || !dialog.open) return;
      status.textContent = copy.shareImageError;
      retry.hidden = false;
      retry.onclick = () => open(game, language, render);
    }
    try {
      render(card, game, post.result);
      card.toBlob((blob) => {
        if (current !== revision || !dialog.open) return;
        if (!blob) {
          failed();
          return;
        }
        try {
          imageUrl = URL.createObjectURL(blob);
        } catch {
          failed();
          return;
        }
        save.href = imageUrl;
        save.hidden = draft.hidden = false;
        // The ready file can be handed off synchronously on the next button tap.
        if (typeof File === 'function' && platform.share && platform.canShare) {
          try {
            const data = {
              files: [new File([blob], filename, { type: 'image/png' })],
              text: post.caption,
            };
            if (platform.canShare(data)) payload = data;
          } catch {
            /* The download and draft are ready. */
          }
        }
        native.hidden = !payload;
        status.textContent = payload
          ? copy.shareNativeHint
          : copy.shareManualHint;
      }, 'image/png');
    } catch {
      failed();
    }
  }
  return {
    open,
    close() {
      if (dialog.open) dialog.close();
      clear();
    },
  };
}
