// AI images, used in a page as a person uses them. An image that was started is always there for the person (ALi, 23 December
// 2026: "we should give the image to users anyways even if they cancelled, and we save it somewhere so they can reach"): the
// window closes as soon as it is ordered, they go on with their design, hear when it is ready, and find it on the page "Your
// images" for 7 days.
import '../helpers/vite-imports';
import { page } from '../helpers/browser-page';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { DesignImageRequest, DesignImageView } from '../../src/pictures/application/projects/design-image';
import { createDesignImageRequests } from '../../src/pictures/presentation/design-image-client';
import { DesignImageUserError } from '../../src/pictures/presentation/design-image-errors';
import { bindDesignImages } from '../../src/pictures/presentation/design-images';
import { createYourImages } from '../../src/pictures/presentation/your-images';
import { createEditorLifetime } from '../../src/kit/presentation/viewport/editor-lifetime.js';
import { setLanguage } from '../../src/kit/presentation/i18n/language';
import { APP_LANGUAGES } from '../../src/kit/presentation/i18n/languages';
import { translateMessage } from '../../src/kit/presentation/i18n/message';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';
// It brings its stylesheet with it, which Node reads only once the helper above has run.
const { createYourImagesView } = await import('../../src/pictures/presentation/your-images-view');

const WARDROBE = { specification: { design: { furniture: [] } }, references: [] } as unknown as DesignImageRequest;
const OAK_WARDROBE = { specification: { design: { furniture: [{ product: 'wardrobe', fin: 'Oak' }] } }, references: [] } as unknown as DesignImageRequest;
const DESIGN = 'd0000000-0000-4000-8000-000000000001';
const DRAWN = 'data:image/jpeg;base64,ZGVzaWdu';
const texture = () => new Response('oak', { headers: { 'Content-Type': 'image/webp' } });
const id = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const image = (n: number, more: Partial<DesignImageView> = {}): DesignImageView =>
  ({ id: id(n), style: 'realistic', designId: null, status: 'ready', failure: null, createdAt: '2026-12-23T12:00:00.000Z', availableUntil: '2026-12-30T12:00:00.000Z', ...more });
const making = (n: number) => image(n, { status: 'making', availableUntil: null });
const failed = (n: number) => image(n, { status: 'failed', failure: 'PROVIDER_ERROR', availableUntil: null });
const refusal = (status: number, code: string) => Response.json({ error: { code, message: 'Set GEMINI_API_KEY on the server.' } }, { status });
const lost = () => { throw new TypeError('Failed to fetch'); };
const READY = 'Your image is ready', FAILED = 'An AI image could not be created. Your credits are back.';

/** The window lets the page be drawn twice before it takes pictures of the design. */
const drawn = async () => { await page.pause(20); await page.pause(20); };
/** What is written on an element, each text apart from the next. */
const words = (element: Node | null): string => !element || (element as Element).localName === 'style' ? ''
  : (element.nodeType === 3 ? element.textContent! : [...element.childNodes].map(words).join(' ')).replace(/\s+/g, ' ').trim();

/** The app's page: an editor with a design in it, or the person's images; and a server that keeps `images`. `answer` stands
 * in for one request. */
