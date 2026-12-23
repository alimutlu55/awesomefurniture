import { readyMadeSection, designCards } from './ready-made-section';
export type ReadyMadeCards = ReturnType<typeof import('../../ideas/presentation/ready-made-placement').createReadyMade>;
import { sketchIcon } from '../../ideas/presentation/sketch/sketch-icon';
import { catalogCard, prepareCards } from '../../room/presentation/catalog-cards';
import { bindCatalogDrag } from '../../room/presentation/catalog-drag';
import type { FurnitureOffer } from '../../furniture/domain/furniture-offer';
import type { RoomKey } from '../../design/domain/furniture/furniture-taxonomy';
import { esc } from '../../kit/presentation/editor-format.js';

export interface CatalogState { room: RoomKey | 'all'; category: string | null }

/** A piece drawn from the front instead of picked (ideas/presentation/sketch). Its click is the sketch's own. */
const DRAW_YOUR_OWN = catalogCard({ kind: 'sketch', id: 'sketch', name: 'Draw your own',
  title: 'Draw your own piece from the front', art: sketchIcon() });

/**
 * Add furniture as furniture shops lay it out: first a tile per category, filtered by room, then the pieces of the one
 * picked with a way back. Everything comes from what the business offers (furniture-offer.ts: its categories, rooms and
 * their names, read from the taxonomy) and the product cards already in the sheet, each tagged with its category: a
 * tile shows a representative piece and a category with no pieces has no tile. A new kind of furniture is a taxonomy
 * entry and an item pointing at it; nothing here changes.
 */
export function renderFurnitureCatalog(host: HTMLElement, products: HTMLElement, show: (category: string) => void, state: CatalogState,
  offer: FurnitureOffer, allowSketch = true, ready?: ReadyMadeCards) {
  const gallery = prepareCards(host,products);
  const cards = (id: string) => Array.from(products.querySelectorAll<HTMLElement>(`[data-product-category="${id}"]`));
  // A category's ready-made pieces close its page, under the empty shapes, which are drawn after the catalogue's own box.
  let after: HTMLElement | undefined;
  function draw() {
    after?.remove();
    after = undefined;
    const open = state.category ? offer.tiles.find(tile => tile.id === state.category) : undefined;
    host.dataset.view = open ? 'pieces' : 'categories';
    host.scrollTop = 0;
    const browser = host.closest<HTMLElement>('.mobile-add-browser');
    const sheet = host.closest<HTMLElement>('[data-add-context]');
    if (browser) browser.scrollTop = 0;
    if (sheet) sheet.scrollTop = 0;
    if (open) {
      host.innerHTML = '<button type="button" class="fc-back" data-fc-back>‹ All furniture</button>'
        + '<b class="fc-title">'+(open.id === 'wardrobe' ? 'Start with an empty shape' : esc(open.label))+'</b>'
        + '<small class="fc-path">Tap to add or drag into the room</small>';
      const shortcuts = open.id === 'wardrobe' && offer.tilesIn(state.room).some(t => t.id === 'dressings') ? gallery.shortcuts(['dressings']) : [];
      show(open.id);
      if (shortcuts.length) {
        after = host.ownerDocument.createElement('div');
        after.className = 'furniture-catalog';
        after.onclick = host.onclick;
        products.after(after);
        bindCatalogDrag(after);
        readyMadeSection(after, open.id === 'wardrobe' ? 'Ready-made wardrobes' : 'Ready-made', shortcuts, ready);
      }
      return;
    }
    show('');
    const rooms: [string, string][] = [['all', 'All rooms'], ...offer.rooms.filter(r =>
      ['bedroom','living','hallway','kitchen','laundry','dressing'].includes(r.id)).map(r => [r.id, r.label] as [string, string])];
    const tiles = offer.tilesIn(state.room).filter(c => cards(c.id).length > 0);
    host.innerHTML = '<div class="fc-rooms" role="group" aria-label="Room">'
      + rooms.map(([key, label]) => `<button type="button" data-fc-room="${key}" aria-pressed="${state.room === key}">${esc(label)}</button>`).join('')
      + '</div>'
      + '<b class="fc-title">Categories</b><div class="fc-tiles">' + (allowSketch ? DRAW_YOUR_OWN : '') + tiles.map(c => {
        const items = cards(c.id);
        const featured = items.find(item=>['kitchen-drawers','kitchen-laundry-tower','piece-dressing-double'].includes(item.dataset.catalogKey!));
        const art = gallery.art(featured ?? items[0]);
        return catalogCard({ kind: 'category', id: c.id, name: c.label, art });
      }).join('') + '</div>';
    readyMadeSection(host, 'Ready-made', designCards(ready, state.room), ready);
  }
  host.onclick = event => {
    const target = event.target as HTMLElement;
    const step = target.closest<HTMLElement>('[data-step]')?.dataset.step;
    if (step) {
      const rail = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('.fc-rail');
      if (rail) {
        const gap = parseFloat(getComputedStyle(rail).columnGap);
        rail.scrollBy({ left: Number(step) * (rail.clientWidth + gap), behavior: 'smooth' });
      }
      return;
    }
    const shortcut = target.closest<HTMLElement>('[data-shortcut]')?.dataset.shortcut;
    if (shortcut) { gallery.add(shortcut); return; }
    const room = target.closest<HTMLElement>('[data-fc-room]'), tile = target.closest<HTMLElement>('[data-fc-category]');
    if (room) state.room = room.dataset.fcRoom as CatalogState['room'];
    else if (tile) state.category = tile.dataset.fcCategory ?? null;
    else if (target.closest('[data-fc-back]')) state.category = null;
    else return;
    draw();
    (host.querySelector<HTMLElement>(tile ? '[data-fc-back]' : room ? `[data-fc-room="${state.room}"]` : '[data-fc-category]'))?.focus({preventScroll:true});
  };
  draw();
  return draw;
}
