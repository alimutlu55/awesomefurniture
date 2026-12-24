// The parts that the sections of the left bar are made of, each on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../helpers/browser-page';
import { createMakePage, type Workshop } from '../../src/editor/presentation/make-page';
import { createProductPage, type Product } from '../../src/kit/presentation/product-page';
import { foldCards } from '../../src/kit/presentation/folded-cards';
import { createSizeTiles } from '../../src/kit/presentation/size-tiles';
import { keepFocus } from '../../src/kit/presentation/keep-focus';
import { card, row } from '../../src/kit/presentation/section-parts';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { createStudioPaintPanel } from '../../src/room/presentation/studio-paint-panel';
import { roomSizes, setRoomSize } from '../../src/room/domain/room-size';

const document = page.window.document as unknown as Document;
const texts = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)].filter(element => !element.closest('[hidden]')).map(element => element.textContent);

test('a name is written on a card and a row as a text, never as markup', () => {
  const name = '<img src=x onerror=1>"', shown = document.createElement('div');
  shown.innerHTML = card({ attributes: '', art: '', name, note: name }) + row({ attributes: '', icon: 'parts', title: name, note: name });
  assert.equal(shown.querySelector('img'), null);
  assert.deepEqual(texts(shown, 'b,small'), [name, name, name, name]);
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

test('what a line of Make says of itself is brought up to date when the page is opened, and by each change while it is open', () => {
  let brought = 0;
  const frame = document.createElement('div'), tool = { open() {}, tag: () => () => { brought++; } }, made = createMakePage({ document, frame, workshop: { check: tool }, furnished: () => true });
  made.sync();
  assert.equal(brought, 0, 'nobody looks at it yet');
  made.open(); made.open();
  assert.equal(brought, 2);
  made.sync();
  assert.equal(brought, 3);
  frame.querySelector('.make-page')!.classList.remove('show');
  made.sync();
  assert.equal(brought, 3);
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

test('the colours of the makers come to everyone who asked for them, whoever asked first', async () => {
  const studio = rectangleStudio(400, 300), panel = createStudioPaintPanel({ document, getStudio: () => studio, getSelection: () => null, editStudio: () => true, listen: (target, type, heard) => { target.addEventListener(type, heard as EventListener); }, whole: () => true });
  document.body.append(panel.root);
  panel.render();
  const samples = await new Promise<number>(done => { const now = () => { done(panel.samples(3, now).length); }; assert.equal(panel.samples(3, now).length, 1); });
  assert.equal(samples, 3);
  assert.ok(panel.root.querySelectorAll('.mp-card').length > 3);
  panel.root.remove();
});
