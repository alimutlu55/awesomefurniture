// Real browser check: the soft shade where surfaces meet (viewport/ambient-shade.ts) is smooth, with no grain in it, when
// the view stands still and while it is turned. An open white wall cabinet on a white wall is looked at close, and the
// picture of the cabinet and the wall round it is read for grain: how far a pixel stands from the mean of its four
// neighbours, edges left out. Pictures of what was read go to SHOTS when it is set.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const SPEC = { specVersion: 1, room: { width: 420, depth: 360, height: 260 }, kitchen: [
  { unit: 'drawers', against: 1, from: 10, width: 80 }, { unit: 'hob-top', width: 80 }, { unit: 'drawers', width: 60 }, { unit: 'base', width: 60 },
  { unit: 'upper', against: 1, from: 110, width: 60, empty: true }, { unit: 'upper', against: 1, from: 300, width: 60 }] };
// The most of the surface that may be grainy, in points out of a thousand.
const MOST = +(process.env.MOST || 8);
(async () => {
  const browser = await chromium.launch({ headless: true, channel: process.env.CHROME_PATH ? undefined : 'chromium', executablePath: process.env.CHROME_PATH,
    args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [] });
  const read = await browser.newPage();
  const grain = png => read.evaluate(async url => {
    const image = await createImageBitmap(await (await fetch(url)).blob()), w = image.width, h = image.height;
    const pen = new OffscreenCanvas(w, h).getContext('2d'); pen.drawImage(image, 0, 0);
    const d = pen.getImageData(0, 0, w, h).data, at = (x, y) => { const i = (y * w + x) * 4; return (d[i] + d[i + 1] + d[i + 2]) / 3; };
    let grainy = 0, read = 0;
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const p = at(x, y), round = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
      // An edge of the furniture, or of the daylight on the wall, is no grain.
      if (Math.max(...round, p) - Math.min(...round, p) > 12) continue;
      read++; if (Math.abs(p - (round[0] + round[1] + round[2] + round[3]) / 4) > .9) grainy++;
    }
    return 1000 * grainy / read;
  }, 'data:image/png;base64,' + png.toString('base64'));
  try {
    const failed = [];
    for (const [width, height, deviceScaleFactor] of [[1440, 900, 2], [1440, 900, 1]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce' }), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error' && /shader|webgl/i.test(m.text())) errors.push(m.text()); });
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/editor.html');
      await page.waitForFunction(() => window.furnidraw?.build && window.__furnidrawEditor, null, { timeout: 60000 }); await page.waitForTimeout(1500);
      const built = await page.evaluate(spec => window.furnidraw.build(spec), SPEC);
      assert.ok(built.ok, JSON.stringify(built)); await page.waitForTimeout(2500);
      const [x, y] = [width * .85, height * .15];
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 90, y + 60, { steps: 12 }); await page.mouse.up();
      await page.mouse.move(width * .45, height * .42);
      for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -200); await page.waitForTimeout(80); }
      await page.waitForTimeout(3000);
      const clip = { x: width * .68, y: height * .2, width: width * .14, height: height * .36 };
      const look = async name => {
        const png = await page.screenshot({ clip, ...(process.env.SHOTS ? { path: `${process.env.SHOTS}-${name}-${deviceScaleFactor}x.png` } : {}) }), found = await grain(png);
        console.log(`${width}x${height} at ${deviceScaleFactor}x, ${name}: ${found.toFixed(1)} of 1000 points grainy`);
        if (!(found <= MOST)) failed.push(`${name} at ${deviceScaleFactor}x: ${found.toFixed(1)}`);
      };
      await look('still');
      await page.mouse.move(x, y); await page.mouse.down();
      for (let i = 1; i <= 40; i++) await page.mouse.move(x + Math.sin(i / 15) * 30, y + Math.sin(i / 10) * 8);
      // The picture is taken with the view still turning: a step at each frame.
      await page.evaluate(([x, y]) => { let n = 0; const go = () => { n++; document.elementFromPoint(x, y)?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x + 14 + n % 2, clientY: y, pointerId: 1, buttons: 1 })); window.__turn = requestAnimationFrame(go); }; go(); }, [x, y]);
      await look('turning');
      await page.evaluate(() => cancelAnimationFrame(window.__turn)); await page.mouse.up();
      assert.deepEqual(errors, []); await page.close();
    }
    assert.deepEqual(failed, [], `the shade is grainy (at most ${MOST} of 1000 points may be)`);
    console.log('Corner shade: smooth, still and turning.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
