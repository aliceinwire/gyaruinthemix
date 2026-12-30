import { Model } from './model.js';
import { createPanels } from './panels.js';
const { photo, themes, deco, labels, norm, tags, memberCount } = Model;
const $ = (id) => document.getElementById(id);
const e = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
const paths = {
  steps:
    'M6 15c-2 0-3-1.6-3-4s.5-5 3-5 3.6 2.1 3.6 4.8S8 15 6 15ZM4 18h4v1.4a2 2 0 0 1-4 0ZM18 11c-2 0-3.6-1.6-3.6-4.2S16 2 18 2s3 2.5 3 5-1 4-3 4ZM16 14h4v1.4a2 2 0 0 1-4 0Z',
  book: 'M12 6C9 4 5 3 2 4v15c3-1 7 0 10 2 3-2 7-3 10-2V4c-3-1-7 0-10 2v15M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
  home: 'M3 10 12 2.8 21 10v9.4c0 1.1-.8 1.6-1.8 1.6H15v-7H9v7H4.8c-1 0-1.8-.5-1.8-1.6z',
  users:
    'M2 21v-2.4c0-3 3-4.6 7-4.6s7 1.6 7 4.6V21M16 4a4 4 0 0 1 0 7.8M19 14a5 5 0 0 1 3 4.6V21M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  person: 'M4 21v-1c0-4 3-6 8-6s8 2 8 6v1ZM16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  bell: 'M18.8 9A6.8 6.8 0 0 0 5.2 9C5.2 16 2.8 15 2.8 17a1 1 0 0 0 1 1h16.4a1 1 0 0 0 1-1c0-2-2.4-1-2.4-8M9.8 21a3 3 0 0 0 4.4 0',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  pen: 'm15 5 4 4M4 16 16.8 3.2q1.1-1.2 2.5.1l1.4 1.4q1.3 1.3 0 2.7L8 20l-5 1z',
  image:
    'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM10 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M3 18l5-5 3 3 5-6 5 5',
  hash: 'M5 8.5h16m-18 7h16M10 3 6 21M18 3l-4 18',
  heart: 'M12 21 4 13C-2 6 6-1 12 6.3 18-1 26 6 20 13Z',
  bookmark: 'M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-4.7Z',
  chat: 'M21.2 11.4c0 5.2-4.2 8.8-9.3 8.8q-2.4 0-4.5-1L2.7 21l1.2-5.1q-1.1-1.7-1.1-4.4C2.8 6.8 6.9 3 12 3s9.2 3.8 9.2 8.4Z',
  more: 'M4 12h.5M12 12h.5M20 12h.5',
  plus: 'M5 12h14M12 5v14',
  close: 'm5.5 5.5 13 13m0-13-13 13',
  check: 'm4.5 12 5 5 10-11',
  crown: 'm2 6 5.2 4L12 3l4.8 7L22 6l-3 11H5L2 6Zm4 15h12',
  trend: 'm2 17 7-7 4 4 8-9m-6 0h6v6',
  globe:
    'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 9 0 1 1-8 0 4 9 0 1 1 8 0M3 12h18',
  trash: 'M3 6h18M9 5V3h6v2M5 6l1 15h12l1-15M10 10v7M14 10v7',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 7v.1',
};
const I = (name, w = 21, fill = false) =>
  `<svg width="${w}" height="${w}" aria-hidden="true" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor" stroke-width="${name === 'more' ? 3.2 : 1.95}" fill="${fill ? 'currentColor' : 'none'}"><path d="${paths[name]}"/></svg>`;
const B = (a, text, cls = '', title = '', attrs = '') =>
  `<button type="button" data-act="${e(a)}" class="${cls}" ${title ? `aria-label="${e(title)}" title="${e(title)}"` : ''} ${attrs}>${text}</button>`;
const ib = (a, k, label, cls = '', size = 21) =>
  B(a, I(k, size), 'icon ' + cls, label);
const art = (k, cls = '', alt = '') =>
  `<img class="${cls}" src="${e(k.startsWith('data:') || k.startsWith('/api/community/photos/') ? k : photo(k))}" alt="${e(alt)}">`;
const avatar = (u, n = 46) =>
  `<img class="avatar" width="${n}" height="${n}" src="${e(u.picture)}" alt="${e(u.name)}">`;
const userPic = (id, n) =>
  B('user:' + id, avatar(s.users[id], n), 'av', s.users[id].name);
const field = (name, label, val, n = 80, place = '') =>
  `<label class="field">${e(label)}<input name="${name}" maxlength="${n}" value="${e(val)}" placeholder="${e(place)}"></label>`;
const dlg = $('dialog');
let s,
  draft,
  timer,
  uploadTarget,
  revision = 0,
  pageNo = 1,
  searchTimer;
let lang = 'ja';
try {
  if (localStorage.getItem('community-language') === 'en') lang = 'en';
} catch {}
const preferred = new URLSearchParams(location.search).get('lang');
if (['ja', 'en'].includes(preferred)) {
  setLanguage(preferred);
  history.replaceState(null, '', location.pathname + location.hash);
}
function setLanguage(value) {
  lang = value;
  document.documentElement.lang = value;
  try {
    localStorage.setItem('community-language', value);
  } catch {}
}
const opened = new Set(),
  v = {
    visits: 'in',
    home: 'all',
    user: 'bio',
    circles: 'all',
    search: '',
    find: '',
  };
const t = (ja, en) => (lang === 'ja' ? ja : en);
const active = () => s.account,
  me = () => s.users[s.current],
  circle = (id) => s.circles.find((c) => c.id === id),
  post = (id) => [...s.posts, ...s.album, ...s.picks].find((p) => p.id === id),
  has = (id) => active().joined.includes(id);
