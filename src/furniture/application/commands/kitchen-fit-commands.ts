import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { ChosenInside } from '../../../editing/application/projects/editor-scene';
import type { ItemKind } from '../../../design/domain/wardrobe/wardrobe';
import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { nearestSetWidth, setCabinetWidths, smallestFront, takesWholeFront, wholeFrontProblem, widestKitchenWidth } from '../../domain/kitchen/kitchen-fit';
import { fullHeightFridgeHousing } from '../../domain/kitchen/kitchen-fronts';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

type Rules = Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>,
  'spaceAt' | 'computeLayout' | 'effectiveMax' | 'effectiveMin' | 'free' | 'ih' | 'interiorFloor' | 'itemFreeAbove' | 'sectionDividers' | 'sectionLayoutValid' | 'sectionSpaceMeasurements' | 'widths'>;

/**
 * Keeps a kitchen unit's fronts closed (furniture/domain/kitchen/kitchen-fit.ts): a whole front goes only into an empty unit, a
 * resize grows the fronts that filled the unit with it, and a unit holding an appliance or mechanism made in set widths
 * grows no wider than that. Wardrobes are left as they are.
 */
export function createKitchenFitCommands({ studioCtx, getDesign, chosen, choose, rules, report }: { readonly studioCtx: StudioContext; getDesign(): EditorDesign; chosen(): ChosenInside;
  choose(change: Partial<ChosenInside>): void; rules: Rules; report(message: string): void }) {
  const kitchen = () => getDesign().product === 'kitchen';
  const unit = () => getDesign().unit ?? 'base';

  /** Height open where Add item puts a fitting (the same choice as `addMod0` in item-commands.ts). */
  function openHeight() {
    const { bay, item, space } = chosen(), selected = item >= 0 ? getDesign().secs[bay]?.[item] : undefined;
    if (item < 0 && (space?.i === bay || rules.sectionDividers(bay).length)) return rules.sectionSpaceMeasurements(bay, space).h;
    return selected?.w ? rules.itemFreeAbove(bay, item) : rules.free(bay);
  }

  /** Why `k` cannot be added to the selected kitchen unit, or ''. */
  function addProblem(k: ItemKind) {
    if (!kitchen() || !wholeFrontProblem(k, unit(), openHeight(), rules.ih(chosen().bay))) return '';
    return fitting(k)!.name + ' takes the whole front of this cabinet. Remove what is in it first.';
  }

  /**
   * Close the strips of open carcass in bay `i`: a fitting with a gap above it lower than any front the unit can hold
   * (or that was, before the unit grew `grownBy` cm taller), or a whole front, grows to close it within its own maximum.
   */
  function closeGaps(i: number, grownBy = 0) {
    // This housing's outer fronts already fill its height independently of the appliance fitting.
    if (!kitchen() || fullHeightFridgeHousing(studioCtx, getDesign())) return;
    const sec = getDesign().secs[i] ?? [], small = smallestFront(getDesign()), top = rules.ih(i);
    sec.forEach((it, j) => {
      const free = rules.itemFreeAbove(i, j), q = rules.computeLayout(i)[j];
      if (free <= .05 || !q) return;
      const was = Math.abs(q.relY1 + free - top) < .05 ? free - grownBy : free;
      if (was >= small - .01 && !takesWholeFront(it.k, unit())) return;
      const h = Math.min(rules.effectiveMax(it.k), Math.round((it.h + free) * 100) / 100), old = it.h;
      if (h <= old + .001) return;
      it.h = h;
      if (!rules.sectionLayoutValid(i)) it.h = old;
    });
  }

  /** The widest the kitchen unit can be for what it holds (furniture/domain/kitchen/kitchen-fit.ts). Infinity when nothing limits it. */
  const widestWidth = () => kitchen() ? widestKitchenWidth(studioCtx, getDesign(), rules.widths()) : Infinity;

  /** The outside widths the kitchen unit can have for the fixed-size set it holds (waste bins); null when it holds none. */
  const setWidths = () => kitchen() ? setCabinetWidths(studioCtx, getDesign(), rules.widths()) : null;

  /** `requested` width, no less than `least`, or the widest the unit can be for what it holds (never narrower than it is
   * now); with a set made in fixed widths in it, the nearest width a set goes in at from `least` to `most`. */
  function limitWidth(requested: number, least: number, most: number) {
    const sets = setWidths()?.filter(s => s.usual >= least && s.usual <= most);
    if (sets?.length) {
      const width = nearestSetWidth(sets, requested);
      if (width !== requested) report('What it holds is made for set widths: this cabinet can be ' + sets.map(s => s.usual).join(', ') + ' cm wide');
      return width;
    }
    const widest = Math.max(getDesign().w, widestWidth());
    if (Math.max(requested, least) <= widest + .001) return Math.max(requested, least);
    report('Widest this cabinet can be for what it holds: ' + widest + ' cm');
    return widest;
  }

  /**
   * A hob's drawer sits right under the worktop it is set in: when Add item has put a fitting the worktop holds into bay
   * `i` (the item not in `before`), it rises to the top of the open space above it, and the space below it is selected
   * for the next fitting (drawers under the hob).
   */
  function underWorktop(i: number, before: readonly string[]) {
    if (!kitchen()) return false;
    const sec = getDesign().secs[i] ?? [], keys = sec.map(it => JSON.stringify(it));
    const j = keys.findIndex((_, n) => JSON.stringify(keys.filter((__, m) => m !== n)) === JSON.stringify(before));
    const it = sec[j], q = rules.computeLayout(i)[j];
    if (!it || !q || !hasTrait(it.k, 'worktop') || takesWholeFront(it.k, unit())) return false;
    const free = rules.itemFreeAbove(i, j), was = it.y;
    if (free < .05) return false;
    it.y = Math.round((q.relY0 + free) * 100) / 100;
    if (!rules.sectionLayoutValid(i)) { if (was === undefined) delete it.y; else it.y = was; return false; }
    choose({ space: { i, x: (q.x0 + q.x1) / 2, y: rules.interiorFloor() + q.relY0 + free / 2 } });
    return true;
  }

  return { addProblem, closeGaps, limitWidth, underWorktop };
}