async function visit(t: TestContext, images: DesignImageView[] = [], { guest = false, credits: balance = 30, design = (): DesignImageRequest => WARDROBE } = {}) {
  page.open('/editor/', '<div id="app"></div><div id="page"></div>');
  const server = { images, asked: [] as string[], answer: null as null | ((asked: string) => Response | Promise<Response> | undefined), texture: texture as () => Response | Promise<Response>,
    /** Whether the account's session can be renewed. */
    renews: (): boolean => !guest,
    get orders() { return this.asked.filter(asked => asked === 'POST /').length; },
    /** Takes the order that was just sent; the same one sent again is still one image. */
    take() {
      if (!orders.has(key)) { const ordered = making(server.images.length + 1); orders.set(key, ordered.id); server.images = [ordered, ...server.images]; }
      return server.images.find(one => one.id === orders.get(key))!;
    },
    /** Ends the newest image that is being made. */
    ends(how: (n: number) => DesignImageView) { const ended = server.images.find(one => one.status === 'making')!; server.images = server.images.map(one => one === ended ? how(Number(one.id.at(-1))) : one); } };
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
  const { document } = page.window, $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  /** What the credits' own windows were asked, and what became of the balance. */
  const wallet: string[] = [], tracked: string[] = [], track = ((event: string) => { tracked.push(event); }) as never;
  const lifetime = createEditorLifetime(), left = new AbortController();
  const yours = createYourImages({ requests: createDesignImageRequests(async more => ({ ...more, Authorization: 'Bearer token' }), left.signal), renewAccount: async () => server.renews(), lifetime: lifetime as never, track });
  const view = createYourImagesView({ page: document, lifetime: lifetime as never, images: yours, signIn: () => { wallet.push('sign in'); }, track });
  $('#page').append(view.element);
  let editor: ReturnType<typeof createEditorLifetime> | null = null;
  const credits = { needsAccount: () => { if (guest) wallet.push('sign in'); return guest; }, resume() {}, open: () => { wallet.push('buy credits'); }, client: {
    feature: () => ({ cost: 10 }), wallet: { balance }, subscribe: (listener: () => void) => { listener(); return () => {}; }, balance: (now: number) => { wallet.push('balance ' + now); }, refresh: async () => { wallet.push('refresh'); } } };
  const on = {
    server, view, wallet, tracked, $,
    /** Goes to the design: a new editor, as the app opens one each time. */
    toDesign() {
      view.shown(false); $('#page').hidden = true; $('#app').innerHTML = '<div id="view-modes"></div><div id="topright"></div>'; $('#app').hidden = false;
      editor = createEditorLifetime();
      bindDesignImages({ studioCtx, lifetime: editor as never, images: { images: yours, design: () => DESIGN, show: on.toImages }, credits: credits as never, track,
        dom: { host: $('#app'), $: (selector: string) => $(selector) } as never, capture: () => ({ request: design(), picture: DRAWN }),
        summary: () => ({ product: 'wardrobe', pieces: 1 }), addFurniture: () => { wallet.push('add furniture'); } });
    },
    /** Leaves the design, for the page with the person's designs, or their images. */
    leave() { editor?.dispose(); editor = null; $('#app').replaceChildren(); $('#app').hidden = true; },
    toImages() { on.leave(); $('#page').hidden = false; view.shown(true); },
    get window() { return !!document.querySelector('.ai-overlay:not([hidden])'); },
    /** The button's own words, and what the bar under it says. */
    get button() { return words($('.ai-image-button')); },
    get bar() { return words($('.ai-news p')); },
    get error() { const error = $('.ai-sheet .ai-error'); return error.hidden ? null : error.textContent; },
    /** Whether something new waits on "Your images". */
    get waiting() { return view.waiting; },
    /** The cards of "Your images", each in its own words. */
    get cards() { return [...document.querySelectorAll('.ai-card')].map(words); },
    /** The image that is shown large. */
    get large() { return document.querySelector<HTMLDialogElement>('.ai-one[open]'); },
    async open() { await page.press('AI image', 100); await drawn(); },
    async start() { if (on.button) await page.press(/^(AI image|Creating…)$/, 100); await drawn(); await page.press(/^Create image/, 100); },
    leaveSite() { left.abort(); lifetime.dispose(); },
  };
  on.toDesign();
  t.after(async () => { editor?.dispose(); on.leaveSite(); await page.pause(0); });
  return on;
}

test('the window shows the person\'s own design, the three looks and what it costs', async t => {
  const on = await visit(t);
  await on.open();
  assert.equal(on.window, true);
  assert.equal(on.$('.ai-sheet').getAttribute('aria-labelledby') && words(on.$('.ai-sheet h2')), 'Choose a look');
  assert.deepEqual([(on.$('.ai-design img') as HTMLImageElement).src, words(on.$('.ai-design'))], [DRAWN, 'Your design']);
  const looks = () => [...page.window.document.querySelectorAll('.ai-look')].map(look => `${words(look)}${look.getAttribute('aria-checked') === 'true' ? ' chosen' : ''}`);
  assert.deepEqual(looks(), ['Realistic chosen', 'Studio', 'Concept']);
  await page.press('Studio', 0);
  await page.key('ArrowRight', {}, 0);
  assert.deepEqual(looks(), ['Realistic', 'Studio', 'Concept chosen']);
  await page.the('button', 'Create image 10');
  assert.deepEqual(on.tracked, ['ai_image_dialog_opened']);
  await page.key('Escape');
  assert.equal(on.window, false);
});