function toast(msg) {
  clearTimeout(timer);
  $('toast').textContent = msg;
  $('toast').classList.add('show');
  timer = setTimeout(() => $('toast').classList.remove('show'), 2300);
}
const panels = createPanels({
  api,
  t,
  toast,
  language: () => lang,
  setLanguage,
  onSession,
  clearSession,
  refresh: reload,
  me,
  account: active,
});
function errorMessage(err) {
  return (
    {
      not_found: t('もう見られないよ', 'No longer available'),
      invalid_input: t(
        '入力内容や写真を確認してね',
        'Check the details or photo',
      ),
      forbidden: t('この操作はできません', 'Permission denied'),
      conflict: t(
        '更新が競合したか、同じサー名が使われてるよ。開き直して確認してね',
        'This item changed or the circle name is taken. Reopen it to check.',
      ),
      rate_limited: t('少し待って試してね', 'Please try again later'),
      limit: t('上限に達したよ', 'Limit reached'),
    }[err.code] ||
    t(
      '接続できません。もう一度試してね',
      'Connection failed. Please try again.',
    )
  );
}
async function api(path, body) {
  const response = await fetch('/api/community/' + path, {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
    ...(body === undefined
      ? {}
      : {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(s ? { 'X-Community-Member': String(s.current) } : {}),
          },
          body: JSON.stringify(body),
        }),
  });
  const result = await response.json();
  if (!response.ok) {
    if (result.error === 'unauthorized' && s) signIn();
    throw Object.assign(new Error(result.error), { code: result.error });
  }
  return result;
}
function clearSession() {
  revision++;
  s = null;
  close();
  uploadTarget = null;
  $('picker').value = '';
  opened.clear();
  lastProfile = undefined;
  pageNo = 1;
  clearTimeout(searchTimer);
  Object.assign(v, {
    home: 'all',
    visits: 'in',
    user: 'bio',
    circles: 'all',
    search: '',
    find: '',
    jump: '',
  });
  for (const key of ['header', 'left', 'right', 'main', 'mobile'])
    $(key).replaceChildren();
}
function signIn() {
  clearSession();
  panels.auth();
}
async function onSession() {
  const leaving = !!s;
  clearSession();
  if (leaving) history.replaceState(null, '', '#home');
  await reload();
}
async function reload() {
  const ticket = ++revision;
  const [view, id] = route();
  const sub = location.hash.split('/')[2];
  v.user = ['album', 'book', 'posts', 'groups'].includes(sub) ? sub : 'bio';
  const params = new URLSearchParams({
    view,
    id,
    filter: view === 'home' || view === 'circles' ? v[view] : '',
    page: pageNo,
    tab: v.user,
    q: view === 'circles' ? v.find : view === 'search' ? v.search : '',
  });
  if (v.jump?.startsWith('entry-')) params.set('thread', v.jump.slice(6));
  try {
    const data = await api('state?' + params);
    if (ticket !== revision) return;
    if (s && s.current !== data.current) {
      clearSession();
      history.replaceState(null, '', '#home');
      return reload();
    }
    document.body.classList.remove('community-auth');
    s = data;
    if (
      view === 'user' &&
      lastProfile !== id &&
      id !== s.current &&
      s.users[id] &&
      !s.users[id].locked &&
      active().leaveTracks
    )
      api('action', { op: 'visit', uid: id }).catch(() => {});
    lastProfile = view === 'user' ? id : undefined;
    const input = document.activeElement;
    const search = input?.id === 'search' || input?.id === 'find';
    const offsets = search ? [input.selectionStart, input.selectionEnd] : null;
    const comments = Array.from(document.querySelectorAll('.reply'), (form) => [
      form.dataset.id,
      form.elements.comment.value,
    ]);
    render();
    for (const [key, value] of comments) {
      const field = $('p-' + key)?.querySelector('input');
      if (field) field.value = value;
    }
    if (search && $(input.id)) {
      $(input.id).focus({ preventScroll: true });
      $(input.id).setSelectionRange(...offsets);
    }
  } catch (error) {
    if (ticket !== revision) return;
    if (error.code === 'unauthorized') return signIn();
    if (!s || !dlg.open)
      $('main').innerHTML = empty(
        errorMessage(error),
        'retry',
        t('再読み込み', 'Try again'),
      );
    else toast(errorMessage(error));
    console.error('Community refresh failed', error.code || error.name);
  }
}
async function change(op, fields = {}, message = '') {
  await api('action', { op, ...fields });
  close();
  if (message) toast(message);
  await reload();
}
function navigate() {
  close();
  clearTimeout(searchTimer);
  pageNo = 1;
  if (s) reload();
  window.scrollTo(0, 0);
}
function ago(at) {
  const m = Math.max(0, Math.floor((Date.now() - at) / 60000));
  if (!m) return t('たった今', 'Just now');
  if (m < 60) return t(m + '分前', m + 'm ago');
  if (m < 1440)
    return t(Math.floor(m / 60) + '時間前', Math.floor(m / 60) + 'h ago');
  return t(Math.floor(m / 1440) + '日前', Math.floor(m / 1440) + 'd ago');
}
function route() {
  const [k, id = ''] = location.hash.slice(1).split('/');
  if ((k === 'user' || k === 'post') && /^[1-9][0-9]{0,14}$/.test(id))
    return [k, +id];
  if (k === 'circle' && /^[a-f0-9-]{36}$/.test(id)) return [k, id];
  if (k === 'tag') {
    try {
      if (decodeURIComponent(id).length <= 60)
        return [k, decodeURIComponent(id)];
    } catch {}
  }
  return [
    ['circles', 'likes', 'saved', 'search', 'visits'].includes(k) ? k : 'home',
    '',
  ];
}
function close() {
  dlg.close();
  dlg.innerHTML = '';
  draft = null;
}
function go(path) {
  close();
  if (location.hash === '#' + path) navigate();
  else location.hash = path;
  window.scrollTo(0, 0);
}
addEventListener('hashchange', navigate);
function header(page, id) {
  const tab = (cmd, ico, label, on) =>
    B(
      cmd,
      I(ico, 21, on && ico !== 'users') + `<span>${label}</span>`,
      'navlink ' + (on ? 'selected' : ''),
    );
  const home = tab('home', 'home', t('ホーム', 'Home'), page === 'home');
  const groups = tab(
    'groups',
    'users',
    t('ギャルサー', 'Circles'),
    page.startsWith('circle'),
  );
  const user = tab(
    'user:' + s.current,
    'person',
    t('マイプロフ', 'My profile'),
    page === 'user' && id === s.current,
  );
  $('header').innerHTML =
    `<div class="topbar">${B('home', art('logo', 'logo', 'ギャルのたまり場'), 'brand')}<nav>${home + groups + user}</nav>
 <div class="tools">${ib('search', 'search', t('検索', 'Search'), 'search-top', 23)}${ib('notes', 'bell', t('お知らせ', 'Notifications'), active().read ? '' : 'unread', 23)}${B('menu', avatar(me(), 37) + I('down', 16), 'account', t('メニュー', 'Menu'))}</div></div>`;
  $('mobile').innerHTML =
    home +
    tab('search', 'search', t('探す', 'Search'), page === 'search') +
    ib(
      'compose:' + (page === 'circle' && has(id) ? id : ''),
      'plus',
      t('投稿する', 'Post'),
      'mobile-post',
      28,
    ) +
    groups +
    user;
}
function cover(u, showAlbum = false) {
  const first = showAlbum && Model.album(s, u.id)[0];
  const sticker = u.sticker ? art(u.sticker, 'sticker') : '';
  const print = first
    ? B(
        'album:' + u.id,
        `<img class="snapshot" src="${e(first.img)}" alt="">` + sticker,
        'album-cover',
        t('プリ帳を見る', 'Open photo album'),
      )
    : sticker;
  return `<div class="banner ${u.theme}">${u.sticker ? art(u.sticker === 'star' ? 'heart' : 'star', 'star') + print + '<i></i><i></i>' : ''}</div>`;
}
function follow(id) {
  const pending = active().pending.includes(id),
    yes = active().following.includes(id) || pending;
  return B(
    'follow:' + id,
    I(yes ? 'check' : 'plus', 17) +
      (pending
        ? t('申請中', 'Requested')
        : yes
          ? t('フォロー中', 'Following')
          : t('フォロー', 'Follow')),
    'btn ' + (yes ? 'second' : 'primary'),
  );
}
function profile(u, big = false) {
  const stat = (a, n, k) => B(a, `<b>${n}</b>${k}`, 'stat');
  const stats = `<div class="stats">${stat('my-posts', active().postCount, t('投稿', 'Posts'))}${stat('people:following', active().following.length, t('フォロー', 'Following'))}${stat('people:followers', active().followers.length, t('フォロワー', 'Followers'))}</div>`;
  return `<section class="card profile ${big ? 'big' : ''}">${cover(u, big)}
 <div class="inside">${B((big ? 'portrait:' : 'user:') + u.id, avatar(u, big ? 144 : 98), 'portrait', big ? t(u.name + 'のプロフ画像を拡大', 'View profile photo of ' + u.name) : u.name)}
 <h2>${B('user:' + u.id, e(u.name))}${art(u.sticker === 'heart' ? 'flower' : 'heart', 'charm')}</h2>
 <small>@${e(u.handle)}</small>
 ${u.bio ? `<p class="bio">${e(u.bio)}</p>` : ''}
 ${u.id === s.current ? stats : ''}${profileButtons(u, big)}
 </div></section>`;
}
function side(page, id) {
  const row = (cmd, k, name) => B(cmd, I(k) + name + I('right', 16), 'row');
  $('left').innerHTML =
    (page === 'user' && id === s.current ? '' : profile(me())) +
    `<div class="card shortcuts">
 ${footprintLink()}${row('joined', 'users', t('参加中のギャルサー', 'My circles'))}${row('likes', 'heart', t('いいねした投稿', 'Liked posts'))}${row('saved', 'bookmark', t('保存した投稿', 'Saved posts'))}</div>
 <div class="links">${B('settings', I('person', 16) + t('アカウント設定', 'Account settings'))}${B('lang', I('globe', 15) + t('English', '日本語'))}<div>© GYARUINTHEMIX</div></div>`;
  const own = page === 'circles';
  const list = s.circles
    .filter((c) => (own ? has(c.id) : c.owner !== s.current))
    .slice(0, own ? 20 : 4);
  $('right').innerHTML =
    `<section class="card widget recs"><h2>${I(own ? 'users' : 'crown', 22)}${own ? t('参加中のサー', 'My circles') : t('注目のギャルサー', 'Popular circles')}</h2>
 ${list.map(line).join('')}${B('newcircle', I('plus', 18) + t('ギャルサーを作る', 'Create a circle'), 'btn tint wide')}</section>` +
    trends();
}
function trends() {
  const m = new Map();
  for (const p of s.posts)
    for (const tag of p.tags) m.set(tag, (m.get(tag) || 0) + 1);
  if (!m.size) return '';
  const list = [...m].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return `<section class="card widget"><h2>${I('trend', 23)}${t('トレンドタグ', 'Trending tags')}</h2><div class="trends">${list.map(([tag]) => B('tag:' + tag, '# ' + e(tag), 'tint')).join('')}</div></section>`;
}
const badge = (c, n = 50) =>
  `<span class="badge ${c.theme} ${deco.includes(c.icon) ? '' : 'full'} size-${n}">${art(c.icon)}</span>`;
const count = (c) =>
  t(memberCount(s, c) + '人が参加', memberCount(s, c) + ' members');
function join(c, small = false) {
  const own = c.owner === s.current,
    yes = has(c.id);
  const label = own
    ? t('編集', 'Edit')
    : yes
      ? t('参加中', 'Joined')
      : t('参加する', 'Join');
  const icon = own ? 'pen' : yes ? 'check' : 'plus';
  const cmd = (own ? 'editcircle:' : 'join:') + c.id;
  return small
    ? ib(cmd, icon, c.name + ' ' + label, 'join ' + (yes ? 'tint' : ''), 18)
    : B(cmd, I(icon, 17) + label, 'btn ' + (yes ? 'second' : 'primary'));
}
const stack = (x, y) =>
  `<span class="stack"><b>${e(x)}</b><small>${e(y)}</small></span>`;
