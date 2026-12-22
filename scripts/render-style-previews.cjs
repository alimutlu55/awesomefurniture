// Run beside Vite: MOBILE_TEST_URL=http://127.0.0.1:5173 node scripts/render-style-previews.cjs [style...]
// The Style cards at the head of Finish: one sideboard in every finished style (src/domain/furniture/piece-styles.ts), built
// by the `style` step as an agent asks for it and photographed by the editor's own product studio. Nothing is drawn.
const { chromium } = require('playwright');
const fs = require('node:fs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const out = 'public/assets/picker/styles';
// Narrow enough that a leg, a knob and the top's edge are seen on a card a third of a phone wide.
const sideboard = style => ({ specVersion: 1, room: { width: 420, depth: 360, height: 260 }, storage: [{ piece: 'sideboard', against: 1, from: 120, width: 130, steps: [{ do: 'style', style }] }] });
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 820 }, reducedMotion: 'reduce' });
    await page.routeWebSocket('**/*', ws => ws.close());
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (!/product-(preview|studio)\.ts$/.test(url.pathname)) return route.continue();
      const response = await route.fetch(), was = await response.text();
      // A card is three wide by two high, seen from a little to one side and over the top.
      const body = was.replace('canvas.width = 960', 'canvas.width = 540').replace('canvas.height = 1200', 'canvas.height = 360')
        .replace(/environment, group, canvas, 0, company/, 'environment, group, canvas, .2, company').replace(/shot\(["']front["']\)/, 'shot("angle")').replace(/\.36 \* \.82/, '.36 * .9');
      await route.fulfill({ response, body });
    });
    await page.goto(base + '/editor.html');
    await page.waitForFunction(() => window.furnidraw?.build, null, { timeout: 60000 });
    const styles = await page.evaluate(async () => (await import('/src/domain/furniture/piece-styles.ts')).PIECE_STYLES.map(style => style.key));
    for (const style of styles.filter(key => process.argv.length <= 2 || process.argv.slice(2).includes(key))) {
      const built = await page.evaluate(spec => window.furnidraw.build(spec), sideboard(style));
      if (!built.ok) throw Error(style + ': ' + JSON.stringify(built.problems));
      await page.waitForTimeout(1500);
      await page.locator('.product-open').evaluate(button => button.click());
      const modal = page.locator('.product-preview');
      await modal.locator('.product-save:enabled').waitFor({ state: 'attached', timeout: 120000 });
      const data = await modal.locator('canvas').evaluate(canvas => canvas.toDataURL('image/webp', .9).split(',')[1]);
      fs.writeFileSync(`${out}/${style}.webp`, Buffer.from(data, 'base64'));
      console.log(style, Math.round(data.length * .75 / 1024) + ' kB');
      await modal.locator('.product-close').click();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
