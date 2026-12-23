// Records the clips Sketch's intro card plays (src/ideas/presentation/sketch/sketch-intro.ts) from Sketch itself, on a running
// dev server: every stroke is a hand's (tests/helpers/hand-strokes.cjs), drawn on the real sheet with a touch mark where
// the pen is, so each clip shows exactly what Sketch does. Frames are screenshots at twice the size, timed as the hand
// moved (a stroke takes the time the hand took, whatever the machine's speed) and written as short, silent, looping MP4s
// (ffmpeg), 960×720, into src/ideas/presentation/sketch/intro/. Run again when Sketch changes how it looks or behaves:
//   MOBILE_TEST_URL=http://127.0.0.1:4173 node scripts/record-sketch-intro.cjs [outline|inside|corner|change]
// The clips are moved into the source tree at the end, which reloads a dev server's pages: never run it beside a browser check.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const H = require('../tests/helpers/hand-strokes.cjs');

const BASE = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const OUT = path.join(__dirname, '../src/ideas/presentation/sketch/intro');
// Written here first and moved into the source tree when all are recorded: a clip written into it reloads the page being recorded.
const MADE = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-clips-'));
const VIEW = { width: 900, height: 560 }, CLIP = { width: 480, height: 360 }, FPS = 30;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A touch mark where the pointer is (Playwright's pointer is not in a screenshot): a soft disc, smaller and darker while
// it presses. The intro card is not in the clips: it is what they are for.
const MARK = () => {
  addEventListener('DOMContentLoaded', () => {
    const mark = document.createElement('div'), disc = document.createElement('div');
    mark.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-200px,-200px)';
    disc.style.cssText = 'width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(37,34,30,.16);'
      + 'box-shadow:0 0 0 1.5px rgba(255,255,255,.75),0 3px 10px rgba(0,0,0,.14);transition:transform .12s ease-out,background-color .12s';
    mark.append(disc); document.body.append(mark);
    addEventListener('pointermove', e => { mark.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
    addEventListener('pointerdown', () => { disc.style.transform = 'scale(.8)'; disc.style.backgroundColor = 'rgba(37,34,30,.34)'; }, true);
    addEventListener('pointerup', () => { disc.style.transform = ''; disc.style.backgroundColor = 'rgba(37,34,30,.16)'; }, true);
  });
  try { localStorage.setItem('furnidraw.intros', JSON.stringify({ sketch: 999 })); } catch { /* fine */ }
};

/** Sketch opened on a blank sheet; `stage` is where the drawing is, on screen. */
async function openSketch(browser) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 });
  await context.addInitScript(MARK);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(BASE + '/editor.html#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400, height: 260 } })));
  const el = id => page.locator(`[data-editor-id="${id}"]`);
  await el('add-furniture-btn').waitFor(); await sleep(800);
  await el('add-furniture-btn').click();
  await page.locator('[data-sketch-new]').first().click();
  const sheet = page.locator('.sketch-sheet');
  await sheet.waitFor({ state: 'visible' });
  await sleep(500);
  // The blank sheet's hint goes with the first touch; the clips begin after it.
  await sheet.locator('.sk-empty').evaluate(node => { node.style.display = 'none'; });
  const stage = await sheet.locator('.sk-stage').boundingBox();
  const scale = await sheet.locator('.sk-svg').evaluate(svg => svg.getScreenCTM().a);
  const paper = await sheet.locator('.sk-stage').evaluate(node => getComputedStyle(node).backgroundColor);
  return { context, page, sheet, stage, scale, paper };
}

