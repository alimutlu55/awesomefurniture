import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { drawerFrontChoices, type DrawerFrontForm } from '../../domain/wardrobe/drawer-fronts';
import { keepSizing, shownSizing, shownStacks, SIZED_FRONTS, sizeFronts, type DrawerSizing } from '../../domain/wardrobe/drawer-stacks';
import type { EditorState } from '../../../editing/application/projects/editor-scene';
import type { CommandEffects } from '../../../editing/application/commands/command-effects';

type Ports = {
  readonly studioCtx: StudioContext;
  getDesign(): EditorState;
  run(fn: () => void): void;
  effects: Pick<Required<CommandEffects>, 'report'>;
};

/** A piece's drawer fronts: those of its stacks set out equal or growing towards the floor (wardrobe/drawer-stacks.ts), and
 * all of them inside the frame or over it where no door covers them (wardrobe/drawer-fronts.ts). */
export function createDrawerSizingCommands({ studioCtx, getDesign, run, effects }: Ports) {
  /** Every stack of the piece whose fronts show, or only those of bay `at.bay` (the one its fitting `at.item` is in), as
   * one undo step. False when they stand so already, or with the reason reported when a drawer cannot be that high. */
  function setDrawerSizing(way: DrawerSizing, at: { readonly bay?: number | undefined; readonly item?: number | undefined } = {}): boolean {
    const design = getDesign(), stacks = shownStacks(studioCtx, design).filter(s => (at.bay === undefined || s.bay === at.bay) && (at.item === undefined || s.items.includes(at.item)));
    if (!stacks.length) {
      effects.report('No drawers stand one over another here with their fronts on show.');
      return false;
    }
    if (shownSizing(design, stacks) === way) return false;
    const made = sizeFronts(design, stacks, way);
    if ('refused' in made) {
      effects.report(made.refused);
      return false;
    }
    // Under a top that slopes over a stack, a drawer may no longer reach its least height there.
    const next = { ...design, secs: made.secs }, rules = createWardrobeGeometry(studioCtx, () => next);
    if (stacks.some(s => { const lay = rules.computeLayout(s.bay); return s.items.some(j => !rules.fitsCeiling(s.bay, lay[j], next.secs[s.bay]![j])); })) {
      effects.report(`${SIZED_FRONTS[way]} do not fit under this top.`);
      return false;
    }
    run(() => { getDesign().secs = made.secs; });
    return true;
  }
  /** The fronts inside the frame or over its edges, as one undo step. Those over it cover the boards round them and those
   * inside do not, so a stack that was equal is made equal again. False when they are so already or have one way only. */
  function setDrawerFronts(form: DrawerFrontForm): boolean {
    const design = getDesign();
    if (!drawerFrontChoices(design).includes(form) || (design.drawerFronts ?? 'inner') === form) return false;
    const { drawerFronts: _was, ...rest } = design, secs = keepSizing(studioCtx, design, form === 'overlay' ? { ...rest, drawerFronts: form } : rest);
    run(() => {
      const state = getDesign();
      if (form === 'overlay') state.drawerFronts = form; else delete state.drawerFronts;
      state.secs = secs;
    });
    return true;
  }
  return { setDrawerSizing, setDrawerFronts };
}
