import { searchFor } from '../../basics/domain/language/word-search';
import type { CatalogPage, CatalogPiece, FurnitureCatalog } from '../../furniture/domain/catalog-pieces';
import type { StarterLayout } from '../../ideas/application/projects/starter-layouts';
import { sketchIcon } from '../../ideas/presentation/sketch/sketch-icon';
import { esc, icon, measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import { translate } from '../../kit/presentation/i18n/language';
import { createCardRail } from '../../kit/presentation/card-rail';
import { createFindBar } from '../../kit/presentation/find-bar';
import { groupHeading as heading, lowCard, nothingHere, tab } from '../../kit/presentation/section-parts';
import { bindTabLine } from '../../kit/presentation/tab-line';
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

const sizeText = ({ w, h, d }: NonNullable<CatalogPiece['size']>) => [w, h, d].map(measureNumber).join(' × ') + unitSuffix();

/**
 * Add furniture: a tile for each category, and the pieces of the one that is open, under the headings of its groups. All of
 * it comes from the catalogue (catalog-pieces.ts): a new category, a group in a category or a group in a group shows by
 * itself, at any depth. Over them the rooms, one of which can be chosen. In the left bar the page has a search too; as a
 * phone's sheet it has the pieces in one row and a way back of its own (`bar-only`, `sheet-only`).
 */
export function createFurnitureCatalog({ document, catalog, roomLabel, pictureOf, add, allowSketch, ready, roomSize }: FurnitureCatalogPorts) {
  const pieces = new Map(catalog.pages.flatMap(page => page.pieces).map(piece => [piece.key, piece]));
  /** What a person chose here: the room stays while the editor is open, the category is picked each time. */
  let room = 'all', open: string | null = null, allCategories = false;

  /** How much there is that is made for a room. */
  const held = (id: string) => catalog.pages.reduce((sum, page) => sum + (page.rooms[0] === id ? page.pieces.length : 0), 0);
  /** The row of rooms begins with the one that has the most; `at` is the business's own place for it, which a phone keeps. */
  const most = Math.max(...catalog.rooms.map(({ id }) => held(id)));
  const roomRow = catalog.rooms.map((entry, i) => ({ ...entry, at: i + 1 })).sort((a, b) => Number(held(b.id) === most) - Number(held(a.id) === most));

  const host = document.createElement('div');
  host.className = 'furniture-catalog';
  host.innerHTML = `<header class="fc-top bar-top"><nav class="fc-way bar-only" aria-label="Where you are"></nav><div class="fc-rooms bar-tabs" role="group" aria-label="Room">
    <button type="button" data-fc-room="all"><span class="bar-only">All</span><span class="sheet-only">All rooms</span></button>${roomRow.map(({ id, label, at }) =>
      `<button type="button" data-fc-room="${esc(id)}" style="--at:${at}">${esc(label)}</button>`).join('')}</div><div class="fc-groups bar-tabs bar-only" role="group" hidden></div></header><div class="fc-body"></div>`;
  const $ = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const way = $('.fc-way'), rooms = $('.fc-rooms'), groups = $('.fc-groups'), body = $('.fc-body'), find = createFindBar({ document, typed: () => { draw(); } });
  rooms.before(find.host);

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

  const pieceCard = (piece: CatalogPiece) => `<button type="button" class="bar-card fc-product" data-fc-add="${esc(piece.key)}" title="${esc(piece.name + ' · ' + piece.description)}">${pictureOf(piece)}`
    + `<span>${esc(piece.name)}</span><small class="bar-only">${esc(piece.size ? sizeText(piece.size) : piece.description)}</small></button>`;
  const categoryCard = ({ id, label, pieces: held, face }: CatalogPage) => `<button type="button" class="bar-card fc-tile" data-fc-category="${esc(id)}" title="${esc(label)}">${pictureOf(face)}`
    + `<b>${esc(label)}</b><small class="bar-only">${held.length === 1 ? '1 model' : held.length + ' models'}</small></button>`;
  const roomCard = (layout: StarterLayout) => {
    const { width, depth } = roomSize(layout);
    return `<button type="button" class="bar-card fc-tile" data-design-card="${esc(layout.id)}" title="${esc(layout.label)}"><img alt="" loading="lazy" decoding="async" draggable="false" src="/onboarding/${encodeURIComponent(layout.id)}.jpg">`
      + `<b>${esc(layout.label)}</b>${width && depth ? `<small class="bar-only">${measureNumber(width)} × ${measureNumber(depth)}${unitSuffix()}</small>` : ''}</button>`;
  };
  const SKETCH_TILE = `<button type="button" class="bar-card fc-tile fc-sketch sheet-only" data-sketch-new title="Draw your own piece from the front">${sketchIcon()}<b>Draw your own</b></button>`;
  const SKETCH_CARD = lowCard({ attributes: 'data-sketch-new', art: sketchIcon(true), title: 'Sketch your own', text: 'Draw your furniture and see it in 3D.' });
  const tiles = (pages: readonly CatalogPage[], before = '') => `<div class="bar-cards fc-tiles">${before}${pages.map(categoryCard).join('')}</div>`;
  const grid = (inside: string) => `<div class="bar-cards fc-pieces">${inside}</div>`;
  const nothing = (said: string) => nothingHere(said, allowSketch ? `<button type="button" class="bar-do" data-sketch-new>${icon('plus')}<span>Sketch your own</span></button>` : '');

  /** The ready-made rooms of the room chosen: one of each kind first, then the others, in the catalogue's order. */
  function readyRooms(): StarterLayout[] {
    const seen = new Set<string>(), first: StarterLayout[] = [], rest: StarterLayout[] = [];
    for (const layout of ready?.rooms ?? []) if (room === 'all' || layout.item.room === room) { (seen.has(layout.item.room) ? rest : first).push(layout); seen.add(layout.item.room); }
    return [...first, ...rest];
  }
  function showReady(title: string, cards: readonly string[]) {
    if (cards.length) body.append(createCardRail(document, { title, cards, seen: ready && (card => { if (card.dataset.designCard) ready.note(card.dataset.designCard, 'impression'); }) }));
  }

  function drawHome(pages: readonly CatalogPage[]) {
    const shown = allCategories ? pages : pages.slice(0, FIRST_CATEGORIES);
    body.innerHTML = (allowSketch ? SKETCH_CARD : '') + `<b class="fc-title sheet-only">Categories</b>${heading('Categories')}` + tiles(shown, allowSketch ? SKETCH_TILE : '')
      + (shown.length < pages.length ? `<button type="button" class="fc-more bar-wide" data-fc-all>Show all ${pages.length} categories</button>` : '');
    showReady('Ready-made', readyRooms().map(roomCard));
  }

  function drawPage(trail: readonly CatalogPage[]) {
    const page = trail.at(-1)!, level = page.groups.length ? page : trail.at(-2) ?? page;
    const loose = page.pieces.filter(piece => !page.groups.some(group => group.pieces.includes(piece)));
    way.innerHTML = [['', 'Add furniture'], ...trail.slice(0, -1).map(({ id, label }) => [id, label])].map(([id, label], i) =>
      (i ? '<span aria-hidden="true">/</span>' : '') + `<button type="button" data-fc-category="${esc(id!)}">${i ? '' : icon('back')}<span>${esc(label!)}</span></button>`).join('')
      + `<span aria-hidden="true">/</span><b aria-current="page">${esc(page.label)}</b>`;
    groups.hidden = !level.groups.length;
    groups.setAttribute('aria-label', level.label);
    groups.innerHTML = [{ id: level.id, label: 'All' }, ...level.groups].map(({ id, label }) => tab({ attributes: `data-fc-category="${esc(id)}"`, on: id === page.id, label })).join('');
    body.innerHTML = '<button type="button" class="fc-back sheet-only" data-fc-category="">‹ All furniture</button>'
      + `<b class="fc-title sheet-only">${page.pieces.every(piece => piece.empty) ? 'Start with an empty shape' : esc(trail[0]!.label)}</b><small class="fc-path sheet-only">Tap to add or drag into the room</small>`
      + grid(loose.map(pieceCard).join('') + page.groups.map(group => heading(group.label) + group.pieces.map(pieceCard).join('')).join(''));
    const filled = page.filled && catalog.pages.find(({ id }) => id === page.filled!.category)?.pieces.filter(piece => !piece.empty);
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
    body.innerHTML = (categories.length ? heading('Categories') + tiles(categories) : '')
      + (found.length ? heading('Pieces') + grid(found.map(pieceCard).join('')) : '')
      + (categories.length || found.length || layouts.length ? '' : nothing('Nothing was found. Try a shorter word, or draw the piece yourself.'));
    showReady('Ready-made rooms', layouts.map(roomCard));
  }

  function draw() {
    const pages = catalog.pages.filter(inRoom), trail = open === null ? [] : trailTo(open, pages);
    find.show('Search');
    for (const tab of rooms.querySelectorAll<HTMLElement>('button')) tab.setAttribute('aria-pressed', String(tab.dataset.fcRoom === room));
    // A category that is open has the same pieces for every room, and one room is no choice.
    rooms.hidden = catalog.rooms.length < 2 || !find.question() && trail.length > 0;
    way.replaceChildren();
    groups.hidden = true;
    if (find.question()) drawFound(pages);
    else if (trail.length) drawPage(trail);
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

  for (const line of [rooms, groups]) bindTabLine(line);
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
    else if (asked.fcRoom !== undefined) {
      room = asked.fcRoom;
      open = null;
      goTo();
    }
    else if (asked.fcAll !== undefined) { allCategories = true; draw(); host.querySelectorAll<HTMLElement>('.fc-tiles [data-fc-category]')[FIRST_CATEGORIES]?.focus({ preventScroll: true }); }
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