/** Takes the clip's frames: a stroke at the hand's own pace, a pause in real time (what settles, settles as it does). */
function recorder(page, crop) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-')), frames = [];
  let clock = 0, at = { x: crop.x + crop.width - 70, y: crop.y + crop.height - 60 };
  const snap = async () => {
    const file = path.join(dir, `f${String(frames.length).padStart(4, '0')}.png`);
    await page.screenshot({ path: file, clip: crop });
    frames.push({ file, t: clock });
  };
  const ease = u => u * u * (3 - 2 * u);
  const self = {
    async rest() { await page.mouse.move(at.x, at.y); },
    /** The pen lifted, carried to `to`. */
    async travel(to, seconds = .5) {
      const from = at, n = Math.max(2, Math.round(seconds * FPS));
      for (let k = 1; k <= n; k++) {
        const u = ease(k / n);
        await page.mouse.move(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u);
        clock += seconds / n; await snap();
      }
      at = to;
    },
    async hold(seconds) {
      const began = Date.now(), base = clock;
      do { clock = base + Math.min(seconds, (Date.now() - began) / 1000); await snap(); } while (Date.now() - began < seconds * 1000);
      clock = base + seconds;
    },
    /** A stroke: the pen carried to its start, pressed, drawn at the pace the hand drew it, lifted. */
    async stroke(points, after = .9) {
      await self.travel(points[0], .45);
      await self.hold(.12);
      await page.mouse.down();
      const base = clock - points[0].t / 1000;
      let last = clock;
      for (const p of points.slice(1)) {
        await page.mouse.move(p.x, p.y);
        clock = base + p.t / 1000;
        if (clock - last >= 1 / FPS) { await snap(); last = clock; }
      }
      at = points.at(-1);
      await self.hold(.1);
      await page.mouse.up();
      await self.hold(after);
    },
    async tap(to, after = .8) {
      await self.travel(to, .55);
      await self.hold(.15);
      await page.mouse.down(); await self.hold(.12); await page.mouse.up();
      await self.hold(after);
    },
    /** A slow drag, for a slider. */
    async drag(points, seconds, after = .9) {
      await self.travel(points[0], .55);
      await self.hold(.15);
      await page.mouse.down(); await self.hold(.1);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], n = Math.max(2, Math.round(seconds / (points.length - 1) * FPS));
        for (let k = 1; k <= n; k++) {
          const u = ease(k / n);
          await page.mouse.move(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
          clock += seconds / (points.length - 1) / n; await snap();
        }
      }
      at = points.at(-1);
      await self.hold(.1);
      await page.mouse.up();
      await self.hold(after);
    },
    /** The frames written as one looping clip that fades from and to the sheet's paper. */
    write(name, paper) {
      const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(.001, (frames[i + 1]?.t ?? clock) - f.t).toFixed(4)}`).join('\n') + `\nfile '${frames.at(-1).file}'\n`;
      fs.writeFileSync(path.join(dir, 'frames.txt'), list);
      const rgb = (paper.match(/\d+/g) ?? ['228', '221', '210']).slice(0, 3).map(v => Number(v).toString(16).padStart(2, '0')).join('');
      const out = path.join(MADE, `${name}.mp4`), fade = .28;
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'frames.txt'),
        '-vf', `fps=${FPS},scale=${CLIP.width * 2}:${CLIP.height * 2}:flags=lanczos,fade=t=in:st=0:d=${fade}:color=0x${rgb},fade=t=out:st=${(clock - fade).toFixed(3)}:d=${fade}:color=0x${rgb}`,
        '-t', clock.toFixed(3), '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out]);
      fs.rmSync(dir, { recursive: true, force: true });
      console.log(`${name}.mp4  ${clock.toFixed(1)} s  ${frames.length} frames  ${Math.round(fs.statSync(out).size / 1024)} KB`);
    },
  };
  return self;
}

/** A stroke drawn before the clip begins, quickly, and its note left to go. */
async function before(page, points) {
  await page.mouse.move(points[0].x, points[0].y); await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(p.x, p.y);
  await page.mouse.up();
  await sleep(250);
}
/** The piece as it stands on screen: the box round its boards. */
const pieceBox = sheet => sheet.locator('.sk-svg .skc-panel').evaluateAll(ps => {
  const r = ps.map(p => p.getBoundingClientRect());
  return { left: Math.min(...r.map(x => x.left)), right: Math.max(...r.map(x => x.right)), top: Math.min(...r.map(x => x.top)), bottom: Math.max(...r.map(x => x.bottom)) };
});
/** What a clip with a panel beside the piece looks at: a little more of the sheet, the piece's height at its left and the
 * whole panel at its right. */
const beside = f => ({ x: Math.round(f.left - 58), y: Math.round(f.top - 58), width: 520, height: 390 });
const line = (a, b, options) => H.hand([a, b], { pace: 520, hz: 120, wobble: 1.2, bow: .012, ...options });

const CLIPS = {
  // The outline in one go, a little off square as a hand draws it: it straightens into the piece, with its size.
  async outline({ page, box, crop, paper }) {
    const rec = recorder(page, crop);
    await rec.rest(); await rec.hold(.7);
    await rec.stroke(H.hand(H.outline(box, { sloppy: .022, gap: 5, seed: 4 }), { pace: 560, flow: .16, hz: 120, wobble: 1.5, lean: -1.2, hook: 2, seed: 4 }), 2.4);
    rec.write('outline', paper);
  },
  // Lines drawn inside: an upright down the piece, shelves across the spaces it makes.
  async inside({ page, sheet, box, crop, paper }) {
    await before(page, H.hand(H.outline(box, { seed: 2 }), { pace: 'quick', hz: 120, seed: 2 }));
    await sleep(3600);
    const f = await pieceBox(sheet), mid = (f.left + f.right) / 2, y = k => f.top + (f.bottom - f.top) * k;
    const rec = recorder(page, crop);
    await rec.rest(); await rec.hold(.5);
    await rec.stroke(line({ x: mid + 3, y: f.top + 12 }, { x: mid - 2, y: f.bottom - 22 }, { seed: 5 }), .8);
    await rec.stroke(line({ x: f.left + 9, y: y(.3) }, { x: mid - 9, y: y(.31) }, { seed: 6 }), .6);
    await rec.stroke(line({ x: mid + 9, y: y(.47) }, { x: f.right - 8, y: y(.46) }, { seed: 7 }), .6);
    await rec.stroke(line({ x: f.left + 8, y: y(.66) }, { x: mid - 8, y: y(.655) }, { seed: 8 }), 2.2);
    rec.write('inside', paper);
  },
  // A corner drawn round: it is curved, as curved as drawn, and How curved changes it.
  async corner({ page, sheet, box, crop, paper, scale }) {
    await furnish(page, sheet, box);
    const f = await pieceBox(sheet), r = 30 * scale;
    const rec = recorder(page, beside(f));
    await rec.rest(); await rec.hold(.5);
    await rec.stroke(H.hand([{ x: f.left + 1, y: f.top + r + 6, flow: .8 }, ...H.quarter({ x: f.left, y: f.top }, { x: f.left, y: f.top + r }, { x: f.left + r, y: f.top }),
      { x: f.left + r + 6, y: f.top + 1, flow: .8 }], { pace: 300, hz: 120, wobble: 1, seed: 9 }), 1.5);
    const slider = sheet.locator('.sk-pop input[type=range]'), s = await slider.boundingBox();
    const [min, max, now] = await slider.evaluate(i => [Number(i.min), Number(i.max), Number(i.value)]);
    const at = v => ({ x: s.x + 10 + (s.width - 20) * (v - min) / (max - min), y: s.y + s.height / 2 });
    await rec.drag([at(now), at(Math.min(max, now + 22)), at(now + 9)], 2.2, 2);
    rec.write('corner', paper);
  },
  // Fittings dragged in one at a time from the cards beside the drawing, and one dragged on to another space.
  async change({ page, sheet, box, paper }) {
    await furnish(page, sheet, box, .52);
    const f = await pieceBox(sheet), mid = (f.left + f.right) / 2, right = (mid + f.right) / 2, y = k => f.top + (f.bottom - f.top) * k;
    const view = { width: 660, height: 495 }, rec = recorder(page, { x: VIEW.width - view.width, y: 46, ...view });
    // The panel of what was just put in opens beside the piece, outside what this clip looks at: left out whole.
    await sheet.locator('.sk-pop').evaluate(node => { node.style.visibility = 'hidden'; });
    // The cards wanted in view, as a person scrolls to them.
    await sheet.locator('[data-kit="short"]').evaluate(card => card.scrollIntoView({ block: 'start' }));
    const card = async kind => { const b = await sheet.locator(`[data-kit="${kind}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const away = async () => { await page.keyboard.press('Escape'); };
    await rec.rest(); await rec.hold(.5);
    await rec.drag([await card('drawer'), { x: right, y: y(.9) }], .9, .5); await away();
    await rec.drag([await card('drawer'), { x: right, y: y(.8) }], .9, .5); await away();
    await rec.drag([await card('short'), { x: right, y: y(.12) }], .9, .6); await away();
    await rec.drag([{ x: right, y: y(.815) }, { x: (f.left + mid) / 2, y: y(.9) }], 1, 1.8);
    rec.write('change', paper);
  },
};

