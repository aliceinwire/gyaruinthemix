import { Model } from '../public/community/model.js';
import { fail, integer, text } from './community-db.mjs';

const pageSize = 24;
const ids = (rows) => rows.map((r) => r.id);
const strings = (rows) => rows.map((r) => String(r.id));

function feed(ctx, view, id, filter, q, offset) {
  const { id: me, all } = ctx;
  let where = '1',
    params = [];
  if (view === 'home') {
    if (filter === 'following') {
      where =
        'p.uid IN (SELECT target FROM follows WHERE uid=? AND accepted=1)';
      params = [me];
    } else if (filter === 'joined') {
      where = 'p.circle IN (SELECT circle FROM members WHERE uid=?)';
      params = [me];
    }
  } else if (view === 'saved' || view === 'likes') {
    where = 'p.id IN (SELECT post FROM reactions WHERE uid=? AND kind=?)';
    params = [me, view === 'likes' ? 'like' : 'save'];
  } else if (view === 'tag') {
    where =
      'EXISTS (SELECT 1 FROM json_each(p.tags) WHERE normalized(value)=?)';
    params = [Model.norm(id)];
  } else if (view === 'search' && q) {
    where =
      'instr(normalized(p.body),?) OR EXISTS (SELECT 1 FROM json_each(p.tags) WHERE instr(normalized(value),?))';
    params = [q, q];
  } else if (['user', 'circle', 'post'].includes(view)) {
    where = { user: 'p.uid=?', circle: 'p.circle=?', post: 'p.id=?' }[view];
    params = [id];
  } else return [];
  const posts = all(
    `SELECT p.id,p.uid,p.body,p.tags,p.img,p.at,p.version,coalesce(p.circle,'') circle,
    (SELECT count(*) FROM reactions r JOIN visible_users u ON u.id=r.uid WHERE r.post=p.id AND r.kind='like') hearts,
    EXISTS(SELECT 1 FROM reactions WHERE uid=? AND kind='like' AND post=p.id) liked,
    EXISTS(SELECT 1 FROM reactions WHERE uid=? AND kind='save' AND post=p.id) saved
    FROM visible_posts p WHERE ` +
      where +
      ' ORDER BY p.id DESC LIMIT ? OFFSET ?',
    me,
    me,
    ...params,
    pageSize + 1,
    offset,
  );
  const comments = all(
    `SELECT c.id,c.post,c.uid,c.body FROM comments c JOIN visible_users u ON c.uid=u.id
    WHERE post IN (SELECT value FROM json_each(?)) ORDER BY c.id`,
    JSON.stringify(ids(posts)),
  );
  const byPost = new Map();
  for (const { post, id, uid, body } of comments) {
    if (!byPost.has(post)) byPost.set(post, []);
    byPost.get(post).push({ id: String(id), uid, body });
  }
  return posts.map((p) => ({
    ...p,
    id: String(p.id),
    liked: !!p.liked,
    saved: !!p.saved,
    tags: JSON.parse(p.tags),
    comments: byPost.get(p.id) || [],
  }));
}

function readAccount({ id, all, get }, moderator) {
  const { tracks, unread } = get(
    'SELECT tracks,unread FROM profiles WHERE uid=?',
    id,
  );
  const outgoing = all(
    'SELECT u.id,f.accepted FROM follows f JOIN directory u ON u.id=f.target WHERE f.uid=?',
    id,
  );
  const incoming = all(
    'SELECT u.id,u.name,u.handle,f.accepted FROM follows f JOIN directory u ON u.id=f.uid WHERE f.target=?',
    id,
  );
  return {
    leaveTracks: !!tracks,
    read: !unread,
    moderator,
    postCount: get('SELECT count(*) n FROM visible_posts WHERE uid=?', id).n,
    following: ids(outgoing.filter((u) => u.accepted)),
    pending: ids(outgoing.filter((u) => !u.accepted)),
    followers: ids(incoming.filter((u) => u.accepted)),
    requests: incoming
      .filter((u) => !u.accepted)
      .map(({ id, handle, name }) => ({ id, handle, name })),
    blocks: all(
      'SELECT u.id,u.name,u.handle FROM community_users u JOIN blocks b ON u.id=b.target WHERE b.uid=?',
      id,
    ),
    joined: ids(
      all(
        'SELECT c.id FROM visible_circles c JOIN members m ON c.id=m.circle WHERE m.uid=?',
        id,
      ),
    ),
    album: strings(
      all(
        "SELECT p.id FROM visible_posts p JOIN reactions r ON r.post=p.id WHERE r.uid=? AND r.kind='album' ORDER BY r.id DESC",
        id,
      ),
    ),
  };
}

