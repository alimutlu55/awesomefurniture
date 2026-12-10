import type { FurnitureOffer } from '../../domain/furniture/furniture-offer';
import type { RoomKey } from '../../domain/furniture/furniture-taxonomy';
import { esc } from './editor-format.js';

export interface CatalogState { room: RoomKey | 'all'; category: string | null }

/** First of the tiles: a piece drawn from the front instead of picked (presentation/sketch). Its click is the sketch's own. */
const DRAW_YOUR_OWN = '<button type="button" class="fc-tile fc-sketch" data-sketch-new title="Draw your own piece from the front">'
  + '<svg class="product-art" viewBox="0 0 146 110" aria-hidden="true"><rect x="40" y="12" width="66" height="88" rx="2" fill="none" stroke="currentColor" stroke-width="3"/>'
  + '<path d="M73 14v84M42 62h30M76 40h28" stroke="currentColor" stroke-width="2.5" stroke-dasharray="5 4" fill="none"/>'
  + '<path d="M96 76l18-18 7 7-18 18h-7z" fill="#e5a000"/></svg><b>Draw your own</b></button>';

/**
 * Add furniture as furniture shops lay it out: first a tile per category, filtered by room, then the pieces of the one
 * picked with a way back. Everything comes from what the business offers (furniture-offer.ts: its categories, rooms and
 * their names, read from the taxonomy) and the product cards already in the sheet, each tagged with its category: a
 * tile's picture is its first piece's, and a category with no pieces has no tile. A new kind of furniture is a taxonomy
 * entry and an item pointing at it; nothing here changes.
 */
export function renderFurnitureCatalog(host: HTMLElement, products: HTMLElement, show: (category: string) => void, state: CatalogState,
  offer: FurnitureOffer, allowSketch = true) {
  const cards = (id: string) => Array.from(products.querySelectorAll<HTMLElement>(`[data-product-category="${id}"]`));
  function draw() {
    const open = state.category ? offer.tiles.find(tile => tile.id === state.category) : undefined;
    host.dataset.view = open ? 'pieces' : 'categories';
    if (open) {
      host.innerHTML = '<button type="button" class="fc-back" data-fc-back>‹ All furniture</button>'
        + `<b class="fc-title">${esc(open.label)}</b><small class="fc-path">${esc(offer.categoryPath(open.id).join(' › '))}</small>`;
      show(open.id);
      return;
    }
    show('');
    const rooms: [string, string][] = [['all', 'All rooms'], ...offer.rooms.map(r => [r.id, r.label] as [string, string])];
    const tiles = offer.tilesIn(state.room).filter(c => cards(c.id).length > 0);
    host.innerHTML = '<div class="fc-rooms" role="group" aria-label="Room">'
      + rooms.map(([key, label]) => `<button type="button" data-fc-room="${key}" aria-pressed="${state.room === key}">${esc(label)}</button>`).join('')
      + '</div><div class="fc-tiles">' + (allowSketch ? DRAW_YOUR_OWN : '') + tiles.map(c => {
        const items = cards(c.id), art = items[0]?.querySelector('svg')?.outerHTML ?? '';
        return `<button type="button" class="fc-tile" data-fc-category="${c.id}" title="${esc(c.label)}">${art}<b>${esc(c.label)}</b></button>`;
      }).join('') + '</div>';
  }
  host.onclick = event => {
    const target = event.target as HTMLElement;
    const room = target.closest<HTMLElement>('[data-fc-room]'), tile = target.closest<HTMLElement>('[data-fc-category]');
    if (room) state.room = room.dataset.fcRoom as CatalogState['room'];
    else if (tile) state.category = tile.dataset.fcCategory ?? null;
    else if (target.closest('[data-fc-back]')) state.category = null;
    else return;
    draw();
    (host.querySelector<HTMLElement>(tile ? '[data-fc-back]' : room ? `[data-fc-room="${state.room}"]` : '[data-fc-category]'))?.focus();
  };
  draw();
}
