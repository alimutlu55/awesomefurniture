// The AI image window, used in a page as a person uses it. An image that was started is always there for the person (ALi,
// 23 December 2026: "we should give the image to users anyways even if they cancelled, and we save it somewhere so they can
// reach"): whoever closes the window hears when it is ready, and finds it under "Your images" for 7 days.
import '../helpers/vite-imports';
import { page } from '../helpers/browser-page';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { DesignImageRequest, DesignImageView } from '../../src/pictures/application/projects/design-image';
import { bindDesignImageViewer } from '../../src/pictures/presentation/design-image-viewer';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';
import { setLanguage } from '../../src/kit/presentation/i18n/language';
import { APP_LANGUAGES } from '../../src/kit/presentation/i18n/languages';
import { translateMessage } from '../../src/kit/presentation/i18n/message';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';

const EMPTY_ROOM = { specification: { design: { furniture: [] } }, references: [] } as unknown as DesignImageRequest;
const OAK_WARDROBE = { specification: { design: { furniture: [{ product: 'wardrobe', fin: 'Oak' }] } }, references: [] } as unknown as DesignImageRequest;
const texture = () => new Response('oak', { headers: { 'Content-Type': 'image/webp' } });
const id = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const image = (n: number, more: Partial<DesignImageView> = {}): DesignImageView =>
  ({ id: id(n), style: 'realistic', status: 'ready', failure: null, createdAt: '2026-12-23T12:00:00.000Z', availableUntil: '2026-12-30T12:00:00.000Z', ...more });
const making = (n: number) => image(n, { status: 'making', availableUntil: null });
const failed = (n: number) => image(n, { status: 'failed', failure: 'PROVIDER_ERROR', availableUntil: null });
const refusal = (status: number, code: string) => Response.json({ error: { code, message: 'Set GEMINI_API_KEY on the server.' } }, { status });

/** The window lets the page be drawn twice before it takes pictures of the design, and before it orders. */
const drawn = async () => { await page.pause(20); await page.pause(20); };