/** The piece the later clips begin with: the outline, an upright and three shelves (`first`: how far down the left one is). */
async function furnish(page, sheet, box, first = .3) {
  await before(page, H.hand(H.outline(box, { seed: 2 }), { pace: 'quick', hz: 120, seed: 2 }));
  const f = await pieceBox(sheet), mid = (f.left + f.right) / 2, y = k => f.top + (f.bottom - f.top) * k;
  await before(page, line({ x: mid + 2, y: f.top + 12 }, { x: mid - 1, y: f.bottom - 22 }, { pace: 'quick', seed: 5 }));
  await before(page, line({ x: f.left + 9, y: y(first) }, { x: mid - 9, y: y(first + .005) }, { pace: 'quick', seed: 6 }));
  await before(page, line({ x: mid + 9, y: y(.46) }, { x: f.right - 8, y: y(.46) }, { pace: 'quick', seed: 7 }));
  await before(page, line({ x: f.left + 8, y: y(first + .3) }, { x: mid - 8, y: y(first + .3) }, { pace: 'quick', seed: 8 }));
  await sleep(3600);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CLIPS)) {
      const session = await openSketch(browser), { stage, scale } = session;
      // The clip looks at the middle of the sheet; the piece, 130 × 225 cm, stands in it with room for its sizes.
      const crop = { x: Math.round(stage.x + (stage.width - CLIP.width) / 2), y: Math.round(stage.y + (stage.height - CLIP.height) / 2), ...CLIP };
      const w = 130 * scale, h = 225 * scale, left = crop.x + (CLIP.width - w) / 2 + 14, top = crop.y + 24;
      await CLIPS[name]({ ...session, crop, box: { left, right: left + w, top, bottom: top + h } });
      await session.context.close();
    }
    fs.mkdirSync(OUT, { recursive: true });
    for (const file of fs.readdirSync(MADE)) fs.copyFileSync(path.join(MADE, file), path.join(OUT, file));
  } finally { await browser.close(); fs.rmSync(MADE, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
