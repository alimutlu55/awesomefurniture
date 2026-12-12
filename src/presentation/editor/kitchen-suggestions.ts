import { fitting, hasTrait, type FittingKind } from '../../domain/wardrobe/fittings';
import { furnitureModule } from '../../domain/furniture/furniture';
import { kitchenUnit, type KitchenUnitKey } from '../../domain/kitchen/kitchen-units';
import { unitTypeOf } from '../../domain/kitchen/kitchen-unit-types';
import { kitchenInside } from '../../domain/kitchen/kitchen-design';
import { roomGiven, wholeFrontProblem, withinMadeWidth } from '../../domain/kitchen/kitchen-fit';
import { wardrobePanelThickness, type PanelStockDesign } from '../../domain/wardrobe/carcass';
import type { EditorState } from '../../application/projects/editor-scene';
import type { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { measureNumber, unitSuffix } from './editor-format.js';
import type { OffersFitting } from '../../domain/wardrobe/fitting-offer';
import { holdsShelves, shelvesBehindDoor } from '../../domain/kitchen/cupboard-shelves';

type Rules = Pick<ReturnType<typeof createWardrobeGeometry>, 'effectiveMin' | 'itemFeasible' | 'sectionSpaceMeasurements' | 'spaceSpan'>;

/** Add item cards for a space in a kitchen unit: the fittings its unit allows and the business offers, ranked by the fittings registry
 * (`kitchen.score`), with the reason it gives and a hint when one does not fit. A unit's sink or hob is
 * suggested once: a second one goes last. Same shape as the wardrobe suggestions (add-suggestions.js). */
export function kitchenSuggestions(design: Pick<EditorState, 'sel' | 'n' | 'd' | 'secs' | 'space' | 'dividers' | 'unit' | 'unitType' | 'product' | 'w' | 'h' | 'wt' | 'shape'> & PanelStockDesign, rules: Rules,
  offersFitting: OffersFitting, open = false) {
  const sp = rules.sectionSpaceMeasurements(design.sel), w = sp.w, free = sp.h, unit = kitchenUnit(design.unit);
  // Add item fills the bay's stack unless a space of its own is chosen (a space by a divider: as before).
  const stacked = !(design.space?.i === design.sel) && !design.dividers?.some(d => d.i === design.sel);
  const inside = kitchenInside(design.h, unit.key as KitchenUnitKey);
  const has = (k: FittingKind) => design.secs.slice(0, design.n).some(items => items.some(it => it.k === k));
  const kinds = furnitureModule(design).fittingKinds(design).filter(offersFitting);
  const list = kinds.map((k, o) => {
    // Shelves give way to what is added (kitchen-fit.ts roomGiven), where Add item fills the bay's stack.
    const def = fitting(k)!, mn = rules.effectiveMin(k), given = stacked ? roomGiven(design.secs[design.sel] ?? [], k, unit.key as KitchenUnitKey) : 0, H = free + given;
    // A dishwasher or corner pull-out in a base unit is its whole front; an oven or cargo is made in set widths.
    const whole = wholeFrontProblem(k, unit.key as KitchenUnitKey, H, inside);
    const fit = rules.itemFeasible(k, w) && mn <= H + .01 && !whole && (given > 0 || !!rules.spaceSpan(design.sel, sp, mn, def.fits.minWidth));
    const needs = (cm: number, what: string) => 'Needs ' + measureNumber(cm) + unitSuffix() + ' ' + what;
    const tooWide = !withinMadeWidth(k, w) ? 'Made up to ' + measureNumber(def.fits.maxWidth!) + unitSuffix() + ' wide' : '';
    const hint = fit ? '' : w < def.fits.minWidth - .01 ? needs(def.fits.minWidth, 'width') : tooWide || (design.d < def.fits.minDepth ? needs(def.fits.minDepth, 'depth')
      : whole || needs(mn, 'height'));
    const s = def.kitchen!.score - (hasTrait(k, 'worktop') && has(k) ? 40 : 0);
    return { k: k as string, o, fit, s, why: def.kitchen!.why, hint, warn: false };
  });
  // A shelf on the bay's Shelves (cupboard-shelves.ts): reached with the piece open, or where no door closes them.
  const shelvesAt = (design.secs[design.sel] ?? []).findIndex(it => holdsShelves(it.k));
  if (shelvesAt >= 0) {
    const reach = open || !shelvesBehindDoor(design as EditorState, design.sel, shelvesAt);
    list.push({ k: 'shelf', o: list.length, fit: reach, s: 48, why: 'One more shelf on the cupboard\'s pins', hint: reach ? '' : 'Open the cabinet to reach inside', warn: false });
  }
  const divider = (w - wardrobePanelThickness(design)) / 2 >= 25;
  list.push({ k: 'divider', o: list.length, fit: divider, s: w >= 80 ? 35 : 10, why: 'Splits this space side by side', hint: divider ? '' : 'Space too narrow', warn: false });
  const intent = '<b>Inside the ' + unitTypeOf(design).name.toLowerCase() + '.</b> Drawers, doors and shelves' + worktopClause(kinds) + '.';
  return { list, intent };
}

/** The intent line's worktop clause (B47): the fittings with the `worktop` trait that the unit allows and the business offers,
 * by their short registry names (the zone label, else the name) in lower case ("a sink or hob"); none, no clause. */
function worktopClause(kinds: readonly FittingKind[]): string {
  const names = kinds.filter(k => hasTrait(k, 'worktop')).map(k => fitting(k)!).map(def => (def.zone.label ?? def.name).toLowerCase());
  return names.length ? ', or a ' + names.join(' or ') + ' under the worktop' : '';
}
