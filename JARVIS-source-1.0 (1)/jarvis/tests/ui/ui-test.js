// UI test: runs the real interface in Chrome (with a mock bridge), checks for errors,
// measures animation frame rate, and saves screenshots.
// Usage: node tests/ui/ui-test.js   (needs Playwright + Chrome)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SRC = path.resolve(__dirname, '../../src');
const OUT = path.resolve(__dirname, '../../test-output/ui');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const p = path.normalize(path.join(SRC, decodeURIComponent(req.url.split('?')[0])));
  if (!p.startsWith(SRC) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock-bridge.js') });
  await page.goto(`http://127.0.0.1:${port}/renderer/index.html`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '00-boot.png') });
  await page.waitForTimeout(2200);

  // frame rate of the orb animation
  const fps = await page.evaluate(() => new Promise((resolve) => {
    let n = 0; const t0 = performance.now();
    const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else resolve(n / 3); };
    requestAnimationFrame(f);
  }));
  // pure draw cost of one orb frame (CPU), measured by timing canvas work in a loop
  const drawMs = await page.evaluate(async () => {
    const { Orb } = await import('/renderer/js/orb.js');
    const c = document.createElement('canvas'); c.style.width = '800px'; c.style.height = '600px'; document.body.append(c);
    const o = new Orb(c, { getLevel: () => 0.5, getWave: () => false });
    o.resize();
    const t0 = performance.now(); for (let i = 0; i < 120; i++) o.draw(1 / 60);
    const ms = (performance.now() - t0) / 120; c.remove(); return ms;
  });
  await page.screenshot({ path: path.join(OUT, '01-idle.png') });

  // ask a question → thinking → streaming → final answer with table + chart
  await page.fill('#input', 'השווה לי בין שלוש חבילות סלולר');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const stateThinking = await page.evaluate(() => document.body.className);
  await page.screenshot({ path: path.join(OUT, '02-thinking.png') });
  await page.waitForTimeout(2600);
  await page.screenshot({ path: path.join(OUT, '03-answer.png') });
  const answer = await page.evaluate(() => ({
    tables: document.querySelectorAll('.msg.assistant table').length,
    charts: document.querySelectorAll('.msg.assistant .chart-card canvas').length,
    sources: [...document.querySelectorAll('.src')].map((e) => e.textContent),
    actions: [...document.querySelectorAll('.msg-actions button')].map((e) => e.textContent),
    state: document.body.className,
  }));

  // calculator
  await page.click('[data-tab="calc"]');
  await page.fill('#calc-in', '(12+3)*sqrt(16)');
  await page.keyboard.press('Enter');
  const calc = await page.textContent('#calc-out');

  // timer
  await page.click('[data-tab="timers"]');
  await page.fill('#tm-min', '0.05');
  await page.fill('#tm-label', 'בדיקה');
  await page.click('#tm-add');
  await page.waitForTimeout(3600);
  const alertShown = await page.evaluate(() => !document.querySelector('#alert').classList.contains('hidden'));
  await page.screenshot({ path: path.join(OUT, '04-timer-alert.png') });
  await page.click('#alert-ok');

  // settings
  await page.click('#btn-settings');
  await page.waitForTimeout(200);
  await page.click('[data-stab="ai"]');
  await page.screenshot({ path: path.join(OUT, '05-settings-ai.png') });
  await page.click('[data-stab="privacy"]');
  await page.click('#selftest');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '06-settings-privacy.png') });

  // English / LTR
  await page.click('[data-stab="general"]');
  await page.selectOption('[data-key="uiLang"]', 'en');
  await page.waitForTimeout(300);
  await page.click('#set-close');
  await page.waitForTimeout(300);
  const dir = await page.evaluate(() => document.documentElement.dir);
  await page.screenshot({ path: path.join(OUT, '07-english.png') });

  // offline switch
  await page.click('#btn-net');
  await page.waitForTimeout(200);
  const offlinePill = await page.textContent('#st-net');
  const searchDisabled = await page.evaluate(() => document.querySelector('#btn-search').disabled);

  // full-orb mode
  await page.click('#btn-panels');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '08-orb-only.png') });

  const unexpected = errors.filter((e) => !/example\.com|Content Security Policy/.test(e)); // the self-test deliberately tries a blocked request
  const report = { fps: Math.round(fps), orbDrawMs: Math.round(drawMs * 100) / 100, stateThinking, answer, calc, alertShown, dir, offlinePill, searchDisabled, errors: unexpected, blockedAsExpected: errors.length - unexpected.length };
  fs.writeFileSync(path.join(OUT, 'ui-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
  const ok = unexpected.length === 0 && answer.tables === 1 && answer.charts === 1 && calc === '60' && alertShown && dir === 'ltr' && searchDisabled;
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
