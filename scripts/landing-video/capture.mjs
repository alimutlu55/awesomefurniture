import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { design, wardrobe, room } from './design.mjs';
const output = process.env.CAPTURE_DIR || '/tmp/furnidraw-landing-frames';
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const base = process.env.STUDIO_URL || 'https://awesomefurniture-dev.alimutlu535529.workers.dev/editor/?lang=en';
const wanted = process.argv.slice(2);
for (const stage of wanted.length ? wanted : ['walls', 'dimensions', 'studio', 'beauty', 'parametric', 'autolayout', 'joinery', 'drawings', 'render']) {
    const context = await browser.newContext({ viewport: { width: 1088, height: 680 }, deviceScaleFactor: 2,
        locale: 'en-US', colorScheme: 'light', storageState: process.env.FURNIDRAW_STORAGE_STATE });
    const p = await context.newPage();
    p.on('response', async (response) => { if (response.url().includes('/api/design-image')) {
        const body = await response.json().catch(() => ({}));
        console.log('Studio AI response', response.status(), body.error?.code || body.code || '', response.headers()['x-request-id'] || '');
    } });
    p.setDefaultTimeout(45000);
    const el = id => p.locator('[data-editor-id="' + id + '"]');
    const action = key => p.locator('[data-action="' + key + '"]:visible').first();
    const btn = name => p.getByRole('button', { name, exact: true });
    /** Saves a settled frame, and where the pointer goes next (`next`: a control or a point in px) for encode.py. */
    const targets = {};
    async function shot(key, next) {
        await p.waitForTimeout(700);
        if (next) {
            const box = Array.isArray(next) ? { x: next[0], y: next[1], width: 0, height: 0 } : await next.boundingBox();
            targets[key] = [(box.x + box.width / 2) / 1088, (box.y + box.height / 2) / 680];
        }
        await p.screenshot({ path: join(output, key + '.jpg'), type: 'jpeg', quality: 96, timeout: 60000 });
        console.log(key);
    }
    async function open(spec) {
        if (stage === 'drawings' && process.env.EMBED_DRAWINGS === '1') {
            const origin = new URL(base).origin;
            if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
                throw Error('Embedded editor needs the local development server');
            // The host page carries the editor page's own business entry, which the editor installs from.
            const entry = /<script[^>]*id="fd-business"[\s\S]*?<\/script>/.exec(await (await fetch(base)).text())?.[0] ?? '';
            await p.route(origin + '/recording-host', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><meta charset="utf-8">' + entry
                + '<style>html,body,main{height:100%;margin:0}</style><main></main></html>' }));
            await p.goto(origin + '/recording-host');
            await p.evaluate(async (spec) => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
            const { projectToScene } = createEditorMapper({ studioCtx: pageStudioCtx });
                const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
                const { buildFromSpec } = await import('/src/spec/application/build-from-spec.ts');
                const { specOffer } = await import('/src/spec/application/spec-offer.ts');
                const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts');
                const { createEditorMapper } = await import('/src/saving/application/editor-mapper.ts');
                const built = buildFromSpec(spec, 'landing-wardrobe', { offer: specOffer(platformCatalog()) });
                mountEditor({ ...platformMount(), root: document.querySelector('main'), initialScene: projectToScene(built.project) });
            }, spec);
        }
        else
            await p.goto(base + '#spec=' + encodeURIComponent(JSON.stringify(spec)), { waitUntil: 'domcontentloaded' });
        await btn('Room').waitFor({ timeout: 90000 });
        await p.waitForTimeout(1100);
        // The next-step note a design opens with is closed, as a person would, so it covers nothing in the film.
        const note = p.getByText(/See how it is built\./).first();
        if (await note.isVisible().catch(() => false)) {
            await note.locator('xpath=..').getByRole('button').first().click();
            await p.waitForTimeout(300);
        }
    }
    /** The room's plan, drawn back so that every wall stands clear of the toolbar. */
    async function plan() {
        await btn('Room').click();
        await btn('2D').click();
        await p.mouse.move(544, 90);
        await p.mouse.wheel(0, 260);
        await p.waitForTimeout(400);
    }
    async function select() {
        const v = await el('view').boundingBox();
        for (const [x, y] of [[.55, .45], [.5, .45], [.5, .62], [.55, .37], [.5, .37]]) {
            await p.mouse.click(v.x + v.width * x, v.y + v.height * y);
            if (await action('resize').isVisible())
                return;
        }
        throw Error('Cabinet selection failed');
    }
    try {
        if (stage === 'dimensions') {
            await open({ ...design, room: { ...room, openings: [] }, wardrobes: [] });
            await plan();
            for (const [wall, length] of [[1, 320], [2, 420]]) {
                await p.locator('.sp2d-wall-poly[data-wall-id="w' + wall + '"]').click({ force: true });
                await action('wall-size').click();
                const field = p.locator('input[data-shape-field="length"]:visible').first();
                await field.fill(String(length));
                await field.press('Tab');
                await shot('wall-size-' + wall);
                await btn('Close settings').click();
                await p.keyboard.press('Escape');
            }
        }
        else if (stage === 'beauty') {
            await open(design);
            await select();
            await action('resize').click();
            await btn('Close settings').click();
            await shot('finished');
        }
        else if (stage === 'walls') {
            await open({ ...design, room: { ...room, openings: [] }, wardrobes: [] });
            await plan();
            const walls = p.locator('.sp2d-wall-poly');
            const corners = await walls.evaluateAll(es => es.map(e => {
                const pts = [...e.points];
                return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
            }));
            const points = [[corners[3].x, corners[0].y], [corners[1].x, corners[0].y], [corners[1].x, corners[2].y], [corners[3].x, corners[2].y]];
            for (let i = 0; i < 4; i++) {
                await walls.first().click({ force: true });
                await p.keyboard.press('Delete');
                await p.waitForTimeout(180);
            }
            if (await walls.count())
                throw Error('Wall deletion did not produce a blank plan');
            await p.keyboard.press('w');
            for (let i = 0; i <= 4; i++) {
                const point = await p.locator('[id$="sp2d-world"]').evaluate((g, [x, y]) => { const v = new DOMPoint(x, y).matrixTransform(g.getScreenCTM()); return [v.x, v.y]; }, points[i % 4]);
                await p.mouse.move(...point, { steps: 16 });
                await p.mouse.click(...point);
                if (i) {
                    const next = points[(i + 1) % 4];
                    await shot('wall-' + i, i < 4 ? await p.locator('[id$="sp2d-world"]').evaluate((g, [x, y]) => {
                        const v = new DOMPoint(x, y).matrixTransform(g.getScreenCTM()); return [v.x, v.y]; }, next) : undefined);
                }
            }
            await p.keyboard.press('Escape');
            if (await walls.count() !== 4)
                throw Error('Expected four drawn walls');
        }
        else if (stage === 'studio') {
            await open({ ...design, room: { ...room, openings: [] }, wardrobes: [] });
            await plan();
            await shot('plan');
            const wall = id => p.locator('.sp2d-wall-poly[data-wall-id="w' + id + '"]');
            await wall(3).click({ force: true });
            await shot('wall');
            await action('new').click();
            await btn('Openings').click();
            await p.locator('[data-add-room="door"]:visible').first().click();
            await shot('door');
            await wall(2).click({ force: true });
            await action('new').click();
            await btn('Openings').click();
            await p.locator('[data-add-room="window"]:visible').first().click();
            await shot('window');
            // Return to the canonical measured room for the room-to-furniture cut.
            await p.goto('about:blank');
            await open({ ...design, wardrobes: [] });
            await plan();
            await shot('plan-openings');
            await btn('3D').click();
            await shot('room3d');
            await p.mouse.move(630, 380);
            await p.mouse.down();
            await p.mouse.move(602, 370, { steps: 24 });
            await p.mouse.up();
            await shot('room-orbit');
        }
        else {
            await open(stage === 'parametric' ? { ...design, wardrobes: [{ ...wardrobe, from: 10 }] } : ['autolayout', 'joinery'].includes(stage) ? { ...design, wardrobes: [{ ...wardrobe, for: undefined, autoDesign: false }] } : design);
            await select();
            if (stage === 'overview') await shot('model');
            if (stage === 'parametric') {
                await shot('model-resize');
                await action('resize').click();
                await shot('size', p.locator('[data-shape-field="width"]:visible'));
                for (const width of [300, 240]) {
                    await p.locator('[data-shape-field="width"]:visible').fill(String(width));
                    await p.locator('[data-shape-field="width"]:visible').press('Enter');
                    await p.waitForTimeout(250);
                    const actual = await p.evaluate(() => window.furnidraw.describe().wardrobes[0].width);
                    if (Math.abs(actual - width) > .1)
                        throw Error('Width constrained to ' + actual);
                    await shot('width-' + width, width === 300 ? p.locator('[data-shape-field="width"]:visible') : undefined);
                }
                await btn('Close settings').click();
                await action('fronts').click();
                const swatches = p.locator('[data-decor-zone="carcass"]:visible');
                await swatches.filter({ hasText: /white/i }).first().click();
                await shot('white');
                await swatches.filter({ hasText: /oak/i }).first().click();
                await shot('oak');
            }
            if (stage === 'autolayout') {
                await shot('empty', action('auto'));
                await action('auto').click();
                const fields = p.locator('input[type=number]:visible');
                await shot('storage', fields.first());
                for (const [i, n] of [[0, 30], [1, 0], [2, 4], [3, 0], [4, 0], [5, 12], [6, 10], [7, 0]]) {
                    await fields.nth(i).fill(String(n));
                    await fields.nth(i).press('Tab');
                }
                await shot('storage-filled');
                const use = p.getByRole('button', { name: 'Use this layout' }).first();
                await use.scrollIntoViewIfNeeded();
                await shot('proposals');
                await use.click();
                await shot('layout');
            }
            if (stage === 'joinery') {
                for (const [kind, group] of [['shelf', 'shelves'], ['drawer', 'drawers']]) {
                    await action('add-item').click();
                    const category = p.locator('[data-category="' + group + '"]:visible').first();
                    if (await category.isVisible())
                        await category.click();
                    const card = p.locator('[data-m="' + kind + '"]:visible:not([aria-disabled="true"])').first();
                    await card.scrollIntoViewIfNeeded();
                    await shot(kind === 'shelf' ? 'choose-shelf' : 'choose-drawer', card);
                    await card.click({ timeout: 8000 });
                    await shot(kind === 'shelf' ? 'added-shelf' : 'added-drawer');
                    if (!await action('add-item').isVisible())
                        await select();
                }
                await action('handles').click();
                await p.locator('.hp-tabs').getByRole('tab', { name: 'Handles' }).click();
                const knob = p.locator('[data-handle-kind="knob"]:visible').first();
                await shot('hinged', knob);
                await knob.click();
                await shot('handle', btn('Close settings'));
                await btn('Close settings').click();
                await p.waitForTimeout(400);
                if (!await action('make').isVisible())
                    await select();
                await action('make').click();
                await action('make-parts').click();
                await p.locator('.make-panel [data-tab="cutting"]').click();
                await shot('joinery-cut');
            }
            if (stage === 'drawings') {
                await btn('Menu').click();
                const drawings = p.getByRole('menuitem', { name: /Technical drawings/i });
                await shot('menu', drawings);
                await drawings.click();
                const sheets = p.locator('.drawings-sheets img');
                await sheets.first().waitFor();
                console.log('sheets', await sheets.evaluateAll(es => es.map(e => e.alt)));
                await shot('drawing-plan');
                const wallSheet = p.locator('.drawings-sheets img[alt*="elevation" i]').first();
                await wallSheet.scrollIntoViewIfNeeded();
                await shot('elevation');
                await btn('Zoom in').click();
                await wallSheet.scrollIntoViewIfNeeded();
                await shot('elevation-detail');
                await p.locator('.drawings-sheets img[alt*="cutting" i]').first().scrollIntoViewIfNeeded();
                await shot('drawing-list');
            }
            if (stage === 'render') {
                await shot('model');
                await btn('AI image').click();
                const dialog = p.getByRole('dialog', { name: 'Choose a look' });
                const style = process.env.RENDER_STYLE || 'realistic';
                await dialog.locator('[data-style="' + style + '"]').click();
                await shot('ai');
                if (process.env.FURNIDRAW_STORAGE_STATE) {
                    await dialog.locator('.ai-create').click();
                    const news = p.locator('.ai-news'), result = p.locator('.ai-one figure img');
                    await news.locator('p').waitFor({ timeout: 210000 });
                    if (!await news.locator('.ai-news-view').isVisible())
                        throw Error(await news.innerText());
                    await news.locator('.ai-news-view').click();
                    await p.locator('.ai-card-open').first().click();
                    await result.waitFor();
                    await result.evaluate(image => image.decode());
                    await shot('ai-result');
                    const photo = await result.evaluate(async (image) => { const bitmap = await createImageBitmap(await (await fetch(image.src)).blob()); const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height; canvas.getContext('2d').drawImage(bitmap, 0, 0); return canvas.toDataURL('image/jpeg', .96).split(',')[1]; });
                    await writeFile(join(output, 'photo.jpg'), Buffer.from(photo, 'base64'));
                }
                else
                    throw Error('AI image generation needs a signed-in test account with credits.');
            }
        }
    }
    catch (e) {
        console.error(stage, e.message, await p.locator('button:visible').allTextContents());
        process.exitCode = 1;
    }
    finally {
        await writeFile(join(output, 'targets-' + stage + '.json'), JSON.stringify(targets));
        await context.close();
    }
}
await browser.close();
