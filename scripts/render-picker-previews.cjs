// Run against the local Vite server. Only the resulting WebPs ship to phones.
const { chromium } = require('playwright');
const fs = require('node:fs');
const { isStudio, onLightGround } = require('./lib/light-ground.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const out = 'public/assets/picker';
(async () => {
  fs.mkdirSync(out, {recursive:true});
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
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
      window.studio = await import('/scripts/lib/picker-studio.mjs');
      return window.studio.keys;
    });
    await page.waitForLoadState('networkidle');
    for (const key of keys) {
      if (process.argv.length > 2 && !process.argv.slice(2).includes(key)) continue;
      console.log(key);
      const data = await page.evaluate(key => window.studio.render(key), key);
      fs.writeFileSync(out+'/'+key+'.webp', Buffer.from(data.split(',')[1], 'base64'));
    }
  } finally { await browser.close(); }
})();