test('a design without furniture is offered some, in place of an image that cannot be made', async t => {
  let furniture = false;
  const on = await visit(t, [], { design: () => { if (furniture) return WARDROBE; throw new DesignImageUserError('EMPTY_DESIGN'); } });
  await on.open();
  assert.deepEqual([on.error, page.all('button', /^Create image/).length], ['Add furniture to your design before creating an image.', 0]);
  await page.press('Add furniture');
  assert.deepEqual([on.window, on.wallet], [false, ['add furniture']]);
  furniture = true;
  await on.open();
  assert.equal(on.error, null);
  await page.the('button', /^Create image/);
});

test('the window closes as soon as an image is ordered; the button says it is being made, and a bar that it is ready until that is tapped', async t => {
  const on = await visit(t);
  await on.start();
  assert.deepEqual([on.window, on.button, on.bar, on.wallet], [false, 'Creating…', '', ['balance 20']]);
  await page.pause(8000);
  assert.deepEqual([on.button, on.bar], ['Creating…', '']);
  on.server.ends(image);
  await page.pause(4000);
  assert.deepEqual([on.button, on.bar], ['AI image', READY]);
  assert.match((on.$('.ai-news img') as HTMLImageElement).src, /^blob:/);
  const { length } = on.server.asked;
  await page.pause(60_000);
  assert.deepEqual([on.bar, on.server.asked.length], [READY, length], 'it stays, and with no image being made nothing is asked any more');
  await page.press('View');
  assert.deepEqual([on.cards, on.server.orders], [['New Realistic Until December 30'], 1]);
  on.toDesign();
  assert.equal(on.bar, '', 'it has been seen');
  assert.deepEqual(on.tracked, ['ai_image_dialog_opened', 'ai_image_generation_started', 'ai_image_generation_completed']);
});

test('the bar can be closed: it does not come back, and the image is still marked as new', async t => {
  const on = await visit(t);
  await on.start(); on.server.ends(image); await page.pause(4000);
  await page.press('Dismiss');
  assert.equal(on.bar, '');
  on.leave(); on.toDesign();
  assert.equal(on.bar, '');
  on.toImages(); await page.pause();
  assert.deepEqual(on.cards, ['New Realistic Until December 30']);
  on.toDesign(); on.toImages(); await page.pause();
  assert.deepEqual(on.cards, ['Realistic Until December 30'], 'new once');
});

test('who has left the design hears of the image on their page of designs, and in the next design they open', async t => {
  const on = await visit(t);
  await on.start(); on.leave();
  assert.equal(on.waiting, false);
  on.server.ends(image);
  await page.pause(4000);
  assert.equal(on.waiting, true);
  on.toDesign(); await page.pause();
  assert.deepEqual([on.button, on.bar], ['AI image', READY]);
  on.toImages(); on.toDesign();
  assert.equal(on.waiting, false);
});

test('who leaves the design before the server has answered the order gets the image as well', async t => {
  const on = await visit(t);
  let take = () => {};
  on.server.answer = asked => asked === 'POST /' ? new Promise(resolve => { take = () => resolve(undefined as never); }) : undefined;
  await on.start();
  assert.equal(on.button, 'Creating…', 'at once');
  on.leave(); on.toDesign();
  assert.equal(on.button, 'Creating…', 'in the next design too');
  take();
  await page.pause(100);
  on.server.ends(image);
  await page.pause(4000);
  assert.deepEqual([on.bar, on.server.images.length], [READY, 1]);
});

test('an image the list knows before its order is answered is there once, and is said to be ready once', async t => {
  const on = await visit(t);
  let answer = () => {};
  on.server.answer = asked => asked === 'POST /' ? new Promise(resolve => {
    on.server.images = [making(1)];
    answer = () => resolve(Response.json({ image: making(1), credits: { balance: 20, cost: 10 } }, { status: 202 }));
  }) : undefined;
  await on.start(); on.toImages(); await page.pause(100);
  answer(); await page.pause(100);
  assert.deepEqual(on.cards, ['Realistic Being created…']);
  on.server.ends(image);
  await page.pause(4000);
  assert.deepEqual(on.cards, ['New Realistic Until December 30']);
});

test('an image that is gone while it is waited for is not waited for any more', async t => {
  const on = await visit(t);
  await on.start();
  on.server.images = [];
  await page.pause(4000);
  assert.deepEqual([on.button, on.bar], ['AI image', '']);
});