/** The editor's page with the window's button, and a server that keeps `images`. `answer` stands in for one request. */
async function editor(t: TestContext, images: DesignImageView[] = [], { guest = false, design = EMPTY_ROOM } = {}) {
  page.open('/editor/', '<div id="app"><div id="topright"></div></div>');
  const server = { images, asked: [] as string[], answer: null as null | ((asked: string) => Response | Promise<Response> | undefined), texture: texture as () => Response | Promise<Response>,
    /** Takes the order that was just sent; the same one sent again is still one image. */
    take() {
      if (!orders.has(key)) { const ordered = making(server.images.length + 1); orders.set(key, ordered.id); server.images = [ordered, ...server.images]; }
      return server.images.find(one => one.id === orders.get(key))!;
    } };
  /** The orders the server has taken, by the key they came with. */
  const orders = new Map<string, string>();
  let key = '';
  t.mock.method(page.window, 'fetch', async (path: string, init: RequestInit = {}) => {
    if (!path.startsWith('/api/')) return server.texture();
    const asked = `${init.method ?? 'GET'} ${path.replace('/api/design-images', '').replace(/a0000000-.*-0*(\d)/, '$1') || '/'}`;
    server.asked.push(asked);
    if (asked === 'POST /') key = new Headers(init.headers).get('Idempotency-Key')!;
    init.signal?.throwIfAborted();
    const instead = await server.answer?.(asked);
    if (instead) return instead;
    if (asked === 'POST /') return Response.json({ image: server.take(), credits: { balance: 20, cost: 10 } }, { status: 202 });
    if (asked === 'GET /') return Response.json({ images: server.images });
    const one = server.images.find(kept => path.includes(kept.id));
    if (!one) return refusal(404, 'NOT_FOUND');
    if (asked.startsWith('DELETE')) { server.images = server.images.filter(kept => kept !== one); return new Response(null, { status: 204 }); }
    return new Response('picture ' + one.id, { headers: { 'Content-Type': 'image/jpeg' } });
  });
  const app = page.window.document.querySelector<HTMLElement>('#app')!, lifetime = createEditorLifetime(), said: string[] = [], paid: string[] = [], tracked: string[] = [];
  const credits = { needsAccount: () => { if (guest) said.push('sign in'); return guest; }, resume() {}, open() {}, client: {
    feature: () => ({ cost: 10 }), wallet: { balance: 30 }, subscribe: () => () => {}, headers: async (more = {}) => ({ ...more, Authorization: 'Bearer token' }),
    balance: (now: number) => { paid.push('balance ' + now); }, refresh: async () => { paid.push('refresh'); } } };
  bindDesignImageViewer({ studioCtx, lifetime: lifetime as never, capture: () => design, credits: credits as never, toast: message => { said.push(message); },
    dom: { host: app, $: (selector: string) => page.window.document.querySelector(selector) } as never,
    analytics: { track: (event: string) => { tracked.push(event); }, summary: () => ({ product: 'wardrobe', pieces: 1 }) } as never });
  t.after(async () => { lifetime.dispose(); await page.pause(0); });
  const find = <T extends Element = HTMLElement>(selector: string) => app.querySelector<T>(selector)!;
  return {
    server, said, paid, tracked, find, lifetime,
    /** What the window shows: the choice of a look, the image being made, a picture, or the person's images. */
    get shows() { return find('.ai-overlay').hidden ? 'nothing' : find('.ai-dialog').dataset.state; },
    /** The cards of "Your images", each in its own words. */
    get cards() { return [...app.querySelectorAll('.ai-card')].map(card => card.textContent!.replace(/\s+/g, ' ').trim()); },
    get error() { const { hidden, textContent } = find('.ai-select-view .ai-error'); return hidden ? null : textContent; },
    /** The server ends the newest image that is being made. */
    ends(how: (n: number) => DesignImageView) { const ended = server.images.find(one => one.status === 'making')!; server.images = server.images.map(one => one === ended ? how(Number(one.id.at(-1))) : one); },
    async open() { await page.press('Generate image with AI', 100); await drawn(); },
    async start() { await this.open(); await page.press(/^Generate image/, 100); await drawn(); },
  };
}

test('an image is ordered, waited for and shown, with the day until which it is kept', async t => {
  const desk = await editor(t);
  await desk.start();
  assert.deepEqual([desk.shows, desk.paid], ['generating', ['balance 20']]);
  await page.pause(8000);
  assert.equal(desk.shows, 'generating');
  desk.ends(image);
  await page.pause(4000);
  assert.equal(desk.shows, 'result');
  assert.match(desk.find('.ai-result-view').textContent!, /Here until December 30 · Save it to keep it longer\./);
  const save = desk.find<HTMLAnchorElement>('.ai-download');
  assert.deepEqual([save.download, save.href], ['design-ai.jpg', desk.find<HTMLImageElement>('.ai-result-figure img').src]);
  assert.match(save.href, /^blob:/);
  assert.equal(desk.server.asked.filter(asked => asked === 'POST /').length, 1);
  assert.deepEqual(desk.tracked, ['ai_image_dialog_opened', 'ai_image_generation_started', 'ai_image_generation_completed']);
  const { length } = desk.server.asked;
  await page.pause(60_000);
  assert.equal(desk.server.asked.length, length, 'with no image being made nothing is asked any more');
});

test('who closes the window while an image is made hears when it is ready, and finds it on opening the window again', async t => {
  const desk = await editor(t);
  await desk.start();
  assert.match(desk.find('.light-orbit-caption').textContent!, /You can close this: your image will wait in “Your images” for 7 days\./);
  await page.press('Close');
  assert.deepEqual([desk.shows, desk.said], ['nothing', []]);
  desk.ends(image);
  await page.pause(4000);
  assert.deepEqual([desk.shows, desk.said], ['nothing', ['Your AI image is ready. Open “AI image” to see it.']]);
  await desk.open();
  assert.equal(desk.shows, 'result');
  assert.match(desk.find<HTMLImageElement>('.ai-result-figure img').src, /^blob:/);
  assert.deepEqual(desk.tracked.filter(event => /generation/.test(event)), ['ai_image_generation_started', 'ai_image_generation_completed']);
});

