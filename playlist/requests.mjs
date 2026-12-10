import { existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

const inbox = '/var/lib/playlist/requests.sqlite';
const endpoint = '/api/playlist-requests';

function parseRequest(body) {
  const fields = new URLSearchParams(body);
  const [title, artist, link, reason] = [
    'title',
    'artist',
    'url',
    'reason',
  ].map((name) => (fields.get(name) || '').trim());
  const url = URL.parse(link);
  if (
    !title ||
    title.length > 160 ||
    !artist ||
    artist.length > 160 ||
    link.length > 1500 ||
    url?.protocol !== 'https:' ||
    url.username ||
    url.password ||
    (reason && !['artist', 'theme', 'both'].includes(reason))
  )
    return null;
  return {
    title,
    artist,
    url: url.href,
    reason: reason || 'general',
    en: fields.get('locale') === 'en',
  };
}

export function requestServer({
  filename = inbox,
  origin = 'https://gyaruinthemix.com',
} = {}) {
  let db;
  function save({ artist, title, url, reason }) {
    if (!db) {
      db = new DatabaseSync(filename);
      try {
        db.exec(`CREATE TABLE IF NOT EXISTS requests (
          id INTEGER PRIMARY KEY, received TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          artist TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, reason TEXT NOT NULL,
          UNIQUE(artist, title, url, reason)
        )`);
      } catch (error) {
        db.close();
        db = undefined;
        throw error;
      }
    }
    db.prepare(
      'INSERT INTO requests (artist,title,url,reason) VALUES (?,?,?,?) ON CONFLICT DO NOTHING',
    ).run(artist, title, url, reason);
  }
  const server = createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const stop = (code) =>
        res
          .writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' })
          .end(`Request could not be accepted (${code})`);
      if (req.url !== endpoint) return stop(404);
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return stop(405);
      }
      // Native form navigation under the site's no-referrer policy can send a null Origin.
      const privateNavigation =
        req.headers.origin === 'null' &&
        req.headers['sec-fetch-site'] === 'same-origin';
      if (req.headers.origin !== origin && !privateNavigation) return stop(403);
      if (
        req.headers['content-type']?.split(';')[0].trim() !==
        'application/x-www-form-urlencoded'
      )
        return stop(415);
      try {
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 16384) return stop(413);
          chunks.push(chunk);
        }
        const song = parseRequest(Buffer.concat(chunks).toString());
        if (!song) return stop(400);
        save(song);
        if (req.headers.accept === 'application/json')
          return res
            .writeHead(201, { 'Content-Type': 'application/json' })
            .end('{"received":true}');
        const path = song.en ? '/en/playlist/' : '/playlist/';
        const message = song.en
          ? 'Thanks for your song request!'
          : 'リクエストありがとう！';
        const back = song.en ? 'Back to the playlist' : 'プレイリストに戻る';
        res
          .writeHead(201, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(
            `<!doctype html><html lang="${song.en ? 'en' : 'ja'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${message}</title><main><h1>${message}</h1><a href="${path}">${back}</a></main></html>`,
          );
      } catch {
        stop(503);
      }
    },
  );
  server.on('close', () => db?.close());
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv[2] === 'list') {
    if (!existsSync(inbox)) process.exit(0);
    const db = new DatabaseSync(inbox, { readOnly: true });
    for (const song of db
      .prepare(
        'SELECT received, artist, title, url, reason FROM requests ORDER BY id DESC',
      )
      .iterate())
      console.log(JSON.stringify(song));
    db.close();
  } else {
    process.umask(0o077);
    let options = {};
    if (process.argv[2] === '--dev') {
      mkdirSync('.cache/playlist', { recursive: true });
      options = {
        filename: '.cache/playlist/requests.sqlite',
        origin: process.env.SITE_URL || 'http://localhost:4321',
      };
    }
    requestServer(options).listen(3032, '127.0.0.1');
  }
}
