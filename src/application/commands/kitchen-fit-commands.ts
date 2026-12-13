import type { EditorState } from '../projects/editor-scene';
import type { ItemKind } from '../../domain/wardrobe/wardrobe';
import { fitting, hasTrait } from '../../domain/wardrobe/fittings';
import { fittingUsualHeightOf } from '../../domain/wardrobe/fitting-size-values';
import type { EditorItem } from '../../domain/wardrobe/editor-design';
import { givesWay, smallestFront, takesWholeFront, wholeFrontProblem, widestKitchenWidth } from '../../domain/kitchen/kitchen-fit';
import { fullHeightFridgeHousing } from '../../domain/kitchen/kitchen-fronts';

type Rules = Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>,
  'chosenSpace' | 'computeLayout' | 'effectiveMax' | 'effectiveMin' | 'free' | 'ih' | 'interiorFloor' | 'itemFreeAbove' | 'sectionDividers' | 'sectionLayoutValid' | 'sectionSpaceMeasurements' | 'widths'>;

/**
 * Keeps a kitchen unit's fronts closed (domain/kitchen/kitchen-fit.ts): a whole front goes only into an empty unit, a
 * resize grows the fronts that filled the unit with it, and a unit holding an appliance or mechanism made in set widths
 * grows no wider than that. Wardrobes are left as they are.
 */
export function createKitchenFitCommands({ getDesign, rules, report }: { getDesign(): EditorState; rules: Rules; report(message: string): void }) {
  const kitchen = () => getDesign().product === 'kitchen';
  const unit = () => getDesign().unit ?? 'base';

  /** Height open where Add item puts a fitting (the same choice as `addMod0` in item-commands.ts). */
  function openHeight() {
    const d = getDesign(), i = d.sel, selected = d.item >= 0 ? d.secs[i]?.[d.item] : undefined;
    if (d.item < 0 && (d.space?.i === i || rules.sectionDividers(i).length)) return rules.sectionSpaceMeasurements(i).h;
    return selected?.w ? rules.itemFreeAbove(i, d.item) : rules.free(i);
  }

  /** Why `k` cannot be added to the selected kitchen unit, or ''. */
  function addProblem(k: ItemKind) {
    if (!kitchen() || !wholeFrontProblem(k, unit(), openHeight(), rules.ih(getDesign().sel))) return '';
    return fitting(k)!.name + ' takes the whole front of this cabinet. Remove what is in it first.';
  }

  /**
   * Close the strips of open carcass in bay `i`: a fitting with a gap above it lower than any front the unit can hold
   * (or that was, before the unit grew `grownBy` cm taller), or a whole front, grows to close it within its own maximum.
   */
  function closeGaps(i: number, grownBy = 0) {
    // This housing's outer fronts already fill its height independently of the appliance fitting.
    if (!kitchen() || fullHeightFridgeHousing(getDesign())) return;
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

  /**
   * Room for `k` in the selected kitchen bay when Shelves fill it: the Shelves nearest the top shrink by what `k` needs
   * (its usual height; a whole front the unit's whole inside), down to their own lowest height (`effectiveMin`), and go
   * when that is not enough, the next ones below then giving way. `k` goes where the Shelves that made room for it were
   * (below them), a fitting set in the worktop on top. Done as one undo step with `run`; false when nothing needs to give
   * way (Add item goes on as before) or giving way is not enough. Never moves a limit: each fitting keeps its heights.
   */
  function makeRoom(k: ItemKind, run: (fn: () => void) => void, newItem: (k: ItemKind, h: number) => EditorItem): boolean {
    const d = getDesign(), i = d.sel, sec = d.secs[i] ?? [];
    if (!kitchen() || givesWay(k) || !fitting(k) || d.item >= 0 || rules.chosenSpace(i) || rules.sectionDividers(i).length) return false;
    if (!sec.some(it => givesWay(it.k))) return false;
    const free = rules.free(i), whole = takesWholeFront(k, unit());
    if (whole && !sec.every(it => givesWay(it.k))) return false;
    const need = whole ? rules.ih(i) : fittingUsualHeightOf(d, k);
    let deficit = Math.round((need - free) * 100) / 100;
    if (deficit <= .05) return false;
    const heights = new Map<number, number | null>();
    let at = sec.length;
    for (let j = sec.length - 1; j >= 0 && deficit > .05; j--) {
      const it = sec[j]!;
      if (!givesWay(it.k)) continue;
      const spare = it.h - rules.effectiveMin(it.k);
      if (!whole && spare >= deficit - .001) { heights.set(j, Math.round((it.h - deficit) * 100) / 100); deficit = 0; }
      else { heights.set(j, null); deficit -= it.h; }
      at = j;
    }
    if (deficit > .05) return false;
    run(() => {
      const items = getDesign().secs[i]!;
      for (const [j, h] of heights) if (h !== null) items[j]!.h = h;
      const kept = items.filter((_, j) => heights.get(j) !== null), place = hasTrait(k, 'worktop') ? kept.length : at - [...heights].filter(([j, h]) => h === null && j < at).length;
      kept.splice(place, 0, newItem(k, Math.round(need * 100) / 100));
      getDesign().secs[i] = kept;
      getDesign().item = place;
    });
    return true;
  }

  /** The widest the kitchen unit can be for what it holds (domain/kitchen/kitchen-fit.ts). Infinity when nothing limits it. */
  const widestWidth = () => kitchen() ? widestKitchenWidth(getDesign(), rules.widths()) : Infinity;

  /** `requested` width, or the widest the unit can be for what it holds (never narrower than it is now). */
  function limitWidth(requested: number) {
    const widest = Math.max(getDesign().w, widestWidth());
    if (requested <= widest + .001) return requested;
    report('Widest this cabinet can be for what it holds: ' + widest + ' cm');
    return widest;
  }

  /**
   * A hob's drawer sits right under the worktop it is set in: when Add item has put a fitting the worktop holds into bay
   * `i` (the item not in `before`), it rises to the top of the open space above it, and the space below it is selected
   * for the next fitting (drawers under the hob).
   */
  function underWorktop(i: number, before: readonly string[]) {
    const sec = getDesign().secs[i] ?? [], keys = sec.map(it => JSON.stringify(it));
    const j = keys.findIndex((_, n) => JSON.stringify(keys.filter((__, m) => m !== n)) === JSON.stringify(before));
    const it = sec[j], q = rules.computeLayout(i)[j];
    if (!kitchen() || !it || !q || !hasTrait(it.k, 'worktop') || takesWholeFront(it.k, unit())) return false;
    const free = rules.itemFreeAbove(i, j), was = it.y;
    if (free < .05) return false;
    it.y = Math.round((q.relY0 + free) * 100) / 100;
    if (!rules.sectionLayoutValid(i)) { if (was === undefined) delete it.y; else it.y = was; return false; }
    getDesign().space = { i, x: (q.x0 + q.x1) / 2, y: rules.interiorFloor() + q.relY0 + free / 2 };
    return true;
  }

  return { addProblem, closeGaps, limitWidth, makeRoom, underWorktop };
}
