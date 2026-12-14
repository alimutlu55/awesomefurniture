import { esc } from './editor-format.js';
import { bindCatalogDrag } from './catalog-drag';

// Studio stills from scripts/render-furniture-catalog.cjs. A studio's own products retain their generated board art.
const photos = new Set([
  ...'regular sloped stepped under-stairs alcove attic window custom'.split(' ').map(id=>'shape-'+id),
  ...'chest chest-empty sideboard sideboard-empty tv-unit shoe-cabinet shoe-cabinet-empty dressing-hanging dressing-hanging-empty dressing-double dressing-drawers dressing-shoes'.split(' ').map(id=>'piece-'+id),
  ...('base drawers cargo corner oven-under sink-top hob-top dishwasher fridge-under microwave hood fridge fridge-tall oven-tower upper shelf lift tall cargo-tall larder '+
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
  function rail(title: string, keys: string[], allowed: readonly string[]) {
    const cards = keys.flatMap(key=>{
      const card = sources.get(key);
      if (!card || !allowed.includes(card.dataset.productCategory!)) return [];
      return ['<button type="button" class="fc-product" data-shortcut="'+key+'">'+art(card)+'<span>'+esc(card.querySelector('span')?.textContent ?? '')+'</span></button>'];
    });
    if (!cards.length) return '';
    const controls = cards.length > 2 ? '<div class="fc-paging"><button type="button" data-step="-1" aria-label="Previous designs">‹</button><button type="button" data-step="1" aria-label="Next designs">›</button></div>' : '';
    return '<section class="fc-featured"><b>'+title+'</b>'+controls+'<div class="fc-rail">'+cards.join('')+'</div></section>';
  }
  return {
    art,
    add: (key:string)=>sources.get(key)?.click(),
    popular: (allowed: string[])=>rail('Popular designs',['piece-dressing-drawers','piece-chest','kitchen-drawers','piece-sideboard','piece-shoe-cabinet','kitchen-laundry-tower'],allowed),
    templates: (allowed: string[])=>rail('Ready-made wardrobes',['piece-dressing-hanging','piece-dressing-double','piece-dressing-drawers','piece-dressing-shoes'],allowed),
  };
}
