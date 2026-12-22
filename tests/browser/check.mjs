// Offline UI integration checks. Never contact Stripe, YouTube, or a live API.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  episodeList,
  fillPodcastSlot,
  latestLink,
} from '../../src/data/podcast-view.mjs';
import { checkProductDetails } from './product-details.mjs';
import { releaseVersion } from '../../src/data/release.mjs';

const podcastConfiguration = JSON.parse(
  await readFile(new URL('../../config/podcast.json', import.meta.url), 'utf8'),
);

const repo = fileURLToPath(new URL('../../', import.meta.url));
const dist = resolve(repo, 'dist');
const mode = process.env.CHECKOUT_MODE || 'payment_links';
assert.ok(['payment_links', 'api'].includes(mode), 'Unknown CHECKOUT_MODE');
const out = resolve(repo, 'artifacts/browser', mode);
await mkdir(out, { recursive: true });
const origin = 'http://127.0.0.1:4331';
const widths = [320, 375, 768, 960, 1440];
const publicPaths = [
  '/',
  '/about/',
  '/music/',
  '/podcast/',
  '/playlist/',
  '/live/',
  '/news/',
  '/fanclub/',
  '/shop/',
  '/contact/',
  '/legal/',
  '/privacy/',
];
const otherPaths = [
  '/streaming-guidelines/',
  '/shop/success/',
  '/shop/cancel/',
];
const paths = [...publicPaths, ...otherPaths];
const report = {
  mode,
  started: new Date().toISOString(),
  checks: [],
  failures: [],
  pageErrors: [],
  externalRequests: [],
  screenshots: [],
};
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
};
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, origin).pathname);
    const target = resolve(dist, '.' + pathname);
    if (target !== dist && !target.startsWith(dist + sep)) {
      response.writeHead(403).end();
      return;
    }
    let file = target;
    try {
      if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    } catch {
      /* 404 below */
    }
    const data = await readFile(file);
    response
      .writeHead(200, {
        'Content-Type': mime[extname(file)] || 'application/octet-stream',
      })
      .end(data);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});
await new Promise((accept, reject) => {
  server.once('error', reject);
  server.listen(4331, '127.0.0.1', accept);
});
let browser;
function check(condition, label, detail) {
  const entry = {
    label,
    passed: Boolean(condition),
    ...(detail === undefined ? {} : { detail }),
  };
  report.checks.push(entry);
  if (!condition) {
    report.failures.push(entry);
    console.error('FAIL:', label, detail || '');
  }
}
async function scenario(label, action, page) {
  try {
    await action();
  } catch (error) {
    check(false, label, error.stack);
    if (page && !page.isClosed())
      await screenshot(page, 'FAIL-' + label).catch(() => {});
  }
}
async function screenshot(page, name) {
  const file = name.replace(/[^a-zA-Z0-9_-]/g, '-') + '.png';
  const modalOpen = (await page.locator('dialog[open]').count()) > 0;
  if (!modalOpen) {
    const position = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    // Full-page capture alone does not trigger below-fold lazy images. Scroll
    // each visible image into view and decode it before reviewing the pixels.
    for (const img of await page.locator('img[src]').all()) {
      if (!(await img.isVisible())) continue;
      await img.scrollIntoViewIfNeeded();
      try {
        await img.evaluate((image) => image.decode());
      } catch (error) {
        check(false, name + ' screenshot image loads', {
          src: await img.getAttribute('src'),
          error: error.message,
        });
      }
    }
    await page.evaluate(({ x, y }) => window.scrollTo(x, y), position);
  }
  await page.evaluate(() => document.fonts.ready);
  // A modal is viewport-bound; do not append a misleading, un-dimmed document
  // beneath it in a full-page screenshot.
  await page.screenshot({ path: resolve(out, file), fullPage: !modalOpen });
  report.screenshots.push(file);
}
const definitions = JSON.parse(
  await readFile(resolve(repo, 'config/products.json'), 'utf8'),
);
const catalog = (enabled = false) => ({
  mode: 'test',
  salesEnabled: enabled,
  version: 'offline-browser-fixture-v1',
  products: definitions.map((p) => ({
    ...p,
    availability: enabled ? 'available' : 'coming_soon',
    amount: enabled ? 800 : null,
  })),
  shipping: enabled ? { amount: 500, country: 'JP' } : null,
});
// Every request is intercepted: static files are local; APIs and media are fixtures.
async function context(options = {}, fixture = {}) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', ...options });
  ctx.setDefaultTimeout(8000);
  ctx.setDefaultNavigationTimeout(15000);
  await ctx.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) {
      report.externalRequests.push(url.href);
      if (url.origin === 'https://www.youtube-nocookie.com') {
        await route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><html><head><title>Offline video fixture</title></head><body>Offline player fixture</body></html>',
        });
      } else {
        check(false, 'Unexpected external request was blocked', url.href);
        await route.abort();
      }
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const en = request.headers()['x-shop-locale'] === 'en';
      if (url.pathname.endsWith('/catalog')) {
        if (fixture.catalogFailure) {
          await route.fulfill({
            status: 503,
            json: { error: 'Offline fixture unavailable' },
          });
          return;
        }
        await route.fulfill({
          json: catalog(Boolean(fixture.enabled)),
        });
      } else if (url.pathname.endsWith('/checkout')) {
        fixture.checkoutRequests?.push({
          headers: request.headers(),
          body: request.postDataJSON(),
        });
        await route.fulfill({
          status: 503,
          json: {
            error: en
              ? 'Checkout could not be opened. Please wait a moment and try again.'
              : '決済ページを開けませんでした。少し待ってから、もう一度お試しください。',
          },
        });
      } else {
        await route.fulfill({
          status: 404,
          json: { error: en ? 'Not found.' : '見つかりません。' },
        });
      }
      return;
    }
    await route.continue();
  });
  ctx.on('page', (page) =>
    page.on('pageerror', (error) =>
      report.pageErrors.push({ url: page.url(), error: error.message }),
    ),
  );
  return ctx;
}
async function checkPodcastPlayback(page) {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x00]); // Silent 128 kbps MPEG-1 Layer III frame.
  const mp3 = Buffer.concat(Array(400).fill(frame));
  const episodes = ['first', 'second'].map((id) => {
    const url = `https://gyaruinthemix.com/podcast/audio/${id}.mp3`;
    return {
      id,
      title: id,
      date: '2026-11-06',
      url,
      audio: { url, type: 'audio/mpeg', length: mp3.length },
    };
  });
  const template = await readFile(resolve(dist, 'podcast/index.html'), 'utf8');
  const latest = fillPodcastSlot(
    template,
    'latest',
    latestLink(episodes[0], 'ja'),
  );
  const html = fillPodcastSlot(latest, 'list', episodeList(episodes, 'ja'));
  let requests = 0;
  await page.route(origin + '/podcast/', (route) =>
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }),
  );
  await page.route(origin + '/podcast/play/*/mp3', (route) => {
    requests++;
    return route.fulfill({ contentType: 'audio/mpeg', body: mp3 });
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(origin + '/podcast/', { waitUntil: 'networkidle' });
  const players = page.locator('audio[controls]');
  assert.equal(await players.count(), 2);
  assert.equal(
    await players.first().getAttribute('controlslist'),
    'nodownload',
  );
  assert.equal(await page.locator('a[href*="/podcast/audio/"]').count(), 0);
  assert.ok(
    await players
      .first()
      .evaluate(
        (audio) =>
          !audio.dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
          ),
      ),
  );
  assert.equal(requests, 0);
  await page.getByRole('link', { name: '最新エピソードを聴く' }).click();
  await page.waitForFunction(
    () => document.querySelector('audio').currentTime > 0,
  );
  assert.equal(page.url(), origin + '/podcast/#episode-first');
  await players.first().evaluate((audio) => {
    audio.currentTime = 2;
  });
  await page.waitForFunction(
    () => document.querySelector('audio').currentTime >= 2,
  );
  await players.nth(1).evaluate((audio) => audio.play());
  await page.waitForFunction(() => {
    const [first, second] = document.querySelectorAll('audio');
    return first.paused && !second.paused && second.currentTime > 0;
  });
  assert.ok(requests >= 2);
}

