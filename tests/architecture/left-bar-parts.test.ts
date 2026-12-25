// The parts that the sections of the left bar are made of, each on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../helpers/browser-page';
import { createDrawingsPage, type Workshop } from '../../src/editor/presentation/drawings-page';
import { createMakeToolsPage } from '../../src/editor/presentation/make-tools-page';
import { createProductPage, type Product } from '../../src/kit/presentation/product-page';
import { createCardGroup, foldCards } from '../../src/kit/presentation/folded-cards';
import { keepFocus } from '../../src/kit/presentation/keep-focus';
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
  const all = { check: tool, storage: tool, drawings: tool, 'cutting-list': tool, pictures: tool, share: tool };
  assert.deepEqual(lines(all, true), ['Design check', 'Storage and fit', 'Technical drawings', 'Parts and cutting list', 'Export images & 3D', 'Share']);
  assert.deepEqual(lines(all, false), ['Technical drawings', 'Share']);
  assert.deepEqual(texts(frame, '.bar-nothing p'), ['There is no furniture in the room yet. Add a piece first.']);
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

/** The cards of a folded group that stay out of sight until it is opened out, but for the chosen one (section-parts.css). */
const folded = (cards: Element) => cards.classList.contains('bar-folded') ? [...cards.children].filter(card => card.classList.contains('bar-rest') && card.getAttribute('aria-pressed') !== 'true').length : 0;

test('a long group starts with its first cards and a link to them all; a short one has no link', () => {
  const heading = document.createElement('h4'), cards = document.createElement('div'), link = () => heading.querySelector('button')!;
  cards.innerHTML = '<button></button>'.repeat(9);
  const again = foldCards(heading, cards), now = () => [link().hidden, link().textContent, link().getAttribute('aria-expanded'), folded(cards)];
  assert.deepEqual(now(), [false, 'See all', 'false', 5]);
  link().click();
  assert.deepEqual(now(), [false, 'Show less', 'true', 0]);
  link().click();
  for (const card of [...cards.children].slice(4)) (card as HTMLElement).hidden = true;
  again();
  assert.equal(link().hidden, true, 'what is taken away does not count');
});

test('a group of cards that is drawn again stays as open as it was, the keyboard on its card, and the chosen card in sight', () => {
  const { host, show } = createCardGroup(document, { title: 'Shape', first: 2 }), names = ['a', 'b', 'c', 'd'];
  const draw = (on: string) => { show(names.map(name => card({ attributes: `data-shape="${name}"`, art: '', name, on: name === on }))); };
  document.body.append(host);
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
