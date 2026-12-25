// The parts that the sections of the left bar are made of, each on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../helpers/browser-page';
import { createDrawingsPage, type Workshop } from '../../src/editor/presentation/drawings-page';
import { createMakeToolsPage } from '../../src/editor/presentation/make-tools-page';
import { createProductPage, type Product } from '../../src/kit/presentation/product-page';
import { createCardGroup, foldCards } from '../../src/kit/presentation/folded-cards';
import { leavePages } from '../../src/kit/presentation/inner-page';
import { keepFocus } from '../../src/kit/presentation/keep-focus';
import { createListPage } from '../../src/kit/presentation/list-page';
import { goBack } from '../../src/kit/presentation/page-head';
import { card, row } from '../../src/kit/presentation/section-parts';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { roomSizes, setRoomSize } from '../../src/room/domain/room-size';

const document = page.window.document as unknown as Document;
const texts = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)].filter(element => !element.closest('[hidden]')).map(element => element.textContent);

test('a name is written on a card and a row as a text, never as markup', () => {
  const name = '<img src=x onerror=1>"', shown = document.createElement('div');
  shown.innerHTML = card({ attributes: '', art: '', name, note: name }) + row({ attributes: '', icon: 'parts', title: name, note: name });
  assert.equal(shown.querySelector('img'), null);
  assert.deepEqual(texts(shown, 'b,small'), [name, name, name, name]);
});

test('Drawings has a line for what the business offers, and in an empty room only what needs no furniture', () => {
  const tool = { open() {} }, frame = document.createElement('div');
  const lines = (workshop: Workshop, furnished: boolean) => {
    frame.replaceChildren();
    createDrawingsPage({ document, frame, workshop, furnished: () => furnished }).open();
    return texts(frame, '.bar-row b');
  };
  const all = { check: tool, storage: tool, drawings: tool, pictures: tool, share: tool };
  assert.deepEqual(lines(all, true), ['Design check', 'Storage and fit', 'Technical drawings', 'Export images & 3D', 'Share']);
  assert.deepEqual(lines(all, false), ['Share'], 'a set of drawings of no furniture would use up the free one');
  assert.deepEqual(texts(frame, '.bar-nothing p'), ['There is no furniture in the room yet. Add a piece first.']);
  lines({ check: { ...tool, note: 'Weights, safety and price' } }, true);
  assert.deepEqual(texts(frame, '.bar-row small'), ['Weights, safety and price'], 'a tool says of itself what it does here');
  assert.deepEqual(lines({ share: tool }, true), ['Share']);
  assert.deepEqual(texts(frame, '.bar-head b'), ['Show it'], 'a heading with nothing under it is not there');
});

test('what a line of Drawings says of itself is brought up to date when the page is opened, and by each change while it is open', () => {
  let brought = 0;
  const frame = document.createElement('div'), tool = { open() {}, tag: () => () => { brought++; } }, made = createDrawingsPage({ document, frame, workshop: { check: tool }, furnished: () => true });
  made.sync();
  assert.equal(brought, 0, 'nobody looks at it yet');
  made.open(); made.open();
  assert.equal(brought, 2);
  made.sync();
  assert.equal(brought, 3);
  frame.querySelector('.drawings-page')!.classList.remove('show');
  made.sync();
  assert.equal(brought, 3);
  assert.equal(frame.querySelectorAll('.drawings-page').length, 1);
});

test('Make has its tools in the panel before it is first opened, and none that is switched off', () => {
  const frame = document.createElement('div'), made = createMakeToolsPage({ document, frame, allowed: tool => tool !== 'make-parts' && tool !== 'look-xray' }), panel = frame.querySelector('.make-tools')!;
  assert.deepEqual([...panel.querySelectorAll<HTMLElement>('[data-tool]')].map(({ dataset }) => dataset.tool), ['make-assembly', 'make-measures', 'make-fronts',
    'view-iso', 'view-front', 'view-side', 'view-top', 'look-lines', 'look-material', 'make-open', 'make-numbers', 'make-apart']);
  assert.ok(!panel.classList.contains('show'));
  made.open();
  assert.ok(panel.classList.contains('show'));
});

const product = (name: string, off = false): Product => ({ attributes: '', art: '', name, off });
const GROUPS = [{ id: 'rails', label: 'Hanging', products: [product('Rail'), product('Long rail', true)] }, { id: 'boards', label: 'Shelves', products: [product('Shelf', true)] }];