const line = (c) =>
  `<div class="line">${B('circle:' + c.id, badge(c) + stack(c.name, count(c)), 'line-info')}${join(c, true)}</div>`;
const person = (u) =>
  `<div class="line">${B('user:' + u.id, avatar(u, 42) + stack(u.name, '@' + u.handle), 'line-info')}${u.id !== s.current ? follow(u.id) : ''}</div>`;
const tabs = (scope, items) =>
  `<div class="tabs">${Object.entries(items)
    .map(([k, n]) => B(`tab:${scope}:${k}`, n, v[scope] === k ? 'chosen' : ''))
    .join('')}</div>`;
const empty = (
  msg = t('まだ投稿がないよ', 'No posts yet'),
  cmd = '',
  label = '',
) =>
  `<div class="card empty">${art('heart')}${e(msg)}${cmd ? B(cmd, label, 'btn second') : ''}</div>`;
function composer(id = '') {
  return `<section class="card composer">
 <div class="prompt">${userPic(s.current, 46)}${B('compose:' + id, t('いま何してる？', 'What’s happening?'), 'write')}</div>
 <div class="controls">${B('picture:' + id, I('image', 20) + t('写真', 'Photo'), 'tool')}${B('withtag:' + id, I('hash', 20) + t('タグ', 'Tag'), 'tool')}${B('compose:' + id, I('pen', 17) + t('投稿する', 'Post'), 'btn primary')}</div></section>`;
}
function comments(p) {
  return `<div class="comments">${p.comments.map(({ uid, body, id }) => `<div class="comment">${userPic(uid, 32)}<div>${B('user:' + uid, e(s.users[uid].name))}<p>${e(body)}</p></div>${uid !== s.current ? reportButton('comment', id) : ''}${uid === s.current || p.uid === s.current ? ib(`delcomment:${id}`, 'close', t('コメントを削除', 'Delete comment'), '', 16) : ''}</div>`).join('')}
 <form data-form="comment" data-id="${p.id}" class="reply">${userPic(s.current, 32)}<input name="comment" aria-label="${t('コメント', 'Comment')}" placeholder="${t('コメントを書く…', 'Leave a comment…')}" required maxlength="280"><button class="btn primary">${t('送信', 'Send')}</button></form></div>`;
}
function item(p) {
  const u = s.users[p.uid],
    c = circle(p.circle),
    expanded = opened.has(p.id);
  return `<article class="card post" id="p-${p.id}">
 <div class="by">${userPic(u.id, 46)}<div class="byline">
 <div>${B('user:' + u.id, e(u.name))}<small>@${e(u.handle)}</small></div>
 <small>${ago(p.at)}${c ? ' · ' + B('circle:' + c.id, I('users', 15) + e(c.name), 'by-circle') : ''}</small></div>
 ${ib('options:' + p.id, 'more', t('投稿メニュー', 'Post options'), 'more', 23)}</div>
 ${p.body ? `<p class="copy">${e(p.body)}</p>` : ''}
 ${p.tags.length ? `<div class="tags">${p.tags.map((k) => B('tag:' + k, '#' + e(k))).join('')}</div>` : ''}
 ${p.img ? B('zoom:' + p.id, `<img src="${e(p.img)}" loading="lazy" alt="${t('投稿の写真を拡大', 'View photo')}">`, 'photo') : ''}
 <div class="react">
 ${B('like:' + p.id, I('heart', 22, p.liked) + p.hearts, p.liked ? 'active' : '', p.liked ? t('いいねを取り消す', 'Unlike') : t('いいね', 'Like'))}
 ${B('reply:' + p.id, I('chat', 21) + p.comments.length, expanded ? 'active' : '', t('コメント', 'Comments'))}
 ${p.img ? albumButton(p) : ''}
 ${B('save:' + p.id, I('bookmark', 21, p.saved), p.saved ? 'active' : '', p.saved ? t('保存を解除', 'Unsave') : t('保存する', 'Save post'))}
 </div>${expanded ? comments(p) : ''}</article>`;
}
const feed = (list) => (list.length ? list.map(item).join('') : empty());
function refresh(id, focus = false) {
  const node = $('p-' + id);
  if (!node) return;
  const text = node.querySelector('input')?.value;
  node.outerHTML = item(post(id));
  const field = $('p-' + id).querySelector('input');
  if (field && text && !focus) field.value = text;
  if (focus) field?.focus();
}
function reportButton(type, id) {
  return ib(
    'report:' + type + ':' + id,
    'info',
    t('通報', 'Report'),
    'report-button',
    17,
  );
}
function footprintLink() {
  const visitors = s.visits.filter((v) => v.to === s.current).slice(0, 4);
  return B(
    'visits',
    I('steps') +
      t('足あと', 'Footprints') +
      `<span class="pile">${visitors.map((v) => avatar(s.users[v.from], 28)).join('')}</span>` +
      I('right', 16),
    'row footprint-link',
    t('足あと', 'Footprints'),
  );
}
function footprints() {
  const mine = v.visits === 'out';
  const entries = s.visits.filter(
    (item) => (mine ? item.from : item.to) === s.current,
  );
  return (
    title(t('足あと', 'Footprints'), 'steps') +
    tabs('visits', {
      in: t('来てくれた人', 'My visitors'),
      out: t('見に行ったプロフ', 'Profiles visited'),
    }) +
    `<section class="card widget tracks">
  <label class="track-setting"><input type="checkbox" id="track-pref" ${active().leaveTracks ? 'checked' : ''}><span>${t('見に行ったプロフに足あとを残す', 'Leave a footprint when I visit a profile')}</span></label>
  <small>${t('オフにすると次の訪問から残らないよ。前の足あとは「見に行ったプロフ」から消せるよ', 'Switch off to stop recording new visits. Remove past footprints from Profiles visited.')}</small>
  </section>` +
    (entries.length
      ? `<section class="card widget">${entries
          .map((item) => {
            const u = s.users[mine ? item.to : item.from];
            return `<div class="line">${B('user:' + u.id, avatar(u, 48) + stack(u.name, ago(item.at) + ' · @' + u.handle), 'line-info')}${mine ? ib('erase:' + u.id, 'trash', t('足あとを消す', 'Erase footprint')) : B('write:' + u.id, I('pen', 16) + t('カキコ', 'Sign'), 'btn tint', t('ゲスブに書く', 'Sign guestbook'))}</div>`;
          })
          .join('')}</section>`
      : empty(
          mine
            ? t('残した足あとはまだないよ', 'No footprints left yet')
            : t('まだ足あとはないよ', 'No visitors yet'),
          'search',
          t('ギャルを探す', 'Find people'),
        ))
  );
}
function memberStrip(c) {
  const people = Model.members(s, c);
  return B(
    'members:' + c.id,
    `<span class="pile">${people
      .slice(0, 5)
      .map((u) => avatar(u, 31))
      .join('')}</span>` +
      t('メンバーを見る', 'Meet members') +
      I('right', 16),
    'meet',
    t('メンバーを見る', 'Meet members'),
  );
}
function showMembers(c) {
  const people = Model.members(s, c);
  modal(
    c.name,
    `<div class="modal-body"><h3>${t('メンバー紹介', 'Featured members')}</h3>${people.map((u) => `<div class="line">${B('user:' + u.id, avatar(u, 44) + stack(u.name, (u.id === c.owner ? t('主催 · ', 'Host · ') : '') + (u.style || '@' + u.handle)), 'line-info')}${u.id === s.current ? '' : follow(u.id)}</div>`).join('')}</div>`,
  );
}
function profileButtons(u, big) {
  if (u.id !== s.current)
    return `<div class="profile-buttons">${follow(u.id)}${u.locked ? '' : B('write:' + u.id, I('pen', 16) + t('ゲスブに書く', 'Sign guestbook'), 'btn primary')}</div><div class="member-tools">${B('report:user:' + u.id, t('通報', 'Report'), 'link')}${B('block:' + u.id, t('ブロック', 'Block'), 'link')}</div>`;
  const edit = B(
    'editprofile',
    I('pen', 17) + t('プロフを編集', 'Edit profile'),
    'btn second wide',
  );
  return big
    ? `<div class="profile-buttons">${edit}${B('visits', I('steps', 18) + t('足あと', 'Footprints'), 'btn tint')}</div>`
    : edit;
}
function bookMessage(msg, owner, reply = false) {
  const u = s.users[msg.from];
  const remove = owner === s.current || u.id === s.current;
  const deletable = remove
    ? ib(
        'remove-entry:' + msg.id,
        'trash',
        t('削除', 'Delete'),
        'erase-message',
        17,
      )
    : '';
  return `<div class="entry${reply ? ' entry-reply' : ''}"><div class="by">${userPic(u.id, reply ? 32 : 42)}<div class="byline">${B('user:' + u.id, e(u.name))}<small>${ago(msg.at)}</small></div>${u.id !== s.current ? reportButton('message', msg.id) : ''}${deletable}</div>
  <div class="letter">${art(msg.sticker, 'letter-seal')}<p class="copy">${e(msg.body)}</p></div></div>`;
}
function guestbook(u) {
  const entries = s.book
    .filter((b) => b.to === u.id)
    .sort((a, b) => (b.replies.at(-1) || b).at - (a.replies.at(-1) || a).at);
  const mine = u.id === s.current;
  return (
    `<section id="book-start" class="card widget book-head"><h2>${I('book')}${t('ゲストブック', 'Guestbook')} <small>${entries.length}</small></h2>${mine ? '' : B('write:' + u.id, I('pen', 16) + t('カキコする', 'Sign'), 'btn primary')}</section>` +
    (entries
      .map(
        (b) =>
          `<article class="card thread theme-${u.theme}" id="entry-${b.id}">${bookMessage(b, u.id)}${b.replies.map((r) => bookMessage(r, u.id, true)).join('')}${mine || b.from === s.current ? B('respond:' + b.id, I('chat', 16) + t('返信する', 'Reply'), 'link respond') : ''}</article>`,
      )
      .join('') ||
      empty(
        mine
          ? t('まだカキコがないよ', 'No messages yet')
          : t('一番乗りでカキコしよ！', 'Be the first to sign!'),
      ))
  );
}
function writeMessage(to, parent) {
  const u = s.users[to];
  const thread = parent ? s.book.find((b) => b.id === parent) : null;
  const recipient = thread && s.current === to ? s.users[thread.from] : u;
  draft = { to, parent, sticker: me().sticker };
  modal(
    parent
      ? t('ゲスブに返信', 'Reply in guestbook')
      : t('ゲスブに書く', 'Sign guestbook'),
    `<form data-form="book"><div class="modal-body">
   <div class="line-info">${avatar(recipient, 44)}${stack(recipient.name, t('公開範囲内のメンバーに見えるよ', 'Visible to members who can see both profiles'))}</div>
   ${thread ? `<p class="quoted">${e((thread.replies.at(-1) || thread).body)}</p>` : ''}
   <label class="field">${t('メッセージ', 'Message')}<textarea id="entry-body" rows="4" name="message" maxlength="280" required placeholder="${t('ひとこと残してこ♡', 'Write a note…')}"></textarea></label>
   <div class="field">${t('デコスタンプ', 'Sticker')}<div id="choice-sticker">${choices('sticker')}</div></div>
   ${endForm(parent ? t('返信する', 'Reply') : t('カキコする', 'Sign'))}`,
    'editor',
    'entry-body',
  );
}
function openBook(to, thread = '') {
  v.jump = thread ? 'entry-' + thread : 'book-start';
  go('user/' + to + '/book');
}
function albumButton(p, detailed = false) {
  const added = active().album.includes(p.id);
  const label = added
    ? t('自分のプリ帳から外す', 'Remove from my album')
    : t('自分のプリ帳に貼る', 'Add to my album');
  return B(
    'print:' + p.id,
    detailed
      ? added
        ? t('プリ帳から外す', 'Remove from album')
        : t('プリ帳に貼る', 'Add to album')
      : I(added ? 'check' : 'image', 18) + t('プリ帳', 'Album'),
    'album-button' + (added ? ' active' : ''),
    label,
  );
}
function printGrid(photos, picking = false) {
  return `<div class="prints">${photos
    .map((p, i) => {
      const u = s.users[p.uid];
      const badge =
        !picking && i === 0
          ? `<span class="cover-label">${I('crown', 16)}${t('表紙', 'Cover')}</span>`
          : '';
      return B(
        (picking ? 'print:' : 'zoom:') + p.id,
        `<img class="snapshot" src="${e(p.img)}" loading="lazy" alt="">${badge}
      <span class="print-credit">${avatar(u, 24)}<span>${e(u.name)}</span></span>`,
        'print',
        t(u.name + 'の写真 ' + (i + 1), 'Photo ' + (i + 1) + ' by ' + u.name) +
          (badge ? t('・表紙', ', cover') : ''),
      );
    })
    .join('')}</div>`;
}
function photoAlbum(u) {
  const photos = Model.album(s, u.id);
  const mine = u.id === s.current;
  const add = mine
    ? B(
        'pickprint',
        I('plus', 17) + t('写真を追加', 'Add photo'),
        'btn primary',
      )
    : '';
  return `<section id="album" class="card widget album theme-${u.theme}">
    <div class="album-title"><h2>${I('image')}${t('プリ帳', 'Photo album')} <small>${t(photos.length + '枚', String(photos.length))}</small></h2>${add}</div>
    ${mine ? `<p>${t('みんなに見えるプリ帳だよ♡ 写真をタップして表紙を選んでね', 'Other members can see your album. Tap a photo to set your cover.')}</p>` : ''}
    ${photos.length ? printGrid(photos) : `<p class="no-prints">${t('まだ写真がないよ', 'No photos yet')}</p>`}
  </section>`;
}
function pickPrint() {
  const photos = s.picks;
  modal(
    t('プリ帳に貼る写真', 'Choose a photo'),
    `<div class="modal-body album theme-${me().theme}">
      ${B('postprint', I('image', 19) + t('新しい写真を投稿して貼る', 'Post a new photo to my album'), 'btn tint wide')}
      ${photos.length ? `<h3>${t('みんなの投稿から選ぶ', 'Choose from posts')}</h3>${printGrid(photos, true)}` : ''}
    </div>`,
    'editor',
  );
}
function printOptions(p) {
  const added = active().album.includes(p.id);
  const heading = added
    ? t('プリ帳から外す？', 'Remove from your album?')
    : t('プリ帳に貼る？', 'Add to your album?');
  const note = added
    ? t(
        '元の投稿とブックマークはそのまま残るよ',
        'The original post and bookmarks stay intact.',
      )
    : t(
        'この写真がプリ帳の表紙になって、ほかのメンバーからもプロフで見えるよ',
        'This photo will be your album cover. Other members can see it on your profile.',
      );
  modal(
    heading,
    `<div class="modal-body print-options">
    <img src="${e(p.img)}" alt="">
    <p>${note}</p>
    <div class="actions">${B('close', t('キャンセル', 'Cancel'), 'btn tint')}
    ${added ? B('unpin:' + p.id, t('外す', 'Remove'), 'btn primary') : B('pin:' + p.id, t('貼る', 'Add'), 'btn primary')}</div>
  </div>`,
  );
}
function viewPhoto(p) {
  const author = s.users[p.uid];
  const [page, uid] = route();
  const ownAlbum = page === 'user' && v.user === 'album' && uid === s.current;
  const makeCover =
    ownAlbum && active().album[0] !== p.id
      ? B(
          'pin:' + p.id,
          I('crown', 17) + t('表紙にする', 'Set cover'),
          'btn tint',
        )
      : '';
  modal(
    author.name,
    `<div class="photo-detail">
      <img src="${e(p.img)}" class="full-photo" alt="${e(author.name)}">
      <div class="photo-tools">${B('user:' + author.id, avatar(author, 34) + e('@' + author.handle), 'link')}<div class="print-actions">${p.uid !== s.current ? reportButton('post', p.id) : ''}${makeCover}${albumButton(p, true)}</div></div>
    </div>`,
    'lightbox',
  );
}
function profileContent(u) {
  if (v.user === 'album') return photoAlbum(u);
  if (v.user === 'book') return guestbook(u);
  if (v.user === 'posts') return feed(s.posts.filter((p) => p.uid === u.id));
  if (v.user === 'groups') {
    const list = s.circles.filter((c) => s.profileGroups.includes(c.id));
    return list.length
      ? `<div class="card widget">${list.map(line).join('')}</div>`
      : empty(
          t('参加中のサーはないよ', 'No circles yet'),
          'groups',
          t('サーを探す', 'Find circles'),
        );
  }
  const rows = [
    ...Object.entries(labels).map(([k, x]) => [t(...x), u[k]]),
    ...u.extra,
  ].filter((r) => r[1]);
  return `<section class="card qa theme-${u.theme}"><h2>${art(u.sticker)}${t('前略、うちのこと', 'All about me')}</h2><dl>${rows.map(([k, a]) => `<div><dt>${e(k)}</dt><dd>${e(a)}</dd></div>`).join('')}</dl></section>`;
}
function profilePage(id) {
  const u = s.users[id];
  if (!u)
    return empty(
      t('このプロフは見られないよ', 'Profile unavailable'),
      'home',
      t('ホーム', 'Home'),
    );
  if (u.locked)
    return (
      profile(u, true) +
      empty(
        t(
          '非公開のプロフだよ。フォローが承認されたら見られるよ',
          'Private profile. Request to follow to see more.',
        ),
      )
    );
  return (
    profile(u, true) +
    tabs('user', {
      bio: t('プロフ帳', 'Profile'),
      album: t('プリ帳', 'Album'),
      book: t('ゲスブ', 'Guestbook'),
      posts: t('投稿', 'Posts'),
      groups: t('ギャルサー', 'Circles'),
    }) +
    profileContent(u)
  );
}
function circlePage(c) {
  if (!c)
    return empty(
      t('このサーは見られないよ', 'Circle unavailable'),
      'groups',
      t('サー一覧', 'Circles'),
    );
  const owner = s.users[c.owner],
    list = s.posts.filter((p) => p.circle === c.id);
  return `<section class="card group">${cover(c)}<div class="inside">${badge(c, 96)}
 <h1>${e(c.name)}</h1>
 <small>${count(c)} · ${t('主催', 'Host')} ${B('user:' + owner.id, e(owner.name), 'link')}</small>
 <p class="copy">${e(c.description)}</p>${memberStrip(c)}
 <div class="actions">${B('groups', t('サー一覧', 'All circles'), 'btn tint')}${join(c)}${c.owner !== s.current ? reportButton('circle', c.id) : ''}</div></div></section>
 ${has(c.id) ? composer(c.id) : ''}${list.length ? feed(list) : empty(t('最初の投稿をしてみよ！', 'Start the conversation'))}`;
}
function circleResults() {
  const list = s.groupIds.map(circle);
  if (!list.length)
    return empty(
      v.find
        ? t('見つからなかったよ', 'No results')
        : t('まだサーがないよ', 'No circles yet'),
      'newcircle',
      t('ギャルサーを作る', 'Create a circle'),
    );
  return list
    .map(
      (c) => `<section class="card group-card">
 ${B('circle:' + c.id, `<span class="line-info">${badge(c, 58)}${stack(c.name, count(c))}</span><span class="desc">${e(c.description)}</span>`, 'group-target')}
 <div class="actions">${B('circle:' + c.id, t('サーを見る', 'Open circle'), 'link')}${join(c)}</div></section>`,
    )
    .join('');
}
function searchBox(name, label) {
  return `<label class="search">${I('search')}<input id="${name}" type="search" placeholder="${label}" aria-label="${label}" maxlength="80" value="${e(v[name])}"></label>`;
}
function results() {
  const people = s.people.map((id) => s.users[id]),
    groups = s.groupIds.map(circle);
  return (
    (!v.search ? trends() : '') +
    (people.length
      ? `<div class="card widget"><h2>${t('ギャルを探す', 'Discover gyaru')}</h2>${people.map(person).join('')}</div>`
      : '') +
    (groups.length
      ? `<div class="card widget"><h2>${t('ギャルサー', 'Circles')}</h2>${groups.map(line).join('')}</div>`
      : '') +
    (s.posts.length
      ? feed(s.posts)
      : people.length + groups.length
        ? ''
        : empty(t('検索結果がありません', 'No results')))
  );
}
const title = (name, ico = '', button = '') =>
  `<div class="heading"><h1>${ico ? I(ico, 24) : ''}${e(name)}</h1>${button}</div>`;
