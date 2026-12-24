// The parts that the sections of the left bar are made of, each on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../helpers/browser-page';
import { createMakePage, type Workshop } from '../../src/editor/presentation/make-page';
import { createProductPage, type Product } from '../../src/kit/presentation/product-page';
import { foldCards } from '../../src/kit/presentation/folded-cards';
import { createSizeTiles } from '../../src/kit/presentation/size-tiles';
import { card, row } from '../../src/kit/presentation/section-parts';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { roomSizes, setRoomSize } from '../../src/room/domain/room-size';

const document = page.window.document as unknown as Document;
const texts = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)].filter(element => !element.closest('[hidden]')).map(element => element.textContent);

test('a name is written on a card and a row as a text, never as markup', () => {
  const name = '<img src=x onerror=1>"', shown = document.createElement('div');
  shown.innerHTML = card({ attributes: '', art: '', name, note: name }) + row({ attributes: '', icon: 'parts', title: name, note: name, tag: name });
  assert.equal(shown.querySelector('img'), null);
  assert.deepEqual(texts(shown, 'b,small,em'), [name, name, name, name, name]);
});

test('Make has a line for what the business offers, and in an empty room only what needs no furniture', () => {
  const tool = { open() {} }, frame = document.createElement('div');
  const lines = (workshop: Workshop, furnished: boolean) => {
    frame.replaceChildren();
    createMakePage({ document, frame, workshop, furnished: () => furnished }).open();
    return texts(frame, '.bar-row b');
  };
  const all = { make: tool, check: tool, storage: tool, drawings: tool, 'cutting-list': tool, pictures: tool, share: tool };
  assert.deepEqual(lines(all, true), ['Design check', 'Storage and fit', 'Technical drawings', 'Parts and cutting list', 'Export images & 3D', 'Share']);
  assert.deepEqual(texts(frame, '.bar-hero b'), ['See how it is built']);
  assert.deepEqual(lines(all, false), ['Technical drawings', 'Share']);
  assert.deepEqual([texts(frame, '.bar-hero b').length, texts(frame, '.bar-nothing p')], [0, ['There is no furniture in the room yet. Add a piece first.']]);
  assert.deepEqual(lines({ share: tool }, true), ['Share']);
  assert.deepEqual(texts(frame, '.bar-head b'), ['Show it'], 'a heading with nothing under it is not there');
});

test('what a line of Make says of itself is brought up to date each time the page is opened', () => {
  let brought = 0;
  const frame = document.createElement('div'), tool = { open() {}, tag: () => () => { brought++; } }, made = createMakePage({ document, frame, workshop: { check: tool }, furnished: () => true });
  made.open(); made.open();
  assert.equal(brought, 2);
  assert.equal(frame.querySelectorAll('.make-page').length, 1);
});

const product = (name: string, off = false): Product => ({ attributes: '', art: '', name, press: 'add', off });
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

test('a long group starts with its first cards and a link to them all; a short one has no link', () => {
  const group = (count: number) => {
    const heading = document.createElement('h4'), cards = document.createElement('div');
    cards.innerHTML = '<button></button>'.repeat(count);
    foldCards(heading, cards);
    return { cards, link: heading.querySelector('button') };
  };
  assert.equal(group(4).link, null);
  const { cards, link } = group(9), now = () => [link!.textContent, link!.getAttribute('aria-expanded'), cards.classList.contains('bar-folded')];
  assert.deepEqual(now(), ['All 9', 'false', true]);
  link!.click();
  assert.deepEqual(now(), ['Less', 'true', false]);
});

test('sizes side by side: what is typed is told once it is left, and a field a person is in keeps their number', () => {
  const told: [string, number][] = [], tiles = createSizeTiles({ document, set: (key, value) => { told.push([key, value]); } }), size = (value: number) => [{ key: 'w', label: 'Width', value, min: 10, max: 300 }];
  document.body.append(tiles.host);
  tiles.render(size(100));
  const field = tiles.host.querySelector('input')!;
  field.focus(); field.value = '12';
  tiles.render(size(100));
  assert.equal(field.value, '12');
  field.dispatchEvent(new page.window.Event('change') as unknown as Event); field.blur();
  assert.deepEqual(told, [['w', 12]]);
  tiles.render(size(12.04));
  assert.equal(field.value, '12');
});

test('a rectangular room has a length, a width and a ceiling height to set; any other only its height', () => {
  const studio = rectangleStudio(400, 300), sizes = Object.fromEntries(roomSizes(studio).map(({ key, value }) => [key, value]));
  assert.deepEqual(Object.keys(sizes), ['room-length', 'room-width', 'room-height']);
  const longer = setRoomSize(studio, 'room-length', sizes['room-length']! + 50)!;
  assert.deepEqual(Object.fromEntries(roomSizes(longer).map(({ key, value }) => [key, value])), { ...sizes, 'room-length': sizes['room-length']! + 50 });
});
