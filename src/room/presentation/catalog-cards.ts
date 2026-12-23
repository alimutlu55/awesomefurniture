import { esc } from '../../kit/presentation/editor-format.js';
import { bindCatalogDrag } from './catalog-drag';

export interface CatalogCard {
  kind: 'category' | 'room' | 'shortcut' | 'sketch';
  id: string;
  name: string;
  title?: string;
  /** Trusted artwork supplied by the editor's renderer. */
  art: string;
}

/** One tile for the category grid, ready-made rail and expanded grid. Only its action varies. */
export function catalogCard({ kind, id, name, title = name, art }: CatalogCard): string {
  const key = esc(id);
  const action = {
    category: `data-fc-category="${key}"`,
    room: `data-design-card="${key}" data-kind="room"`,
    shortcut: `data-shortcut="${key}"`,
    sketch: 'data-sketch-new',
  }[kind];
  const extra = kind === 'sketch' ? ' fc-sketch' : kind === 'shortcut' ? ' fc-product' : '';
  return `<button type="button" class="fc-tile${extra}" ${action} title="${esc(title)}">${art}<b>${esc(name)}</b></button>`;
}

// Studio stills from scripts/render-furniture-catalog.cjs. A studio's own products retain their generated board art.
const photos = new Set([
  ...'regular sloped stepped under-stairs alcove attic window custom'.split(' ').map(id=>'shape-'+id),
  ...'chest chest-empty sideboard sideboard-empty tv-unit shoe-cabinet shoe-cabinet-empty dressing-hanging dressing-hanging-empty dressing-double dressing-drawers dressing-shoes'.split(' ').map(id=>'piece-'+id),
  ...('base drawers cargo bins corner oven-under sink-top hob-top dishwasher fridge-under microwave hood fridge fridge-tall oven-tower upper shelf lift tall cargo-tall larder '+
    'laundry-washer laundry-dryer laundry-tower laundry-cleaning laundry-baskets laundry-sink laundry-wall filler end-panel base-empty upper-empty tall-empty').split(' ').map(id=>'kitchen-'+id),
]);
export function prepareCards(host: HTMLElement, products: HTMLElement) {
  const sources = new Map<string,HTMLButtonElement>();
  const standard = products.querySelector<HTMLButtonElement>('[data-add-wardrobe]');
  // Both entry points start with the same empty, rectangular carcass.
  if (products.querySelector('[data-add-shape="regular"]')) standard?.remove();
  for (const card of products.querySelectorAll<HTMLButtonElement>('[data-add-shape],[data-add-wardrobe],[data-add-piece],[data-add-kitchen]')) {
    const d = card.dataset;
    const key = (d.addPiece ? 'piece-'+d.addPiece : d.addKitchen ? 'kitchen-'+d.addKitchen : 'shape-'+(d.addShape ?? 'regular')) +
      (d.addEmpty !== undefined ? '-empty' : '');
    const label = card.querySelector('span');
    if (key === 'shape-regular' && label && ['Wardrobe','Regular'].includes(label.textContent ?? '')) label.textContent = 'Empty rectangular wardrobe';
    card.classList.add('fc-product');
    card.dataset.catalogKey = key;
    if (photos.has(key)) {
      const img = card.ownerDocument.createElement('img');
      img.alt = ''; img.draggable = false; img.loading = 'lazy'; img.src = '/assets/furniture/'+key+'.webp';
      card.querySelector('svg')?.replaceWith(img);
    }
    sources.set(key,card);
  }
  bindCatalogDrag(host); bindCatalogDrag(products);
  const art = (card?: HTMLElement) => card?.querySelector('img,svg')?.outerHTML ?? '';
  function shortcuts(categories: string[]): CatalogCard[] {
    return [...sources].filter(([key, card]) => categories.includes(card.dataset.productCategory!)
      && !key.startsWith('shape-') && !key.endsWith('-empty') && !['kitchen-filler','kitchen-end-panel'].includes(key))
      .map(([key,card]) => ({ kind: 'shortcut', id: key, name: card.querySelector('span')?.textContent ?? '', art: art(card) }));
  }
  return { art, shortcuts, add: (key:string)=>sources.get(key)?.click() };
}