let lastProfile;
function render() {
  const [k, id] = route();
  document.documentElement.lang = lang;
  header(k, id);
  side(k, id);
  const views = {
    home: () =>
      composer() +
      tabs('home', {
        all: t('みんなの投稿', 'Everyone'),
        following: t('フォロー中', 'Following'),
        joined: t('参加中のサー', 'My circles'),
      }) +
      (s.posts.length || pageNo > 1
        ? feed(s.posts)
        : v.home === 'joined'
          ? empty(
              t(
                '参加中のサーにはまだ投稿がないよ',
                'No posts from your circles yet',
              ),
              'groups',
              t('サーを探す', 'Find circles'),
            )
          : v.home === 'following' || me().version > 1
            ? empty(
                t('まだ投稿がないよ', 'No posts yet'),
                'search',
                t('ギャルを探す', 'Find people'),
              )
            : `<section class="card empty welcome-profile">
         <div>${Model.portraits
           .slice(0, 2)
           .map(
             (src) =>
               `<img class="avatar" width="70" height="70" src="${src}" alt="">`,
           )
           .join('')}</div>
         <h2>${t('まずはプロフを盛ろ！', 'Make your profile yours')}</h2>
         <p>${t('アイコンと背景を選んで、好きな曲やブランドを教えてね', 'Pick a portrait and a background, then share your favorite songs and brands.')}</p>
         ${B('editprofile', t('プロフを編集', 'Edit profile'), 'btn second')}
        </section>`),
    post: () => feed(s.posts),
    user: () => profilePage(id),
    visits: footprints,
    circle: () => circlePage(circle(id)),
    circles: () =>
      title(
        t('ギャルサー', 'Circles'),
        'users',
        B(
          'newcircle',
          I('plus', 18) + t('サーを作る', 'Create'),
          'btn primary',
        ),
      ) +
      searchBox('find', t('ギャルサーを検索', 'Search circles')) +
      tabs('circles', {
        all: t('すべて', 'All'),
        joined: t('参加中', 'Joined'),
        mine: t('主催', 'Created'),
      }) +
      `<div id="circles">${circleResults()}</div>`,
    likes: () =>
      title(t('いいねした投稿', 'Liked posts'), 'heart') +
      feed(s.posts.filter((p) => p.liked)),
    saved: () =>
      title(t('保存した投稿', 'Saved posts'), 'bookmark') +
      feed(s.posts.filter((p) => p.saved)),
    tag: () =>
      title('#' + id) +
      feed(s.posts.filter((p) => p.tags.some((k) => norm(k) === norm(id)))),
    search: () =>
      title(t('検索', 'Search'), 'search') +
      searchBox(
        'search',
        t(
          '名前、ギャルサー、投稿、タグを検索',
          'Find people, circles, posts or tags',
        ),
      ) +
      `<div id="results">${results()}</div>`,
  };
  const pager =
    (pageNo > 1 || s.more) &&
    (k !== 'user' || ['posts', 'book'].includes(v.user))
      ? `<div class="page-controls">${pageNo > 1 ? B('page:prev', t('前へ', 'Previous'), 'btn second') : ''}${s.more ? B('page:next', t('次へ', 'Next'), 'btn second') : ''}</div>`
      : '';
  $('main').innerHTML = views[k]() + pager;
  if (v.jump) {
    const target = $(v.jump);
    v.jump = '';
    requestAnimationFrame(() => target?.scrollIntoView({ block: 'start' }));
  }
}
function modal(name, html, type = 'compact', focus = '') {
  dlg.className = type;
  dlg.setAttribute('aria-labelledby', 'dialog-name');
  dlg.innerHTML = `<div class="modal-head"><h2 id="dialog-name">${e(name)}</h2>${ib('close', 'close', t('閉じる', 'Close'))}</div>${html}`;
  if (!dlg.open) dlg.showModal();
  if (focus) $(focus)?.focus();
}
const row = (cmd, k, label) => B(cmd, I(k, 20) + e(label), 'menu-row');
const menu = (title, list) =>
  modal(title, `<div class="modal-body menu">${list.join('')}</div>`);