test('who closes it before the server has answered the order gets the image as well', async t => {
  const desk = await editor(t);
  let take = () => {};
  desk.server.answer = asked => asked === 'POST /' ? new Promise(resolve => { take = () => resolve(undefined as never); }) : undefined;
  await desk.start();
  await page.key('Escape');
  assert.equal(desk.shows, 'nothing');
  take();
  await page.pause(100);
  assert.deepEqual([desk.paid, desk.server.images.length], [['balance 20'], 1]);
  desk.ends(image);
  await page.pause(4000);
  assert.equal(desk.said.length, 1);
});

test('an image the list knows before its order is answered is there once, and is said to be ready once', async t => {
  const desk = await editor(t);
  let answer = () => {};
  desk.server.answer = asked => asked === 'POST /' ? new Promise(resolve => {
    desk.server.images = [making(1)];
    answer = () => resolve(Response.json({ image: making(1), credits: { balance: 20, cost: 10 } }, { status: 202 }));
  }) : undefined;
  await desk.start(); await page.press('Close'); await desk.open(); await page.press(/^Your images/);
  answer(); await page.pause(100);
  assert.equal(desk.cards.length, 1);
  await page.press('Close dialog');
  desk.ends(image);
  await page.pause(4000);
  assert.equal(desk.said.length, 1);
});

test('an image that is gone while it is waited for leaves the person with the images there are', async t => {
  const desk = await editor(t);
  await desk.start();
  desk.server.images = [];
  await page.pause(4000);
  assert.deepEqual([desk.shows, desk.cards], ['images', []]);
});

test('an image that cannot be made says so, where the person is, and shows the credits that are back', async t => {
  const watching = await editor(t);
  await watching.start();
  watching.ends(failed);
  await page.pause(4000);
  assert.deepEqual([watching.shows, watching.error, watching.paid], ['select', 'We couldn’t create your image. Please try again.', ['balance 20', 'refresh']]);

  const away = await editor(t);
  await away.start(); await page.press('Close');
  away.ends(failed);
  await page.pause(4000);
  assert.deepEqual([away.said, away.paid], [['An AI image could not be created. Your credits are back.'], ['balance 20', 'refresh']]);
});

test('an order the server refuses is an error on the page, in the page\'s own words', async t => {
  const desk = await editor(t);
  desk.server.answer = asked => asked === 'POST /' ? refusal(429, 'RATE_LIMITED') : undefined;
  await desk.start();
  assert.deepEqual([desk.shows, desk.error], ['select', 'Please wait a minute before creating another image.']);
});

test('a lost connection or a busy server only delays an image that is being made', async t => {
  const desk = await editor(t);
  await desk.start();
  const trouble = [() => { throw new TypeError('Failed to fetch'); }, () => refusal(429, 'RATE_LIMITED'), () => new Response('<h1>502</h1>', { status: 502 })];
  desk.server.answer = asked => asked === 'GET /' ? trouble.shift()?.() : undefined;
  desk.ends(image);
  await page.pause(12_000);
  assert.deepEqual([desk.shows, trouble.length], ['generating', 0]);
  await page.pause(4000);
  assert.equal(desk.shows, 'result');
});

