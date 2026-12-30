const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char],
  );
const button = (action, label, cls = 'link') =>
  `<button type="button" data-panel="${action}" class="${cls}">${label}</button>`;
const submit = (label, cls = 'primary') =>
  `<button type="submit" class="btn wide ${cls}">${label}</button>`;
const alert = '<p class="panel-error" role="alert"></p>';
const identity = (u) =>
  `<span class="panel-person"><bdi>${escape(u.name)}</bdi><small>@${escape(u.handle)}</small></span>`;

// Only render photos from the authenticated community endpoint or built-in portraits.
function photo(path, alt) {
  if (
    typeof path !== 'string' ||
    !/^(?:\/api\/community\/photos\/[\da-f-]{36}|images\/(?:av[0-9]|flower)\.webp)$/i.test(
      path,
    )
  )
    return '';
  return `<img src="${escape(path)}" alt="${escape(alt)}" loading="lazy">`;
}

export function createPanels({
  api,
  t,
  toast,
  language,
  setLanguage,
  clearSession,
  onSession,
  refresh,
  me,
  account,
}) {
  const dialog = document.getElementById('dialog');
  const main = document.getElementById('main');
  const back = () => button('back', t('設定に戻る', 'Back to settings'));
  const cancel = () =>
    button('cancel', t('キャンセル', 'Cancel'), 'btn second wide');
  const pass = (label, name = 'password', fresh = false) =>
    `<label class="field">${label}<input name="${name}" type="password" autocomplete="${fresh ? 'new-password' : 'current-password'}" ${fresh ? 'minlength="12"' : ''} maxlength="128" required></label>`;
  const freshPassword = (name = 'newPassword') =>
    pass(
      t('新しいパスワード（12〜128文字）', 'New password (12–128 characters)'),
      name,
      true,
    ) + pass(t('もう一度入力', 'Confirm password'), 'confirm', true);
  const personId = (id) => t('会員番号 ', 'Member ID ') + escape(id);
  const username = () =>
    `<input type="hidden" autocomplete="username" value="${escape(me().handle)}">`;
  const form = (content) => `<form method="post">${content}${alert}</form>`;
  const errors = () => ({
    handle_taken: t(
      'このユーザーIDはすでに使われてるよ',
      'That username is taken.',
    ),
    invalid_credentials: t(
      'ユーザーIDやパスワード、復旧コードを確認してね',
      'Check your username, password or recovery code.',
    ),
    invalid_input: t(
      '入力内容を確認してね',
      'Check the information you entered.',
    ),
    mismatch: t('パスワードが一致しないよ', 'The passwords do not match.'),
    unauthorized: t('もう一度ログインしてね', 'Please sign in again.'),
    unavailable: t(
      '今は利用できないよ。少し待ってからもう一度試してね',
      'Service unavailable. Try again in a moment.',
    ),
    rate_limited: t(
      '少し待ってからもう一度試してね',
      'Too many attempts. Try again later.',
    ),
    forbidden: t(
      'この操作はできません',
      'You don’t have permission for this action.',
    ),
    not_found: t(
      'この内容はもう見られないよ',
      'This item is no longer available.',
    ),
    conflict: t(
      '情報が変わったので、もう一度開いてね',
      'This item changed. Reopen it to try again.',
    ),
    duplicate_report: t(
      'この内容の通報はすでに届いてるよ',
      'Your report is already on file.',
    ),
  });

  // A late response from a dismissed sheet must not overwrite the next sheet.
  function bind(panel, actions, send) {
    const run = async (action, target) => {
      if (!action || panel.hasAttribute('aria-busy')) return;
      const warning = panel.querySelector('[role="alert"]');
      warning.textContent = '';
      panel.setAttribute('aria-busy', 'true');
      try {
        await action(target);
      } catch (error) {
        if (!panel.isConnected) return;
        warning.textContent =
          errors()[error.code] ||
          t(
            '接続できなかったよ。もう一度試してね',
            'Couldn’t connect. Please try again.',
          );
        warning.scrollIntoView({ block: 'nearest' });
      } finally {
        panel.removeAttribute('aria-busy');
      }
    };
    panel.onclick = (event) => {
      const control = event.target.closest('button[data-panel]');
      if (control) run(actions[control.dataset.panel], control);
    };
    panel.onsubmit = (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.target));
      run(async () => {
        if (
          'confirm' in data &&
          data.confirm !== (data.newPassword ?? data.password)
        )
          throw Object.assign(new Error(), { code: 'mismatch' });
        delete data.confirm;
        await send(data);
      });
    };
    return panel;
  }

  function close() {
    dialog.close();
    dialog.replaceChildren();
  }
  function sheet(title, content, actions = {}, send) {
    dialog.className = 'panel-sheet';
    dialog.setAttribute('aria-labelledby', 'panel-title');
    dialog.innerHTML = `<div class="modal-head"><h2 id="panel-title" tabindex="-1">${title}</h2>
      <button type="button" class="icon" aria-label="${t('閉じる', 'Close')}">×</button></div>
      <div class="modal-body panel-body">${content}${send ? '' : alert}</div>`;
    const panel = dialog.querySelector('.panel-body');
    dialog.querySelector('.icon').onclick = close;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('h2').focus({ preventScroll: true });
    return bind(panel, { cancel: close, back: settings, ...actions }, send);
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open && dialog.classList.contains('panel-sheet'))
      dialog.replaceChildren();
  });
  async function enter() {
    close();
    main.replaceChildren();
    document.body.classList.remove('community-auth');
    await onSession();
  }

  function welcome(content, actions, send) {
    close();
    document.documentElement.lang = language();
    document.body.classList.add('community-auth');
    for (const id of ['left', 'right', 'header', 'mobile'])
      document.getElementById(id).replaceChildren();
    main.innerHTML = `<div class="welcome">
      <div class="welcome-brand">
        <h1><img src="images/logo.webp" alt="ギャルのたまり場" width="850" height="244"></h1>
        <div class="welcome-photo">
          <img src="images/puri.webp" width="1200" height="800" alt="${t('ふたりで撮ったハートいっぱいのプリ', 'Two friends in a heart-covered photo booth print')}">
          <img src="images/flower.webp" alt="" class="welcome-flower">
          <img src="images/star.webp" alt="" class="welcome-star">
        </div>
        <p>${t('プロフを盛って、ギャル友とつながろ', 'Make your profile shine and meet other gyaru')}</p>
      </div>
      <section class="welcome-card card">${content}</section>
    </div>`;
    const panel = main.querySelector('.welcome-card');
    return bind(panel, actions, send);
  }

  function codeScreen(code) {
    clearSession?.();
    welcome(
      `<h2>${t('復旧コードを保存してね', 'Save your recovery code')}</h2>
      <p>${t('パスワードを忘れたときに必要な、1回限りのコードだよ', 'This single-use code resets your password if you forget it.')}</p>
      <code class="panel-code" tabindex="0">${escape(code)}</code>
      ${button('copy', t('コードをコピー', 'Copy code'), 'btn second wide')}
      <p role="status"></p>
      <p>${t('表示は今回だけだよ。誰にも教えず、安全な場所に保管してね', 'You’ll only see it once. Keep it somewhere safe and never share it.')}</p>
      ${button('enter', t('保存したので進む', 'I saved it, continue'), 'btn primary wide')}${alert}`,
      {
        enter,
        async copy(control) {
          const status = control.parentNode.querySelector('[role="status"]');
          try {
            await navigator.clipboard.writeText(code);
            status.textContent = t('コピーしたよ', 'Copied');
          } catch {
            const range = document.createRange();
            range.selectNodeContents(main.querySelector('.panel-code'));
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            status.textContent = t(
              '選択したコードをコピーしてね',
              'Copy the selected code.',
            );
          }
        },
      },
    )
      .querySelector('code')
      .focus();
  }
  function auth(mode = 'login') {
    const signup = mode === 'register';
    const recover = mode === 'recover';
    const login = t('ログイン', 'Sign in');
    const join = t('新規登録', 'Sign up');
    const reset = t('パスワードを再設定', 'Reset password');
    const handle = `<label class="field">${t('ユーザーID', 'Username')}
      <input name="handle" dir="ltr" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_.]{3,24}" autocapitalize="none" spellcheck="false" autocomplete="username">
      ${signup ? `<small>${t('半角英数字・_・. の3〜24文字。英字は小文字になり、登録後は変更できないよ', 'Use 3–24 letters, digits, _ or . Usernames are saved in lowercase and can’t be changed.')}</small>` : ''}
    </label>`;
    const identityFields = signup
      ? `<label class="field">${t('ギャルネーム', 'Nickname')}
        <input name="name" maxlength="24" required autocomplete="nickname"></label>`
      : '';
    const credentials = recover
      ? `<label class="field">${t('復旧コード', 'Recovery code')}<input name="recoveryCode" type="password" autocomplete="off" required minlength="32" maxlength="32"></label>${freshPassword()}`
      : signup
        ? freshPassword('password')
        : pass(t('パスワード', 'Password'));
    const notice = signup
      ? `<p class="panel-hint">${t('登録時はメンバー全員がプロフを見られるよ。登録後、設定で非公開にできるよ', 'Members can see your profile by default. You can make it private in Settings.')}</p>`
      : recover
        ? `<p class="panel-hint">${t('保存したコードを使うと新しい復旧コードが発行され、ほかの端末からはログアウトするよ', 'Resetting your password replaces the recovery code and signs out your other devices.')}</p>`
        : '';
    const panel = welcome(
      `
      <div class="welcome-nav">
        ${recover ? `<h2>${reset}</h2>` : [login, join].map((label, i) => `<button type="button" data-panel="${i ? 'register' : 'login'}" aria-pressed="${signup === Boolean(i)}">${label}</button>`).join('')}
        ${button('language', t('English', '日本語'))}
      </div>
      ${form(identityFields + handle + credentials + notice + submit(recover ? reset : signup ? t('登録する', 'Create account') : login))}
      <a class="link" href="${language() === 'ja' ? '/privacy/' : '/en/privacy/'}#community" target="_blank" rel="noopener noreferrer">${t('プライバシー', 'Privacy')}</a>
      ${button(recover ? 'login' : 'recover', recover ? t('ログインに戻る', 'Back to sign in') : t('パスワードを忘れたら', 'Forgot your password?'))}`,
      {
        login: () => auth(),
        register: () => auth('register'),
        recover: () => auth('recover'),
        language() {
          const previous = new FormData(panel.querySelector('form'));
          setLanguage(language() === 'ja' ? 'en' : 'ja');
          auth(mode);
          const fields = main.querySelector('form').elements;
          for (const [name, value] of previous)
            fields.namedItem(name).value = value;
        },
      },
      async (data) => {
        data.handle = data.handle.toLowerCase();
        if (signup) data.name = data.name.trim();
        const result = await api(mode, data);
        if (result.recoveryCode) codeScreen(result.recoveryCode);
        else await enter();
      },
    );
    if (signup || recover) panel.scrollIntoView({ block: 'nearest' });
  }

  async function success(panel, message) {
    if (panel.isConnected) close();
    await refresh();
    toast(message);
  }
  async function signOut() {
    await api('logout', {});
    await enter();
  }
  function changePassword() {
    sheet(
      t('パスワード変更', 'Change password'),
      form(
        `<p class="panel-hint">${t('復旧コードを再発行して、ほかの端末からはログアウトするよ', 'You’ll get a new recovery code and sign out of your other devices.')}</p>` +
          username() +
          pass(t('現在のパスワード', 'Current password')) +
          freshPassword() +
          submit(t('変更する', 'Change password')),
      ) + back(),
      {},
      async (data) => {
        const result = await api('password', data);
        codeScreen(result.recoveryCode);
      },
    );
  }
  function deleteAccount() {
    sheet(
      t('アカウント削除', 'Delete account'),
      form(`<p>${t('プロフ、投稿、写真、コメント、ゲスブ、フォロー関係が消えて元に戻せません', 'Your profile, posts, photos, comments, guestbook and social connections will be permanently deleted.')}</p>
        <p class="panel-danger">${t('自分が主催するサーと、そこにほかのメンバーが投稿した内容も消えます', 'Circles you own and posts by other members in those circles will also be deleted.')}</p>
        ${username()}${pass(t('パスワード', 'Password'))}
        <label class="panel-check"><input type="checkbox" required>${t('削除後は復元できないことを確認しました', 'I understand this can’t be undone.')}</label>
        ${submit(t('アカウントを完全に削除', 'Permanently delete my account'), 'panel-remove')}`) +
        back(),
      {},
      async (data) => {
        await api('delete-account', data);
        await enter();
      },
    );
  }

  function settings() {
    const u = me();
    const { requests, blocks, moderator } = account();
    const group = (heading, list, controls) =>
      list.length
        ? `<h3>${heading} (${list.length})</h3>${list
            .map(
              (member) =>
                `<div class="panel-row">${identity(member)}<div class="panel-controls">${controls(member.id)}</div></div>`,
            )
            .join('')}`
        : '';
    const rerender = async (op, data) => {
      await api('action', { op, ...data });
      await refresh();
      if (panel.isConnected) settings();
    };
    const actions = {
      logout: signOut,
      password: changePassword,
      deletion: deleteAccount,
      moderation,
      visibility: () => privacy(!u.private),
    };
    const pending = group(
      t('フォロー申請', 'Follow requests'),
      requests,
      (uid) => {
        actions['allow' + uid] = () =>
          rerender('request', { uid, approve: true });
        actions['deny' + uid] = () =>
          rerender('request', { uid, approve: false });
        return (
          button('deny' + uid, t('拒否', 'Decline'), 'btn second') +
          button('allow' + uid, t('承認', 'Accept'), 'btn primary')
        );
      },
    );
    const blocked = group(t('ブロック中', 'Blocked members'), blocks, (uid) => {
      actions['unblock' + uid] = () => rerender('block', { uid, value: false });
      return button(
        'unblock' + uid,
        t('ブロック解除', 'Unblock'),
        'btn second',
      );
    });
    const panel = sheet(
      t('アカウント設定', 'Account settings'),
      `<div class="panel-row">${identity(u)}<small>${personId(u.id)}</small></div>
       <h3>${t('プロフの公開範囲', 'Profile visibility')}</h3>
       <p>${u.private ? t('非公開・フォロワーのみ', 'Private · Followers only') : t('メンバー全員', 'All members')}</p>
       ${button('visibility', u.private ? t('メンバー全員に公開する', 'Show to all members') : t('非公開にする', 'Make private'), 'btn second wide')}
       ${pending}${blocked}
       <h3>${t('アカウント管理', 'Manage account')}</h3>
       ${moderator ? button('moderation', t('通報の管理', 'Moderation'), 'btn tint wide') : ''}
       ${button('password', t('パスワード変更', 'Change password'), 'btn second wide')}
       ${button('logout', t('ログアウト', 'Sign out'), 'btn second wide')}
       ${button('deletion', t('アカウント削除', 'Delete account'), 'panel-danger')}`,
      actions,
    );
  }
  function privacy(value) {
    const title = value
      ? t('非公開にする', 'Make private')
      : t('メンバー全員に公開する', 'Show to all members');
    const panel = sheet(
      title,
      `<p>${
        value
          ? t(
              'プロフや投稿は今のフォロワーと、これから承認した人だけが見られるよ。ギャルネームとユーザーIDはほかのメンバーにも表示されるよ',
              'Your current followers and people you approve can see your profile and posts. Other members can still see your nickname and username.',
            )
          : t(
              'プロフやこれまでの投稿はメンバー全員に公開されるよ。届いているフォロー申請もすべて承認されるよ',
              'All members will see your profile and past posts. All pending follow requests will be accepted.',
            )
      }</p>
      ${button('apply', title, 'btn primary wide')}${back()}`,
      {
        async apply() {
          await api('action', { op: 'privacy', private: value });
          await success(panel, t('公開範囲を変更したよ', 'Visibility updated'));
        },
      },
    );
  }
  function block(uid, handle) {
    const name = handle ? '@' + escape(handle) : personId(uid);
    const panel = sheet(
      t('ブロックしますか？', 'Block this member?'),
      `
        <p><bdi>${name}</bdi></p>
        <p>${t('お互いのプロフや投稿が見えなくなるよ。相互のフォローと相手が主催するサーへの参加も解除されるよ。ブロックの解除はアカウント設定からできるよ', 'You’ll no longer see each other’s profiles or posts. Both of you will stop following each other and leave any circles the other owns. You can unblock this member in account settings.')}</p>
        ${button('block', t('ブロックする', 'Block'), 'btn wide panel-remove')}${cancel()}`,
      {
        async block() {
          await api('action', { op: 'block', uid: Number(uid), value: true });
          await success(panel, t('ブロックしたよ', 'Member blocked'));
        },
      },
    );
  }
  const typeName = (type) =>
    ({
      user: t('メンバー', 'Member'),
      post: t('投稿', 'Post'),
      comment: t('コメント', 'Comment'),
      circle: t('ギャルサー', 'Circle'),
      message: t('ゲスブのカキコ', 'Guestbook message'),
    })[type];
  function report(type, id) {
    const panel = sheet(
      t(typeName(type) + 'を通報', 'Report ' + typeName(type).toLowerCase()),
      form(`<label class="field">${t('通報する理由', 'Reason for reporting')}
         <textarea required name="reason" rows="4" maxlength="500"></textarea></label>
         <p class="panel-hint">${t('理由とユーザーIDが運営に届くよ。パスワードや連絡先は書かないでね', 'Moderators will receive your reason and username. Leave out passwords and contact details.')}</p>
         ${submit(t('通報する', 'Send report'))}`) + cancel(),
      {},
      async ({ reason }) => {
        await api('action', {
          op: 'report',
          type,
          id: String(id),
          reason: reason.trim(),
        });
        if (panel.isConnected) close();
        toast(t('通報を受け付けました', 'Report submitted'));
      },
    );
  }
  function decisionText(decision, type) {
    switch (decision) {
      case 'restore':
        return t('利用停止を解除', 'Restore account');
      case 'suspend':
        return t('利用停止', 'Suspend account');
      case 'dismiss':
        return t('対応不要', 'Dismiss');
      case 'remove':
        return t(
          typeName(type) + 'を削除',
          'Delete ' + typeName(type).toLowerCase(),
        );
    }
  }
  function confirmDecision(item, decision) {
    const restore = decision === 'restore';
    const title = decisionText(decision, item.type);
    const note = {
      suspend: t(
        'この人はログアウトされ、投稿とプロフが非表示になります',
        'This member will be signed out. Their posts and profile will be hidden.',
      ),
      restore: t(
        '再ログインと投稿ができるようになります',
        'The member will be able to sign in and post again.',
      ),
      dismiss: t(
        'この通報を対応不要として閉じます',
        'Close this report without taking action.',
      ),
      remove: t(
        '紐づく投稿や返信も含め、削除後は復元できません',
        'Deletion is permanent, including dependent posts and replies.',
      ),
    }[decision];
    const subject = restore
      ? identity(item)
      : `<bdi>${escape(item.author)}</bdi> · ${typeName(item.type)} #${escape(item.target)}`;
    const danger = decision === 'suspend' || decision === 'remove';
    const panel = sheet(
      title,
      `<p>${subject}</p><p>${note}</p>
      ${button('confirm', title, 'btn wide ' + (danger ? 'panel-remove' : 'primary'))}
      ${button('review', t('管理に戻る', 'Back to moderation'), 'btn wide second')}`,
      {
        review: moderation,
        async confirm() {
          await api(
            'moderate',
            restore ? { uid: item.id, decision } : { id: item.id, decision },
          );
          await refresh();
          if (panel.isConnected) await moderation();
        },
      },
    );
  }
  async function moderation() {
    const title = t('通報の管理', 'Moderation');
    const loading = sheet(
      title,
      `<p role="status">${t('読み込み中…', 'Loading…')}</p>${back()}`,
    );
    let queue;
    try {
      queue = await api('moderation');
    } catch {
      if (loading.isConnected)
        sheet(
          title,
          `<p role="alert">${t('通報を読み込めませんでした', 'Couldn’t load reports.')}</p>
        ${button('retry', t('再読み込み', 'Try again'), 'btn tint wide')}${back()}`,
          { retry: moderation },
        );
      return;
    }
    if (!loading.isConnected) return;
    const actions = {};
    const choose = (item, decision) => {
      const action = decision + item.id;
      actions[action] = () => confirmDecision(item, decision);
      return button(
        action,
        decisionText(decision, item.type),
        decision === 'dismiss' ? 'btn tint' : 'btn second',
      );
    };
    const suspendedIds = new Set(queue.suspended.map((u) => u.id));
    const reports = queue.reports
      .map(
        (r) => `
      <article class="panel-report">
        <strong>${typeName(r.type)} #${escape(r.target)} · <bdi>${escape(r.author)}</bdi></strong>
        <small>${new Date(r.at).toLocaleString(language())} · ${t('通報者', 'Reported by')} <bdi>${escape(r.reporter)}</bdi></small>
        <p class="panel-hint">${escape(r.reason)}</p>
        <p>${r.authorId ? escape(r.text) : t('通報された内容は削除されています', 'The reported item has been deleted.')}</p>
        ${photo(r.image, t('通報対象の画像', 'Reported photo'))}
        <div class="panel-controls">
          ${choose(r, 'dismiss')}
          ${r.authorId && r.type !== 'user' ? choose(r, 'remove') : ''}
          ${r.authorId && r.authorId !== me().id && !suspendedIds.has(r.authorId) ? choose(r, 'suspend') : ''}
        </div>
      </article>`,
      )
      .join('');
    const suspended = queue.suspended
      .map(
        (u) =>
          `<div class="panel-row">${identity(u)}${choose(u, 'restore')}</div>`,
      )
      .join('');
    sheet(
      title,
      `
      ${reports || `<p>${t('未対応の通報はありません', 'No open reports.')}</p>`}
      ${suspended ? `<h3>${t('利用停止中', 'Suspended members')}</h3>${suspended}` : ''}
      ${back()}`,
      actions,
    );
  }

  return { auth, settings, report, block, moderation };
}