function account() {
  menu(me().name, [
    row('user:' + s.current, 'person', t('マイプロフ', 'My profile')),
    row('editprofile', 'pen', t('プロフを編集', 'Edit profile')),
    row('album:' + s.current, 'image', t('プリ帳', 'Photo album')),
    row('openbook:' + s.current, 'book', t('ゲストブック', 'Guestbook')),
    row('visits', 'steps', t('足あと', 'Footprints')),
    row('settings', 'person', t('アカウント設定', 'Account settings')),
    row('joined', 'users', t('参加中のギャルサー', 'My circles')),
    row('newcircle', 'plus', t('ギャルサーを作る', 'Create a circle')),
    row('saved', 'bookmark', t('保存した投稿', 'Saved posts')),
    row('likes', 'heart', t('いいねした投稿', 'Liked posts')),
    row('lang', 'globe', t('English', '日本語')),
    ...(active().moderator
      ? [row('moderation', 'info', t('通報の管理', 'Moderation'))]
      : []),
  ]);
}
function confirmAction(txt, cmd, label) {
  modal(
    label,
    `<div class="modal-body"><p>${e(txt)}</p><div class="actions">${B('close', t('キャンセル', 'Cancel'), 'btn tint')}${B(cmd, label, 'btn primary')}</div></div>`,
  );
}
async function notifications() {
  await change('read');
  if (!s) return;
  const notes = s.notifications.map((n) =>
    B(
      n.post ? 'notice:' + n.post : 'openbook:' + n.to + ':' + n.thread,
      avatar(s.users[n.uid], 40) +
        stack(
          s.users[n.uid].name +
            (n.post
              ? t('がコメントしたよ', ' commented')
              : t('がゲスブにカキコしたよ', ' wrote in the guestbook')),
          n.body,
        ),
      'menu-row',
    ),
  );
  if (active().requests.length)
    notes.unshift(
      row(
        'settings',
        'person',
        t('フォロー申請', 'Follow requests') +
          ' (' +
          active().requests.length +
          ')',
      ),
    );
  if (active().followers.length)
    notes.push(
      row(
        'people:followers',
        'users',
        t('フォロワー', 'Followers') + ' (' + active().followers.length + ')',
      ),
    );
  menu(
    t('お知らせ', 'Notifications'),
    notes.length ? notes : [t('お知らせはありません', 'No notifications yet')],
  );
}
function options(p) {
  const u = s.users[p.uid];
  let list = [
    row('user:' + u.id, 'person', u.name + t('のプロフ', '’s profile')),
    row(
      'save:' + p.id,
      'bookmark',
      p.saved ? t('保存を解除', 'Unsave') : t('投稿を保存', 'Save post'),
    ),
  ];
  if (p.uid === s.current)
    list.push(
      row('editpost:' + p.id, 'pen', t('投稿を編集', 'Edit post')),
      row('delete:' + p.id, 'trash', t('投稿を削除', 'Delete post')),
    );
  else
    list.push(
      row(
        'follow:' + u.id,
        'users',
        active().following.includes(u.id)
          ? t('フォローを解除', 'Unfollow')
          : t('フォローする', 'Follow'),
      ),
    );
  if (p.uid !== s.current)
    list.push(
      row('report:post:' + p.id, 'info', t('通報', 'Report')),
      row('block:' + u.id, 'person', t('ブロック', 'Block')),
    );
  menu(t('投稿メニュー', 'Post options'), list);
}
function choices(key) {
  const names = {
    pink: ['ピンク豹柄', 'Pink leopard'],
    honey: ['ゴールド豹柄', 'Gold leopard'],
    aqua: ['アクア', 'Aqua'],
    purple: ['ラベンダー', 'Lavender'],
    night: ['ゼブラ', 'Zebra'],
    rose: ['ギンガム', 'Gingham'],
    flower: ['ハイビスカス', 'Hibiscus'],
    star: ['スター', 'Star'],
    heart: ['ハート', 'Heart'],
    bow: ['リボン', 'Bow'],
    disco: ['ミラーボール', 'Disco ball'],
    phone: ['デコ電', 'Flip phone'],
  };
  return `<div class="choices">${(key === 'theme' ? themes : deco)
    .map((k) => {
      const picked = draft[key] === k;
      const icon =
        key === 'theme' ? `<span class="swatch ${k}"></span>` : art(k);
      return B(
        `choose:${key}:${k}`,
        icon + (picked ? I('check', 14) : ''),
        picked ? 'picked' : '',
        t(...names[k]),
        `aria-pressed="${picked}"`,
      );
    })
    .join('')}</div>`;
}
function preview() {
  const u = draft,
    profile = !!u.picture;
  return `${cover(u)}<div class="preview-info">${profile ? avatar(u, 72) : badge(u, 72)}
 ${stack(u.name || (profile ? t('ギャルネーム', 'Nickname') : t('ギャルサー名', 'Circle name')), profile ? '@' + u.handle : '')}
 ${B(profile ? 'portraits' : 'upload:icon', I('image', 17) + t('画像変更', 'Photo'), 'btn tint', '', profile ? `aria-controls="portrait-picker" aria-expanded="${$('portrait-picker')?.hidden === false}"` : '')}</div>`;
}
function portraitChoices() {
  return Model.portraits
    .map((src, i) => {
      const selected = draft.picture === src;
      const label =
        i === 0
          ? t('ハイビスカスとヘッドホン', 'Hibiscus and headphones')
          : i === 1
            ? t('黒リボンと盛り髪', 'Black bow and curls')
            : t('プロフ画像 ' + (i + 1), 'Portrait ' + (i + 1));
      return B(
        'preset:' + i,
        `<img src="${src}" alt="">` + (selected ? I('check', 14) : ''),
        selected ? 'picked' : '',
        label,
        `aria-pressed="${selected}"`,
      );
    })
    .join('');
}
function portraitPicker() {
  return `<section id="portrait-picker" hidden>
    <h3>${t('プロフ画像を選ぶ', 'Choose your portrait')}</h3>
    <div class="choices" id="portraits">${portraitChoices()}</div>
    ${B('upload:picture', I('image', 18) + t('自分の写真を使う', 'Upload a photo'), 'btn tint wide')}
  </section>`;
}
function extra([q = '', a = '']) {
  return `<div class="extra">${field('q', t('質問', 'Question'), q, 26, t('口ぐせは？', 'Catchphrase?'))}${field('a', t('答え', 'Answer'), a, 100)}${ib('remove-extra', 'close', t('質問を削除', 'Remove question'), '', 18)}</div>`;
}
const endForm = (label) =>
  `</div><div class="modal-actions"><span role="alert" id="validation"></span><button type="submit" class="btn primary">${label}</button></div></form>`;
