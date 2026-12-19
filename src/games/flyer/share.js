import { numberText, scoreOf, timeText } from './course.js';
import { event } from './event.js';
import { canonicalUrl } from '../../data/urls.mjs';

export function buildCard(run) {
  const card = document.getElementById('card');
  const g = card.getContext('2d');
  const cover = document.querySelector('.art');
  const title = document.querySelector('h1 img');
  g.fillStyle = '#16092d';
  g.fillRect(0, 0, 1080, 1350);
  g.drawImage(cover, -305, 0, 1385, 780);
  const shade = g.createLinearGradient(0, 572, 0, 782);
  shade.addColorStop(0, '#16092d00');
  shade.addColorStop(1, '#16092d');
  g.fillStyle = shade;
  g.fillRect(0, 572, 1080, 210);
  g.drawImage(title, 24, 41, 620, 256);
  function write(text, x, y, size, color = '#fff', align = 'left') {
    g.fillStyle = color;
    g.font = 'italic 700 ' + size + 'px Pit, sans-serif';
    g.textAlign = align;
    g.fillText(text, x, y);
  }
  write('GYARUINTHEMIX', 64, 734, 53);
  write('SHIBUYA FINISH!', 1016, 734, 53, '#ff83b9', 'right');
  write(numberText(scoreOf(run)), 540, 971, 246, '#ffe536', 'center');
  write('SCORE', 540, 1045, 65, '#fff', 'center');
  write('HEARTS   ' + run.hearts, 74, 1148, 55, '#ff8dca');
  write('TIME   ' + timeText(run.elapsed), 1006, 1148, 55, '#72f4ff', 'right');
  g.fillStyle = '#fc368b';
  g.fillRect(74, 1184, 932, 5);
  write(
    event.title.toUpperCase() + '   /   DEMO',
    540,
    1256,
    56,
    '#fff',
    'center',
  );
  write(
    `${event.date} ${event.weekday}    OPEN ${event.open}    /    ${event.venue}`,
    540,
    1311,
    42,
    '#ff9ecd',
    'center',
  );
  return card.toDataURL('image/png');
}

export function shareCard(run, src) {
  const text =
    '新宿から渋谷まで ' +
    timeText(run.elapsed) +
    ' で完走！ ' +
    scoreOf(run) +
    '点\n#ギャルインザミックス #BounceReactor\n' +
    canonicalUrl(
      document.querySelector('#preview') ? '/game/' : '/game/flyer/',
    );
  const payload = { text, title: 'GYARUINTHEMIX | Bounce Reactor' };
  const native = document.getElementById('native');
  if (navigator.share && navigator.canShare) {
    const bytes = Uint8Array.from(atob(src.split(',')[1]), (c) =>
      c.charCodeAt(0),
    );
    const files = [
      new File([bytes], 'GYARUINTHEMIX-Night-Drive.png', { type: 'image/png' }),
    ];
    native.hidden = !navigator.canShare({ files });
    native.onclick = async () => {
      try {
        await navigator.share({ ...payload, files });
      } catch (error) {
        if (error.name !== 'AbortError') native.hidden = true;
      }
    };
  }
  const field = document.querySelector('#share-text');
  field.value = text;
  field.hidden = true;
  const copy = document.querySelector('#copy');
  copy.textContent = '投稿文をコピー';
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'コピーしたで！';
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
    }
  };
  document.querySelector('#download').href = src;
  document.querySelector('#sharing').showModal();
}
