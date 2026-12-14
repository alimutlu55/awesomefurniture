// Run against the local Vite server. Sample the same contact texture used by the editor.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const spec = { specVersion: 1, room: { width: 360, depth: 300, height: 260 },
  wardrobes: Array.from({length: 5}, (_,i) => ({ against: 1, from: 30 + i*60, width: 60, depth: 60, height: 90, doors: 'hinged' })) };

(async () => {
  const browser = await chromium.launch({headless:true});
  const errors = [];
  try {
    for (const width of [1440,375]) {
      const page = await browser.newPage({ viewport: { width, height: width===375 ? 812 : 900 },
        hasTouch: width===375, isMobile: width===375, reducedMotion:'reduce' });
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (/shader error|VALIDATE_STATUS|GL_INVALID/i.test(m.text())) errors.push(m.text()); });
      await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
      await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
      await page.waitForFunction(() => window.furnidraw?.describe()?.wardrobes?.length === 5);
      await page.waitForTimeout(1500);
      if (process.env.SHADOW_OUTPUT) await page.screenshot({path: process.env.SHADOW_OUTPUT + '-' + width + '.png'});
      const result = await page.evaluate(async () => {
        const { createViewportResources } = await import('/src/presentation/viewport/viewport-resources.js');
        const res = createViewportResources(document.createElement('canvas'));
        try {
          const canvas = res.contact.material.map.image;
          const n = canvas.width, data = canvas.getContext('2d').getImageData(0,0,n,n).data;
          const alpha = (x,y) => data[(y*n+x)*4+3]/255;
          // Two side-by-side cabinets. Their shadow planes are 1.45 widths by 2.7 depths.
          const edge = Math.floor(n*(.5-.5/1.45));
          const front = Math.ceil(n*(.5+.5/2.7));
          let worst = 0;
          for(let y=front; y<n; y++) {
            const joint = 1-(1-alpha(edge,y))*(1-alpha(n-1-edge,y));
            worst = Math.max(worst,Math.abs(joint-alpha(n/2,y)));
          }
          return { worst, contact: alpha(n/2,front), outside: alpha(n/2,n-1) };
        } finally { res.dispose(); }
      });
      console.log(width,result);
      if (result.worst > .06) errors.push('Shadow opacity changes at cabinet joints by '+result.worst);
      assert.ok(result.contact > .2 && result.outside < .01);
      await page.close();
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