test('an order whose answer is lost on the way is sent again, and the server knows it: one image, paid for once', async t => {
  const desk = await editor(t, [image(1)]), lost = () => { throw new TypeError('Failed to fetch'); };
  // The first is taken and its answer lost; then the connection is gone; then the server is busy, and still writing the first one down.
  const answers = [() => { desk.server.take(); return lost(); }, lost, () => refusal(429, 'RATE_LIMITED'), () => refusal(409, 'ORDER_PENDING'), () => refusal(503, 'CREDITS_UNAVAILABLE'), () => refusal(502, 'GENERATION_FAILED')];
  desk.server.answer = asked => asked === 'POST /' ? answers.shift()?.() : undefined;
  await desk.start();
  await page.pause(150_000);
  assert.deepEqual([desk.shows, desk.paid, answers.length], ['generating', [], 0]);
  await page.pause(60_000);
  assert.deepEqual([desk.shows, desk.paid, desk.server.images.length], ['generating', ['balance 20'], 2]);
  desk.ends(image);
  await page.pause(4000);
  assert.equal(desk.shows, 'result');
  assert.ok(desk.server.asked.includes('GET /2/file'), 'the new image, not the one that was there');
});

test('an order that never arrived is taken when it is sent again; one the server then refuses says why', async t => {
  const desk = await editor(t);
  let first = true;
  desk.server.answer = asked => { if (asked !== 'POST /' || !first) return undefined; first = false; throw new TypeError('Failed to fetch'); };
  await desk.start(); await page.pause(4000);
  assert.deepEqual([desk.shows, desk.paid, desk.server.images.length], ['generating', ['balance 20'], 1]);

  for (const [code, said] of [['NOT_STARTED', 'Image generation is temporarily unavailable. Please try again later.'], ['SIGN_IN_REQUIRED', 'Your session has ended. Reload the page and try again.']] as const) {
    const refused = await editor(t), answers = [() => new Response('<h1>502</h1>', { status: 502 }), () => refusal(409, code)];
    refused.server.answer = asked => asked === 'POST /' ? answers.shift()!() : undefined;
    await refused.start(); await page.pause(4000);
    assert.deepEqual([refused.shows, refused.error, refused.paid], ['select', said, ['refresh']]);
  }
});

test('after ten minutes without an answer an order is not sent any more, nor by a computer that wakes the next day', async t => {
  let asleep = 0;
  t.mock.method(Date, 'now', () => performance.now() + asleep);
  const unanswered = async () => {
    const desk = await editor(t);
    desk.server.answer = asked => { if (asked === 'POST /') throw new TypeError('Failed to fetch'); return undefined; };
    await desk.start(); await page.press('Close');
    return { said: desk.said, get orders() { return desk.server.asked.filter(asked => asked === 'POST /').length; } };
  };
  const offline = await unanswered();
  await page.pause(9 * 60_000);
  assert.deepEqual(offline.said, []);
  await page.pause(2 * 60_000);
  const { orders } = offline;
  assert.deepEqual(offline.said, ['We could not find out whether your image was ordered. Look in “Your images” before you order it again.']);
  await page.pause(10 * 60_000);
  assert.equal(offline.orders, orders);

  const overnight = await unanswered();
  asleep = 8 * 3_600_000;
  await page.pause(4000);
  assert.deepEqual([overnight.orders, overnight.said.length], [1, 1]);

  // It was taken after all: the window says to look before ordering again, and has the image.
  const desk = await editor(t);
  desk.server.answer = asked => { if (asked !== 'POST /') return undefined; desk.server.take(); desk.ends(image); throw new TypeError('Failed to fetch'); };
  await desk.start();
  asleep += 3_600_000;
  await page.pause(4000);
  assert.deepEqual([desk.shows, desk.error], ['select', 'We could not find out whether your image was ordered. Look in “Your images” before you order it again.']);
  await page.press(/^Your images 1$/);
  assert.equal(desk.cards.length, 1);
});

