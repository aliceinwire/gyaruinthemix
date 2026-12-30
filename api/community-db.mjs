import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { Model } from '../public/community/model.js';

export function openCommunity(directory) {
  let path = ':memory:';
  if (directory !== ':memory:') {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    path = join(directory, 'community.sqlite');
  }
  const db = new DatabaseSync(path);
  if (path !== ':memory:') chmodSync(path, 0o600);
  db.exec(
    'PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON;',
  );
  db.function('normalized', { deterministic: true }, Model.norm);
  return db;
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function initCommunity(db) {
  transaction(db, () => {
    db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      uid INTEGER PRIMARY KEY REFERENCES community_users ON DELETE CASCADE,
      fields TEXT NOT NULL DEFAULT '{}', picture TEXT NOT NULL DEFAULT 'images/flower.webp',
      private INTEGER NOT NULL DEFAULT 0, tracks INTEGER NOT NULL DEFAULT 0,
      unread INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
    );
    CREATE TRIGGER IF NOT EXISTS member_profile AFTER INSERT ON community_users
      BEGIN INSERT INTO profiles(uid) VALUES (new.id); END;
    CREATE TABLE IF NOT EXISTS photos (
      path TEXT PRIMARY KEY, uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      data BLOB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS photos_owner ON photos(uid);
    CREATE TABLE IF NOT EXISTS follows (
      uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      target INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      accepted INTEGER NOT NULL, PRIMARY KEY(uid,target), CHECK(uid<>target)
    );
    CREATE INDEX IF NOT EXISTS followers ON follows(target,accepted);
    CREATE TABLE IF NOT EXISTS blocks (
      uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      target INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      PRIMARY KEY(uid,target), CHECK(uid<>target)
    );
    CREATE INDEX IF NOT EXISTS blocked_by ON blocks(target);
    CREATE TABLE IF NOT EXISTS visits (
      uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      target INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      at INTEGER NOT NULL, PRIMARY KEY(uid,target), CHECK(uid<>target)
    );
    CREATE INDEX IF NOT EXISTS visitors ON visits(target,at);
    CREATE TABLE IF NOT EXISTS circles (
      id TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT NOT NULL, theme TEXT NOT NULL, icon TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS members (
      uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      circle TEXT NOT NULL REFERENCES circles ON DELETE CASCADE, PRIMARY KEY(uid,circle)
    );
    CREATE INDEX IF NOT EXISTS roster ON members(circle);
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      circle TEXT REFERENCES circles ON DELETE CASCADE, at INTEGER NOT NULL, body TEXT NOT NULL, tags TEXT NOT NULL, img TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS author_posts ON posts(uid,id);
    CREATE INDEX IF NOT EXISTS circle_posts ON posts(circle,id);
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT, post INTEGER NOT NULL REFERENCES posts ON DELETE CASCADE,
      uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE, body TEXT NOT NULL, at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS post_comments ON comments(post,id);
    CREATE TABLE IF NOT EXISTS reactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      post INTEGER NOT NULL REFERENCES posts ON DELETE CASCADE, kind TEXT NOT NULL, UNIQUE(uid,kind,post)
    );
    CREATE INDEX IF NOT EXISTS post_reactions ON reactions(post,kind);
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      target INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      parent INTEGER REFERENCES messages ON DELETE CASCADE, body TEXT NOT NULL, sticker TEXT NOT NULL, at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS threads ON messages(target,parent,id);
    CREATE INDEX IF NOT EXISTS replies ON messages(parent);
    CREATE INDEX IF NOT EXISTS avatar_lookup ON profiles(picture);
    CREATE INDEX IF NOT EXISTS icon_lookup ON circles(icon);
    CREATE INDEX IF NOT EXISTS photo_lookup ON posts(img);
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT, reporter INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      author INTEGER NOT NULL REFERENCES community_users ON DELETE CASCADE,
      type TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL,
      decision TEXT, reviewer INTEGER REFERENCES community_users ON DELETE SET NULL, reviewed INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS open_report ON reports(reporter,type,target) WHERE decision IS NULL;
    CREATE TRIGGER IF NOT EXISTS clear_album AFTER UPDATE OF img ON posts WHEN old.img <> new.img
      BEGIN DELETE FROM reactions WHERE post=old.id AND kind='album'; END;
    `);
    for (const [table, column] of [
      ['profiles', 'picture'],
      ['circles', 'icon'],
      ['posts', 'img'],
    ]) {
      db.exec(`CREATE TRIGGER IF NOT EXISTS ${table}_remove AFTER DELETE ON ${table}
        BEGIN DELETE FROM photos WHERE path=old.${column}; END;
        CREATE TRIGGER IF NOT EXISTS ${table}_replace AFTER UPDATE OF ${column} ON ${table}
        WHEN old.${column} <> new.${column}
        BEGIN DELETE FROM photos WHERE path=old.${column}; END;`);
    }
  });
}

export function fail(code = 'invalid_input', status = 400) {
  throw Object.assign(new Error(code), {
    statusCode: status,
    communityCode: code,
  });
}
export const missing = () => fail('not_found', 404);
export const deny = () => fail('forbidden', 403);
export function integer(value) {
  if (typeof value === 'string' && /^[1-9][0-9]{0,15}$/.test(value))
    value = Number(value);
  if (!Number.isSafeInteger(value) || value < 1) fail();
  return value;
}
export function text(value, max, required = false) {
  if (
    typeof value !== 'string' ||
    value.length > max ||
    !value.isWellFormed() ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value) ||
    (required && !value.trim())
  )
    fail();
  return value.trim();
}

// Every read and mutation uses the same visibility rules, including direct image requests.
// The viewer is a server-authenticated integer, never a request parameter.
export function scope(db, viewer) {
  const id = integer(viewer);
  const visibility = `WITH
    directory AS NOT MATERIALIZED (
      SELECT u.id,u.name,u.handle,p.private,p.picture,p.fields,p.version,
      (u.id=${id} OR p.private=0 OR EXISTS(SELECT 1 FROM follows WHERE uid=${id} AND target=u.id AND accepted=1)) AS visible
      FROM community_users u JOIN profiles p ON u.id=p.uid
      WHERE u.suspended=0 AND NOT EXISTS (SELECT 1 FROM blocks WHERE
        (uid=${id} AND target=u.id) OR (target=${id} AND uid=u.id))
    ),
    visible_users AS NOT MATERIALIZED (SELECT * FROM directory WHERE visible),
    visible_circles AS NOT MATERIALIZED (SELECT c.* FROM circles c JOIN visible_users u ON u.id=c.owner),
    visible_posts AS NOT MATERIALIZED (SELECT p.* FROM posts p JOIN visible_users u ON u.id=p.uid
      WHERE p.circle IS NULL OR EXISTS (SELECT 1 FROM visible_circles WHERE id=p.circle)),
    visible_messages AS NOT MATERIALIZED (
      SELECT m.* FROM messages m JOIN visible_users a ON a.id=m.uid JOIN visible_users b ON b.id=m.target
      WHERE m.parent IS NULL OR EXISTS (SELECT 1 FROM messages t JOIN visible_users v ON v.id=t.uid WHERE t.id=m.parent)
    ) `;
  const query = (sql) => db.prepare(visibility + sql);
  const get = (sql, ...args) => query(sql).get(...args);
  const all = (sql, ...args) => query(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  return { id, db, all, get, run };
}