test('a page of products: every group, one of them, only what fits, or what a word finds', () => {
  const over = document.createElement('div'), shown = createProductPage({ document, id: 'f', search: 'Search', over: [over] }), { host } = shown;
  const type = (word: string) => { const input = host.querySelector('input')!; input.value = word; input.dispatchEvent(new page.window.Event('input') as unknown as Event); };
  const names = () => texts(host, '.bar-card b'), press = (selector: string) => { host.querySelector<HTMLElement>(selector)!.click(); };
  shown.show(GROUPS);
  assert.deepEqual([texts(host, '.bar-head b'), names()], [['Hanging', 'Shelves'], ['Rail', 'Long rail', 'Shelf']]);
  press('[data-group="boards"]');
  assert.deepEqual(names(), ['Shelf']);
  shown.show([GROUPS[0]!]);
  assert.deepEqual(names(), ['Rail', 'Long rail'], 'the chosen group has gone: all there are');
  shown.show(GROUPS);
  type('rail');
  assert.deepEqual([names(), over.classList.contains('bar-away')], [['Rail', 'Long rail'], true]);
  type('nothing like it');
  assert.deepEqual([names(), texts(host, '.bar-nothing p')], [[], ['Nothing was found. Try a shorter word.']]);
  shown.start();
  const filter = host.querySelector('select')!;
  filter.value = 'fitting'; filter.dispatchEvent(new page.window.Event('change') as unknown as Event);
  assert.deepEqual([texts(host, '.bar-head b'), names()], [['Hanging'], ['Rail']]);
});

test('a page of products that is shown again as it is keeps its cards, and the place a person is at', () => {
  const shown = createProductPage({ document, id: 'g' });
  shown.show(GROUPS);
  const first = shown.host.querySelector('.bar-card');
  shown.show(GROUPS.map(group => ({ ...group })));
  assert.equal(shown.host.querySelector('.bar-card'), first);
});

/** The cards of a folded group that stay out of sight before See all, but for the chosen one (section-parts.css). */
const folded = (cards: Element) => cards.classList.contains('bar-folded') ? [...cards.children].filter(card => card.classList.contains('bar-rest') && card.getAttribute('aria-pressed') !== 'true').length : 0;

/** A panel of the left bar called Finish, with `inside` in it. */
function panelWith(...inside: HTMLElement[]) {
  const app = document.createElement('div');
  app.innerHTML = '<div data-left-bar><div data-panel-name="Finish"><div class="pop show"><p>Another part</p><section></section></div></div></div>';
  app.querySelector('section')!.append(...inside);
  document.body.replaceChildren(app);
  return { app, panel: app.querySelector<HTMLElement>('.pop')!, frame: app.querySelector<HTMLElement>('[data-panel-name]')!,
    /** The page that is open: what one came from, and its own name. */
    head: () => texts(app as HTMLElement, '.page-back,.page-title') };
}

test('a long group starts with its first cards and a link to the page of them all; a short one has no link', () => {
  const heading = document.createElement('h4'), cards = document.createElement('div'), link = () => heading.querySelector('button')!;
  cards.innerHTML = '<button></button>'.repeat(9);
  const again = foldCards(heading, cards, 'Handle'), { app, panel, frame, head } = panelWith(heading, cards), now = () => [link().hidden, link().textContent, folded(cards), head()];
  assert.deepEqual(now(), [false, 'See all', 5, []]);
  panel.scrollTop = 90;
  link().click();
  assert.deepEqual(now(), [false, 'See all', 0, ['Finish', 'Handle']]);
  assert.deepEqual([panel.scrollTop, panel.classList.contains('page-on'), cards.className], [0, true, 'page-shown'], 'the page begins at its top, and shows only the cards');
  assert.ok(goBack(app));
  assert.deepEqual([now(), panel.scrollTop, panel.classList.contains('page-on'), document.activeElement === link()], [[false, 'See all', 5, []], 90, false, true], 'back one is where one was');
  link().click();
  leavePages(frame, true);
  assert.equal(head().length, 2, 'a page whose content is there stays');
  leavePages(frame);
  assert.deepEqual([head(), folded(cards)], [[], 5], 'another section leaves it');
  for (const card of [...cards.children].slice(4)) (card as HTMLElement).hidden = true;
  again();
  assert.equal(link().hidden, true, 'what is taken away does not count');
});