test('an image that is ready before its lost order is answered is said to be ready once, and shown to who waits for it', async t => {
  /** The server takes the order, and two answers are lost: the third comes after 12 seconds. */
  const lost = async (images: DesignImageView[] = []) => {
    const desk = await editor(t, images);
    let answers = 2;
    desk.server.answer = asked => { if (asked !== 'POST /' || !answers) return undefined; answers--; desk.server.take(); throw new TypeError('Failed to fetch'); };
    await desk.start();
    return { ...desk, get shows() { return desk.shows; }, get error() { return desk.error; }, get orders() { return desk.server.asked.filter(asked => asked === 'POST /').length; } };
  };
  for (const [how, line] of [[image, 'Your AI image is ready. Open “AI image” to see it.'], [failed, 'An AI image could not be created. Your credits are back.']] as const) {
    const away = await lost();
    await page.press('Close', 100); await page.press('Generate image with AI', 100); await page.press(/^Your images/, 100); await page.press('Close dialog', 100);
    away.ends(how);
    await page.pause(4500);
    assert.deepEqual([away.said, away.orders], [[line], 2], 'the list told it first');
    await page.pause(12_000);
    assert.deepEqual([away.said, away.orders], [[line], 3]);
  }
  // While another one is being made the list is asked all the time, and knows this one's end before its order is answered.
  for (const others of [[], [making(1)]]) {
    const waiting = await lost(others);
    await page.pause(4500);
    waiting.ends(image);
    await page.pause(8000);
    assert.deepEqual([waiting.shows, waiting.orders], ['result', 3]);
  }
  const failing = await lost([making(1)]);
  await page.pause(4500);
  failing.ends(failed);
  await page.pause(8000);
  assert.deepEqual([failing.shows, failing.error, failing.find('.ai-notice').hidden], ['select', 'We couldn’t create your image. Please try again.', true], 'said once');
});

test('one press orders one image: not a second for a press more, and none once the window was closed', async t => {
  /** An image on show and "Create another" pressed while the textures of the design's oak are slow to come; any later one is quick. */
  const pressed = async () => {
    const desk = await editor(t, [image(1)], { design: OAK_WARDROBE }), slow: (() => void)[] = [];
    desk.server.texture = () => new Promise(resolve => { slow.push(() => resolve(texture())); });
    await desk.open(); await page.press(/^Your images/); await page.press(/^Realistic photo/);
    await page.press(/^Create another/, 0); await drawn();
    desk.server.texture = texture;
    return { open: desk.open, rest: async () => { await drawn(); slow.forEach(come => come()); await drawn(); await page.pause(100); },
      get outcome() { return [desk.shows, desk.server.asked.filter(asked => asked === 'POST /').length]; } };
  };
  const twice = await pressed();
  await page.press(/^Create another/, 0); await twice.rest();
  assert.deepEqual(twice.outcome, ['generating', 1]);
  const closed = await pressed();
  await page.press('Close dialog', 0); await closed.open(); await closed.rest();
  assert.deepEqual(closed.outcome, ['result', 0]);
});

test('a session that has ended ends the waiting, and says why', async t => {
  const desk = await editor(t);
  await desk.start();
  desk.server.answer = () => refusal(401, 'SIGN_IN_REQUIRED');
  await page.pause(4000);
  assert.deepEqual([desk.shows, desk.error], ['select', 'Your session has ended. Reload the page and try again.']);
});

test('"Your images" shows what is there, until when, what is being made, and what could not be', async t => {
  const desk = await editor(t, [making(3), image(2, { style: 'studio' }), failed(1)]);
  await desk.open();
  await page.press(/^Your images/);
  assert.equal(desk.shows, 'images');
  assert.deepEqual(desk.cards, ['Realistic photo Being created…', 'Studio look Here until December 30', 'Realistic photo Could not be created. Your credits are back. Remove']);
  assert.match(desk.find<HTMLImageElement>('.ai-card:nth-child(2) img').src, /^blob:/);
  // It goes on by itself: an image begun elsewhere, or before the page was reloaded, is waited for too.
  desk.ends(image);
  await page.pause(4000);
  assert.equal(desk.cards[0], 'Realistic photo Here until December 30');
  assert.deepEqual(desk.server.asked.filter(asked => asked.endsWith('/file')).sort(), ['GET /2/file', 'GET /3/file'], 'each picture is fetched once');
});

