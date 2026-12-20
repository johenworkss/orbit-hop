// Browser smoke check: node e2e/check.cjs [outdir]. Serves the project, plays briefly on a phone viewport.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const out = process.argv[2] || '.';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

let marker = ''; // appended to index.html to simulate a new deploy
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
  if (f.endsWith('index.html')) return res.end(fs.readFileSync(f, 'utf8') + marker);
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  let failed = false;
  const fail = (m) => { console.log('FAIL', m); failed = true; };

  // 1. normal play on an iPhone-sized viewport
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(url);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/start.png` });
    await page.tap('body');
    await page.waitForTimeout(300);
    if (!(await page.$eval('#overlay', (o) => o.classList.contains('hidden')))) fail('overlay not hidden after tap');
    await page.tap('body'); // hop
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/play.png` });
    if (errs.length) fail('page errors: ' + errs.join('; '));
    await ctx.close();
  }

  // 2. localStorage throws (private mode): no errors, game starts
  {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    await ctx.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(url);
    await page.tap('body');
    await page.waitForTimeout(500);
    if (errs.length) fail('errors with blocked storage: ' + errs.join('; '));
    if (!(await page.$eval('#overlay', (o) => o.classList.contains('hidden')))) fail('game did not start with blocked storage');
    await ctx.close();
  }

  // 3. rotate mid-run: canvas follows viewport
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(url);
    await page.tap('body');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(200);
    const w = await page.$eval('#c', (c) => c.width);
    if (w !== 844 * 2) fail(`canvas width ${w} after rotate`);
    await ctx.close();
  }

  // 4. installable + works offline after first visit
  {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const page = await ctx.newPage();
    await page.goto(url);
    const href = await page.$eval('link[rel=manifest]', (l) => l.href).catch(() => null);
    if (!href) fail('no manifest link');
    else {
      const m = await (await page.request.get(href)).json().catch(() => null);
      if (!m || m.display !== 'standalone' || !m.icons?.some((i) => i.sizes === '512x512')) fail('manifest incomplete');
      for (const i of m?.icons || []) if (!(await page.request.get(new URL(i.src, href).href)).ok()) fail('missing icon ' + i.src);
    }
    if (!(await page.request.get(url + 'apple-touch-icon.png')).ok()) fail('missing apple-touch-icon');
    const ready = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 4000))]));
    if (!ready) fail('service worker not ready');
    await ctx.setOffline(true);
    const resp = await page.reload().catch((e) => fail('offline reload: ' + e.message));
    if (resp !== undefined) {
      await page.tap('body');
      await page.waitForTimeout(300);
      if (!(await page.$eval('#overlay', (o) => o.classList.contains('hidden')).catch(() => false))) fail('game not playable offline');
    }
    await ctx.close();
  }

  // 5. leaving the app pauses the run; tapping resumes it
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage();
    await page.goto(url);
    await page.tap('body');
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const shown = await page.$eval('#overlay', (o) => !o.classList.contains('hidden'));
    const text = await page.textContent('#overlay');
    if (!shown || !/resume/i.test(text)) fail('no pause overlay after leaving the app');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(700);
    await page.tap('body');
    await page.waitForTimeout(200);
    if (!(await page.$eval('#overlay', (o) => o.classList.contains('hidden')))) fail('tap did not resume');
    await ctx.close();
  }

  // 6. an installed copy picks up a new deploy without a manual cache bump
  {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const page = await ctx.newPage();
    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    marker = '<meta name="build" content="2">';
    await page.reload();
    if (!(await page.$('meta[name=build]'))) fail('new deploy not shown to installed copy');
    marker = '';
    await ctx.close();
  }

  // 7. difficulty: picking a level doesn't start a run, sticks after reload; HUD hidden on the menu
  {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(url);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/menu.png` });
    if (await page.isVisible('#hud')) fail('HUD visible on the menu');
    await page.tap('#levels [data-level=hard]');
    await page.waitForTimeout(300);
    if (await page.$eval('#overlay', (o) => o.classList.contains('hidden'))) fail('level tap started a run');
    if ((await page.getAttribute('[data-level=hard]', 'aria-pressed')) !== 'true') fail('hard not selected');
    await page.reload();
    if ((await page.getAttribute('[data-level=hard]', 'aria-pressed')) !== 'true') fail('level not remembered');
    await page.tap('body');
    await page.waitForTimeout(300);
    if (!(await page.isVisible('#hud'))) fail('HUD hidden during play');
    if (errs.length) fail('page errors: ' + errs.join('; '));
    await ctx.close();
  }

  // 8. stats panel, sound toggle, daily mode, share after a crash
  {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(url);
    await page.tap('#stats-btn');
    if (!(await page.isVisible('#stats'))) fail('stats panel did not open');
    if (!/Runs/.test(await page.textContent('#stat-list'))) fail('stats list empty');
    if ((await page.$$('#skins button')).length !== 4) fail('moon skins missing');
    await page.screenshot({ path: `${out}/stats.png` });
    await page.tap('#close-stats');
    if (await page.isVisible('#stats')) fail('stats panel did not close');
    if (await page.$eval('#overlay', (o) => o.classList.contains('hidden'))) fail('closing stats started a run');
    await page.tap('#mute');
    await page.reload();
    if ((await page.textContent('#mute')) !== 'Sound off') fail('mute not remembered');
    await page.tap('#levels [data-level=daily]');
    if (!(await page.isVisible('#daily-note'))) fail('daily note hidden');
    await page.tap('#levels [data-level=hard]');
    await page.tap('body');
    await page.waitForFunction(() => !document.getElementById('overlay').classList.contains('hidden') || null, null, { timeout: 60000 })
      .catch(() => fail('run never ended'));
    await page.waitForTimeout(700);
    if (!(await page.isVisible('#share'))) fail('no share button after a crash');
    await page.screenshot({ path: `${out}/over.png` });
    if (errs.length) fail('page errors: ' + errs.join('; '));
    await ctx.close();
  }

  await browser.close(); server.close();
  console.log(failed ? 'E2E FAILED' : 'E2E OK');
  process.exit(failed ? 1 : 0);
})();
