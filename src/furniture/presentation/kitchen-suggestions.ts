import { fitting, hasTrait, type FittingKind } from '../../design/domain/wardrobe/fittings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { addKinds, fittingFit, type FitDesign } from '../domain/fitting-fit';
import { kitchenUnit, type KitchenUnitKey } from '../../design/domain/kitchen/kitchen-units';
import { unitTypeOf } from '../domain/kitchen/kitchen-unit-types';
import { kitchenInside } from '../domain/kitchen/kitchen-design';
import { kitchenOffers, takesWholeFront, wholeFrontProblem, withinMadeWidth } from '../domain/kitchen/kitchen-fit';
import { setShortfall, setsOf } from '../domain/wardrobe/fitting-sets';
import { wardrobePanelThickness, type PanelStockDesign } from '../domain/wardrobe/carcass';
import type { createWardrobeGeometry } from '../domain/geometry/wardrobe-geometry.js';
import { measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import type { ChosenInside } from '../../editing/application/projects/editor-scene';
import type { OffersFitting } from '../domain/wardrobe/fitting-offer';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type Rules = Pick<ReturnType<typeof createWardrobeGeometry>, 'spaceAt' | 'effectiveMin' | 'itemFeasible' | 'sectionSpaceMeasurements' | 'spaceSpan'>;

/** The fittings suggested for a kitchen unit, from what the studio offers. */
export function createKitchenSuggestions({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createKitchenSuggestions');

  /** Add item cards for a space in a kitchen unit: the fittings its unit allows and the business offers, ranked by the fittings registry
   * (`kitchen.score`), with the reason it gives and a hint when one does not fit. A unit's sink or hob is
   * suggested once: a second one goes last. Same shape as the wardrobe suggestions (add-suggestions.js). */
  function kitchenSuggestions(design: Pick<EditorDesign, 'n' | 'd' | 'secs' | 'dividers' | 'unit' | 'unitType' | 'product' | 'w' | 'h' | 'wt' | 'shape'> & PanelStockDesign,
    { bay, space }: Pick<ChosenInside, 'bay' | 'space'>, rules: Rules, offersFitting: OffersFitting, more = false) {
    const sp = rules.sectionSpaceMeasurements(bay, space), w = sp.w, free = sp.h, unit = kitchenUnit(design.unit);
    const inside = kitchenInside(design.h, unit.key as KitchenUnitKey);
    const has = (k: FittingKind) => design.secs.slice(0, design.n).some(items => items.some(it => it.k === k));
    // What goes inside a kitchen unit (fitting-fit.ts addKinds), leaving out what can never go in this one: its fit rules over
    // the whole bay, the widths it is made in, the unit's inside height (kitchen-fit.ts kitchenOffers). What is made only in
    // set sizes (waste bins) stays, greyed with what it needs: the next cabinet width may take it.
    const inSets = (k: FittingKind) => setsOf(k).length > 0 && takesWholeFront(k, unit.key as KitchenUnitKey);
    const offered = addKinds(studioCtx, design as FitDesign).filter(a => offersFitting(a.kind) && a.more === more && (inSets(a.kind)
      || fittingFit(studioCtx, design as FitDesign, a.kind, bay).ok
      && withinMadeWidth(a.kind, w) && kitchenOffers(a.kind, unit.key as KitchenUnitKey, inside, rules.effectiveMin(a.kind)))), kinds = offered.map(a => a.kind);
    const list: { k: string; o: number; fit: boolean; s: number; why: string; hint: string; warn: boolean; more?: boolean; label?: string }[] = offered.map(({ kind: k }, o) => {
      const def = fitting(k)!, mn = rules.effectiveMin(k), H = free;
      // A dishwasher or corner pull-out in a base unit is its whole front; an oven or cargo is made in set widths.
      const whole = wholeFrontProblem(k, unit.key as KitchenUnitKey, H, inside), placed = fittingFit(studioCtx, design as FitDesign, k, bay, w);
      const fit = placed.ok && rules.itemFeasible(k, w) && mn <= H + .01 && !whole && !!rules.spaceSpan(bay, sp, mn, def.fits.minWidth);
      const needs = (cm: number, what: string) => 'Needs ' + measureNumber(cm) + unitSuffix() + ' ' + what;
      const tooWide = !withinMadeWidth(k, w) ? 'Made up to ' + measureNumber(def.fits.maxWidth!) + unitSuffix() + ' wide' : '';
      const set = setShortfall(studioCtx, design, k, w), offSize = set?.what === 'depth' ? needs(set.need, 'depth')
        : set ? 'Needs a width up to ' + measureNumber(set.under) + unitSuffix() + ', or from ' + measureNumber(set.over) + unitSuffix() : '';
      const hint = fit ? '' : placed.ok === false && def.fits.stands ? placed.reason : w < def.fits.minWidth - .01 ? needs(def.fits.minWidth, 'width')
        : tooWide || offSize || (design.d < def.fits.minDepth ? needs(def.fits.minDepth, 'depth') : whole || needs(mn, 'height'));
      const s = (def.kitchen?.score ?? 20) - (hasTrait(k, 'worktop') && has(k) ? 40 : 0);
      return { k: k as string, o, fit, s, why: def.kitchen?.why ?? def.name, hint, warn: false, ...(more ? { more } : {}),
        // What a kitchen unit calls it, where it differs (an open shelf).
        ...(def.kitchen?.name ? { label: def.kitchen.name } : {}) };
    });
    if (more) return { list, intent: '' };
    // A shelf: one board across the open space, as in every piece (divider-commands.ts addShelfBoard).
    const shelf = free >= 15;
    list.push({ k: 'shelf', o: list.length, fit: shelf, s: 48, why: 'One shelf board across this space', hint: shelf ? '' : 'Needs 15 cm height', warn: false, label: 'Shelf' });
    const divider = (w - wardrobePanelThickness(studioCtx, design)) / 2 >= 25;
    list.push({ k: 'divider', o: list.length, fit: divider, s: w >= 80 ? 35 : 10, why: 'Splits this space side by side', hint: divider ? '' : 'Space too narrow', warn: false });
    const intent = '<b>Inside the ' + unitTypeOf(studioCtx, design).name.toLowerCase() + '.</b> Drawers, doors and shelves' + worktopClause(kinds.filter(k => fittingFit(studioCtx, design as FitDesign, k, bay).ok)) + '.';
    return { list, intent };
  }
  return { kitchenSuggestions };
}

/** The intent line's worktop clause (B47): the fittings with the `worktop` trait that the unit allows and the business offers,
 * by their short registry names (the zone label, else the name) in lower case ("a sink or hob"); none, no clause. */
function worktopClause(kinds: readonly FittingKind[]): string {
  const names = kinds.filter(k => hasTrait(k, 'worktop')).map(k => fitting(k)!).map(def => (def.zone.label ?? def.name).toLowerCase());
  return names.length ? ', or a ' + names.join(' or ') + ' under the worktop' : '';
}
