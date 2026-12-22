import { canonicalUrl } from '../../data/urls.mjs';
import { COPY } from './i18n.js';
import { formatDuration, resultsRows } from './results.js';
import { sceneForStage } from './itinerary.js';

function japanCaption(result, language) {
  const { rows, city, ending, score, time } = result;
  const count = rows.filter((row) => row.name !== 'EARLIER SAVE').length;
  const route = count === 1 ? city : rows[0].name + ' → ' + city;
  const points = score.toLocaleString(language);
  const tour = 'Happy Retro Bounce Reactor / Japan Tour';
  if (language === 'ja')
    return `${tour}で${route}、全${count}区間を完走！ ${ending} · ${points}点 · ${time}`;
  if (language === 'it')
    return `${tour} · ${route} · ${count} ${count === 1 ? 'tappa' : 'tappe'} · ${ending} · ${points} punti · ${time}`;
  return `${tour} · ${route} · ${count} ${count === 1 ? 'stage' : 'stages'} · ${ending} · ${points} points · ${time}`;
}

export function scorePost(run, language) {
  if (run.status !== 'finished') return null;
  const score = Math.floor(run.score);
  const result = {
    score,
    city: sceneForStage(run.checkpoint, run.routeChoices).name,
    time: formatDuration(run.elapsed),
    rows: resultsRows(run).map(({ name, time, score }) => ({
      name,
      time: formatDuration(time),
      score,
    })),
  };
  const copy = COPY[language];
  if (run.japan) {
    const { region, goal } = run.japan.ending;
    result.ending = copy['jpEnd_' + region + goal];
    result.region = region;
  }
  const summary = run.japan
    ? japanCaption(result, language)
    : copy.shareFinish
        .replace('{cities}', String(run.drive?.completed ?? run.checkpoint + 1))
        .replace('{score}', score.toLocaleString(language))
        .replace('{time}', result.time);
  const description = [
    [copy.cityLabel, copy.timeLabel, copy.score].join(' / '),
    ...result.rows.map((row) =>
      [
        row.name === 'EARLIER SAVE' ? copy.earlierSave : row.name,
        row.time,
        row.score === null
          ? copy.notRecorded
          : row.score.toLocaleString(language),
      ].join(' / '),
    ),
  ].join('\n');
  const artistTag =
    language === 'ja' ? '#ギャルインザミックス' : '#GYARUINTHEMIX';
  const text = `${summary}\n${artistTag} #HappyRetroBounceReactor`;
  const url = canonicalUrl('/game/');
  const intent = new URL('https://x.com/intent/tweet');
  intent.search = new URLSearchParams({ text, url, lang: language }).toString();
  return {
    result,
    description,
    caption: `${text}\n${url}`,
    intent: intent.href,
  };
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

  async function open(game, language, render) {
    const post = scorePost(game, language);
    if (!post) return;
    clear();
    const current = revision;
    copy = COPY[language];
    caption.value = post.caption;
    draft.href = post.intent;
    const filename = post.result.region
      ? `happy-retro-${post.result.region}-${post.result.score}.png`
      : `happy-retro-score-${post.result.score}.png`;
    save.download = filename;
    card.setAttribute('aria-label', post.caption.split('\n')[0]);
    find('score-splits').textContent = post.description;
    status.textContent = copy.sharePreparing;
    if (!dialog.open) dialog.showModal();
    function failed() {
      if (current !== revision || !dialog.open) return;
      status.textContent = copy.shareImageError;
      retry.hidden = false;
      retry.onclick = () => open(game, language, render);
    }
    try {
      const ready = render(card, game, post.result);
      if (ready) await ready;
      if (current !== revision || !dialog.open) return;
      find('share-preview').scrollTop = 0;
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