function guestbook({ all }, id, offset, thread) {
  const entries = all(
    `SELECT m.id,m.uid AS "from",m.target AS "to",m.at,m.sticker,m.body FROM visible_messages m
    WHERE m.target=? AND m.parent IS NULL ORDER BY m.id=? DESC,coalesce((SELECT max(id) FROM visible_messages WHERE parent=m.id),m.id) DESC LIMIT ? OFFSET ?`,
    id,
    thread,
    pageSize + 1,
    offset,
  );
  const replies = all(
    `SELECT id,uid AS "from",target AS "to",at,sticker,body,parent FROM visible_messages
    WHERE parent IN (SELECT value FROM json_each(?)) ORDER BY id`,
    JSON.stringify(ids(entries)),
  );
  return entries.map((m) => ({
    ...m,
    id: String(m.id),
    replies: replies
      .filter((r) => r.parent === m.id)
      .map((r) => ({ ...r, id: String(r.id) })),
  }));
}

function notifications({ all, id }) {
  return all(
    `SELECT c.uid,c.body,c.at,cast(c.post AS TEXT) post,NULL AS "to",NULL thread FROM comments c
      JOIN visible_users u ON u.id=c.uid JOIN visible_posts p ON p.id=c.post WHERE p.uid=? AND c.uid<>?
    UNION ALL
    SELECT m.uid,m.body,m.at,NULL,m.target,cast(coalesce(m.parent,m.id) AS TEXT) FROM visible_messages m
      WHERE m.uid<>? AND (m.target=? OR m.parent IN (SELECT id FROM messages WHERE uid=?))
    ORDER BY at DESC LIMIT 30`,
    id,
    id,
    id,
    id,
    id,
  );
}

