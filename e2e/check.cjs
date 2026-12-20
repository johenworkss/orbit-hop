// Browser smoke check: node e2e/check.cjs [outdir]. Serves the project, plays briefly on a phone viewport.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const out = process.argv[2] || '.';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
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

  await browser.close(); server.close();
  console.log(failed ? 'E2E FAILED' : 'E2E OK');
  process.exit(failed ? 1 : 0);
})();