test('an image that cannot be made says so, and that the credits are back', async t => {
  const on = await visit(t);
  await on.start();
  on.server.ends(failed);
  await page.pause(4000);
  assert.deepEqual([on.button, on.bar, on.wallet], ['AI image', FAILED, ['balance 20', 'refresh']]);
  assert.deepEqual(page.all('button', 'View'), []);
  await page.press('Dismiss');
  assert.equal(on.bar, '');

  const away = await visit(t);
  await away.start(); away.leave();
  away.server.ends(failed);
  await page.pause(4000);
  assert.equal(away.waiting, false, 'there is no image to look at');
  away.toDesign();
  assert.equal(away.bar, FAILED);
});

test('what was said first is there again when the later one is closed', async t => {
  const on = await visit(t);
  await on.start(); on.server.ends(image); await page.pause(4000);
  await on.start(); on.server.ends(failed); await page.pause(4000);
  assert.equal(on.bar, FAILED);
  await page.press('Dismiss');
  assert.equal(on.bar, READY);
});

test('an order the server refuses says why, in the page\'s own words; one that credits or an account would help opens those', async t => {
  const refused = async (status: number, code: string, more = {}) => {
    const on = await visit(t, [], more);
    on.server.answer = asked => asked === 'POST /' ? refusal(status, code) : undefined;
    await on.start();
    return [on.window, on.button, on.bar, on.wallet];
  };
  assert.deepEqual(await refused(429, 'RATE_LIMITED'), [false, 'AI image', 'Please wait a minute before creating another image.', ['refresh']]);
  assert.deepEqual(await refused(402, 'INSUFFICIENT_CREDITS'), [false, 'AI image', '', ['refresh', 'buy credits']]);
  // Without enough credits, or an account, nothing is ordered, and the window stays for afterwards.
  assert.deepEqual(await refused(402, 'INSUFFICIENT_CREDITS', { credits: 5 }), [true, 'AI image', '', ['buy credits']]);
  assert.deepEqual(await refused(403, 'ACCOUNT_REQUIRED', { guest: true }), [true, 'AI image', '', ['sign in']]);
});

test('a lost connection or a busy server only delays an image that is being made', async t => {
  const on = await visit(t);
  await on.start();
  const trouble = [lost, () => refusal(429, 'RATE_LIMITED'), () => new Response('<h1>502</h1>', { status: 502 })];
  on.server.answer = asked => asked === 'GET /' ? trouble.shift()?.() : undefined;
  on.server.ends(image);
  await page.pause(12_000);
  assert.deepEqual([on.button, on.bar, trouble.length], ['Creating…', '', 0]);
  await page.pause(4000);
  assert.deepEqual([on.button, on.bar], ['AI image', READY]);
});

test('an order whose answer is lost on the way is sent again, and the server knows it: one image, paid for once', async t => {
  const on = await visit(t, [image(1)]);
  // The first is taken and its answer lost; then the connection is gone; then the server is busy, and still writing the first one down.
  const answers = [() => { on.server.take(); return lost(); }, lost, () => refusal(429, 'RATE_LIMITED'), () => refusal(409, 'ORDER_PENDING'), () => refusal(503, 'CREDITS_UNAVAILABLE'), () => refusal(502, 'GENERATION_FAILED')];
  on.server.answer = asked => asked === 'POST /' ? answers.shift()?.() : undefined;
  await on.start();
  await page.pause(150_000);
  assert.deepEqual([on.button, on.wallet, answers.length], ['Creating…', [], 0]);
  await page.pause(60_000);
  assert.deepEqual([on.button, on.wallet, on.server.images.length], ['Creating…', ['balance 20'], 2]);
  on.server.ends(image);
  await page.pause(4000);
  assert.equal(on.bar, READY);
  assert.ok(on.server.asked.includes('GET /2/file'), 'the new image, not the one that was there');
});

test('an order that never arrived is taken when it is sent again; one the server then refuses says why', async t => {
  const on = await visit(t);
  let first = true;
  on.server.answer = asked => { if (asked !== 'POST /' || !first) return undefined; first = false; return lost(); };
  await on.start(); await page.pause(4000);
  assert.deepEqual([on.button, on.wallet, on.server.images.length], ['Creating…', ['balance 20'], 1]);

  for (const [code, said] of [['NOT_STARTED', 'Image generation is temporarily unavailable. Please try again later.'], ['SIGN_IN_REQUIRED', 'Your session has ended. Reload the page and try again.']] as const) {
    const refused = await visit(t), answers = [() => new Response('<h1>502</h1>', { status: 502 }), () => refusal(409, code)];
    refused.server.answer = asked => asked === 'POST /' ? answers.shift()!() : undefined;
    await refused.start(); await page.pause(4000);
    assert.deepEqual([refused.button, refused.bar, refused.wallet], ['AI image', said, ['refresh']]);
  }
});

