// Add furniture as a person uses it: the categories and their groups, search, the rooms, and what each card does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../helpers/browser-page';
import { createFurnitureCatalog, type FurnitureCatalogPorts } from '../../src/editor/presentation/furniture-catalog';
import { furnitureCatalog, type CatalogPage } from '../../src/furniture/domain/catalog-pieces';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { setLanguage } from '../../src/kit/presentation/i18n/language';
import { goBack } from '../../src/kit/presentation/page-head';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

const { document, Event, KeyboardEvent } = page.window as unknown as typeof globalThis & { document: Document };
const offer = furnitureOffer(PLATFORM_STUDIO), platform = furnitureCatalog(PLATFORM_STUDIO, offer);
const room = (id: string, label: string, kind: string) => ({ id, label, layer: 'platform', item: { room: kind, label, spec: {} } }) as never;

function opened(change: Partial<FurnitureCatalogPorts> = {}) {
  const added: string[] = [], noted: string[] = [];
  const catalogue = createFurnitureCatalog({
    document, catalog: platform, roomLabel: id => offer.rooms.find(entry => entry.id === id)?.label, pictureOf: () => '<img alt="">', add: piece => { added.push(piece.key); },
    allowSketch: true, roomSize: () => ({ width: 420, depth: 360 }),
    ready: { rooms: [room('k1', 'One-wall kitchen', 'kitchen'), room('k2', 'Corner kitchen', 'kitchen'), room('b1', 'Bedroom with a wardrobe wall', 'bedroom')],
      note: (id: string, action: string) => { noted.push(`${action} ${id}`); }, place: async (id: string) => { noted.push(`placed ${id}`); } } as never, ...change,
  });
  // The editor's root with the left bar, as on a wider screen, and the panel of Add furniture in it.
  const app = document.createElement('div');
  app.dataset.leftBar = 'open'; document.body.replaceChildren(app);
  app.innerHTML = '<div data-panel-name="Add furniture"><div class="pop show" data-add-context="furniture"></div></div>';
  const panel = app.querySelector<HTMLElement>('.pop')!;
  const open = () => { catalogue.open(host => { panel.append(host); }); };
  open();
  const { host } = catalogue, all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)], texts = (selector: string) => all(selector).map(node => node.textContent!.trim());
  const head = () => [...app.querySelectorAll<HTMLElement>('.page-head')].find(shown => !shown.hidden);
  const type = (field: string, value: string) => { const input = host.querySelector<HTMLInputElement>(field)!; input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); };
  return { app, panel, host, open, added, noted, all, texts, type,
    press: (selector: string) => { const [button] = all(selector); assert.ok(button, selector); button.click(); },
    /** The page that is open; on the first one there is nothing to go back to. */
    title: () => head() ? texts('.page-title')[0]! : 'Add furniture', from: () => head()?.querySelector('.page-back')!.textContent, names: () => texts('.fc-tiles [data-fc-category] b'), pieces: () => texts('.fc-pieces .fc-product > span'), heads: () => texts('.fc-body .bar-head').map(text => text.replace(/\s+/g, ' ')) };
}

test('it opens on the categories, by their names', () => {
  const { names, title, texts, all } = opened();
  assert.equal(title(), 'Add furniture');
  assert.deepEqual(names(), platform.pages.map(category => category.label));
  assert.deepEqual(texts('[data-fc-category] small'), [], 'a category says its name alone');
  assert.equal(all('h2').length, 0, 'the lit button of the left bar says what the panel is');
});

test('a category is a page under its name: its pieces under their groups, a tab for each group, and the way back', () => {
  const { app, panel, host, press, type, title, from, names, heads, pieces, added } = opened();
  type('.bar-find input', 'cabinets');
  panel.scrollTop = 140;
  const found = names();
  press('.fc-tile[data-fc-category="kitchen"]');
  assert.deepEqual([from(), title(), panel.scrollTop], ['Add furniture', 'Kitchen cabinets', 0]);
  assert.deepEqual(heads(), ['Base cabinets', 'Wall cabinets', 'Tall cabinets', 'Strips and panels', 'Empty carcasses']);
  assert.equal(pieces().length, 25);
  press('.fc-groups [data-fc-category="kitchen-tall"]');
  assert.deepEqual([from(), title()], ['Add furniture', 'Kitchen cabinets'], 'another tab is the same page');
  assert.equal(pieces().length, 5);
  assert.equal(host.querySelector('.fc-groups [aria-pressed="true"]')!.textContent, 'Tall cabinets');
  press('.fc-pieces [data-fc-add="kitchen-larder"]');
  assert.deepEqual(added, ['kitchen-larder']);
  press('.fc-groups [data-fc-category="kitchen"]');
  assert.equal(pieces().length, 25);
  type('.bar-find input', 'sink');
  assert.deepEqual([title(), names()], ['Kitchen cabinets', []], 'the search is in the category');
  assert.ok(pieces().length > 0 && pieces().length < 25);
  assert.ok(goBack(app));
  assert.deepEqual([title(), names(), host.querySelector<HTMLInputElement>('.bar-find input')!.value, panel.scrollTop], ['Add furniture', found, 'cabinets', 140], 'where one was');
  assert.ok(!goBack(app), 'there is nothing more to go back to');
});

