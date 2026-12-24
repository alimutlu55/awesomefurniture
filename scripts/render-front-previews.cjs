// Run with the local Vite server. Each handle finish is a single lazy-loaded sheet in registry order.
const { chromium } = require('playwright');
const fs = require('node:fs');
const { isStudio, onLightGround } = require('./lib/light-ground.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const out = 'public/assets/picker/fronts';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage();
    await page.routeWebSocket('**/*', ws => ws.close());
    await page.route('**/*', async r => {
      const url = new URL(r.request().url());
      if (url.origin !== base) return r.abort();
      if (!isStudio(url)) return r.continue();
      const response = await r.fetch();
      return r.fulfill({ response, body: onLightGround(await response.text()) });
    });
    await page.goto(base + '/editor.html');
    const keys = await page.evaluate(async () => {
      await import('/scripts/lib/platform-mount.mjs');
      window.studio = await import('/scripts/lib/front-studio.mjs');
      return window.studio.keys;
    });
    await page.waitForLoadState('networkidle');
    for (const key of keys) {
      if (process.argv.length > 2 && !process.argv.slice(2).includes(key)) continue;
      const data = await page.evaluate(key => window.studio.render(key), key);
      fs.writeFileSync(out + '/' + key + '.webp', Buffer.from(data.split(',')[1], 'base64'));
      console.log(key);
    }
  } finally { await browser.close(); }
})();
