import { isOwnUnitPreset, unitTypeOf, type CabinetPreset } from '../../domain/kitchen/kitchen-unit-types';
import type { FurnitureOffer } from '../../domain/furniture/furniture-offer';
import { kitchenUnit } from '../../domain/kitchen/kitchen-units';
import { kitchenPresetArt } from './kitchen-art';
import { esc } from './editor-format.js';
import { hasTrait } from '../../domain/wardrobe/fittings';

interface KitchenPanelPorts {
  readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
  /** Adds the unit of a preset beside the kitchen it belongs to; false when it does not fit. */
  readonly add: (preset: string) => boolean;
  /** What the business offers: a card for each kitchen preset it offers (B23). */
  readonly offer: Pick<FurnitureOffer, 'kitchenPresets'>;
}

/** The Cabinets category of Add: base, wall and tall units, and ready-made ones (drawers, sink, hob and oven,
 * fridge, pantry), drawn from the presets. On a desktop it is a fold of the Add panel; on a phone a category of
 * the catalogue. New units go beside the selected one; Add item fills them in. Only the presets the business offers
 * (`offer.kitchenPresets`); a section with no card is not drawn. */
export function createKitchenPanel({ dom, add, offer }: KitchenPanelPorts) {
  const presets = offer.kitchenPresets.map(entry => entry.item);
  /** A card: a preset, or a business's own unit type (B73), drawn at its own size and described by its unit type. */
  const card = (p: CabinetPreset, extra: string) => {
    const own = isOwnUnitPreset(p), type = unitTypeOf({ unit: p.unit, unitType: own ? p.unitType : undefined });
    const title = esc(p.name + ' · ' + type.description), art = kitchenPresetArt(own ? { ...p, size: p.ownSize } : p);
    return `<button type="button" class="kitchen-product" data-add-kitchen="${esc(p.key)}"${extra} title="${title}">${art}<span>${esc(p.name)}</span></button>`;
  };

  /** The panel's sections: cabinets by where they stand, and what holds an appliance or a sink on its own. */
  const sectionOf = (p: CabinetPreset) => kitchenUnit(p.unit).installation ? 'Installation parts' :
    (kitchenUnit(p.unit).fixture && p.unit !== 'shelf') || (p.parts as readonly (readonly [string, number])[]).some(([kind]) => hasTrait(kind, 'appliance')) ? 'Sinks and appliances'
    : p.unit === 'upper' || p.unit === 'shelf' ? 'Wall cabinets' : p.unit === 'tall' ? 'Tall cabinets' : 'Base cabinets';
  const SECTIONS = ['Base cabinets', 'Sinks and appliances', 'Wall cabinets', 'Tall cabinets', 'Installation parts'];
  /** Every card in the order of the sections, so related ones sit together. */
  const buttons = (extra: string) => SECTIONS.flatMap(section => presets.filter(p => sectionOf(p) === section)).map(p => card(p, extra)).join('');
  function render() {
    const sections = SECTIONS;
    dom.$('#padd-kitchen').innerHTML = sections.map(section => {
      const cards = presets.filter(p => sectionOf(p) === section).map(p => card(p, '')).join('');
      return cards ? `<p class="kitchen-group">${esc(section)}</p>${cards}` : '';
    }).join('');
  }
  /** The phone catalogue's Cabinets category. */
  const products = () => buttons(' data-product-category="kitchen" hidden');
  function bind(listen: (target: EventTarget, type: string, handler: (e: Event) => void) => void) {
    listen(dom.$('#pop2'), 'click', e => {
      const preset = (e.target as Element).closest<HTMLElement>('[data-add-kitchen]')?.dataset.addKitchen;
      if (preset) add(preset);
    });
  }
  return { render, products, bind };
}