test('an image opens large from "Your images", and is deleted only when that is said twice', async t => {
  const desk = await editor(t, [image(2, { style: 'studio' }), image(1)]);
  await desk.open();
  await page.press(/^Your images/); await page.press(/^Studio look/);
  assert.equal(desk.shows, 'result');
  await page.press('Delete'); await page.press('Keep it');
  assert.equal(desk.server.images.length, 2);
  await page.press('Delete'); await page.press('Delete for good');
  assert.deepEqual([desk.shows, desk.cards, desk.server.images.map(one => one.id)], ['images', ['Realistic photo Here until December 30'], [id(1)]]);
  await page.press('Close dialog'); await desk.open();
  assert.equal(desk.shows, 'select', 'a deleted image is not shown again');
});

test('a slow deletion does not open a closed window, nor take the place of what the person looks at by then', async t => {
  const desk = await editor(t, [image(3, { style: 'concept' }), image(2, { style: 'studio' }), image(1)]), answers: (() => void)[] = [];
  desk.server.answer = asked => asked.startsWith('DELETE') ? new Promise(resolve => { answers.push(() => resolve(undefined as never)); }) : undefined;
  const remove = async (title: RegExp) => { await page.press(/^Your images/); await page.press(title); await page.press('Delete'); await page.press('Delete for good'); };
  await desk.open(); await remove(/^Studio look/);
  await page.press(/^Your images/); await page.press(/^Realistic photo/);
  answers.shift()!(); await page.pause(100);
  assert.equal(desk.shows, 'result', 'the other image stays');
  await remove(/^Concept render/);
  await page.key('Escape');
  answers.shift()!(); await page.pause(100);
  assert.deepEqual([desk.shows, desk.server.images.map(one => one.id)], ['nothing', [id(1)]]);

  // Opened again meanwhile, the window shows it still, from a newer list; then it is gone.
  await desk.open(); await remove(/^Realistic photo/);
  await page.press('Close dialog'); await desk.open(); await page.press(/^Your images/); await page.press(/^Realistic photo/);
  assert.equal(desk.shows, 'result');
  answers.shift()!(); await page.pause(100);
  assert.deepEqual([desk.shows, desk.cards], ['images', []]);
});

test('an image that gets ready while the window is open on something else is announced there, and is the next one shown', async t => {
  const desk = await editor(t, [image(1, { style: 'studio' })]);
  await desk.open(); await page.press(/^Your images/); await page.press(/^Studio look/);
  await page.press(/^Create another/, 100); await drawn(); await page.press('Close'); await desk.open();
  desk.ends(image);
  await page.pause(4000);
  assert.deepEqual([desk.shows, desk.said], ['result', []]);
  await page.press('Close dialog'); await desk.open();
  assert.ok(desk.server.asked.includes('GET /2/file'), 'the new image, not the older one');
  assert.throws(() => page.the('button', 'Your image is ready. Open it'), 'it has been seen');

  const choosing = await editor(t);
  await choosing.start(); await page.press('Close'); await choosing.open();
  choosing.ends(image);
  await page.pause(4000);
  assert.equal(choosing.shows, 'select');
  await page.press('Your image is ready. Open it');
  assert.equal(choosing.shows, 'result');
});