test('after ten minutes without an answer an order is not sent any more, nor by a computer that wakes the next day', async t => {
  let asleep = 0;
  t.mock.method(Date, 'now', () => performance.now() + asleep);
  const UNANSWERED = 'We could not find out whether your image was ordered. Look in “Your images” before you order it again.';
  const unanswered = async () => {
    const on = await visit(t);
    on.server.answer = asked => asked === 'POST /' ? lost() : undefined;
    await on.start();
    return on;
  };
  const offline = await unanswered();
  await page.pause(9 * 60_000);
  assert.deepEqual([offline.button, offline.bar], ['Creating…', '']);
  await page.pause(2 * 60_000);
  const { orders } = offline.server;
  assert.deepEqual([offline.button, offline.bar], ['AI image', UNANSWERED]);
  await page.pause(10 * 60_000);
  assert.equal(offline.server.orders, orders);

  const overnight = await unanswered();
  asleep = 8 * 3_600_000;
  await page.pause(4000);
  assert.deepEqual([overnight.server.orders, overnight.bar], [1, UNANSWERED]);

  // It was taken after all: the page says to look before ordering again, and has the image.
  const on = await visit(t);
  on.server.answer = asked => { if (asked !== 'POST /') return undefined; on.server.take(); on.server.ends(image); return lost(); };
  await on.start();
  asleep += 3_600_000;
  await page.pause(4000);
  assert.equal(on.bar, UNANSWERED);
  on.toImages(); await page.pause();
  assert.equal(on.cards.length, 1);
});

test('an image that is ready before its lost order is answered is said to be ready once', async t => {
  for (const [how, line] of [[image, READY], [failed, FAILED]] as const) {
    // The server takes the order, and two answers are lost: the third comes after 12 seconds. Another image is being made, so
    // the list is asked all the time, and knows this one's end before its order is answered.
    const on = await visit(t, [making(1)]);
    let answers = 2;
    on.server.answer = asked => { if (asked !== 'POST /' || !answers) return undefined; answers--; on.server.take(); return lost(); };
    await on.start(); await page.pause(4500);
    on.server.ends(how);
    await page.pause(4500);
    assert.deepEqual([on.bar, on.server.orders], [line, 2], 'the list told it first');
    await page.press('Dismiss', 0);
    await page.pause(12_000);
    assert.deepEqual([on.bar, on.server.orders], ['', 3]);
    assert.equal(on.tracked.filter(event => /completed|failed/.test(event)).length, 1);
  }
});

test('a second press that comes with the first orders nothing more', async t => {
  const on = await visit(t);
  await on.open();
  const button = on.$('.ai-create'); button.click(); button.click(); await drawn();
  await page.pause(200);
  assert.deepEqual([on.server.orders, on.window], [1, false]);
});

