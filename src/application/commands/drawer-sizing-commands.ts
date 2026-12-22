import type { StudioContext } from '../../domain/catalog/studio-context';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { DRAWER_SIZINGS, frontStacks, sizeFronts, sizingOf, type DrawerSizing } from '../../domain/wardrobe/drawer-stacks';
import type { EditorState } from '../projects/editor-scene';
import type { CommandEffects } from './command-effects';

type Ports = {
  readonly studioCtx: StudioContext;
  getDesign(): EditorState;
  run(fn: () => void): void;
  effects: Pick<Required<CommandEffects>, 'report'>;
};

/** The fronts of a piece's drawer stacks set out equal or growing towards the floor (wardrobe/drawer-stacks.ts). */
export function createDrawerSizingCommands({ studioCtx, getDesign, run, effects }: Ports) {
  /** Every stack of the piece whose fronts show, or only those of bay `at.bay` (the one its fitting `at.item` is in), as
   * one undo step. False when they stand so already, or with the reason reported when a drawer cannot be that high. */
  function setDrawerSizing(way: DrawerSizing, at: { readonly bay?: number | undefined; readonly item?: number | undefined } = {}): boolean {
    const design = getDesign(), stacks = frontStacks(studioCtx, design).filter(s => (at.bay === undefined || s.bay === at.bay) && (at.item === undefined || s.items.includes(at.item)));
    if (!stacks.length) {
      effects.report('No drawers stand one over another here with their fronts on show.');
      return false;
    }
    if (sizingOf(design, stacks) === way) return false;
    const made = sizeFronts(design, stacks, way);
    if ('refused' in made) {
      effects.report(made.refused);
      return false;
    }
    // Under a top that slopes over a stack, a drawer may no longer reach its least height there.
    const next = { ...design, secs: made.secs }, rules = createWardrobeGeometry(studioCtx, () => next);
    if (stacks.some(s => { const lay = rules.computeLayout(s.bay); return s.items.some(j => !rules.fitsCeiling(s.bay, lay[j], next.secs[s.bay]![j])); })) {
      effects.report(`${DRAWER_SIZINGS[way]} fronts do not fit under this top.`);
      return false;
    }
    run(() => { getDesign().secs = made.secs; });
    return true;
  }
  return { setDrawerSizing };
}