test('an open window says on itself what a closed one says on the page', async t => {
  const desk = await editor(t);
  await desk.start(); await page.press('Close'); await desk.open();
  desk.ends(failed);
  await page.pause(4000);
  assert.deepEqual([desk.find('.ai-notice').hidden, desk.find('.ai-notice').textContent, desk.said], [false, 'An AI image could not be created. Your credits are back.', []]);
  await page.press(/^Your images/);
  assert.equal(desk.find('.ai-notice').hidden, true, 'the list says it now');

  // While the next one is being made its screen covers the window: the line waits for the view after it.
  const next = await editor(t);
  await next.start(); await page.press('Close'); await next.start();
  next.server.images = [next.server.images[0]!, failed(1)];
  await page.pause(4000);
  next.ends(image);
  await page.pause(4000);
  assert.deepEqual([next.shows, next.find('.ai-notice').hidden], ['result', false]);
  await page.press('Close dialog');
  assert.deepEqual(next.said, [], 'it has been read');

  // Who closes that screen instead is told on the page.
  for (const [how, line] of [[failed, 'An AI image could not be created. Your credits are back.'], [image, 'Your AI image is ready. Open “AI image” to see it.']] as const) {
    const leaving = await editor(t);
    await leaving.start(); await page.press('Close'); await leaving.start();
    leaving.server.images = [leaving.server.images[0]!, how(1)];
    await page.pause(4000);
    assert.deepEqual([leaving.shows, leaving.said], ['generating', []]);
    await page.press('Close');
    assert.deepEqual(leaving.said, [line]);
  }

  // One that was announced before is not announced for the one that is being made now.
  const known = await editor(t);
  await known.start(); await page.press('Close'); await known.open();
  known.ends(image);
  await page.pause(4000);
  await page.the('button', 'Your image is ready. Open it');
  await page.press(/^Generate image/, 100); await drawn(); await page.press('Close');
  assert.deepEqual(known.said, []);
});

test('an answer that is out of date by the time it comes changes nothing', async t => {
  const held = (desk: Awaited<ReturnType<typeof editor>>) => {
    const before = desk.server.images; let answer = () => {};
    desk.server.answer = asked => { if (asked !== 'GET /') return undefined; desk.server.answer = null; return new Promise(resolve => { answer = () => resolve(Response.json({ images: before })); }); };
    return () => answer();
  };
  const ordering = await editor(t), late = held(ordering);
  await ordering.start();
  late(); await page.pause(100);
  ordering.ends(image);
  await page.pause(4000);
  assert.equal(ordering.shows, 'result', 'the order is not forgotten');

  const deleting = await editor(t, [image(2, { style: 'studio' }), image(1)]);
  await deleting.open(); await page.press(/^Your images/); await page.press(/^Studio look/);
  const stale = held(deleting);
  await page.press(/^Your images/); await page.press(/^Studio look/); await page.press('Delete'); await page.press('Delete for good');
  stale(); await page.pause(100);
  assert.equal(deleting.cards.length, 1, 'the deleted image does not come back');
});

test('a picture is given back when its image is deleted, and one that did not come is asked for again', async t => {
  const desk = await editor(t, [image(1)]), revoked = t.mock.method(URL, 'revokeObjectURL');
  desk.server.answer = asked => asked.endsWith('/file') ? new Response('', { status: 502 }) : undefined;
  await desk.open(); await page.press(/^Your images/); await page.press(/^Realistic photo/);
  assert.match(desk.find('.ai-result-view .ai-error').textContent!, /could not be loaded/);
  desk.server.answer = null;
  await page.press('Close dialog'); await desk.open();
  assert.match(desk.find<HTMLImageElement>('.ai-result-figure img').src, /^blob:/);
  // Another page deleted it first: it is gone either way.
  desk.server.images = [];
  await page.press('Delete'); await page.press('Delete for good');
  assert.deepEqual([desk.shows, desk.cards, revoked.mock.callCount()], ['images', [], 1]);
});

test('the keyboard stays where it was when the cards change, and each view has its own name', async t => {
  const desk = await editor(t, [making(3), image(2), failed(1)]);
  const at = () => { const { activeElement } = page.window.document; return activeElement?.closest<HTMLElement>('.ai-card')?.dataset.id ?? activeElement?.className; };
  const name = () => page.window.document.getElementById(desk.find('.ai-dialog').getAttribute('aria-labelledby')!)!.textContent;
  await desk.open();
  assert.equal(name(), 'Generate image');
  await page.press(/^Your images/);
  assert.equal(name(), 'Your images');
  desk.find(`.ai-card[data-id="${id(2)}"] button`).focus();
  desk.ends(image);
  await page.pause(4000);
  assert.equal(at(), id(2));
  await page.press('Remove');
  assert.match(at()!, /ai-back/);
  await page.press(/^Realistic photo/);
  assert.equal(name(), 'Your design, brought to life');
});

