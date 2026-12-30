import { deny, fail, integer, missing, text } from './community-db.mjs';
import { Model } from '../public/community/model.js';

// Check the entire visibility chain, including the post and circle behind a comment.
function visibleAuthor(ctx, type, target) {
  switch (type) {
    case 'user':
      return ctx.get('SELECT id AS uid FROM directory WHERE id=?', target);
    case 'post':
      return ctx.get('SELECT uid FROM visible_posts WHERE id=?', target);
    case 'comment':
      return ctx.get(
        `SELECT c.uid FROM comments c
        JOIN visible_users u ON u.id=c.uid
        JOIN visible_posts p ON p.id=c.post WHERE c.id=?`,
        target,
      );
    case 'circle':
      return ctx.get(
        'SELECT owner AS uid FROM visible_circles WHERE id=?',
        target,
      );
    case 'message':
      return ctx.get('SELECT uid FROM visible_messages WHERE id=?', target);
    default:
      fail();
  }
}

export function report(ctx, b) {
  const reason = text(b.reason, 500, true);
  const target =
    b.type === 'circle' ? text(b.id, 36, true) : String(integer(b.id));
  const author = visibleAuthor(ctx, b.type, target);
  if (!author) missing();
  if (author.uid === ctx.id) deny();
  const result = ctx.run(
    `INSERT INTO reports(reporter,author,type,target,reason,at)
    VALUES(?,?,?,?,?,?) ON CONFLICT(reporter,type,target) WHERE decision IS NULL DO NOTHING`,
    ctx.id,
    author.uid,
    b.type,
    target,
    reason,
    Date.now(),
  );
  if (!result.changes) fail('duplicate_report', 409);
}

// Reviews are scoped to the live, reported object and its original owner.
// Deleted objects can still be dismissed but cannot expose other objects or trigger a sanction.
const subjects = `FROM reports r
  LEFT JOIN profiles u ON r.type='user' AND u.uid=r.target AND u.uid=r.author
  LEFT JOIN posts p ON r.type='post' AND p.id=r.target AND p.uid=r.author
  LEFT JOIN comments cm ON r.type='comment' AND cm.id=r.target AND cm.uid=r.author
  LEFT JOIN circles c ON r.type='circle' AND c.id=r.target AND c.owner=r.author
  LEFT JOIN messages m ON r.type='message' AND m.id=r.target AND m.uid=r.author`;
const liveAuthor = 'coalesce(u.uid,p.uid,cm.uid,c.owner,m.uid)';
const image =
  "coalesce(u.picture,nullif(p.img,''),CASE WHEN c.icon LIKE '/api/community/photos/%' THEN c.icon END)";

export function reviewPhoto(ctx, path) {
  return Boolean(
    ctx.get(
      `SELECT 1 ${subjects}
    JOIN photos f ON f.uid=r.author AND f.path=?
    WHERE r.decision IS NULL AND ${image}=f.path LIMIT 1`,
      path,
    ),
  );
}

export function moderation(ctx) {
  const reports = ctx
    .all(
      `SELECT r.id,r.type,r.target,r.reason,r.at,
      reporter.handle reporter,author.handle author,${liveAuthor} authorId,${image} image,
      u.fields,p.tags,coalesce(p.body,cm.body,m.body,c.name||char(10)||c.description,'') body,
      author.name
    ${subjects}
    JOIN community_users reporter ON r.reporter=reporter.id
    JOIN community_users author ON r.author=author.id
    WHERE r.decision IS NULL ORDER BY r.id LIMIT 100`,
    )
    .map(({ body, fields, tags, name, ...item }) => {
      let detail = body;
      if (fields) {
        const profile = JSON.parse(fields);
        detail = [
          name,
          profile.bio,
          ...Object.keys(Model.labels).map((key) => profile[key]),
          ...(profile.extra ?? []).map((row) => row.join(' ')),
        ]
          .filter(Boolean)
          .join('\n');
      }
      if (tags)
        detail = [body, ...JSON.parse(tags).map((tag) => '#' + tag)]
          .filter(Boolean)
          .join(' ');
      return { ...item, text: detail };
    });
  const suspended = ctx.all(
    'SELECT id,name,handle FROM community_users WHERE suspended=1 ORDER BY id',
  );
  return { reports, suspended };
}

export function moderate(ctx, b, moderators, revokeAll) {
  const { decision } = b;
  if (decision === 'restore') {
    if (
      !ctx.run(
        'UPDATE community_users SET suspended=0 WHERE id=? AND suspended=1',
        integer(b.uid),
      ).changes
    )
      missing();
    return { ok: true };
  }
  if (!['dismiss', 'suspend', 'remove'].includes(decision)) fail();
  const id = integer(b.id);
  const item = ctx.get(
    `SELECT r.type,r.target,${liveAuthor} authorId ${subjects} WHERE r.id=? AND r.decision IS NULL`,
    id,
  );
  if (!item || (decision !== 'dismiss' && !item.authorId)) missing();
  if (decision === 'suspend') {
    if (moderators.has(item.authorId) || item.authorId === ctx.id) deny();
    if (
      !ctx.run(
        'UPDATE community_users SET suspended=1 WHERE id=? AND suspended=0',
        item.authorId,
      ).changes
    )
      fail('conflict', 409);
    revokeAll(item.authorId);
  }
  if (decision === 'remove') {
    const table = {
      post: 'posts',
      comment: 'comments',
      circle: 'circles',
      message: 'messages',
    }[item.type];
    if (!table) deny();
    ctx.run('DELETE FROM ' + table + ' WHERE id=?', item.target);
  }
  ctx.run(
    'UPDATE reports SET decision=?,reviewer=?,reviewed=? WHERE id=?',
    decision,
    ctx.id,
    Date.now(),
    id,
  );
  return { ok: true };
}
