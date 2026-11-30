// Opens the built page in Chromium at a desktop and a phone width, as it
// will be played: inside a sandboxed frame with scripts only. Checks that it
// starts walking in a Web Worker, that the chart, the tabs and the Lab work,
// that it never scrolls sideways and that it logs no errors.
//
//   node test/browser/smoke.mjs [--shots <dir>]
//
// CHROMIUM_PATH can point at a Chromium to use instead of Playwright's own.

import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const shotsAt = process.argv.indexOf('--shots');
const shots = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
if (shots) await mkdir(shots, { recursive: true });

const fragment = await readFile(join(root, 'dist/index.html'), 'utf8');
const results = JSON.parse(await readFile(join(root, 'dist/validation.json'), 'utf8'));
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>${fragment}</body></html>`;
const framed = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;height:100%}iframe{display:block;border:0;width:100%;height:100%}</style></head>
<body><iframe sandbox="allow-scripts" src="/page"></iframe></body></html>`;

const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(req.url === '/framed' ? framed : page);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.error(`FAIL ${msg}`);
};
const ok = (msg) => console.log(`ok   ${msg}`);

// Screenshots come straight from Chromium: Playwright's own screenshot resets
// the emulated phone's screen metrics, after which clicks inside the frame
// can land in the wrong place.
async function shot(tab, path) {
  const cdp = await tab.context().newCDPSession(tab);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  await cdp.detach();
  await writeFile(path, Buffer.from(data, 'base64'));
}

async function check(name, fn) {
  try {
    await fn();
    ok(name);
  } catch (e) {
    fail(`${name}: ${process.env.SMOKE_VERBOSE ? e.message : e.message.split('\n')[0]}`);
  }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  for (const vp of [
    { name: 'desktop', width: 1280, height: 860 },
    { name: 'phone', width: 390, height: 844, mobile: true },
  ].filter((x) => !process.env.SMOKE_ONLY || x.name === process.env.SMOKE_ONLY)) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.mobile ? 2 : 1,
      isMobile: !!vp.mobile,
      hasTouch: !!vp.mobile,
    });
    // no network in tests: the web fonts load as empty stylesheets
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(`pageerror: ${e.stack || e.message}`));
    tab.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });
    await tab.goto(`${base}/framed`);
    const app = await (await tab.waitForSelector('iframe')).contentFrame();
    const frame = tab.frameLocator('iframe');
    const v = vp.name;

    await check(`${v}: page ready, the model in a worker`, async () => {
      await app.waitForFunction(() => window.__gait?.state.ready, null, { timeout: 20000 });
      const mode = await app.evaluate(() => window.__gait.hostMode);
      if (mode !== 'worker') throw new Error(`simulation runs on the page, not in a worker (${mode})`);
    });

    await check(`${v}: the cat walks and its steps are logged`, async () => {
      await app.evaluate(() => window.__gait.setRate(1));
      await app.waitForFunction(() => window.__gait.traces.stepsOf(0).length >= 3 && window.__gait.traces.stepsOf(1).length >= 3, null, { timeout: 60000 });
      const s = await app.evaluate(() => {
        const g = window.__gait;
        const st = g.traces.stepsOf(0);
        const last = st[st.length - 1];
        return { fallen: g.state.fallen, cycle: last.tEnd - last.tLO, stance: last.tEnd - last.tTD };
      });
      if (s.fallen) throw new Error('the cat fell');
      if (!(s.cycle > 0.4 && s.cycle < 1.2)) throw new Error(`cycle ${s.cycle} s`);
      if (!(s.stance > 0.15 && s.stance < s.cycle)) throw new Error(`stance ${s.stance} s`);
    });
    if (shots) await shot(tab, join(shots, `${v}-walk.png`));

    await check(`${v}: no sideways scrolling`, async () => {
      const overflow = await app.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) throw new Error(`page scrolls sideways by ${overflow}px`);
    });

    await check(`${v}: the chart averages the last steps`, async () => {
      // the chart draws only while it is on screen
      await frame.locator('#chart').scrollIntoViewIfNeeded();
      await frame.locator('#chart-mode [data-mode="avg"]').click();
      await app.waitForFunction(() => window.__gait.average && window.__gait.average.n >= 2, null, { timeout: 20000 });
      await frame.locator('#chart-mode [data-mode="live"]').click();
    });

    await check(`${v}: Learn asks first, then explains`, async () => {
      await app.evaluate(() => {
        window.__gait.showTab('learn');
        window.__gait.panels.learn.show(0);
      });
      const chapters = await frame.locator('#panel-learn .chapters button').count();
      if (chapters !== 10) throw new Error(`${chapters} chapters`);
      await frame.locator('#panel-learn [data-opt="1"]').click();
      await frame.locator('#panel-learn [data-explain]').click();
      const verdict = await frame.locator('#panel-learn .verdict').innerText();
      if (!/^(Right|Not quite)/.test(verdict)) throw new Error(`verdict: ${verdict}`);
      const text = await frame.locator('#panel-learn .explain').innerText();
      if (text.length < 200 || /NaN|undefined/.test(text)) throw new Error(`explanation: ${text.slice(0, 80)}`);
    });

    await check(`${v}: Validation shows the build results`, async () => {
      await app.evaluate(() => window.__gait.showTab('check'));
      const score = await frame.locator('#panel-check .score').innerText();
      if (score.trim() !== `${results.passed} of ${results.total}`) throw new Error(`score ${score}`);
      const items = await frame.locator('#panel-check .checks li').count();
      if (items !== results.total) throw new Error(`${items} checks listed`);
    });

    await check(`${v}: curare in the Lab, then back to a normal cat`, async () => {
      await app.evaluate(() => window.__gait.showTab('lab'));
      await frame.locator('#panel-lab input[data-k="curare"]').check();
      await app.waitForFunction(() => window.__gait.state.settings.curare === true, null, { timeout: 10000 });
      const t0 = await app.evaluate(() => window.__gait.state.frame.t);
      await app.waitForFunction((t) => window.__gait.state.frame.t > t + 1, t0, { timeout: 30000 });
      const act = await app.evaluate(() => Math.max(...window.__gait.state.frame.act));
      if (act > 0.01) throw new Error(`muscles still active under curare (${act})`);
      await frame.locator('#panel-lab [data-normal]').click();
      await app.waitForFunction(() => window.__gait.state.settings.curare === false, null, { timeout: 10000 });
    });
    if (shots) await shot(tab, join(shots, `${v}-lab.png`));

    await check(`${v}: the Joints tab shows each joint moving`, async () => {
      await app.evaluate(() => window.__gait.showTab('joints'));
      await app.waitForFunction(() => document.querySelectorAll('#panel-joints .joint').length === 4, null, { timeout: 10000 });
      await app.waitForFunction(() => /now -?\d+°/.test(document.querySelector('#panel-joints [data-read]')?.textContent ?? ''), null, { timeout: 10000 });
    });

    await check(`${v}: the glossary searches`, async () => {
      await app.evaluate(() => window.__gait.showTab('words'));
      await frame.locator('#panel-words .search').fill('spindle');
      const shown = await frame.locator('#panel-words dt:not([hidden])').count();
      if (shown < 3) throw new Error(`${shown} terms for spindle`);
    });

    await check(`${v}: no sideways scrolling after use`, async () => {
      const overflow = await app.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) throw new Error(`page scrolls sideways by ${overflow}px`);
    });

    if (errors.length) fail(`${v}: errors on the page\n  ${errors.join('\n  ')}`);
    else ok(`${v}: no errors logged`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(`\n${failures.length} problem(s)`);
  process.exit(1);
}
console.log('\nall browser checks passed');