test('the page of a list has a search in that list alone, and shows a page of cards at a time', () => {
  const link = document.createElement('button'), words = ['oak', 'ash', 'oak 2', 'elm', 'oak 3'];
  const list = createListPage({ document, classes: 'bar-cards', search: 'Search', none: 'No finishes match.', page: 2 }), { host } = list;
  const { app, head } = panelWith(link, host), names = () => texts(host, '.bar-cards b'), more = host.querySelector<HTMLElement>('.bar-wide')!;
  list.open('Light wood', question => words.filter(word => word.includes(question)).map(word => () => `<button><b>${word}</b></button>`), () => link);
  assert.deepEqual([head(), names(), more.hidden], [['Finish', 'Light wood'], ['oak', 'ash'], false]);
  more.click();
  assert.deepEqual([names().length, more.hidden], [4, false]);
  const field = app.querySelector<HTMLInputElement>('.page-top input')!, type = (text: string) => { field.value = text; field.dispatchEvent(new page.window.Event('input') as unknown as Event); };
  type('oak');
  assert.deepEqual([names(), more.hidden], [['oak', 'oak 2'], false]);
  type('pine');
  assert.deepEqual([names(), texts(host, '.bar-about:not([hidden])')], [[], ['No finishes match.']]);
  goBack(app);
  assert.deepEqual([host.hidden, head(), document.activeElement === link], [true, [], true]);
  list.open('Dark wood', () => [], () => link);
  assert.equal(field.value, '', 'another page starts with an empty search');
});

test('a group of cards that is drawn again keeps its page, the keyboard on its card, and the chosen card in sight', () => {
  const { host, show } = createCardGroup(document, { title: 'Shape', first: 2 }), names = ['a', 'b', 'c', 'd'];
  const draw = (on: string) => { show(names.map(name => card({ attributes: `data-shape="${name}"`, art: '', name, on: name === on }))); };
  panelWith(host);
  draw('a');
  const cards = () => host.querySelector('.bar-cards')!, one = (name: string) => host.querySelector<HTMLElement>(`[data-shape="${name}"]`)!;
  assert.deepEqual([texts(host, '.bar-head b'), folded(cards())], [['Shape'], 2]);
  draw('d');
  assert.equal(folded(cards()), 1, 'the chosen one is seen beside the first two');
  host.querySelector<HTMLElement>('.bar-link')!.click();
  one('c').focus();
  draw('c');
  assert.deepEqual([folded(cards()), document.activeElement === one('c')], [0, true]);
  host.remove();
});

test('a heading and a tab say what they are and not how many there are', () => {
  const { host, show } = createProductPage({ document, id: 'n' });
  show(GROUPS);
  assert.deepEqual([texts(host, '.bar-head'), texts(host, '.bar-tabs button')], [['Hanging', 'Shelves'], ['All', 'Hanging', 'Shelves']]);
  host.querySelector<HTMLElement>('[data-group="rails"]')!.click();
  assert.deepEqual([...host.querySelectorAll('.bar-tabs [aria-pressed="true"]')].map(({ textContent }) => textContent), ['Hanging']);
});

test('a rectangular room has a length, a width and a ceiling height to set; any other only its height', () => {
  const studio = rectangleStudio(400, 300), sizes = Object.fromEntries(roomSizes(studio).map(({ key, value }) => [key, value]));
  assert.deepEqual(Object.keys(sizes), ['room-length', 'room-width', 'room-height']);
  const longer = setRoomSize(studio, 'room-length', sizes['room-length']! + 50)!;
  assert.deepEqual(Object.fromEntries(roomSizes(longer).map(({ key, value }) => [key, value])), { ...sizes, 'room-length': sizes['room-length']! + 50 });
});

test('the keyboard stays on the button that does the same after a page is drawn again; with none, Tab goes on from there', () => {
  const host = document.createElement('div'), draw = (...ids: string[]) => { host.innerHTML = ids.map(id => `<button data-do="${id}">${id}</button>`).join(''); };
  document.body.append(host);
  const on = (id: string) => host.querySelector<HTMLElement>(`[data-do="${id}"]`)!;
  draw('a', 'b');
  on('b').focus();
  keepFocus(host, () => { draw('b', 'c', 'a'); });
  assert.equal(document.activeElement, on('b'));
  keepFocus(host, () => { draw('c'); });
  assert.equal(document.activeElement, host);
  (document.activeElement as HTMLElement).blur();
  keepFocus(host, () => { draw('d'); });
  assert.notEqual(document.activeElement, host, 'who is somewhere else stays there');
  host.remove();
});
