import { searchFor } from '../../basics/domain/language/word-search';
import type { CatalogPage, CatalogPiece, FurnitureCatalog } from '../../furniture/domain/catalog-pieces';
import { fitsIn, pagesOf, type Space } from '../../furniture/domain/catalog-search';
import type { StarterLayout } from '../../ideas/application/projects/starter-layouts';
import { SKETCH_HERO_ART } from '../../ideas/presentation/sketch/sketch-hero-art';
import { sketchIcon } from '../../ideas/presentation/sketch/sketch-icon';
import { esc, icon, measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import { translate } from '../../kit/presentation/i18n/language';
import { createCardRail } from '../../kit/presentation/card-rail';
import { createFindBar } from '../../kit/presentation/find-bar';
import { chip, groupHeading as heading, headingLink, heroCard, lookToggle, nothingHere } from '../../kit/presentation/section-parts';
import { bindCatalogDrag } from '../../room/presentation/catalog-drag';

export type ReadyMadeCards = ReturnType<typeof import('../../ideas/presentation/ready-made-placement').createReadyMade>;

export interface FurnitureCatalogPorts {
  readonly document: Document;
  readonly catalog: FurnitureCatalog;
  /** What a room is called; nothing for one the business does not name. */
  readonly roomLabel: (id: string) => string | undefined;
  readonly pictureOf: (piece: CatalogPiece) => string;
  readonly add: (piece: CatalogPiece) => void;
  readonly allowSketch: boolean;
  readonly ready?: ReadyMadeCards | undefined;
  /** A ready-made room's size from wall to wall, cm. */
  readonly roomSize: (room: StarterLayout) => { readonly width?: number | undefined; readonly depth?: number | undefined };
}

/** So many categories show at first; the others follow when asked for. */
const FIRST_CATEGORIES = 8;
/** A sign that tells the rooms apart at a glance. A room without one has its name alone. */
const ROOM_SIGNS: Readonly<Record<string, string>> = { living: '🛋️', bedroom: '🛏️', kitchen: '🍳', hallway: '🚪', laundry: '🧺', dressing: '👗',
  office: '💼', bathroom: '🛁', dining: '🍷', kids: '🧸', garage: '🧰', gym: '🏋️' };

const sizeText = ({ w, h, d }: NonNullable<CatalogPiece['size']>) => [w, h, d].map(measureNumber).join(' × ') + unitSuffix();

/**
 * Add furniture: a tile for each category, and the pieces of the one that is open, under the headings of its groups. All of
 * it comes from the catalogue (catalog-pieces.ts): a new category, a group in a category or a group in a group shows by
 * itself, at any depth. In the left bar the page has its own head with a search; as a phone's sheet it has the tiles, the
 * pieces in one row, and a way back (`bar-only`, `sheet-only`).
 */
export function createFurnitureCatalog({ document, catalog, roomLabel, pictureOf, add, allowSketch, ready, roomSize }: FurnitureCatalogPorts) {
  const pieces = new Map(catalog.pages.flatMap(page => page.pieces).map(piece => [piece.key, piece]));
  /** What a person chose here: the room and the filter stay while the editor is open, the category is picked each time. */
  let room = 'all', space: Space = {}, open: string | null = null, asList = false, allCategories = false, allRooms = false;

  const host = document.createElement('div');
  host.className = 'furniture-catalog';
  host.innerHTML = `<header class="fc-top bar-only"><nav class="fc-way" aria-label="Where you are"></nav><h2 class="bar-title"></h2><p class="bar-about"></p></header><div class="fc-body"></div>`;
  const find = createFindBar({ document, id: 'furniture-filter', typed: () => { draw(); }, cleared: () => { space = {}; room = 'all'; for (const field of find.fields.querySelectorAll('input')) field.value = ''; draw(); },
    filter: `<label class="bar-filter-one"><span>Room</span><select></select></label>
      <div role="group" aria-label="Fits in a space of"><b>Fits in a space of</b><div class="fc-space">${[['w', 'Width'], ['h', 'Height'], ['d', 'Depth']].map(([side, name]) =>
        `<label><span>${name}</span><i><input type="number" min="0" step="1" inputmode="decimal" data-fc-side="${side}"><small>cm</small></i></label>`).join('')}</div></div>` });
  const $ = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  $('.fc-top').append(find.host);
  const way = $('.fc-way'), title = $('h2'), about = $('.bar-about'), body = $('.fc-body'), rooms = $<HTMLSelectElement>('select');

  /** The pages from a tile down to the one called `id`. */
  const trailTo = (id: string, pages: readonly CatalogPage[]): CatalogPage[] => {
    for (const page of pages) {
      if (page.id === id) return [page];
      const under = trailTo(id, page.groups);
      if (under.length) return [page, ...under];
    }
    return [];
  };
  const inRoom = (page: { readonly rooms: readonly string[] }) => room === 'all' || page.rooms.includes(room);
  /** The space that was asked for, where its fields are: a phone's sheet has none, and shows every piece. */
  const spaceHere = (): Space => host.closest('[data-left-bar]') ? space : {};

  const factLine = (facts: readonly (string | undefined)[]) => `<small class="bar-only">${facts.flatMap(fact => fact ? `<span>${esc(fact)}</span>` : []).join('')}</small>`;
  const pieceCard = (piece: CatalogPiece) => `<button type="button" class="bar-card fc-product" data-fc-add="${esc(piece.key)}" title="${esc(piece.name + ' · ' + piece.description)}">${pictureOf(piece)}`
    + `<span>${esc(piece.name)}</span><small class="bar-only">${esc(piece.size ? sizeText(piece.size) : piece.description)}</small><i class="bar-plus bar-only" aria-hidden="true">${icon('plus')}</i></button>`;
  const categoryCard = ({ id, label, pieces: held, rooms: [home], face }: CatalogPage) => {
    const where = home && roomLabel(home);
    return `<div class="fc-card"><button type="button" class="bar-card fc-tile" data-fc-category="${esc(id)}" title="${esc(label)}">${pictureOf(face)}<b>${esc(label)}</b>`
      + `${factLine([held.length === 1 ? '1 model' : held.length + ' models', where])}</button>`
      + `<button type="button" class="bar-plus bar-only" data-fc-add="${esc(face.key)}" aria-label="${esc('Add ' + face.name)}" title="${esc('Add ' + face.name)}">${icon('plus')}</button></div>`;
  };
  const roomCard = (layout: StarterLayout) => {
    const { width, depth } = roomSize(layout);
    return `<button type="button" class="bar-card fc-tile" data-design-card="${esc(layout.id)}" title="${esc(layout.label)}"><img alt="" loading="lazy" decoding="async" draggable="false" src="/onboarding/${encodeURIComponent(layout.id)}.jpg">`
      + `<b>${esc(layout.label)}</b>${factLine([roomLabel(layout.item.room), width && depth ? `${measureNumber(width)} × ${measureNumber(depth)}${unitSuffix()}` : ''])}<i class="bar-use bar-only" aria-hidden="true">${icon('plus')}<span>Place room</span></i></button>`;
  };
  const SKETCH_TILE = `<button type="button" class="bar-card fc-tile fc-sketch sheet-only" data-sketch-new title="Draw your own piece from the front">${sketchIcon()}<b>Draw your own</b></button>`;
  const SKETCH_HERO = heroCard({ art: SKETCH_HERO_ART, title: 'Draw Custom Piece', text: 'Create bespoke items with exact width, height & depth dimensions', tag: 'CUSTOM BUILDER',
    action: { attributes: 'data-sketch-new', icon: 'plus', label: 'Sketch Custom' } });
  const tiles = (pages: readonly CatalogPage[], before = '') => `<div class="bar-cards fc-tiles">${before}${pages.map(categoryCard).join('')}</div>`;
  const grid = (inside: string) => `<div class="bar-cards fc-pieces">${inside}</div>`;
  const nothing = (said: string) => nothingHere(said, allowSketch ? `<button type="button" class="bar-do" data-sketch-new>${icon('plus')}<span>Sketch Custom</span></button>` : '');

  /** The ready-made rooms of the room chosen: one of each kind first, then the others, in the catalogue's order. */
  function readyRooms(): StarterLayout[] {
    const seen = new Set<string>(), first: StarterLayout[] = [], rest: StarterLayout[] = [];
    for (const layout of ready?.rooms ?? []) if (room === 'all' || layout.item.room === room) { (seen.has(layout.item.room) ? rest : first).push(layout); seen.add(layout.item.room); }
    return [...first, ...rest];
  }
  function showReady(heading: string, cards: readonly string[], about?: string) {
    if (cards.length) body.append(createCardRail(document, { title: heading, cards, about, opens: true, seen: ready && (card => { if (card.dataset.designCard) ready.note(card.dataset.designCard, 'impression'); }) }));
  }

  function drawHome(pages: readonly CatalogPage[]) {
    const shown = allCategories ? pages : pages.slice(0, FIRST_CATEGORIES), more = catalog.rooms.length + 1;
    title.textContent = 'Add furniture';
    about.textContent = 'Place ready-made room layouts, browse categories, or sketch custom pieces';
    body.innerHTML = (allowSketch ? SKETCH_HERO : '')
      + heading('Filter by Room', undefined, headingLink(`data-fc-all-rooms aria-expanded="${allRooms}"`, allRooms ? 'Show less' : `View all (${more})`))
      + `<div class="bar-chips fc-rooms${allRooms ? ' wrap' : ''}" role="group" aria-label="Room">${chip({ attributes: 'data-fc-room="all"', on: room === 'all', label: 'All rooms', sign: icon('home') })}${catalog.rooms.map(({ id, label }) =>
        chip({ attributes: `data-fc-room="${esc(id)}"`, on: room === id, label, sign: ROOM_SIGNS[id] })).join('')}</div>`
      + `<b class="fc-title sheet-only">Categories</b>${heading('Categories', pages.length, lookToggle(asList))}` + tiles(shown, allowSketch ? SKETCH_TILE : '')
      + (shown.length < pages.length ? `<button type="button" class="fc-more" data-fc-all>Show all ${pages.length} categories</button>` : '')
      + (pages.length ? '' : nothing('No piece fits this filter. Make the space larger, or draw the piece yourself.'));
    showReady('Ready-made', readyRooms().map(roomCard), 'Complete pre-designed room configurations');
  }

  function drawPage(trail: readonly CatalogPage[], pages: readonly CatalogPage[]) {
    const page = trail.at(-1)!, level = page.groups.length ? page : trail.at(-2) ?? page;
    const loose = page.pieces.filter(piece => !page.groups.some(group => group.pieces.includes(piece)));
    title.textContent = page.label;
    about.textContent = 'Tap + to add, or drag a piece into the room';
    way.innerHTML = [['', 'Add furniture'], ...trail.slice(0, -1).map(({ id, label }) => [id, label])].map(([id, label], i) =>
      (i ? '<span aria-hidden="true">/</span>' : '') + `<button type="button" data-fc-category="${esc(id!)}">${i ? '' : icon('back')}<span>${esc(label!)}</span></button>`).join('');
    body.innerHTML = '<button type="button" class="fc-back sheet-only" data-fc-category="">‹ All furniture</button>'
      + `<b class="fc-title sheet-only">${page.pieces.every(piece => piece.empty) ? 'Start with an empty shape' : esc(trail[0]!.label)}</b><small class="fc-path sheet-only">Tap to add or drag into the room</small>`
      + (level.groups.length ? `<div class="bar-chips wrap fc-groups bar-only" role="group" aria-label="${esc(level.label)}">${chip({ attributes: `data-fc-category="${esc(level.id)}"`, on: level === page, label: 'All', count: level.pieces.length })}${level.groups.map(({ id, label, pieces: held }) =>
        chip({ attributes: `data-fc-category="${esc(id)}"`, on: id === page.id, label, count: held.length })).join('')}</div>` : '')
      + grid((page.groups.length ? '' : heading('All pieces', page.pieces.length, lookToggle(asList))) + loose.map(pieceCard).join('')
        + page.groups.map((group, i) => heading(group.label, group.pieces.length, i ? '' : lookToggle(asList)) + group.pieces.map(pieceCard).join('')).join(''));
    const filled = page.filled && pages.find(({ id }) => id === page.filled!.category)?.pieces.filter(piece => !piece.empty);
    if (filled) showReady(page.filled!.title, filled.map(pieceCard));
  }

  function drawFound(pages: readonly CatalogPage[]) {
    const finds = searchFor(find.question()), said = (...texts: string[]) => texts.flatMap(text => [translate(text), text]);
    const found: CatalogPiece[] = [], look = (page: CatalogPage, over: readonly string[]) => {
      const known = [...over, ...said(page.label)];
      for (const piece of page.pieces) if (!page.groups.some(group => group.pieces.includes(piece)) && finds([...known, ...said(piece.name, piece.description), ...(piece.size ? [sizeText(piece.size)] : [])])) found.push(piece);
      for (const group of page.groups) look(group, known);
    };
    for (const page of pages) look(page, []);
    const categories = pages.filter(page => finds(said(page.label))), layouts = readyRooms().filter(layout => finds(said(layout.label, roomLabel(layout.item.room) ?? '')));
    title.textContent = 'Add furniture';
    about.textContent = 'Tap + to add, or drag a piece into the room';
    body.innerHTML = (categories.length ? heading('Categories', categories.length) + tiles(categories) : '')
      + (found.length ? heading('Pieces', found.length, lookToggle(asList)) + grid(found.map(pieceCard).join('')) : '')
      + (categories.length || found.length || layouts.length ? '' : nothing('Nothing was found. Try a shorter word, or draw the piece yourself.'));
    showReady('Ready-made rooms', layouts.map(roomCard));
  }

  function draw() {
    const free = spaceHere(), pages = pagesOf(catalog.pages.filter(inRoom), piece => fitsIn(piece, free)), trail = open === null ? [] : trailTo(open, pages);
    host.classList.toggle('as-list', asList);
    find.show('Search furniture, room layouts, or sizes…', Object.keys(space).length > 0 || room !== 'all');
    rooms.value = room;
    way.replaceChildren();
    if (find.question()) drawFound(pages);
    else if (trail.length) drawPage(trail, pages);
    else drawHome(pages);
  }
  /** Shows another part of the catalogue from its top. */
  function goTo(focus?: string) {
    draw();
    for (const scroller of [host, host.closest<HTMLElement>('.mobile-add-browser'), host.closest<HTMLElement>('[data-add-context]')]) if (scroller) scroller.scrollTop = 0;
    if (!focus) return;
    // The first that shows: a control of the other layout is on the page and hidden.
    [...host.querySelectorAll<HTMLElement>(focus)].find(element => element.checkVisibility?.() ?? true)?.focus({ preventScroll: true });
  }

  rooms.innerHTML = `<option value="all">All rooms</option>${catalog.rooms.map(({ id, label }) => `<option value="${esc(id)}">${esc(label)}</option>`).join('')}`;
  rooms.onchange = () => { room = rooms.value; draw(); };
  find.fields.oninput = event => {
    const field = event.target as HTMLInputElement, side = field.dataset.fcSide as keyof Space | undefined;
    if (!side) return;
    const { [side]: _before, ...others } = space, cm = field.valueAsNumber;
    space = cm > 0 ? { ...others, [side]: cm } : others;
    draw();
  };
  host.onclick = event => {
    const pressed = (event.target as HTMLElement).closest<HTMLElement>('button'), asked = pressed?.dataset;
    if (!asked) return;
    if (asked.fcAdd !== undefined) add(pieces.get(asked.fcAdd)!);
    else if (asked.designCard !== undefined && ready) { ready.note(asked.designCard, 'selected'); void ready.place(asked.designCard, pressed as HTMLButtonElement); }
    else if (asked.fcCategory !== undefined) {
      const from = open;
      open = asked.fcCategory || null;
      find.empty();
      goTo(open === null ? `[data-fc-category="${CSS.escape(from ?? '')}"]` : pressed!.closest('.fc-groups') ? `.fc-groups [data-fc-category="${CSS.escape(open)}"]` : '[data-fc-category=""]');
    }
    else if (asked.fcRoom !== undefined) { room = asked.fcRoom; goTo(`[data-fc-room="${CSS.escape(room)}"]`); }
    else if (asked.fcAllRooms !== undefined) { allRooms = !allRooms; draw(); $('[data-fc-all-rooms]').focus({ preventScroll: true }); }
    else if (asked.fcAll !== undefined) { allCategories = true; draw(); host.querySelectorAll<HTMLElement>('.fc-tiles .fc-card .fc-tile')[FIRST_CATEGORIES]?.focus({ preventScroll: true }); }
    else if (asked.look !== undefined) { asList = asked.look === 'list'; draw(); $(`[data-look="${asked.look}"]`).focus({ preventScroll: true }); }
  };
  let unit = '';
  return {
    host,
    /** Puts the catalogue in `place`, on its first page. */
    open(place: (host: HTMLElement) => void) {
      if (!host.isConnected) { place(host); bindCatalogDrag(host); }
      open = null;
      find.empty();
      unit = unitSuffix();
      goTo();
    },
    /** Its sizes follow the unit they are shown in. */
    sync() { if (unit !== unitSuffix()) { unit = unitSuffix(); draw(); } },
  };
}
