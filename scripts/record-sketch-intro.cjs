// Records the clips Sketch's intro card plays (src/presentation/sketch/sketch-intro.ts) from Sketch itself, on a running
// dev server, with a pen drawn where the pointer is and strokes drawn as a hand draws: an outline in one go, a corner
// curved and How curved slid, a shelf, an upright and a door drawn inside, a board moved and scratched out. Each is cropped to what it shows and written as a short, silent, looping MP4 (ffmpeg) into
// src/presentation/sketch/intro/. Run again when Sketch changes how it looks:
//   MOBILE_TEST_URL=http://127.0.0.1:4173 node scripts/record-sketch-intro.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BASE = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const OUT = path.join(__dirname, '../src/presentation/sketch/intro');
const VIEW = { width: 1100, height: 760 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A pen where the pointer is, outside the editor (Playwright's pointer is not recorded): a ring, filled while pressed.
const PEN = () => {
  addEventListener('DOMContentLoaded', () => {
    const pen = document.createElement('div');
    pen.style.cssText = 'position:fixed;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:2.5px solid #25221e;'
      + 'background:#fff8;z-index:2147483647;pointer-events:none;transition:background .08s,transform .08s;transform:translate(-100px,-100px)';
    document.body.append(pen);
    let x = -100, y = -100;
    const place = () => { pen.style.transform = `translate(${x}px,${y}px)`; };
    addEventListener('mousemove', e => { x = e.clientX; y = e.clientY; place(); }, true);
    addEventListener('mousedown', () => { pen.style.background = '#25221e'; }, true);
    addEventListener('mouseup', () => { pen.style.background = '#fff8'; }, true);
  });
  // The intro card is what these clips are for: not in them.
  try { localStorage.setItem('furnidraw.intros', JSON.stringify({ sketch: 999 })); } catch { /* fine */ }
};

async function record(browser, name, template, act) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-'));
  const context = await browser.newContext({ viewport: VIEW, recordVideo: { dir, size: VIEW }, });
  await context.addInitScript(PEN);
  const page = await context.newPage(), began = Date.now();
  page.setDefaultTimeout(15000);
  await page.goto(BASE + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400, height: 260 } })));
  const el = id => page.locator(`[data-editor-id="${id}"]`);
  await el('add-furniture-btn').waitFor(); await sleep(800);
  await el('add-furniture-btn').click();
  await page.locator('[data-sketch-new]').first().click();
  const sheet = page.locator('.sketch-sheet');
  await sheet.waitFor({ state: 'visible' });
  if (template) {
    await sheet.locator('[data-catalog-toggle]').first().click();
    await sheet.locator('[data-sketch-template]').first().click();
    if (await sheet.locator('[data-catalog-toggle]').first().isVisible().catch(() => false)) await sleep(100);
  }
  await page.mouse.move(VIEW.width - 60, VIEW.height / 2);
  await sleep(600);
  const frame = template ? await sheet.locator('.sk-svg .skc-panel').evaluateAll(ps => {
    const r = ps.map(p => p.getBoundingClientRect());
    return { left: Math.min(...r.map(x => x.left)), right: Math.max(...r.map(x => x.right)), top: Math.min(...r.map(x => x.top)), bottom: Math.max(...r.map(x => x.bottom)), s: ps[0].ownerSVGElement.getScreenCTM().a };
  }) : null;
  const from = (Date.now() - began) / 1000;
  const pen = {
    async line(points, pace = 14) {
      await page.mouse.move(points[0].x, points[0].y, { steps: 12 }); await sleep(250);
      await page.mouse.down();
      for (const p of points.slice(1)) await page.mouse.move(p.x, p.y, { steps: pace });
      await sleep(150); await page.mouse.up(); await sleep(450);
    },
    async tap(p) { await page.mouse.move(p.x, p.y, { steps: 16 }); await sleep(250); await page.mouse.down(); await sleep(90); await page.mouse.up(); await sleep(600); },
  };
  const crop = await act({ page, sheet, frame, pen });
  await sleep(1200);
  const to = (Date.now() - began) / 1000;
  const video = page.video();
  await context.close();
  const source = await video.path();
  // Even sizes, 4:3, within the view.
  const w = Math.min(VIEW.width, Math.round(crop.w / 2) * 2), h = Math.min(VIEW.height, Math.round(w * 3 / 8) * 2);
  const x = Math.max(0, Math.min(VIEW.width - w, Math.round(crop.x))), y = Math.max(0, Math.min(VIEW.height - h, Math.round(crop.y)));
  fs.mkdirSync(OUT, { recursive: true });
  const out = path.join(OUT, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(from), '-i', source, '-t', String(to - from),
    '-vf', `crop=${w}:${h}:${x}:${y},scale=480:360:flags=lanczos,fps=25`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '28',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`${name}.mp4  ${(to - from).toFixed(1)} s  ${Math.round(fs.statSync(out).size / 1024)} KB`);
}