test('while another window stands over this one, the keyboard is left to that', async t => {
  const on = await visit(t);
  await on.open();
  const wallet = page.window.document.createElement('div'); wallet.setAttribute('role', 'dialog'); wallet.innerHTML = '<button>First</button><button>Last</button>';
  on.$('#app').append(wallet); wallet.querySelector<HTMLElement>('button:last-child')!.focus();
  for (const key of ['Tab', 'Escape']) wallet.querySelector('button:last-child')!.dispatchEvent(new page.window.KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
  assert.deepEqual([on.window, page.window.document.activeElement?.textContent], [true, 'Last']);
});

test('one press orders one image: none for a press before the design is ready, and none once the window was closed', async t => {
  const on = await visit(t, [], { design: () => OAK_WARDROBE }), slow: (() => void)[] = [];
  on.server.texture = () => new Promise(resolve => { slow.push(() => resolve(texture())); });
  const come = async () => { slow.splice(0).forEach(now => now()); await drawn(); await page.pause(100); };
  await on.open();
  await assert.rejects(page.press(/^Create image/), /cannot be pressed now/);
  await page.press('Close dialog', 0); await come();
  assert.deepEqual([on.window, on.server.orders], [false, 0]);
  await on.open(); await come();
  const create = page.the('button', /^Create image/);
  create.click(); create.click();
  await page.pause(100);
  assert.deepEqual([on.window, on.server.orders], [false, 1]);
});

test('a session that has ended, or that the server will not take, ends the waiting, and it is said', async t => {
  for (const [renews, said] of [[false, 'Sign in to see your images.'], [true, 'Your images could not be loaded.']] as const) await t.test(said, async t => {
    const on = await visit(t);
    await on.start();
    on.server.answer = () => refusal(401, 'SIGN_IN_REQUIRED');
    on.server.renews = () => renews;
    await page.pause(4000);
    assert.deepEqual([on.button, on.bar], ['AI image', said]);
    const { length } = on.server.asked;
    await page.pause(60_000);
    assert.equal(on.server.asked.length, length);
  });
});

test('"Your images" shows what is there, until when, what is being made, and what could not be', async t => {
  const on = await visit(t, [making(3), image(2, { style: 'studio' }), failed(1)]);
  await on.open(); await page.press('Your images');
  assert.match(words(on.$('#page')), /^Kept for 7 days, then deleted/);
  assert.deepEqual(on.cards, ['Realistic Being created…', 'Studio Until December 30', 'Realistic Could not be created. Your credits are back. Remove']);
  assert.match(page.window.document.querySelector<HTMLImageElement>('.ai-card:nth-child(2) img')!.src, /^blob:/);
  // It goes on by itself: an image begun elsewhere, or before the page was reloaded, is waited for too.
  on.server.ends(image);
  await page.pause(4000);
  assert.equal(on.cards[0], 'New Realistic Until December 30');
  assert.deepEqual(on.server.asked.filter(asked => asked.endsWith('/file')).sort(), ['GET /2/file', 'GET /3/file'], 'each picture is fetched once');
});

test('an image opens on the whole screen, to save it or to delete it; that is asked twice', async t => {
  const on = await visit(t, [image(2, { style: 'studio' }), image(1)]);
  on.toImages(); await page.pause();
  await page.press(/^Studio/);
  assert.match(words(on.large), /^Studio Kept until December 30/);
  const save = on.large!.querySelector<HTMLAnchorElement>('a[download]')!;
  assert.deepEqual([words(save), save.download, save.href], ['Save image', 'design-ai.jpg', on.large!.querySelector('img')!.src]);
  assert.match(save.href, /^blob:/);
  save.click();
  assert.deepEqual(on.tracked, ['ai_image_downloaded']);
  await page.press('Delete image'); await page.press('Keep it');
  assert.equal(on.server.images.length, 2);
  await page.press('Delete image'); await page.press('Delete for good');
  assert.deepEqual([on.large, on.cards, on.server.images.map(one => one.id)], [null, ['Realistic Until December 30'], [id(1)]]);
  await page.press(/^Realistic/); await page.press('Close');
  assert.equal(on.large, null);
});

test('a slow deletion does not close another image that is looked at by then', async t => {
  const on = await visit(t, [image(3, { style: 'concept' }), image(2, { style: 'studio' })]);
  let answer = () => {};
  on.server.answer = asked => asked.startsWith('DELETE') ? new Promise(resolve => { answer = () => resolve(undefined as never); }) : undefined;
  on.toImages(); await page.pause();
  await page.press(/^Studio/); await page.press('Delete image'); await page.press('Delete for good');
  await page.press('Close'); await page.press(/^Concept/);
  assert.equal(page.all('button', 'Delete image').length, 1, 'nothing is asked of this one');
  answer(); await page.pause(100);
  assert.match(words(on.large), /^Concept/);
  assert.deepEqual(on.cards, ['Concept Until December 30']);
});

test('an answer that is out of date by the time it comes changes nothing', async t => {
  const held = (on: Awaited<ReturnType<typeof visit>>) => {
    const before = on.server.images; let answer = () => {};
    on.server.answer = asked => { if (asked !== 'GET /') return undefined; on.server.answer = null; return new Promise(resolve => { answer = () => resolve(Response.json({ images: before })); }); };
    return () => answer();
  };
  const ordering = await visit(t), late = held(ordering);
  await ordering.start();
  late(); await page.pause(100);
  assert.equal(ordering.button, 'Creating…', 'the order is not forgotten');
  ordering.server.ends(image);
  await page.pause(4000);
  assert.equal(ordering.bar, READY);

  const deleting = await visit(t, [image(2, { style: 'studio' }), image(1)]);
  deleting.toImages(); await page.pause(); deleting.toDesign();
  const stale = held(deleting);
  deleting.toImages(); await page.pause(100);
  await page.press(/^Studio/); await page.press('Delete image'); await page.press('Delete for good');
  stale(); await page.pause(100);
  assert.equal(deleting.cards.length, 1, 'the deleted image does not come back');
});

test('a picture is given back when its image is deleted, and one that did not come is asked for again', async t => {
  const on = await visit(t, [image(1)]), revoked = t.mock.method(URL, 'revokeObjectURL');
  on.server.answer = asked => asked.endsWith('/file') ? new Response('', { status: 502 }) : undefined;
  on.toImages(); await page.pause();
  await page.press(/^Realistic/);
  assert.match(words(on.large), /could not be loaded/);
  on.server.answer = null;
  await page.press('Close'); await page.press(/^Realistic/);
  assert.match(on.large!.querySelector('img')!.src, /^blob:/);
  // Another page deleted it first: it is gone either way.
  on.server.images = [];
  await page.press('Delete image'); await page.press('Delete for good');
  assert.deepEqual([on.cards, revoked.mock.callCount()], [[], 1]);
});

test('the keyboard stays where it was when the cards change, and goes to the next one when its own is gone', async t => {
  const on = await visit(t, [making(3), image(2), failed(1)]);
  const at = () => page.window.document.activeElement?.closest<HTMLElement>('.ai-card')?.dataset.id;
  on.toImages(); await page.pause();
  page.the('button', /^Realistic Until/).focus();
  on.server.ends(image);
  await page.pause(4000);
  assert.equal(at(), id(2));
  await page.press('Remove');
  assert.equal(at(), id(3));
  assert.deepEqual([on.cards.length, on.server.images.length], [2, 2]);
});

test('images that cannot be fetched now, or deleted, say so and can be asked for again', async t => {
  const on = await visit(t, [image(1)]);
  on.server.answer = () => new Response('', { status: 502 });
  on.toImages(); await page.pause();
  assert.match(words(on.$('#page')), /Your images could not be loaded\./);
  on.server.answer = null;
  await page.press('Try again');
  assert.deepEqual(on.cards, ['Realistic Until December 30']);
  await page.press(/^Realistic/);
  on.server.answer = asked => asked.startsWith('DELETE') ? new Response('', { status: 502 }) : undefined;
  await page.press('Delete image'); await page.press('Delete for good');
  assert.match(words(on.large), /could not be deleted/);
});

test('without images the page says how to make one; a guest who asks for theirs is asked to sign in', async t => {
  const on = await visit(t);
  await on.open(); await page.press('Your images');
  assert.deepEqual([on.cards, on.$('.ai-none').hidden, words(on.$('.ai-none'))], [[], false, 'No images yet. Open a design and tap “AI image” to create one.']);
  const guest = await visit(t, [], { guest: true });
  await guest.open(); await page.press('Your images');
  assert.deepEqual(guest.wallet, ['sign in']);
});

test('the day follows the language of the page', async t => {
  const on = await visit(t, [image(1)]);
  t.after(() => setLanguage('en', false));
  await setLanguage('de', false);
  on.toImages(); await page.pause();
  assert.match(on.cards[0]!, /30\. Dezember/);
});

test('everything that is said about images is there in each language', async t => {
  const says = new Set([READY, FAILED, 'Creating…', 'Creating your image. This usually takes about a minute.', 'Your images could not be loaded.',
    'The picture could not be loaded. Close this and open it again.', 'The image could not be deleted. Please try again.']);
  const read = (node: Node, sense = '') => {
    const add = (text: string) => { if (/\p{L}/u.test(text)) says.add(sense ? `${text.trim()} (${sense})` : text.trim()); };
    if (node.nodeType === 3) { add(node.textContent!); return; }
    const element = node as HTMLElement;
    if (element.matches('svg, style, .ai-reference-preview, .ai-cost')) return;
    const label = element.getAttribute('aria-label') ?? element.getAttribute('alt'); if (label) says.add(label);
    node.childNodes.forEach(child => { read(child, element.dataset.i18nSense ?? sense); });
  };
  const on = await visit(t, [making(3), image(2), failed(1)]);
  await on.start(); on.server.ends(image); await page.pause(4000);
  read(on.$('#app'));
  on.toImages(); await page.pause(); await page.press(/^New Realistic/);
  read(on.$('#page'));
  assert.ok(says.size > 35, `${says.size} texts`);
  for (const { code } of APP_LANGUAGES.filter(language => language.code !== 'en')) {
    const messages = JSON.parse(readFileSync(`src/kit/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>;
    assert.deepEqual([...says].filter(text => !Object.hasOwn(messages, text) && translateMessage(text, messages) === text), [], code);
  }
});

test('a page that is left asks nothing more and keeps no picture', async t => {
  const on = await visit(t, [making(2), image(1)]), revoked = t.mock.method(URL, 'revokeObjectURL');
  on.toImages(); await page.pause();
  const { length } = on.server.asked;
  on.leaveSite();
  await page.pause(20_000);
  assert.deepEqual([on.server.asked.length, revoked.mock.callCount()], [length, 1]);
});

test('each image says which design it is of, as long as that design is there, and can be saved from its card', async t => {
  const other = 'd0000000-0000-4000-8000-000000000002', on = await visit(t, [image(3), image(2, { designId: other }), image(1, { designId: DESIGN })]);
  const names = () => [...page.window.document.querySelectorAll('.ai-card')].map(card => card.querySelector('.ai-card-name')?.textContent ?? null);
  on.toImages(); await page.pause(50);
  assert.deepEqual(names(), [null, null, null]);
  on.view.designs(new Map([[DESIGN, 'Hall wardrobe']]));
  assert.deepEqual(names(), [null, null, 'Hall wardrobe']);
  await page.pause(50);
  const save = on.$('.ai-card-save') as HTMLAnchorElement;
  assert.deepEqual([save.hidden, save.download, save.href.startsWith('blob:')], [false, 'design-ai.jpg', true]);
  save.addEventListener('click', event => event.preventDefault());
  save.click();
  assert.deepEqual([on.tracked, on.large], [['ai_image_downloaded'], null]);
});

test('an order says which design it is of', async t => {
  const on = await visit(t), sent: unknown[] = [], real = page.window.fetch;
  t.mock.method(page.window, 'fetch', async (path: string, init: RequestInit = {}) => { if (init.method === 'POST') sent.push(JSON.parse(String(init.body)).designId); return real(path, init); });
  await on.start();
  assert.deepEqual(sent, [DESIGN]);
});

test('someone who is not signed in is asked to sign in on their images, and hears of no fault', async t => {
  for (const [status, code] of [[403, 'ACCOUNT_REQUIRED'], [401, 'SIGN_IN_REQUIRED']] as const) await t.test(code, async t => {
    const on = await visit(t, [], { guest: true });
    on.server.answer = () => refusal(status, code);
    on.toImages(); await page.pause(50);
    const says = () => [...on.$('#page .ai-images').children].filter(part => !(part as HTMLElement).hidden && part.localName !== 'dialog').map(words).filter(Boolean);
    assert.deepEqual(says(), ['Sign in to see your images. Sign in']);
    await page.press('Sign in');
    assert.deepEqual(on.wallet, ['sign in']);
  });
});

test('a session the server does not take is renewed, and the person is asked to sign in only when it is over', async t => {
  const said = (on: Awaited<ReturnType<typeof visit>>) => [on.cards.length, words(on.$('.ai-trouble')), on.$('.ai-trouble').hidden, on.$('.ai-signed-out').hidden];
  const LOST = 'Your images could not be loaded. Try again';
  await t.test('renewed: the images are there, and nothing is said', async t => {
    const on = await visit(t, [image(1)]);
    on.server.answer = () => refusal(401, 'SIGN_IN_REQUIRED');
    on.server.renews = () => { on.server.answer = null; return true; };
    on.toImages(); await page.pause(50);
    assert.deepEqual([on.cards.length, on.$('.ai-trouble').hidden, on.$('.ai-signed-out').hidden], [1, true, true]);
  });
  await t.test('over: sign in, though the page still knows the account', async t => {
    const on = await visit(t, [image(1)]);
    on.server.answer = () => refusal(401, 'SIGN_IN_REQUIRED');
    on.server.renews = () => false;
    on.toImages(); await page.pause(50);
    assert.deepEqual([on.cards.length, on.$('.ai-trouble').hidden, on.$('.ai-signed-out').hidden], [0, true, false]);
  });
  for (const [name, renews] of [['renewed, and refused again', () => true], ['not to be found out now', () => { throw new Error('offline'); }]] as const) await t.test(name + ': a fault, and trying again helps', async t => {
    const on = await visit(t, [image(1)]);
    on.server.answer = () => refusal(401, 'SIGN_IN_REQUIRED');
    on.server.renews = renews;
    on.toImages(); await page.pause(50);
    assert.deepEqual(said(on).slice(1), [LOST, false, true]);
    on.server.answer = null;
    await page.press('Try again');
    assert.deepEqual([on.cards.length, on.$('.ai-trouble').hidden], [1, true]);
  });
});