export function readState(ctx, query, moderator) {
  const { id: me, all, get } = ctx;
  const { view = 'home', filter = '', tab = '' } = query;
  const id =
    view === 'user' || view === 'post'
      ? integer(query.id)
      : text(query.id ?? '', 100);
  const q = Model.norm(text(query.q ?? '', 80)).replace(/^#/, '');
  const page = query.page ? integer(query.page) : 1;
  if (
    page > 1000000 ||
    ![
      'home',
      'post',
      'user',
      'circle',
      'circles',
      'search',
      'tag',
      'likes',
      'saved',
      'visits',
    ].includes(view)
  )
    fail();
  const offset = (page - 1) * pageSize;
  const account = readAccount(ctx, moderator);
  const notices = notifications(ctx);
  const profileId = view === 'user' ? id : null;
  const accessible =
    profileId && get('SELECT 1 FROM visible_users WHERE id=?', id);
  const posts = feed(ctx, view, id, filter, q, offset);
  const book = accessible
    ? guestbook(
        ctx,
        id,
        tab === 'book' ? offset : 0,
        query.thread ? integer(query.thread) : 0,
      )
    : [];
  const album = accessible
    ? all(
        `SELECT cast(p.id AS TEXT) id,p.uid,p.img FROM visible_posts p
      JOIN reactions r ON r.post=p.id WHERE r.uid=? AND r.kind='album' ORDER BY r.id DESC`,
        id,
      )
    : [];
  const picks =
    profileId === me && tab === 'album'
      ? all(
          `SELECT cast(p.id AS TEXT) id,p.uid,p.img FROM visible_posts p
    WHERE p.img<>'' AND NOT EXISTS (SELECT 1 FROM reactions r WHERE r.uid=? AND r.post=p.id AND r.kind='album')
    ORDER BY p.id DESC LIMIT 48`,
          me,
        )
      : [];
  const visits =
    view === 'visits'
      ? all(
          `SELECT v.uid AS "from",v.target AS "to",v.at FROM visits v
    JOIN visible_users a ON a.id=v.uid JOIN visible_users b ON b.id=v.target WHERE v.uid=? OR v.target=? ORDER BY v.at DESC LIMIT 200`,
          me,
          me,
        )
      : all(
          'SELECT v.uid AS "from",v.target AS "to",v.at FROM visits v JOIN visible_users a ON a.id=v.uid WHERE v.target=? ORDER BY v.at DESC LIMIT 4',
          me,
        );
  const profileGroups = accessible
    ? ids(
        all(
          'SELECT c.id FROM visible_circles c JOIN members m ON c.id=m.circle WHERE uid=?',
          id,
        ),
      )
    : [];

  const people =
    view === 'search'
      ? ids(
          all(
            `SELECT id FROM directory WHERE id<>? AND instr(normalized(name || ' @' || handle ||
    CASE WHEN visible THEN ' ' || coalesce(json_extract(fields,'$.style'),'') || ' ' || coalesce(json_extract(fields,'$.area'),'') ELSE '' END),?) ORDER BY id DESC LIMIT ? OFFSET ?`,
            me,
            q,
            pageSize + 1,
            offset,
          ),
        )
      : [];
  const browse = view === 'circles' || (view === 'search' && q);
  const groupIds = ids(
    all(
      `SELECT id FROM visible_circles WHERE instr(normalized(name || ' ' || description),?)
    AND (?<>'mine' OR owner=?) AND (?<>'joined' OR id IN (SELECT circle FROM members WHERE uid=?))
    ORDER BY name,id LIMIT ? OFFSET ?`,
      browse ? q : '',
      view === 'circles' ? filter : '',
      me,
      view === 'circles' ? filter : '',
      me,
      browse ? pageSize + 1 : 4,
      browse ? offset : 0,
    ),
  );

  const more =
    view === 'user' && tab === 'book'
      ? book.length > pageSize
      : posts.length > pageSize ||
        people.length > pageSize ||
        groupIds.length > pageSize;
  for (const list of [posts, people, groupIds, book])
    if (list.length > pageSize) list.pop();
  const wantCircles = new Set([
    ...account.joined,
    ...groupIds,
    ...profileGroups,
    ...posts.map((p) => p.circle),
  ]);
  if (view === 'circle') wantCircles.add(id);
  const circles = all(
    `SELECT c.id,c.name,c.description,c.owner,c.theme,c.icon,c.version,
    (SELECT count(*) FROM members m JOIN visible_users u ON u.id=m.uid WHERE m.circle=c.id) size
    FROM visible_circles c WHERE c.id IN (SELECT value FROM json_each(?)) ORDER BY size DESC,c.name`,
    JSON.stringify([...wantCircles]),
  );
  const wanted = new Set([
    me,
    ...people,
    ...account.following,
    ...account.followers,
    ...notices.map((n) => n.uid),
  ]);
  if (profileId) wanted.add(profileId);
  for (const c of circles) {
    c.members =
      view === 'circle' && id === c.id
        ? ids(
            all(
              'SELECT u.id FROM members m JOIN visible_users u ON m.uid=u.id WHERE m.circle=? ORDER BY u.id=? DESC,u.id',
              c.id,
              c.owner,
            ),
          )
        : [];
    wanted.add(c.owner);
    for (const uid of c.members) wanted.add(uid);
  }
  for (const p of posts) {
    wanted.add(p.uid);
    for (const c of p.comments) wanted.add(c.uid);
  }
  for (const p of [...album, ...picks]) wanted.add(p.uid);
  for (const entry of book) {
    wanted.add(entry.from);
    for (const reply of entry.replies) wanted.add(reply.from);
  }
  for (const v of visits) {
    wanted.add(v.from);
    wanted.add(v.to);
  }
  const users = {};
  for (const user of all(
    'SELECT id,name,handle,private,picture,version,visible, CASE WHEN id IN (?,?) THEN fields ELSE NULL END fields FROM directory WHERE id IN (SELECT value FROM json_each(?))',
    me,
    profileId,
    JSON.stringify([...wanted]),
  )) {
    const { id, name, handle, visible, fields, picture, version } = user;
    users[id] = {
      id,
      name,
      handle,
      private: !!user.private,
      locked: !visible,
      theme: 'pink',
      sticker: 'flower',
      extra: [],
      bio: '',
      ...(visible
        ? { ...(fields ? JSON.parse(fields) : {}), picture, version }
        : { picture: Model.photo('flower') }),
    };
  }
  return {
    current: me,
    users,
    account,
    profileId,
    profileGroups,
    album,
    picks,
    book,
    visits,
    posts,
    circles,
    people,
    groupIds,
    notifications: notices,
    more,
  };
}