async function overflow(page, label) {
  const data = await page.evaluate(() => ({
    width: innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    elements: [
      ...document.querySelectorAll('main *,header *,footer *, .topline *'),
    ]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && (r.right > innerWidth + 1 || r.left < -1);
      })
      .slice(0, 12)
      .map((e) => ({
        tag: e.tagName,
        class: e.className,
        text: e.textContent.trim().slice(0, 90),
        left: e.getBoundingClientRect().left,
        right: e.getBoundingClientRect().right,
      })),
  }));
  check(
    data.document <= data.width + 1 && data.body <= data.width + 1,
    label + ' no horizontal overflow',
    data,
  );
  if (data.document > data.width + 1 || data.body > data.width + 1)
    await screenshot(page, 'overflow-' + label);
}
async function inspect(page, pathname, width) {
  await page.setViewportSize({ width, height: 900 });
  const response = await page.goto(origin + pathname, {
    waitUntil: 'networkidle',
  });
  const label = pathname + ' at ' + width;
  check(response.ok(), label + ' response', response.status());
  await overflow(page, label);
  const release = page.locator('footer small [data-release-version]');
  check(
    (await release.count()) === 1 &&
      (await release.isVisible()) &&
      (await release.getAttribute('data-release-version')) === releaseVersion &&
      (await release.textContent()).includes(`v${releaseVersion}`),
    label + ' release version beside footer credits',
  );
  if (['/', '/en/'].includes(pathname)) {
    if (width === 375) {
      const cover = page.locator('[data-cover-photo]');
      await cover.click();
      const full = page.locator('#photo-full');
      await full.evaluate((img) => img.decode());
      check(
        (await full.getAttribute('alt')) ===
          (await cover.locator('img').getAttribute('alt')),
        label + ' cover opens matching photo',
      );
      const swipe = async (x, y) =>
        full.evaluate(
          (img, { x, y }) => {
            const point = (clientX, clientY) =>
              new Touch({ identifier: 1, target: img, clientX, clientY });
            img.dispatchEvent(
              new TouchEvent('touchstart', { touches: [point(170, 140)] }),
            );
            img.dispatchEvent(
              new TouchEvent('touchend', { changedTouches: [point(x, y)] }),
            );
          },
          { x, y },
        );
      const initial = await full.getAttribute('src');
      await swipe(155, 40);
      check(
        (await full.getAttribute('src')) === initial,
        label + ' vertical scroll keeps photo',
      );
      await swipe(60, 148);
      check(
        (await full.getAttribute('src')) !== initial,
        label + ' swipe left advances',
      );
      await swipe(260, 148);
      check(
        (await full.getAttribute('src')) === initial,
        label + ' swipe right returns',
      );
      await page.keyboard.press('Escape');
      check(
        await cover.evaluate((e) => e === document.activeElement),
        label + ' focus returns to cover',
      );
    }
    const names = await page.locator('.unit-hero .duo-names').boundingBox();
    const heart = await page.locator('.chrome-heart').boundingBox();
    check(
      names.x + names.width <= heart.x || names.y + names.height <= heart.y,
      label + ' decorative heart clears the names',
      { names, heart },
    );
  }
  if (width > 760 && ['/', '/en/'].includes(pathname)) {
    const geometry = await page.evaluate(() => ({
      logoTop: document.querySelector('.hero-brand').getBoundingClientRect()
        .top,
      contactBottom: document
        .querySelector('.hero-contact-links')
        .getBoundingClientRect().bottom,
    }));
    const separated = geometry.logoTop >= geometry.contactBottom + 8;
    check(
      separated,
      label + ' hero logo clears contact links by 8px',
      geometry,
    );
    if (!separated) await screenshot(page, 'hero-overlap-' + label);
  }
  const en = pathname.startsWith('/en/');
  if (['/shop/'].includes(pathname.replace(/^\/en/, ''))) {
    await checkProductDetails(page, {
      en,
      staticStock: mode === 'payment_links',
    });
  }
  check(
    (await page.locator('html').getAttribute('lang')) === (en ? 'en' : 'ja'),
    label + ' document language',
  );
  if (width === 320) {
    const data = await page.evaluate(() => ({
      title: document.title,
      h1: document.querySelectorAll('h1').length,
      description: document.querySelector('meta[name=description]')?.content,
      canonical: document.querySelector('link[rel=canonical]')?.href,
      robots: document.querySelector('meta[name=robots]')?.content,
      alternates: [
        ...document.querySelectorAll('link[rel=alternate][hreflang]'),
      ].map((a) => [a.hreflang, a.href]),
      feeds: [
        ...document.querySelectorAll(
          'link[rel=alternate][type="application/rss+xml"]',
        ),
      ].map((a) => a.href),
      localLinks: [
        ...document.querySelectorAll('a[href^="/"]:not([data-language-link])'),
      ]
        .map((a) => a.getAttribute('href'))
        // Original-image fallbacks are shared assets, not localized page routes.
        .filter((href) => !href.startsWith('/assets/')),
      brokenImages: [...document.images]
        .filter((i) => i.complete && i.currentSrc && !i.naturalWidth)
        .map((i) => i.currentSrc),
    }));
    check(
      data.h1 === 1 && data.title && data.description,
      label + ' page identity',
      data,
    );
    const base = pathname.replace(/^\/en/, '') || '/';
    if (['/', '/about/', '/contact/', '/podcast/'].includes(base)) {
      const roles = en
        ? 'DJs, creators and entertainers'
        : 'DJ・クリエイター・マルチタレント';
      check(
        (await page.locator('main').innerText()).includes(roles),
        label + ' shows all artist roles in the page content',
      );
      const names = page.locator('main .duo-names');
      const byline = en ? 'DJ Arinee × DJ Chana' : 'DJありねぇ × DJちゃな';
      check(
        (await names.isVisible()) && (await names.innerText()) === byline,
        label + ' introduces the duo by name',
      );
      if (base === '/about/' || base === '/podcast/') {
        const intro = page.locator(
          base === '/about/' ? '.about-copy' : '.podcast-hosts',
        );
        const text = await intro.innerText();
        const share = await page
          .locator('meta[property="og:description"]')
          .getAttribute('content');
        check(
          !/ボケ|ツッコミ|\b(?:boke|tsukkomi)\b/i.test(
            [text, data.description, share].join(' '),
          ),
          label + ' keeps comedy labels out of the introduction and previews',
        );
        const phrase = en
          ? 'easy banter between Chana and Arinee'
          : 'ちゃなとありねぇの自然な掛け合いも、ふたりの魅力のひとつ';
        check(
          text.includes(phrase) === (base === '/about/'),
          label + ' reserves the line about their banter for the profile',
        );
      }
      if (base === '/' || base === '/about/') {
        const share = page.locator('meta[property="og:description"]');
        check(
          data.description.includes(roles) &&
            (await share.getAttribute('content')) === data.description,
          label + ' includes the artist roles in search and share descriptions',
        );
        const intro = page.locator(
          base === '/' ? '.unit-hero-copy' : '.about-copy',
        );
        const podcast = en ? '/en/podcast/' : '/podcast/';
        check(
          await intro.locator(`a[href="${podcast}"]`).isVisible(),
          label + ' links directly to the localized podcast',
        );
      }
    }
    if (publicPaths.includes(base)) {
      check(
        data.canonical === 'https://gyaruinthemix.com' + pathname &&
          data.robots === 'noarchive',
        label + ' canonical/indexability',
        data.canonical,
      );
      const expected = [
        ['ja', 'https://gyaruinthemix.com' + base],
        ['en', 'https://gyaruinthemix.com/en' + base],
        ['x-default', 'https://gyaruinthemix.com' + base],
      ];
      check(
        JSON.stringify(data.alternates) === JSON.stringify(expected),
        label + ' reciprocal alternates',
        data.alternates,
      );
    } else check(/noindex/.test(data.robots || ''), label + ' noindex');
    if (base === '/podcast/') {
      const feed = 'https://gyaruinthemix.com/podcast/rss.xml';
      check(
        data.feeds.length === 1 && data.feeds[0] === feed,
        label + ' podcast RSS discovery',
        data.feeds,
      );
      const chooser = page.locator('.podcast-subscribe');
      const summary = chooser.locator('summary');
      const rawFeed = chooser.locator(
        `a[type="application/rss+xml"][href="${feed}"]`,
      );
      check(!(await rawFeed.isVisible()), label + ' RSS choices start closed');
      await summary.press('Enter');
      check(
        page.url() === origin + pathname &&
          (await rawFeed.isVisible()) &&
          (await chooser.locator('input[readonly]').inputValue()) === feed,
        label + ' RSS chooser opens in place with the canonical feed',
      );
      check(
        (await chooser
          .getByRole('link', { name: 'Apple Podcasts', exact: true })
          .count()) === 0,
        label + ' RSS app choices do not duplicate Apple Podcasts',
      );
      const apple = page
        .locator('.podcast-listen > nav > a')
        .filter({ hasText: 'Apple Podcasts' });
      check(
        (await apple.count()) === 1 &&
          (await apple.isVisible()) &&
          (await apple.getAttribute('href')) ===
            podcastConfiguration.platforms.applePodcasts,
        label +
          ' Apple Podcasts remains available through its direct show link',
      );
      const pocket = await chooser
        .getByRole('link', { name: 'Pocket Casts' })
        .getAttribute('href');
      const antenna = await chooser
        .getByRole('link', { name: 'AntennaPod' })
        .getAttribute('href');
      check(
        (await chooser.locator('a[href^="pcast:"]').count()) === 0 &&
          pocket ===
            'https://pocketcasts.com/follow/' + encodeURIComponent(feed) &&
          new URL(antenna).searchParams.get('url') === feed,
        label + ' podcast app choices carry this show’s feed',
      );
      await overflow(page, label + ' open RSS chooser');
      await summary.press('Enter');
    }
    if (en) {
      const unexpected = data.localLinks.filter(
        (href) => !href.startsWith('/en/') && href !== '/game/?lang=en',
      );
      check(
        unexpected.length === 0,
        label + ' English local navigation',
        unexpected,
      );
    }
    check(
      !data.brokenImages.length,
      label + ' loaded images',
      data.brokenImages,
    );
  }
  if (
    [375, 1440].includes(width) &&
    ['/en/', '/en/fanclub/', '/en/shop/', '/podcast/', '/en/podcast/'].includes(
      pathname,
    )
  )
    await screenshot(page, label);
  if (width <= 900) {
    const menu = page.locator('.mobile-menu');
    await menu.locator('summary').click();
    check(await menu.locator('nav').isVisible(), label + ' mobile menu opens');
    await overflow(page, label + ' open menu');
    await menu.locator('summary').click();
    check(
      (await menu.getAttribute('open')) === null,
      label + ' mobile menu closes',
    );
  } else
    check(
      await page.locator('.desktop-navigation').isVisible(),
      label + ' desktop navigation visible',
    );
}
async function artistInteractions(page, prefix, width) {
  const label = (prefix || 'ja') + ' at ' + width;
  await page.setViewportSize({ width, height: 900 });
  await page.goto(origin + prefix + '/fanclub/', { waitUntil: 'networkidle' });
  const photos = page.locator('[data-photo]');
  const winter = page.locator('#photos [data-photo]');
  const archive = page.locator('#archive [data-photo]');
  check(
    (await winter.count()) === 10 && (await archive.count()) === 7,
    label + ' winter photos and archive',
  );
  const verifyPhoto = async (group, index) => {
    const target = group.nth(index);
    const full = page.locator('#photo-full');
    await full.evaluate((img) => img.decode());
    check(
      (await full.evaluate((img) => img.src)) ===
        (await target.evaluate((link) => link.href)) &&
        (await full.getAttribute('alt')) ===
          (await target.locator('img').getAttribute('alt')) &&
        (await page.locator('#photo-caption').textContent()) ===
          (await target.getAttribute('data-caption')) &&
        (await page.locator('#photo-position').textContent()) ===
          `${index + 1} / ${await group.count()}`,
      label + ' selected photo and caption ' + index,
    );
  };
  for (let i = 0; i < 3; i++) {
    const photo = photos.nth(i % (await photos.count()));
    await photo.click();
    check(
      await page.locator('#photo-dialog').evaluate((d) => d.open),
      label + ' photo opens ' + i,
    );
    check(
      (await page.locator('#photo-full').getAttribute('alt')) ===
        (await photo.locator('img').getAttribute('alt')),
      label + ' full photo alt ' + i,
    );
    await page.locator('#photo-full').evaluate((img) => img.decode());
    check(
      await page.locator('#photo-full').evaluate((img) => img.naturalWidth > 0),
      label + ' full image loads ' + i,
    );
    await overflow(page, label + ' photo dialog');
    if (i === 0) {
      await page.keyboard.press('ArrowLeft');
      await verifyPhoto(winter, 9);
      await page.locator('[data-photo-next]').click();
      await verifyPhoto(winter, 0);
      await page.keyboard.press('ArrowRight');
      await verifyPhoto(winter, 1);
    }
    if (i === 1) {
      await page.keyboard.press('Tab');
      check(
        await page
          .locator('#photo-dialog')
          .evaluate(
            (d) =>
              d.contains(document.activeElement) ||
              document.activeElement === document.body,
          ),
        label + ' modal does not focus a background control',
      );
      await page.keyboard.press('Escape');
    } else await page.locator('[data-photo-close]').click();
    check(
      !(await page.locator('#photo-dialog').evaluate((d) => d.open)),
      label + ' photo closes ' + i,
    );
    check(
      await photo.evaluate((e) => e === document.activeElement),
      label + ' photo focus restored ' + i,
    );
  }
  await archive.first().click();
  await page.locator('[data-photo-prev]').click();
  await verifyPhoto(archive, 6);
  await page.keyboard.press('Escape');
  const faq = page.locator('.club-faq details').first();
  await faq.locator('summary').click();
  check((await faq.getAttribute('open')) !== null, label + ' FAQ expands');
  await faq.locator('summary').click();
  if (width <= 900) {
    await page.locator('.mobile-menu summary').press('Enter');
    await page.locator(`.mobile-menu a[href="${prefix}/music/"]`).click();
  } else {
    await page
      .locator(`.desktop-navigation a[href="${prefix}/music/"]`)
      .click();
  }
  await page.waitForURL(origin + prefix + '/music/');
  await page.goBack({ waitUntil: 'networkidle' });
  check(
    new URL(page.url()).pathname === prefix + '/fanclub/',
    label + ' Back restores fan page',
  );
  check(
    !(await page.locator('#photo-dialog').evaluate((d) => d.open)),
    label + ' Back does not reopen dismissed gallery',
  );
  await page.goForward({ waitUntil: 'networkidle' });
  await page.waitForURL(origin + prefix + '/music/');
  check(
    (await page.locator('iframe').count()) === 0,
    label + ' player lazy before opt-in',
  );
  const card = page.locator('[data-music-video]').first();
  check(
    (await card.locator('h3').textContent()) === 'オーリトーリ' &&
      (await card.locator('p').textContent()).includes('おーりとーりギャル') &&
      (await card.locator('a.text-link').getAttribute('href')) ===
        'https://www.youtube.com/watch?v=gsMH5iENNuM',
    label + ' earlier video retains its title and watch link',
  );
  for (let i = 0; i < 2; i++) {
    await card.locator('[data-video-load]').click();
    check(
      (await card.locator('iframe').count()) === 1,
      label + ' exactly one frame ' + i,
    );
    check(
      !/autoplay/.test(await card.locator('iframe').getAttribute('src')),
      label + ' no autoplay ' + i,
    );
    await card.locator('[data-video-close]').click();
    check(
      (await card.locator('iframe').count()) === 0,
      label + ' player removed ' + i,
    );
    check(
      await card
        .locator('[data-video-load]')
        .evaluate((e) => e === document.activeElement),
      label + ' player focus restored ' + i,
    );
  }
  await page.goto(origin + prefix + '/');
  const singleLink = page
    .locator('.hero-actions a')
    .filter({ hasText: 'おーりとーりギャル' });
  await singleLink.click();
  await page.waitForURL(origin + prefix + '/music/#ooritoori-gyaru');
  const single = page.locator('section:target');
  check(
    (await single.getByRole('heading', { level: 1 }).textContent()) ===
      'おーりとーりギャル',
    label + ' homepage opens the released single',
  );
  const serviceLinks = single.getByRole('navigation').getByRole('link');
  check(
    (await serviceLinks.allTextContents())
      .map((name) => name.trim())
      .join(',') === 'Spotify,Apple Music,YouTube Music,Beatport',
    label + ' four named music services available',
  );
  check(
    await single
      .getByText(
        prefix
          ? /Instagram Reels and TikTok videos/
          : /InstagramのリールやTikTokの動画/,
      )
      .isVisible(),
    label + ' release explains where to use the song in videos',
  );
  check(
    await serviceLinks.evaluateAll((links) =>
      links.every((link) => {
        const box = link.getBoundingClientRect();
        return (
          box.width >= 44 &&
          box.height >= 44 &&
          box.left >= 0 &&
          box.right <= innerWidth
        );
      }),
    ),
    label + ' all service buttons fit and have accessible touch targets',
  );
  await single.locator('img').evaluate((img) => img.decode());
  check(
    await single.locator('img').evaluate((img) => img.naturalWidth > 0),
    label + ' released single cover loads',
  );
  const trackRow = page
    .locator('.track-list li')
    .filter({ hasText: 'おーりとーりギャル' });
  check(
    (await trackRow.getByRole('link').getAttribute('href')) ===
      prefix + '/music/#ooritoori-gyaru' &&
      !/準備中|coming soon/i.test(await trackRow.innerText()),
    label + ' catalog links the released single in this language',
  );
}
async function switchLanguage(page) {
  for (const path of paths) {
    await page.goto(origin + path + '?qa=1#qa-fragment', {
      waitUntil: 'networkidle',
    });
    await page.locator('[data-language-link][lang=en]').click();
    await page.waitForURL(origin + '/en' + path + '?qa=1#qa-fragment');
    check(
      page.url() === origin + '/en' + path + '?qa=1#qa-fragment',
      'JA to EN retains route/query/hash ' + path,
    );
    await page.locator('[data-language-link][lang=ja]').click();
    await page.waitForURL(origin + path + '?qa=1#qa-fragment');
    check(
      page.url() === origin + path + '?qa=1#qa-fragment',
      'EN to JA retains route/query/hash ' + path,
    );
  }
}
async function cartScenarios() {
  // Closed sales, unavailable API, persisted contents and error-only mock checkout.
  if (mode !== 'api') return;
  {
    const base = '/shop/';
    for (const width of [320, 375, 960, 1440]) {
      const ctx = await context({ viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      await scenario(
        'closed bag ' + base + width,
        async () => {
          await page.goto(origin + '/en' + base, { waitUntil: 'networkidle' });
          check(
            (await page.locator('[data-add]:not([disabled])').count()) === 0,
            base + width + ' closed products disabled',
          );
          const trigger = page.locator('[data-open-cart]').first();
          for (let i = 0; i < 2; i++) {
            await trigger.click();
            check(
              await page.locator('#checkout').isDisabled(),
              base + width + ' closed checkout disabled',
            );
            check(
              (await page.locator('#cart-items').innerText()).includes(
                'Your bag is empty',
              ),
              base + width + ' English empty bag',
            );
            await overflow(page, base + width + ' closed bag');
            if (i) await page.keyboard.press('Escape');
            else await page.locator('[data-close-cart]').first().click();
            check(
              await trigger.evaluate((e) => e === document.activeElement),
              base + width + ' bag focus restored',
            );
          }
        },
        page,
      );
      await ctx.close();
    }
    const checkoutRequests = [];
    const ctx = await context(
      { viewport: { width: 375, height: 900 } },
      { enabled: true, checkoutRequests },
    );
    const page = await ctx.newPage();
    await scenario(
      'mock cart ' + base,
      async () => {
        await page.goto(origin + '/en' + base, { waitUntil: 'networkidle' });
        await page.locator('[data-add="sticker"]').click();
        assert.equal(
          await page.locator('.shop-notice [data-sales-paused]').isVisible(),
          false,
        );
        await page.locator('[data-open-cart]').first().click();
        check(
          (await page.locator('#cart-items').innerText()).includes(
            'Logo sticker',
          ),
          base + ' localized product',
        );
        await page
          .getByRole('button', {
            name: 'Increase quantity of Logo sticker',
            exact: true,
          })
          .click();
        check(
          (await page.locator('#cart-items').innerText()).includes('2 items'),
          base + ' quantity increases',
        );
        await page
          .getByRole('button', {
            name: 'Decrease quantity of Logo sticker',
            exact: true,
          })
          .click();
        check(
          (await page.locator('#cart-items').innerText()).includes('1 item'),
          base + ' quantity decreases',
        );
        await overflow(page, base + ' populated bag');
        await screenshot(page, base + '-mock-populated-bag');
        await page.locator('#checkout').click();
        await page
          .locator('#cart-error')
          .filter({ hasText: 'Checkout could not be opened.' })
          .waitFor();
        check(
          checkoutRequests.length === 1 &&
            checkoutRequests[0].body.locale === 'en',
          base + ' mocked checkout locale',
        );
        await page.locator('[data-close-cart]').first().click();
        await page.locator('[data-language-link][lang=ja]').click();
        await page.waitForURL(origin + base);
        await page.locator('[data-open-cart]').first().click();
        check(
          (await page.locator('#cart-items').innerText()).includes(
            'ロゴシール',
          ),
          base + ' cross-language bag kept',
        );
        {
          await page.locator('#checkout').click();
          await page
            .locator('#cart-error')
            .filter({ hasText: '決済ページを開けませんでした。' })
            .waitFor();
          check(
            checkoutRequests.length === 2 &&
              checkoutRequests[1].headers['idempotency-key'] ===
                checkoutRequests[0].headers['idempotency-key'] &&
              checkoutRequests[1].body.locale === 'en' &&
              checkoutRequests[1].headers['x-shop-locale'] === 'ja',
            base + ' retry retains attempt/locale and translates error',
          );
        }
        await page.locator('.cart-remove').click();
        check(
          (await page.locator('.cart-row').count()) === 0,
          base + ' removal empties bag',
        );
        await page.locator('[data-close-cart]').first().click();
        await page.goto(
          origin + '/en' + base + 'success/?session_id=cs_test_QA',
          { waitUntil: 'networkidle' },
        );
      },
      page,
    );
    await ctx.close();
    const failed = await context({}, { catalogFailure: true });
    const failurePage = await failed.newPage();
    await scenario(
      'catalog failure ' + base,
      async () => {
        await failurePage.goto(origin + '/en' + base, {
          waitUntil: 'networkidle',
        });
        check(
          (await failurePage.locator('#catalog-status').innerText()).includes(
            'Product information could not be loaded',
          ),
          base + ' translated catalog error',
        );
        check(
          (await failurePage.locator('[data-add]:not([disabled])').count()) ===
            0,
          base + ' failed catalog disables products',
        );
      },
      failurePage,
    );
    await failed.close();
  }
}

async function productImageDialogs() {
  for (const width of [375, 1440]) {
    const ctx = await context({
      viewport: { width, height: 900 },
      hasTouch: true,
    });
    const page = await ctx.newPage();
    for (const path of ['/shop/', '/en/shop/']) {
      await scenario(
        `product image dialog ${path} ${width}`,
        async () => {
          await page.goto(origin + path, { waitUntil: 'networkidle' });
          const noteText = path.startsWith('/en/')
            ? 'Illustrative image (details may differ from the actual product)'
            : 'イメージ画像（実物と細部が異なる場合があります）';
          const note = page.getByText(noteText, { exact: true });
          assert.equal(await note.count(), 1);
          assert.equal(await note.isVisible(), true);
          assert.equal(
            await note.evaluate((element) => {
              const info = document.querySelector('.shop-info');
              return (
                info?.nextElementSibling === element &&
                element.getBoundingClientRect().top >=
                  info.getBoundingClientRect().bottom
              );
            }),
            true,
          );
          for (const slug of ['keychain', 'sticker']) {
            const gallery = page.locator(
              `.product-${slug} [data-product-gallery]`,
            );
            assert.equal(await gallery.locator('.image-label').count(), 0);
            const links = gallery.locator('[data-product-enlarge]');
            const imageCount = await links.count();
            assert.equal(imageCount, 3);
            const dialog = gallery.locator('dialog');
            const close = dialog.locator('[data-product-image-close]');
            const previous = dialog.locator('[data-product-image-prev]');
            const next = dialog.locator('[data-product-image-next]');
            const thumbnails = gallery.locator('[data-gallery-image]');
            const initialUrl = page.url();
            for (const index of [0, imageCount - 1, 1, 0]) {
              await thumbnails.nth(index).click();
              await page.waitForTimeout(500);
              await links.nth(index).scrollIntoViewIfNeeded();
              const scroll = await page.evaluate(() => scrollY);
              await links.nth(index).tap();
              assert.equal(await dialog.evaluate((d) => d.open), true);
              assert.equal(
                await dialog.locator('img').getAttribute('src'),
                new URL(await links.nth(index).getAttribute('href'), origin)
                  .href,
              );
              assert.ok(await dialog.locator('img').getAttribute('alt'));
              assert.equal(
                await dialog
                  .locator('[data-product-image-caption]')
                  .textContent(),
                '',
              );
              assert.equal(
                await page.evaluate(
                  () => getComputedStyle(document.body).overflow,
                ),
                'hidden',
              );
              const assertImage = async (imageIndex) => {
                assert.equal(
                  await dialog.locator('img').getAttribute('src'),
                  new URL(
                    await links.nth(imageIndex).getAttribute('href'),
                    origin,
                  ).href,
                );
                assert.equal(
                  await dialog
                    .locator('[data-product-image-position]')
                    .textContent(),
                  `${path.startsWith('/en/') ? 'Image' : '画像'} ${imageIndex + 1} / ${imageCount}`,
                );
                assert.equal(await page.locator('dialog[open]').count(), 1);
                for (const arrow of [previous, next]) {
                  const box = await arrow.boundingBox();
                  assert.ok(box.width >= 44 && box.height >= 44);
                  assert.ok(box.y >= 0 && box.y + box.height <= 900);
                }
              };
              await next.tap();
              await assertImage((index + 1) % imageCount);
              await page.keyboard.press('ArrowRight');
              await assertImage((index + 2) % imageCount);
              await previous.tap();
              await assertImage((index + 1) % imageCount);
              await page.keyboard.press('ArrowLeft');
              await assertImage(index);
              await close.focus();
              await page.keyboard.press('Tab');
              assert.equal(
                await previous.evaluate((el) => el === document.activeElement),
                true,
              );
              await page.keyboard.press('Shift+Tab');
              assert.equal(
                await close.evaluate((el) => el === document.activeElement),
                true,
              );
              await page.keyboard.press('Shift+Tab');
              assert.equal(
                await next.evaluate((el) => el === document.activeElement),
                true,
              );
              if (index === imageCount - 1) await page.keyboard.press('Escape');
              else if (index === 1) await page.mouse.click(1, 1);
              else await close.tap();
              assert.equal(await dialog.evaluate((d) => d.open), false);
              assert.equal(
                await links
                  .nth(index)
                  .evaluate((a) => document.activeElement === a),
                true,
              );
              assert.ok(
                Math.abs((await page.evaluate(() => scrollY)) - scroll) < 2,
              );
              assert.notEqual(
                await page.evaluate(
                  () => getComputedStyle(document.body).overflow,
                ),
                'hidden',
              );
              assert.equal(page.url(), initialUrl);
            }
            await links.first().focus();
            await page.keyboard.press('Enter');
            assert.equal(await dialog.evaluate((d) => d.open), true);
            await page.keyboard.press('Escape');
            // Touch scrolling remains native; a drag/click sequence must not open.
            await links
              .first()
              .dispatchEvent('pointerdown', { clientX: 100, clientY: 100 });
            await links
              .first()
              .dispatchEvent('click', { detail: 1, clientX: 30, clientY: 100 });
            assert.equal(await dialog.evaluate((d) => d.open), false);
          }
          const single = page.locator('.product-towel');
          await single.locator('[data-product-enlarge]').tap();
          const singleDialog = single.locator('dialog');
          assert.equal(
            await singleDialog.locator('[data-product-image-prev]').isVisible(),
            false,
          );
          assert.equal(
            await singleDialog.locator('[data-product-image-next]').isVisible(),
            false,
          );
          const singleImage = await singleDialog
            .locator('img')
            .getAttribute('src');
          await page.keyboard.press('ArrowLeft');
          await page.keyboard.press('ArrowRight');
          assert.equal(
            await singleDialog.locator('img').getAttribute('src'),
            singleImage,
          );
          await page.keyboard.press('Escape');
          check(
            true,
            `product dialog arrows/wrap/isolation/repeat/tap/keyboard/backdrop/focus/scroll ${path} ${width}`,
          );
        },
        page,
      );
    }
    await ctx.close();
  }
}

async function shopDiscovery() {
  for (const width of [375, 1440]) {
    for (const base of ['/shop/']) {
      const ctx = await context({ viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      await scenario(
        `saved products ${base} ${width}`,
        async () => {
          await page.goto(origin + base, { waitUntil: 'networkidle' });
          const saved = page.locator('[data-product-filter="saved"]');
          const all = page.locator('[data-product-filter="all"]');
          const keychain = page.locator(
            '.product-keychain [data-save-product]',
          );
          await saved.click();
          assert.equal(
            await page.locator('[data-shop-empty]').isVisible(),
            true,
          );
          assert.equal(await page.locator('[data-product]:visible').count(), 0);
          await page.locator('[data-show-all]').click();
          assert.equal(
            await all.evaluate((el) => el === document.activeElement),
            true,
          );
          await keychain.click();
          assert.equal(await keychain.getAttribute('aria-pressed'), 'true');
          assert.equal(
            await page.locator('[data-saved-count]').textContent(),
            '1',
          );
          await page.reload({ waitUntil: 'networkidle' });
          assert.equal(await keychain.getAttribute('aria-pressed'), 'true');
          await page.goto(origin + '/en' + base, { waitUntil: 'networkidle' });
          assert.equal(await keychain.getAttribute('aria-pressed'), 'true');
          assert.match(await keychain.getAttribute('aria-label'), /^Remove /);
          await saved.click();
          assert.equal(await page.locator('[data-product]:visible').count(), 1);
          await keychain.click();
          assert.equal(
            await page.locator('[data-shop-empty]').isVisible(),
            true,
          );
          assert.equal(
            await saved.evaluate((el) => el === document.activeElement),
            true,
          );
          await all.click();
          const sticker = page.locator('.product-sticker [data-save-product]');
          await sticker.click();
          await saved.click();
          if (base === '/shop/') {
            await page.locator('.shop-hero-feature').click();
            assert.equal(
              await page.locator('.product-keychain').isVisible(),
              true,
            );
            assert.equal(await all.getAttribute('aria-pressed'), 'true');
          }
          const other = await ctx.newPage();
          await other.goto(origin + base, { waitUntil: 'networkidle' });
          await saved.click();
          await page
            .locator('.product-sticker [data-product-enlarge]')
            .first()
            .click();
          assert.equal(await page.locator('dialog[open]').count(), 1);
          await other.locator('.product-sticker [data-save-product]').click();
          await page.waitForFunction(
            () =>
              document.querySelector('[data-saved-count]').textContent === '0',
          );
          assert.equal(await page.locator('dialog[open]').count(), 0);
          assert.equal(
            await saved.evaluate((el) => el === document.activeElement),
            true,
          );
          await other.close();
          await all.click();
          await keychain.click();
          check(
            true,
            `saved products persist across languages, synchronize tabs ${base} ${width}`,
          );
        },
        page,
      );
      await ctx.close();
    }
  }
  for (const operation of ['getItem', 'setItem']) {
    const ctx = await context();
    await ctx.addInitScript((operation) => {
      const original = Storage.prototype[operation];
      Storage.prototype[operation] = function (key, ...args) {
        if (key.includes('favorites'))
          throw new DOMException('Storage blocked', 'SecurityError');
        return original.call(this, key, ...args);
      };
    }, operation);
    const page = await ctx.newPage();
    await scenario(
      `saved products unavailable storage ${operation}`,
      async () => {
        await page.goto(origin + '/en/shop/', { waitUntil: 'networkidle' });
        const button = page.locator('.product-keychain [data-save-product]');
        await button.click();
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
        assert.match(
          await page.locator('[data-storage-note]').textContent(),
          /unavailable/,
        );
        await page.locator('[data-product-filter="saved"]').click();
        assert.equal(await page.locator('[data-product]:visible').count(), 1);
        await button.click();
        assert.equal(await page.locator('[data-shop-empty]').isVisible(), true);
        check(
          true,
          `saved products usable when storage ${operation} is blocked`,
        );
      },
      page,
    );
    await ctx.close();
  }
  const noJs = await context({ javaScriptEnabled: false });
  const page = await noJs.newPage();
  await scenario(
    'shop without JavaScript',
    async () => {
      for (const prefix of ['', '/en']) {
        await page.goto(origin + prefix + '/shop/', {
          waitUntil: 'networkidle',
        });
        const notice = page.locator('.shop-notice');
        assert.equal(
          await notice.locator('[data-sales-paused]').isVisible(),
          true,
        );
        assert.equal(
          await notice.locator('a').getAttribute('href'),
          prefix + '/live/',
        );
        assert.equal(
          await page.locator('.product-buy :is(button, a):visible').count(),
          0,
        );
      }
      assert.equal(
        await page.locator('[data-shop-filters]').isVisible(),
        false,
      );
      assert.equal(
        await page.locator('[data-save-product]:visible').count(),
        0,
      );
      assert.equal(
        await page.locator('[data-product]:visible').count(),
        definitions.length,
      );
      assert.match(
        await page
          .locator('.product-keychain [data-product-enlarge]')
          .first()
          .getAttribute('href'),
        /^\/assets\//,
      );
      check(
        true,
        'shop products and original image links available without JavaScript',
      );
    },
    page,
  );
  await noJs.close();
}

try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
  });
  const ctx = await context();
  const page = await ctx.newPage();
  const podcastPage = await ctx.newPage();
  await scenario(
    'live podcast playback and seeking',
    () => checkPodcastPlayback(podcastPage),
    podcastPage,
  );
  await podcastPage.close();
  for (const width of widths) {
    for (const path of [
      ...paths.map((p) => '/en' + p),
      '/en/404/',
      '/',
      '/about/',
      '/contact/',
      '/podcast/',
      '/fanclub/',
      '/shop/',
    ])
      await scenario(
        path + ' at ' + width,
        () => inspect(page, path, width),
        page,
      );
  }
  for (const width of widths)
    for (const prefix of ['/en', ''])
      await scenario(
        'artist interactions ' + prefix + width,
        () => artistInteractions(page, prefix, width),
        page,
      );
  await scenario(
    'equivalent language routes',
    () => switchLanguage(page),
    page,
  );
  await ctx.close();
  await productImageDialogs();
  await shopDiscovery();
  await cartScenarios();
  check(
    report.pageErrors.length === 0,
    'No uncaught page JavaScript errors',
    report.pageErrors,
  );
} catch (error) {
  check(false, 'Browser test infrastructure', error.stack);
} finally {
  await browser?.close();
  await new Promise((accept) => server.close(accept));
  report.finished = new Date().toISOString();
  await writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(
    `${mode}: ${report.checks.length} assertions; ${report.failures.length} failures. Evidence: ${out}`,
  );
  if (report.failures.length) process.exitCode = 1;
}