test('search finds categories, pieces and ready-made rooms by any word or size, and says when there is nothing', () => {
  const { host, type, heads, names, pieces, texts, title } = opened(), search = '.bar-find input';
  type(search, 'kitchen');
  assert.deepEqual(heads().slice(0, 2), ['Categories', 'Pieces']);
  assert.deepEqual(names(), ['Kitchen cabinets']);
  assert.deepEqual(texts('.rail-cards b'), ['One-wall kitchen', 'Corner kitchen']);
  type(search, 'lift 80x40');
  assert.deepEqual(pieces(), ['Lift-up wall cabinet']);
  type(search, 'spaceship');
  assert.deepEqual([names(), pieces(), texts('.rail-cards b')], [[], [], []]);
  assert.match(texts('.bar-nothing')[0]!, /Nothing was found/);
  host.querySelector(search)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(names().length, platform.pages.length);
  assert.equal(title(), 'Add furniture');
});

test('search takes the words a person reads: those of their language, with or without accents', async t => {
  t.after(() => setLanguage('en'));
  await setLanguage('de');
  const { type, pieces } = opened();
  type('.bar-find input', 'hangeschrank mikrowelle');
  assert.deepEqual(pieces(), ['Microwave wall unit']);
});

test('one room, for the categories, the search and the ready-made rooms; an open category has the same pieces for every room', () => {
  const { host, press, type, names, texts, pieces } = opened(), rooms = host.querySelector<HTMLElement>('.fc-rooms')!, chosen = () => texts('.fc-rooms [aria-pressed="true"]');
  assert.deepEqual(texts('.fc-rooms button').slice(1), ['Kitchen', 'Bedroom', 'Living room', 'Hallway', 'Laundry', 'Dressing room']);
  press('[data-fc-room="kitchen"]');
  assert.deepEqual([names(), chosen()], [['Kitchen cabinets'], ['Kitchen']]);
  assert.deepEqual(texts('.rail-cards b'), ['One-wall kitchen', 'Corner kitchen']);
  type('.bar-find input', 'wardrobe');
  assert.deepEqual([names(), pieces(), rooms.hidden], [[], [], false], 'what is searched is the room that is marked');
  type('.bar-find input', '');
  press('.fc-tile[data-fc-category="kitchen"]');
  assert.ok(rooms.hidden);
  press('.page-back');
  assert.deepEqual([rooms.hidden, chosen(), names()], [false, ['Kitchen'], ['Kitchen cabinets']], 'back it is the same room');
  press('[data-fc-room="all"]');
  assert.equal(names().length, platform.pages.length);
});

test('what is ready made for a category is there whatever the room', () => {
  const { press, texts } = opened(), rail = () => { press('.fc-tile[data-fc-category="wardrobe"]'); return texts('.card-rail > b'); }, all = rail();
  assert.equal(all.length, 1);
  press('.page-back');
  press('[data-fc-room="hallway"]');
  assert.deepEqual(rail(), all);
});

test('opened again it is on the categories, with the room that was chosen', () => {
  const { open, press, type, title, host } = opened();
  press('[data-fc-room="bedroom"]');
  press('.fc-tile[data-fc-category="wardrobe"]');
  type('.bar-find input', 'attic');
  open();
  assert.equal(title(), 'Add furniture');
  assert.equal(host.querySelector<HTMLInputElement>('.bar-find input')!.value, '');
  assert.equal(host.querySelector('.fc-rooms [aria-pressed="true"]')!.textContent!.trim().endsWith('Bedroom'), true);
});

test('it grows with the catalogue: eight categories at first and the others when asked for, with names that are only text', () => {
  const more = Array.from({ length: 5 }, (_, i): CatalogPage => ({ ...platform.pages[1]!, id: `new${i}`, label: `<b>New</b> ${i}` }));
  const { names, press, all } = opened({ catalog: { ...platform, pages: [...platform.pages, ...more] } });
  assert.equal(names().length, 8);
  press('[data-fc-all]');
  assert.equal(names().length, 12);
  assert.equal(names().at(-1), '<b>New</b> 4');
  assert.equal(all('[data-fc-all]').length, 0);
});

test('ready-made rooms: one of each kind first, with its size; a press places it', () => {
  const { texts, press, noted } = opened();
  assert.deepEqual(texts('.rail-cards b'), ['One-wall kitchen', 'Bedroom with a wardrobe wall', 'Corner kitchen']);
  assert.deepEqual(texts('[data-design-card="k1"] small'), ['420 × 360 cm']);
  press('[data-design-card="b1"]');
  assert.deepEqual(noted.filter(note => !note.startsWith('impression')), ['selected b1', 'placed b1']);
});

test('a business that has no sketches and no ready-made rooms shows neither', () => {
  const { all, texts, type } = opened({ allowSketch: false, ready: undefined });
  type('.bar-find input', 'spaceship');
  assert.match(texts('.bar-nothing')[0]!, /Nothing was found/);
  assert.equal(all('[data-sketch-new],.card-rail').length, 0);
});
