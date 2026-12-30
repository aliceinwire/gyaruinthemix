import { randomUUID } from 'node:crypto';
import { Model } from '../public/community/model.js';
import { fail, deny, missing, text, integer, scope } from './community-db.mjs';
import { report } from './community-moderation.mjs';

function flag(v) {
  if (typeof v !== 'boolean') fail();
  return Number(v);
}
function choice(v, allowed) {
  if (!allowed.includes(v)) fail();
  return v;
}
function current(row, b) {
  if (!row) missing();
  if (b.version !== row.version) fail('conflict', 409);
}
function cap(count, max) {
  if (count >= max) fail('limit', 409);
}

export function act(ctx, b, photo) {
  const { id: me, get, run } = ctx;
  const uid = () => integer(b.uid);
  const target = (table = 'visible_users', id = uid()) => {
    if (id === me) fail();
    return (
      get('SELECT id,private FROM ' + table + ' WHERE id=?', id) || missing()
    );
  };
  const notify = (id) => {
    if (id !== me) run('UPDATE profiles SET unread=1 WHERE uid=?', id);
  };
  function image(value, previous, allowed) {
    if (!photo) {
      if (
        typeof value !== 'string' ||
        (value !== previous && !allowed.includes(value))
      )
        fail();
      return value;
    }
    const used = get(
      'SELECT coalesce(sum(length(data)),0) bytes FROM photos WHERE uid=? AND path<>?',
      me,
      previous || '',
    ).bytes;
    cap(used + photo.length, 100 * 1024 * 1024);
    const path = '/api/community/photos/' + randomUUID();
    run('INSERT INTO photos(path,uid,data) VALUES(?,?,?)', path, me, photo);
    return path;
  }
  const post = () =>
    get('SELECT * FROM visible_posts WHERE id=?', integer(b.id)) || missing();
  const result = { ok: true };
  switch (b.op) {
    case 'profile': {
      const before = get(
        'SELECT picture,version FROM profiles WHERE uid=?',
        me,
      );
      current(before, b);
      const f = {
        theme: choice(b.theme, Model.themes),
        sticker: choice(b.sticker, Model.deco),
        bio: text(b.bio, 100),
      };
      for (const k of Object.keys(Model.labels)) f[k] = text(b[k] ?? '', 80);
      if (!Array.isArray(b.extra) || b.extra.length > 20) fail();
      f.extra = b.extra.map((row) => {
        if (!Array.isArray(row) || row.length !== 2) fail();
        return [text(row[0], 26, true), text(row[1], 100, true)];
      });
      const picture = image(b.picture, before.picture, Model.portraits);
      run(
        'UPDATE community_users SET name=? WHERE id=?',
        text(b.name, 24, true),
        me,
      );
      run(
        'UPDATE profiles SET fields=?,picture=?,version=version+1 WHERE uid=?',
        JSON.stringify(f),
        picture,
        me,
      );
      break;
    }
    case 'privacy': {
      const privacy = flag(b.private);
      run('UPDATE profiles SET private=? WHERE uid=?', privacy, me);
      if (!privacy) run('UPDATE follows SET accepted=1 WHERE target=?', me);
      break;
    }
    case 'tracks':
      run('UPDATE profiles SET tracks=? WHERE uid=?', flag(b.value), me);
      break;
    case 'read':
      run('UPDATE profiles SET unread=0 WHERE uid=?', me);
      break;
    case 'follow': {
      const u = target('directory');
      if (flag(b.value)) {
        const r = run(
          'INSERT OR IGNORE INTO follows(uid,target,accepted) VALUES(?,?,?)',
          me,
          u.id,
          1 - u.private,
        );
        if (r.changes) notify(u.id);
      } else run('DELETE FROM follows WHERE uid=? AND target=?', me, u.id);
      break;
    }
    case 'request':
      if (flag(b.approve)) {
        target('directory');
        if (
          !run(
            'UPDATE follows SET accepted=1 WHERE target=? AND uid=? AND accepted=0',
            me,
            uid(),
          ).changes
        )
          missing();
        notify(uid());
      } else
        run(
          'DELETE FROM follows WHERE target=? AND uid=? AND accepted=0',
          me,
          uid(),
        );
      break;
    case 'remove-follower':
      if (
        !run(
          'DELETE FROM follows WHERE target=? AND uid=? AND accepted=1',
          me,
          uid(),
        ).changes
      )
        missing();
      break;
    case 'block': {
      const other = uid();
      if (flag(b.value)) {
        target('directory');
        run('INSERT OR IGNORE INTO blocks VALUES(?,?)', me, other);
        for (const table of ['follows', 'visits'])
          run(
            'DELETE FROM ' +
              table +
              ' WHERE (uid=? AND target=?) OR (uid=? AND target=?)',
            me,
            other,
            other,
            me,
          );
        run(
          'DELETE FROM members WHERE (uid=? AND circle IN (SELECT id FROM circles WHERE owner=?)) OR (uid=? AND circle IN (SELECT id FROM circles WHERE owner=?))',
          other,
          me,
          me,
          other,
        );
      } else run('DELETE FROM blocks WHERE uid=? AND target=?', me, other);
      break;
    }
    case 'visit': {
      const u = target();
      if (get('SELECT tracks FROM profiles WHERE uid=?', me).tracks) {
        run(
          'INSERT OR REPLACE INTO visits VALUES(?,?,?)',
          me,
          u.id,
          Date.now(),
        );
        run(
          'DELETE FROM visits WHERE uid=? AND target IN (SELECT target FROM visits WHERE uid=? ORDER BY at DESC LIMIT -1 OFFSET 100)',
          me,
          me,
        );
      }
      break;
    }
    case 'erase':
      run('DELETE FROM visits WHERE uid=? AND target=?', me, uid());
      break;
    case 'circle': {
      const before = b.id
        ? get(
            'SELECT * FROM circles WHERE owner=? AND id=?',
            me,
            text(b.id, 36, true),
          )
        : null;
      if (b.id) current(before, b);
      const name = text(b.name, 28, true);
      const slug = Model.norm(name);
      if (get('SELECT 1 FROM circles WHERE slug=? AND id<>?', slug, b.id || ''))
        fail('conflict', 409);
      const fields = [
        name,
        slug,
        text(b.description, 250, true),
        choice(b.theme, Model.themes),
        image(b.icon, before?.icon, Model.deco),
      ];
      const id = before?.id || randomUUID();
      if (before)
        run(
          'UPDATE circles SET name=?,slug=?,description=?,theme=?,icon=?,version=version+1 WHERE id=?',
          ...fields,
          id,
        );
      else {
        cap(get('SELECT count(*) n FROM circles WHERE owner=?', me).n, 20);
        run(
          'INSERT INTO circles(id,owner,name,slug,description,theme,icon) VALUES(?,?,?,?,?,?,?)',
          id,
          me,
          ...fields,
        );
        run('INSERT INTO members VALUES(?,?)', me, id);
      }
      result.id = id;
      break;
    }
    case 'join': {
      const id = text(b.id, 36, true);
      const c = get('SELECT owner FROM visible_circles WHERE id=?', id);
      if (!c) missing();
      if (c.owner === me) deny();
      if (flag(b.value))
        run('INSERT OR IGNORE INTO members VALUES(?,?)', me, id);
      else run('DELETE FROM members WHERE uid=? AND circle=?', me, id);
      break;
    }
    case 'dissolve':
      if (
        !run(
          'DELETE FROM circles WHERE id=? AND owner=?',
          text(b.id, 36, true),
          me,
        ).changes
      )
        missing();
      break;
    case 'post': {
      const before = b.id
        ? get('SELECT * FROM posts WHERE id=? AND uid=?', integer(b.id), me)
        : null;
      if (b.id) current(before, b);
      const body = text(b.body, 600);
      const circle = text(b.circle, 36) || null;
      if (
        circle &&
        !get(
          'SELECT 1 FROM visible_circles c JOIN members m ON c.id=m.circle WHERE c.id=? AND m.uid=?',
          circle,
          me,
        )
      )
        deny();
      if (!Array.isArray(b.tags) || b.tags.length > 10) fail();
      const raw = b.tags.map((x) => text(x, 60, true)).join(' ');
      const tags = Model.tags(text(raw, 160));
      if (tags.length > 10) fail();
      const img = image(b.img, before?.img, ['']);
      if (!img && !body) fail();
      const fields = [circle, body, JSON.stringify(tags), img];
      let id = before?.id;
      if (before)
        run(
          'UPDATE posts SET circle=?, body=?, tags=?, img=?,version=version+1 WHERE id=?',
          ...fields,
          id,
        );
      else
        id = run(
          'INSERT INTO posts(uid,at,circle,body,tags,img) VALUES(?,?,?,?,?,?)',
          me,
          Date.now(),
          ...fields,
        ).lastInsertRowid;
      result.id = String(id);
      if (b.toAlbum === true) act(ctx, { op: 'album', id, value: true });
      break;
    }
    case 'delete-post':
      if (
        !run('DELETE FROM posts WHERE uid=? AND id=?', me, integer(b.id))
          .changes
      )
        missing();
      break;
    case 'comment': {
      const p = post();
      const body = text(b.body, 280, true);
      cap(get('SELECT count(*) n FROM comments WHERE post=?', p.id).n, 100);
      result.id = String(
        run(
          'INSERT INTO comments(post,uid,body,at) VALUES(?,?,?,?)',
          p.id,
          me,
          body,
          Date.now(),
        ).lastInsertRowid,
      );
      if (
        scope(ctx.db, p.uid).get('SELECT id FROM visible_users WHERE id=?', me)
      )
        notify(p.uid);
      break;
    }
    case 'delete-comment':
      if (
        !run(
          'DELETE FROM comments WHERE id=? AND (uid=? OR post IN (SELECT id FROM posts WHERE uid=?))',
          integer(b.id),
          me,
          me,
        ).changes
      )
        missing();
      break;
    case 'like':
    case 'save':
    case 'album': {
      const p = post();
      const values = [me, b.op, p.id];
      if (!flag(b.value))
        run(
          'DELETE FROM reactions WHERE uid=? AND kind=? AND post=?',
          ...values,
        );
      else {
        if (b.op === 'album') {
          if (!p.img) fail();
          if (b.img !== undefined && b.img !== p.img) fail('conflict', 409);
          run(
            'DELETE FROM reactions WHERE uid=? AND kind=? AND post=?',
            ...values,
          );
          cap(
            get(
              "SELECT count(*) n FROM reactions WHERE uid=? AND kind='album'",
              me,
            ).n,
            100,
          );
        }
        run(
          'INSERT OR IGNORE INTO reactions(uid,kind,post) VALUES(?,?,?)',
          ...values,
        );
      }
      break;
    }
    case 'message': {
      const to = integer(b.to);
      const parent = b.parent ? integer(b.parent) : null;
      let recipient = to;
      if (parent) {
        const thread = get(
          'SELECT uid FROM visible_messages WHERE id=? AND target=? AND parent IS NULL',
          parent,
          to,
        );
        if (!thread) missing();
        if (me !== to && me !== thread.uid) deny();
        if (me === to) recipient = thread.uid;
        cap(
          get('SELECT count(*) n FROM messages WHERE parent=?', parent).n,
          50,
        );
      } else target('visible_users', to);
      result.id = String(
        run(
          'INSERT INTO messages(uid,target,parent,body,sticker,at) VALUES(?,?,?,?,?,?)',
          me,
          to,
          parent,
          text(b.body, 280, true),
          choice(b.sticker, Model.deco),
          Date.now(),
        ).lastInsertRowid,
      );
      if (
        scope(ctx.db, recipient).get(
          'SELECT id FROM visible_users WHERE id=?',
          me,
        )
      )
        notify(recipient);
      break;
    }
    case 'delete-message':
      if (
        !run(
          'DELETE FROM messages WHERE id=? AND (uid=? OR target=?)',
          integer(b.id),
          me,
          me,
        ).changes
      )
        missing();
      break;
    case 'report':
      report(ctx, b);
      break;
    default:
      fail();
  }
  return result;
}