function edit(type, c) {
  const profile = type === 'profile';
  const u = (draft = profile
    ? structuredClone(me())
    : c
      ? { ...c }
      : {
          name: '',
          description: '',
          icon: 'flower',
          theme: 'pink',
          owner: s.current,
          size: 0,
        });
  const key = profile ? 'sticker' : 'icon';
  const heading = profile
    ? t('プロフを編集', 'Edit profile')
    : c
      ? t('ギャルサーを編集', 'Edit circle')
      : t('ギャルサーを作る', 'Create a circle');
  const first = profile
    ? `<div class="pair">${field('name', t('ギャルネーム', 'Nickname'), u.name, 24)}<label class="field">${t('ユーザーID', 'Username')}<input readonly value="${e(u.handle)}"></label></div>${field('bio', t('ひとこと', 'Bio'), u.bio, 100)}`
    : `${field('name', t('ギャルサー名', 'Circle name'), u.name, 28, t('例：平成盛り髪部', 'e.g. Gyaru hair club'))}
 <label class="field">${t('サーの紹介', 'Description')}<textarea name="description" rows="3" maxlength="250" placeholder="${t('どんなサーにしたい？', 'What is your circle about?')}">${e(u.description)}</textarea></label>`;
  const last = profile
    ? `<h3>${t('プロフ帳', 'Profile book')}</h3><div class="pair">${Object.entries(
        labels,
      )
        .map(([k, x]) => field(k, t(...x), u[k]))
        .join('')}</div>
 <div id="custom">${u.extra.map(extra).join('')}</div>${B('extra', I('plus', 16) + t('自分で質問を追加', 'Add your own question'), 'btn tint wide')}`
    : c
      ? B(
          'dissolve:' + c.id,
          I('trash', 17) + t('このサーを解散する', 'Dissolve this circle'),
          'danger',
        )
      : '';
  modal(
    heading,
    `<form data-form="${type}"><div class="modal-body"><div id="preview">${preview()}</div>${profile ? portraitPicker() : ''}${first}
 <div class="field">${t('背景デザイン', 'Cover design')}<div id="choice-theme">${choices('theme')}</div></div>
 <div class="field">${profile ? t('デコパーツ', 'Sticker') : t('サーのアイコン', 'Circle icon')}<div id="choice-${key}">${choices(key)}</div></div>${last}
 ${endForm(profile || c ? t('保存する', 'Save') : t('作成する', 'Create'))}`,
    'editor',
  );
}
function attachment() {
  return draft.img
    ? `<div class="photo-preview"><img src="${e(draft.img)}" alt="">${ib('removeimg', 'close', t('写真を外す', 'Remove photo'))}</div>`
    : '';
}
function compose(id = '', focus = '', p, toAlbum = false) {
  draft = { version: p?.version, img: p?.img || '', id: p?.id, toAlbum };
  const target = p?.circle || id;
  const list = s.circles.filter((c) => has(c.id) || c.id === target);
  const tag = route()[0] === 'tag' && !p ? route()[1] : '';
  modal(
    toAlbum
      ? t('プリ帳に写真を追加', 'Add to your album')
      : p
        ? t('投稿を編集', 'Edit post')
        : t('新しい投稿', 'New post'),
    `<form data-form="post"><div class="modal-body">
 ${toAlbum ? `<p class="switch-hint">${t('投稿した写真はプリ帳の表紙になって、ほかのメンバーにも見えるよ', 'Your post will be visible to other members and become your album cover.')}</p>` : ''}
 <div class="who">${avatar(me(), 44)}<div class="stack"><b>${e(me().name)}</b><label class="target">${I('users', 15)}<select name="circle" aria-label="${t('投稿先', 'Post to')}"><option value="">${me().private ? t('フォロワーのみ', 'Followers only') : t('みんなに投稿', 'Everyone')}</option>
 ${list.map((c) => `<option value="${c.id}" ${c.id === target ? 'selected' : ''}>${e(c.name)}</option>`).join('')}</select>${I('down', 15)}</label></div></div>
 <textarea id="body" aria-label="${t('投稿内容', 'Post text')}" name="body" rows="4" maxlength="600" placeholder="${t('いま何してる？', 'What’s happening?')}">${e(p?.body)}</textarea>
 <div id="attach">${attachment()}</div>
 <label class="tagfield">${I('hash', 19)}<input id="tags" name="tags" maxlength="160" aria-label="${t('タグ', 'Tags')}" placeholder="${t('タグをスペースで区切って追加', 'Add tags separated by spaces')}" value="${e(p?.tags.join(' ') || tag)}"></label>
 <div class="attach-controls">${B('upload:img', I('image', 20) + t('写真を選ぶ', 'Add photo'), 'tool')}<small id="length">${p?.body.length || 0} / 600</small></div>
 ${endForm(toAlbum ? t('投稿して貼る', 'Post to album') : p ? t('更新する', 'Update') : t('投稿する', 'Post'))}`,
    'compose',
    focus === 'tag' ? 'tags' : focus === 'pic' ? '' : 'body',
  );
  if (focus === 'pic') pick('img');
}
function pick(key) {
  uploadTarget = { key, draft };
  $('picker').value = '';
  $('picker').click();
}
$('picker').onchange = async (ev) => {
  const file = ev.target.files[0];
  const { key, draft: target } = uploadTarget;
  if (!file || target !== draft) return;
  const submit = dlg.querySelector('[type=submit]');
  submit.disabled = true;
  if (key === 'picture') $('portrait-picker').inert = true;
  const url = URL.createObjectURL(file);
  try {
    if (
      !['image/jpeg', 'image/webp', 'image/png'].includes(file.type) ||
      file.size > 24 * 1024 * 1024
    )
      throw Error();
    const img = new Image();
    img.src = url;
    await img.decode();
    if (draft !== target || !dlg.open) return;
    const ratio = Math.min(
      1,
      (key === 'img' ? 1440 : 512) / Math.max(img.width, img.height),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    let value = canvas.toDataURL('image/webp', 0.87);
    if (value.length > 1900000) value = canvas.toDataURL('image/webp', 0.68);
    if (value.length > 1900000 || !value.startsWith('data:image/'))
      throw Error();
    draft[key] = value;
    $('validation').textContent = '';
    if (key === 'img') $('attach').innerHTML = attachment();
    else {
      if ($('preview')) $('preview').innerHTML = preview();
      if (key === 'picture') $('portraits').innerHTML = portraitChoices();
      if (key === 'icon') $('choice-icon').innerHTML = choices('icon');
    }
  } catch {
    if (target !== draft || !dlg.open) return;
    $('validation').textContent = t(
      'この画像を読み込めませんでした',
      'Unable to read that photo',
    );
  } finally {
    submit.disabled = false;
    if (key === 'picture' && draft === target && $('portrait-picker'))
      $('portrait-picker').inert = false;
    URL.revokeObjectURL(url);
  }
};
document.addEventListener('input', (ev) => {
  const f = ev.target;
  if (f.id === 'track-pref') {
    const value = f.checked;
    f.disabled = true;
    change(
      'tracks',
      { value },
      value
        ? t('足あとを残すよ', 'Footprints on')
        : t('足あとを残さないよ', 'Footprints off'),
    ).catch((error) => {
      f.checked = !value;
      f.disabled = false;
      toast(errorMessage(error));
    });
  }
  if (f.id === 'search' || f.id === 'find') {
    v[f.id] = f.value;
    pageNo = 1;
    revision++;
    clearTimeout(searchTimer);
    if (!ev.isComposing) searchTimer = setTimeout(reload, 250);
  }
  if (f.id === 'body') $('length').textContent = f.value.length + ' / 600';
  if (draft && ['name', 'handle'].includes(f.name)) {
    draft[f.name] =
      f.name === 'handle' ? f.value.trim().replace(/^@/, '') : f.value.trim();
    $('preview').innerHTML = preview();
  }
});
function membership(id) {
  const value = !has(id);
  return change(
    'join',
    { id, value },
    value
      ? t('ギャルサーに参加したよ！', 'You joined the circle!')
      : t('ギャルサーを退会したよ', 'You left the circle'),
  );
}
document.addEventListener('click', async (ev) => {
  if (ev.target === dlg) {
    const b = dlg.getBoundingClientRect();
    if (
      ev.clientX < b.left ||
      ev.clientX > b.right ||
      ev.clientY < b.top ||
      ev.clientY > b.bottom
    )
      close();
  }
  const button = ev.target.closest('[data-act]');
  if (!button) return;
  const [cmd, ...args] = button.dataset.act.split(':'),
    [id, key] = args;
  if (cmd === 'retry') {
    await reload();
    return;
  }
  if (!s) return;
  button.disabled = true;
  try {
    switch (cmd) {
      case 'settings':
        panels.settings();
        break;
      case 'moderation':
        await panels.moderation();
        break;
      case 'report':
        panels.report(id, key);
        break;
      case 'block':
        panels.block(+id, s.users[id].handle);
        break;
      case 'page':
        pageNo = Math.max(1, pageNo + (id === 'next' ? 1 : -1));
        await reload();
        window.scrollTo(0, 0);
        break;
      case 'visits':
        v.visits = 'in';
        go('visits');
        break;
      case 'erase':
        await change(
          'erase',
          { uid: +id },
          t('足あとを消したよ', 'Footprint removed'),
        );
        break;
      case 'members':
        showMembers(circle(id));
        break;
      case 'openbook':
        openBook(+id, key);
        break;
      case 'write':
        writeMessage(+id);
        break;
      case 'respond':
        writeMessage(s.book.find((b) => b.id === id).to, id);
        break;
      case 'remove-entry':
        confirmAction(
          t(
            'このカキコを削除する？ ついている返信も消えるよ',
            'Delete this message and any replies to it?',
          ),
          'erase-entry:' + id,
          t('削除する', 'Delete'),
        );
        break;
      case 'erase-entry':
        await change(
          'delete-message',
          { id },
          t('削除したよ', 'Message deleted'),
        );
        break;
      case 'close':
        close();
        break;
      case 'home':
        v.home = 'all';
        go('home');
        break;
      case 'groups':
      case 'joined':
        v.circles = cmd === 'groups' ? 'all' : 'joined';
        v.find = '';
        go('circles');
        break;
      case 'circle':
        go('circle/' + id);
        break;
      case 'my-posts':
        go('user/' + s.current + '/posts');
        break;
      case 'user':
        v.user = 'bio';
        go('user/' + id);
        break;
      case 'menu':
        account();
        break;
      case 'people': {
        const people =
          id === 'following' ? active().following : active().followers;
        menu(
          id === 'following'
            ? t('フォロー中', 'Following')
            : t('フォロワー', 'Followers'),
          people.length
            ? people.map((k) =>
                id === 'following'
                  ? person(s.users[k])
                  : `<div class="line">${B('user:' + k, avatar(s.users[k], 42) + stack(s.users[k].name, '@' + s.users[k].handle), 'line-info')}${B('remove-follower:' + k, t('外す', 'Remove'), 'btn tint')}</div>`,
              )
            : [t('まだ誰もいないよ', 'No one here yet')],
        );
        break;
      }
      case 'remove-follower':
        confirmAction(
          t(
            '@' + s.users[id].handle + ' をフォロワーから外す？',
            'Remove @' + s.users[id].handle + ' from your followers?',
          ),
          'confirm-remove:' + id,
          t('外す', 'Remove'),
        );
        break;
      case 'confirm-remove':
        await change(
          'remove-follower',
          { uid: +id },
          t('フォロワーから外したよ', 'Follower removed'),
        );
        break;
      case 'lang':
        setLanguage(lang === 'ja' ? 'en' : 'ja');
        close();
        render();
        break;
      case 'saved':
      case 'likes':
        go(cmd);
        break;
      case 'search':
        v.search = '';
        go('search');
        setTimeout(() => $('search')?.focus(), 80);
        break;
      case 'notes':
        await notifications();
        break;
      case 'notice':
        v.home = 'all';
        opened.add(id);
        go('post/' + id);
        break;
      case 'tag':
        go('tag/' + encodeURIComponent(args.join(':')));
        break;
      case 'tab':
        if (id === 'user') {
          history.replaceState(
            null,
            '',
            '#user/' + route()[1] + (key === 'bio' ? '' : '/' + key),
          );
        }
        v[id] = key;
        pageNo = 1;
        await reload();
        break;
      case 'like':
      case 'save': {
        const value = cmd === 'save' ? !post(id).saved : !post(id).liked;
        await change(
          cmd,
          { id, value },
          cmd === 'save'
            ? value
              ? t('保存したよ', 'Post saved')
              : t('保存を解除したよ', 'Removed from saved')
            : '',
        );
        break;
      }
      case 'reply':
        if (opened.has(id)) opened.delete(id);
        else opened.add(id);
        refresh(id, true);
        break;
      case 'delcomment':
        await change('delete-comment', { id });
        break;
      case 'options':
        options(post(id));
        break;
      case 'delete':
        confirmAction(
          t(
            '投稿とコメントを削除しますか？',
            'Delete the post and all its comments?',
          ),
          'dodelete:' + id,
          t('削除する', 'Delete'),
        );
        break;
      case 'dodelete':
        await change(
          'delete-post',
          { id },
          t('投稿を削除したよ', 'Post deleted'),
        );
        break;
      case 'album':
        v.jump = 'album';
        go('user/' + id + '/album');
        break;
      case 'pickprint':
        pickPrint();
        break;
      case 'postprint':
        compose('', 'pic', undefined, true);
        break;
      case 'print':
        printOptions(post(id));
        break;
      case 'pin':
      case 'unpin': {
        const added = cmd === 'pin';
        const wasInAlbum = active().album.includes(id);
        await change(
          'album',
          { id, value: added, img: post(id).img },
          added
            ? wasInAlbum
              ? t('表紙を変えたよ', 'Cover updated')
              : t('プリ帳に貼ったよ', 'Added to your album')
            : t('プリ帳から外したよ', 'Removed from your album'),
        );
        break;
      }
      case 'zoom':
        viewPhoto(post(id));
        break;
      case 'portrait': {
        const { name, picture } = s.users[id];
        modal(
          name,
          `<img src="${e(picture)}" class="full-photo" alt="${e(name)}">`,
          'lightbox',
        );
        break;
      }
      case 'follow': {
        const value =
          !active().following.includes(+id) && !active().pending.includes(+id);
        await change('follow', { uid: +id, value });
        break;
      }
      case 'join':
        if (has(id))
          confirmAction(
            t(
              `${circle(id).name}を退会しますか？`,
              `Leave ${circle(id).name}?`,
            ),
            'leave:' + id,
            t('退会する', 'Leave'),
          );
        else await membership(id);
        break;
      case 'leave':
        await membership(id);
        break;
      case 'newcircle':
        edit('group');
        break;
      case 'editcircle':
        if (circle(id).owner === s.current) edit('group', circle(id));
        break;
      case 'dissolve':
        confirmAction(
          t(
            'サーとサー内の投稿もすべて削除されます',
            'The circle and all its posts will be deleted.',
          ),
          'dissolveconfirmed:' + id,
          t('解散する', 'Dissolve'),
        );
        break;
      case 'dissolveconfirmed':
        await api('action', { op: 'dissolve', id });
        toast(t('サーを解散したよ', 'Circle removed'));
        v.circles = 'all';
        v.find = '';
        go('circles');
        break;
      case 'editprofile':
        edit('profile');
        break;
      case 'portraits': {
        const panel = $('portrait-picker');
        panel.hidden = !panel.hidden;
        button.setAttribute('aria-expanded', String(!panel.hidden));
        if (!panel.hidden) panel.scrollIntoView({ block: 'nearest' });
        break;
      }
      case 'preset':
        draft.picture = Model.portraits[+id];
        $('preview').innerHTML = preview();
        $('portraits').innerHTML = portraitChoices();
        $('portraits').querySelector('.picked').focus({ preventScroll: true });
        break;
      case 'choose':
        draft[id] = key;
        $('choice-' + id).innerHTML = choices(id);
        if ($('preview')) $('preview').innerHTML = preview();
        $('choice-' + id)
          .querySelector('.picked')
          .focus({ preventScroll: true });
        break;
      case 'extra':
        if ($('custom').children.length >= 20) break;
        $('custom').insertAdjacentHTML('beforeend', extra([]));
        $('custom').lastElementChild.querySelector('input').focus();
        break;
      case 'remove-extra':
        button.closest('.extra').remove();
        break;
      case 'compose':
        compose(id);
        break;
      case 'picture':
        compose(id, 'pic');
        break;
      case 'withtag':
        compose(id, 'tag');
        break;
      case 'editpost':
        if (post(id).uid === s.current) compose('', '', post(id));
        break;
      case 'upload':
        pick(id);
        break;
      case 'removeimg':
        draft.img = '';
        $('attach').innerHTML = '';
        break;
    }
  } catch (err) {
    if (s) toast(errorMessage(err));
  } finally {
    button.disabled = false;
  }
});
document.addEventListener('submit', async (ev) => {
  const form = ev.target;
  if (!form.dataset.form) return;
  ev.preventDefault();
  const button = form.querySelector('button.primary');
  if (button.disabled || !s) return;
  button.disabled = true;
  try {
    const data = new FormData(form);
    const field = (key) => String(data.get(key) ?? '').trim();
    const invalid = (msg, key) => {
      $('validation').textContent = msg;
      if (key) form.elements[key]?.focus();
    };
    switch (form.dataset.form) {
      case 'book': {
        const { to, sticker, parent } = draft;
        const body = field('message');
        if (!body)
          return invalid(
            t('メッセージを入力してね', 'Write a message first'),
            'message',
          );
        const { id } = await api('action', {
          op: 'message',
          to,
          sticker,
          parent,
          body,
        });
        toast(
          parent
            ? t('返信したよ', 'Reply added')
            : t('カキコしたよ♡', 'Guestbook signed!'),
        );
        openBook(to, parent || id);
        break;
      }
      case 'comment': {
        const id = form.dataset.id,
          body = field('comment');
        if (!body) return;
        await api('action', { op: 'comment', id, body });
        form.reset();
        await reload();
        break;
      }
      case 'profile': {
        if (!field('name'))
          return invalid(
            t('ギャルネームを入力してね', 'Enter a nickname'),
            'name',
          );
        const answers = data.getAll('a');
        const extra = data
          .getAll('q')
          .map((q, i) => [q.trim(), answers[i].trim()])
          .filter(([q, a]) => q || a);
        if (extra.some(([q, a]) => !q || !a))
          return invalid(
            t(
              '質問と答えをセットで入れてね',
              'Fill in both the question and answer',
            ),
          );
        const fields = Object.fromEntries(
          Object.keys(labels).map((k) => [k, field(k)]),
        );
        const { version, theme, sticker, picture } = draft;
        await api('action', {
          op: 'profile',
          version,
          theme,
          sticker,
          picture,
          ...fields,
          extra,
          name: field('name'),
          bio: field('bio'),
        });
        toast(t('プロフを更新したよ♡', 'Profile saved!'));
        v.user = 'bio';
        go('user/' + s.current);
        break;
      }
      case 'group': {
        const name = field('name'),
          description = field('description');
        if (!name)
          return invalid(t('サーの名前を入力してね', 'Enter a name'), 'name');
        if (
          s.circles.some(
            (c) => c.id !== draft.id && norm(c.name) === norm(name),
          )
        )
          return invalid(
            t('そのサー名は使用中だよ', 'Circle name already taken'),
            'name',
          );
        if (!description)
          return invalid(
            t('サーの紹介を入力してね', 'Add a description'),
            'description',
          );
        const { version, id, icon, theme } = draft;
        const c = await api('action', {
          op: 'circle',
          version,
          id,
          icon,
          theme,
          name,
          description,
        });
        toast(
          id
            ? t('サーを更新したよ', 'Circle updated')
            : t('ギャルサーができたよ♡', 'Circle created!'),
        );
        go('circle/' + c.id);
        break;
      }
      case 'post': {
        const body = field('body'),
          group = field('circle'),
          img = draft.img,
          list = tags(field('tags'));
        if (draft.toAlbum && !img)
          return invalid(
            t('プリ帳に貼る写真を選んでね', 'Choose a photo for your album'),
          );
        if (!body && !img)
          return invalid(
            t('本文か写真を追加してね', 'Add text or a photo'),
            'body',
          );
        if (list.length > 10)
          return invalid(t('タグは10個までだよ', 'Up to 10 tags'), 'tags');
        if (list.some((tag) => tag.length > 60))
          return invalid(
            t('タグは1つ60文字までだよ', 'Use up to 60 characters per tag'),
            'tags',
          );
        const { version, id, toAlbum } = draft;
        await api('action', {
          op: 'post',
          body,
          circle: group,
          img,
          tags: list,
          id,
          version,
          toAlbum,
        });
        if (toAlbum) {
          toast(
            t('投稿してプリ帳に貼ったよ', 'Posted and added to your album'),
          );
          v.jump = 'album';
          go('user/' + s.current + '/album');
          break;
        }
        toast(
          id
            ? t('投稿を更新したよ', 'Changes saved')
            : t('投稿したよ♡', 'Posted!'),
        );
        v.home = 'all';
        if (id) {
          close();
          await reload();
        } else go(group ? 'circle/' + group : 'home');
        break;
      }
    }
  } catch (err) {
    if (!s) return;
    const alert = form.querySelector('[role=alert]');
    if (alert) alert.textContent = errorMessage(err);
    else toast(errorMessage(err));
  } finally {
    button.disabled = false;
  }
});
addEventListener('pageshow', (event) => {
  if (event.persisted && !document.querySelector('.panel-code')) reload();
});
addEventListener('visibilitychange', () => {
  if (
    !document.hidden &&
    s &&
    !dlg.open &&
    !document.activeElement.matches('input,textarea')
  )
    reload();
});
reload();
