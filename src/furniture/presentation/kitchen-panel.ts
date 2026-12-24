import { isOwnUnitPreset, unitTypeOf, type CabinetPreset } from '../domain/kitchen/kitchen-unit-types';
import type { FurnitureOffer } from '../domain/furniture-offer';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { tileOf } from '../../design/domain/furniture/furniture-taxonomy';
import { KITCHEN_MODULE, kitchenPresetCategory } from '../domain/kitchen/kitchen-module';
import { hobKindOf } from '../../design/domain/kitchen/hob-kinds';
import { startingHobKind } from '../domain/kitchen/kitchen-collections';
import { kitchenPresetArt } from './kitchen-art';
import { esc } from '../../kit/presentation/editor-format.js';
import { hasTrait } from '../../design/domain/wardrobe/fittings';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

interface KitchenPanelPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>;
  /** Adds the unit of a preset beside the kitchen it belongs to; false when it does not fit. */
  readonly add: (preset: string, empty?: boolean) => boolean;
  /** What the business offers: a card for each kitchen preset it offers (B23), and the names of the categories they are
   * filed under (B80). */
  readonly offer: Pick<FurnitureOffer, 'kitchenPresets' | 'categoryLabel'>;
}

/** The Cabinets category of Add: base, wall and tall units, and ready-made ones (drawers, sink, hob and oven,
 * fridge, pantry), drawn from the presets. On a desktop it is a fold of the Add panel; on a phone a category of
 * the catalogue. New units go beside the selected one; Add item fills them in. Only the presets the business offers
 * (`offer.kitchenPresets`); a section with no card is not drawn. */
export function createKitchenPanel({ dom, add, offer, studioCtx }: KitchenPanelPorts) {
  requireStudioCtx(studioCtx, 'createKitchenPanel');
  const presets = offer.kitchenPresets.map(entry => entry.item);
  /** A card: a preset, or a business's own unit type (B73), drawn at its own size and described by its unit type. */
  const card = (p: CabinetPreset, extra: string) => {
    const own = isOwnUnitPreset(p), type = unitTypeOf(studioCtx, { unit: p.unit, unitType: own ? p.unitType : undefined });
    const title = esc(p.name + ' · ' + type.description), art = kitchenPresetArt(own ? { ...p, size: p.ownSize } : p, undefined, hobKindOf({ hobKind: startingHobKind(studioCtx) }).look);
    return `<button type="button" class="kitchen-product" data-add-kitchen="${esc(p.key)}"${extra} title="${title}">${art}<span>${esc(p.name)}</span></button>`;
  };
  /** A section's empty carcass (C5): the plain unit's (a base, wall or tall unit's, its preset keyed as its unit) with
   * nothing fitted and no door. */
  const emptyCard = (p: CabinetPreset, extra: string) => `<button type="button" class="kitchen-product" data-add-kitchen="${esc(p.key)}" data-add-empty${extra}`
    + ` title="An empty ${esc(kitchenUnit(p.unit).name.toLowerCase())} carcass, nothing fitted">${kitchenPresetArt({ unit: p.unit, parts: [] })}<span>Empty carcass</span></button>`;
  const plain = (p: CabinetPreset) => p.key === p.unit && !kitchenUnit(p.unit).installation && !kitchenUnit(p.unit).fixture;
  /** A section's empty carcass: its plain unit's; a category of its own (B80: Laundry) the first plain unit's, filed there. */
  const emptyOf = (section: string): { preset: CabinetPreset; category: string } | undefined => {
    const own = presets.find(p => sectionOf(p) === section && ownCategory(p) !== undefined), preset = own ? presets.find(plain) : presets.find(p => sectionOf(p) === section && plain(p));
    return preset && { preset, category: tile(own ?? preset) };
  };

  /** The panel's sections: cabinets by where they stand, and what holds an appliance or a sink on its own. A preset filed
   * under another category than the kitchen module's (B80: Laundry) is a section of its own, named by the taxonomy. */
  const tile = (p: CabinetPreset) => tileOf(kitchenPresetCategory(p));
  const ownCategory = (p: CabinetPreset) => tile(p) === KITCHEN_MODULE.category ? undefined : tile(p);
  const sectionOf = (p: CabinetPreset) => { const category = ownCategory(p); return category !== undefined ? offer.categoryLabel(category) : unitSection(p); };
  const unitSection = (p: CabinetPreset) => kitchenUnit(p.unit).installation ? 'Installation parts' :
    (kitchenUnit(p.unit).fixture && p.unit !== 'shelf') || (p.parts as readonly (readonly [string, number])[]).some(([kind]) => hasTrait(kind, 'appliance')) ? 'Sinks and appliances'
    : p.unit === 'upper' || p.unit === 'shelf' ? 'Wall cabinets' : p.unit === 'tall' ? 'Tall cabinets' : 'Base cabinets';
  const categorySections = [...new Set(presets.flatMap(p => ownCategory(p) !== undefined ? [sectionOf(p)] : []))];
  const SECTIONS = ['Base cabinets', 'Sinks and appliances', 'Wall cabinets', 'Tall cabinets', ...categorySections, 'Installation parts'];
  /** Every card in the order of the sections, so related ones sit together. */
  const ordered = () => SECTIONS.flatMap(section => presets.filter(p => sectionOf(p) === section));
  function render() {
    // Presets are fixed for the mounted business, independent of the selected piece.
    if (dom.$('#padd-kitchen').childElementCount) return;
    const sections = SECTIONS;
    dom.$('#padd-kitchen').innerHTML = sections.map(section => {
      const empty = emptyOf(section), cards = presets.filter(p => sectionOf(p) === section).map(p => card(p, '')).join('') + (empty ? emptyCard(empty.preset, '') : '');
      return cards ? `<p class="kitchen-group">${esc(section)}</p>${cards}` : '';
    }).join('');
  }
  /** The phone catalogue's cards, each tagged with its preset's category: Cabinets, and Laundry for a laundry preset (B80). */
  const products = () => ordered().filter(p => !['wine-cooler', 'bar-counter', 'oven-tower'].includes(p.key)).map(p => card(p, ` data-product-category="${esc(tile(p))}" hidden`)).join('')
    + [...new Map(SECTIONS.flatMap(section => emptyOf(section) ?? []).map(e => [e.category + e.preset.key, e])).values()]
      .map(e => emptyCard(e.preset, ` data-product-category="${esc(e.category)}" hidden`)).join('');
  function bind(listen: (target: EventTarget, type: string, handler: (e: Event) => void) => void) {
    listen(dom.$('#pop2'), 'click', e => {
      const card = (e.target as Element).closest<HTMLElement>('[data-add-kitchen]'), preset = card?.dataset.addKitchen;
      if (preset) add(preset, card!.dataset.addEmpty !== undefined);
    });
  }
  return { render, products, bind, add };
}