test('an image that could not be made is taken off the list by its owner', async t => {
  const desk = await editor(t, [failed(1)]);
  await desk.open(); await page.press(/^Your images/); await page.press('Remove');
  assert.deepEqual([desk.cards, desk.server.images], [[], []]);
  assert.match(desk.find('.ai-images-view').textContent!, /An image you create waits here for 7 days\./);
});

test('images that cannot be fetched now, or deleted, say so and can be asked for again', async t => {
  const desk = await editor(t, [image(1)]);
  desk.server.answer = () => new Response('', { status: 502 });
  await desk.open(); await page.press(/^Your images/);
  assert.match(desk.find('.ai-images-view').textContent!, /Your images could not be loaded\./);
  desk.server.answer = null;
  await page.press('Try again');
  assert.deepEqual(desk.cards, ['Realistic photo Here until December 30']);
  await page.press(/^Realistic photo/);
  desk.server.answer = asked => asked.startsWith('DELETE') ? new Response('', { status: 502 }) : undefined;
  await page.press('Delete'); await page.press('Delete for good');
  assert.equal(desk.shows, 'result');
  assert.match(desk.find('.ai-result-view .ai-error').textContent!, /could not be deleted/);
});

test('a guest who asks for their images is asked to sign in', async t => {
  const desk = await editor(t, [], { guest: true });
  desk.server.answer = () => refusal(403, 'ACCOUNT_REQUIRED');
  await desk.open();
  assert.deepEqual([desk.shows, desk.error, desk.said], ['select', null, []]);
  await page.press(/^Your images/);
  assert.deepEqual(desk.said, ['sign in']);
});

test('the day follows the language of the page', async t => {
  const desk = await editor(t, [image(1)]);
  t.after(() => setLanguage('en', false));
  await setLanguage('de', false);
  await desk.open(); await page.press(/^Your images/);
  assert.match(desk.cards[0]!, /30\. Dezember/);
});

test('everything the window says is there in each language', async t => {
  const desk = await editor(t, [making(3), image(2), failed(1)]);
  await desk.start(); await page.press('Close'); await desk.open(); await page.press(/^Your images/); await page.press(/^Realistic photo Here/);
  const says = new Set(['Your AI image is ready. Open “AI image” to see it.', 'An AI image could not be created. Your credits are back.', 'Your images could not be loaded.',
    'The picture could not be loaded. Close this and open it again.', 'The image could not be deleted. Please try again.']);
  const read = (node: Node) => {
    if (node.nodeType === 3) says.add(node.textContent!.trim());
    else if (!(node as Element).matches?.('svg, .demo-preview-actions, .ai-reference-preview, [translate="no"], .ai-cost')) {
      const label = (node as Element).getAttribute?.('aria-label'); if (label) says.add(label);
      node.childNodes.forEach(read);
    }
  };
  read(desk.find('.ai-overlay'));
  assert.ok(says.size > 35, `${says.size} texts`);
  for (const { code } of APP_LANGUAGES.filter(language => language.code !== 'en')) {
    const messages = JSON.parse(readFileSync(`src/kit/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>;
    assert.deepEqual([...says].filter(text => /\p{L}/u.test(text) && !Object.hasOwn(messages, text) && translateMessage(text, messages) === text), [], code);
  }
});

test('a page that is left asks nothing more and keeps no picture', async t => {
  const desk = await editor(t, [making(2), image(1)]), revoked = t.mock.method(URL, 'revokeObjectURL');
  await desk.open(); await page.press(/^Your images/);
  const { length } = desk.server.asked;
  desk.lifetime.dispose();
  await page.pause(20_000);
  assert.deepEqual([desk.server.asked.length, revoked.mock.callCount()], [length, 1]);
});