let seed = 3;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
/** A hand's line through `points`: a point every few pixels, each a little off. */
const hand = (points, wobble = 1.4) => points.slice(1).flatMap((b, i) => {
  const a = points[i], n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 7));
  return Array.from({ length: n + (i ? 0 : 1) }, (_, k) => { const t = (k + (i ? 1 : 0)) / n; return { x: a.x + (b.x - a.x) * t + rnd() * wobble, y: a.y + (b.y - a.y) * t + rnd() * wobble }; });
});
/** A quarter turn of `r` px from (x, y), heading `from`, to heading `to`. */
const turn = (x, y, r, from, to, n = 10) => Array.from({ length: n + 1 }, (_, k) => {
  const a = k / n * Math.PI / 2, c = { x: x + to.x * r, y: y + to.y * r };
  return { x: c.x - to.x * r * Math.cos(a) + from.x * r * Math.sin(a), y: c.y - to.y * r * Math.cos(a) + from.y * r * Math.sin(a) };
});

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    // An outline in one go, its top corners curved, then the base: the frame it becomes.
    await record(browser, 'outline', false, async ({ pen }) => {
      const l = 470, r = 650, t = 200, b = 540, c = 34;
      await pen.line(hand([{ x: l, y: b }, { x: l, y: t + c }, ...turn(l, t + c, c, { x: 0, y: -1 }, { x: 1, y: 0 }), { x: r - c, y: t },
        ...turn(r - c, t, c, { x: 1, y: 0 }, { x: 0, y: 1 }), { x: r, y: b }]), 1);
      await pen.line(hand([{ x: l - 4, y: b - 2 }, { x: r + 3, y: b + 1 }]), 2);
      return { x: 330, y: 150, w: 460 };
    });
    // A curve across a corner of a ready piece; then How curved slid.
    await record(browser, 'corner', true, async ({ sheet, frame, pen }) => {
      const r = 18 * frame.s;
      await pen.line(hand(turn(frame.left, frame.top + r, r, { x: 0, y: -1 }, { x: 1, y: 0 }, 14), .8), 3);
      const slider = sheet.locator('.sk-pop input[type=range]'), box = await slider.boundingBox();
      const min = Number(await slider.getAttribute('min')), max = Number(await slider.getAttribute('max'));
      const at = v => box.x + 10 + (box.width - 20) * (v - min) / (max - min), y = box.y + box.height / 2;
      await pen.line([{ x: at(18), y }, { x: at(32), y }, { x: at(26), y }], 8);
      const panel = await sheet.locator('.sk-pop').boundingBox();
      return { x: frame.left - 50, y: frame.top - 50, w: panel.x + panel.width + 30 - (frame.left - 50) };
    });
    // Inside an empty frame: a shelf, an upright under it, a V for a door.
    await record(browser, 'inside', false, async ({ pen }) => {
      const l = 470, r = 650, t = 200, b = 540;
      await pen.line(hand([{ x: l, y: b }, { x: l, y: t }, { x: r, y: t }, { x: r, y: b }]), 1);
      await pen.line(hand([{ x: l, y: b - 14 }, { x: r, y: b - 14 }]), 1);
      const s = 330, m = (l + r) / 2;
      await pen.line(hand([{ x: l + 6, y: s }, { x: r - 6, y: s + 2 }]), 2);
      await pen.line(hand([{ x: m, y: s + 6 }, { x: m + 1, y: b - 20 }]), 2);
      await pen.line(hand([{ x: l + 14, y: s + 30 }, { x: m - 14, y: (s + b) / 2 }, { x: l + 14, y: b - 44 }], 1), 2);
      return { x: 330, y: 150, w: 460 };
    });
    // A board tapped and dragged up; then scratched out.
    await record(browser, 'fix', false, async ({ pen }) => {
      const l = 470, r = 650, t = 200, b = 540, s = 360;
      await pen.line(hand([{ x: l, y: b }, { x: l, y: t }, { x: r, y: t }, { x: r, y: b }]), 1);
      await pen.line(hand([{ x: l + 6, y: s }, { x: r - 6, y: s }]), 2);
      await pen.tap({ x: (l + r) / 2, y: s });
      await pen.line([{ x: (l + r) / 2, y: s }, { x: (l + r) / 2, y: s - 60 }], 10);
      await pen.tap({ x: 760, y: 600 });
      await pen.line(Array.from({ length: 9 }, (_, k) => ({ x: (l + r) / 2 + (k % 2 ? 30 : -30), y: s - 60 + (k % 3 - 1) * 3 })), 3);
      return { x: 330, y: 150, w: 460 };
    });
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
