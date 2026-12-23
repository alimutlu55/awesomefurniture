import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import type { LetInBody } from '../../../furniture/domain/placed-piece';
import { cabinetDoors, type CabinetDoor } from '../../../furniture/domain/wardrobe/door-layout';
import { leafKey } from '../../../furniture/domain/wardrobe/front-styles';
import { HINGE_LEAST_EDGE } from '../../../furniture/domain/wardrobe/hinge-rules';
import { frontsKept } from '../../../furniture/domain/wardrobe/fronts-kept';
import { sectionWidths } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { bodiesInBay, bowlsIn } from '../../domain/kitchen/let-in-bodies';

/** How far down from the cabinet's top the front over a bowl reaches, cm: past the bowl, and as far as the top drawer's front
 * of a Drawer unit, so its line runs on beside one. */
const DOWN = 19.6;

/**
 * A sink comes with a fixed front over its bowl. Nothing else can close the bay there: no drawer has room, and a door goes
 * under it. So a bay in which a sink's bowl hangs, and shows, gets one (`DesignFronts.fixedTop`), and keeps it, whatever
 * drawers and doors are put under it, until the sink is gone. A door that closes the bay up to its top hides the bowl
 * already: it stays. This is the one place that does it, for every way a design changes: the editor's edits
 * (build/application/projects/after-edit.ts) and an agent's (spec/build-from-spec.ts).
 */
export function createBowlFronts({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createBowlFronts');

  /** Whether a door closes its opening for good: one hung there, unless it is too low for its two hinges (what a drawer put
   * under it left of it). A lift-up front or a fixed panel has none. */
  const closes = (state: EditorCabinet['state'], door: CabinetDoor) => door.of > 0
    && (Math.min(door.y1, state.h) - door.y0 >= HINGE_LEAST_EDGE || (state.fronts?.leaves?.[leafKey(door.bay, door.row)]?.type ?? 'hinged') !== 'hinged');
  /** Whether one sees this bowl from the front: some of the bay before it is closed by no door and no fitting. */
  const shows = (state: EditorCabinet['state'], bowl: LetInBody) => cabinetDoors(studioCtx, state, sectionWidths(studioCtx, state))
    .some(door => !closes(state, door) && door.openings.some(o => o.y1 > bowl.y0 && o.x1 > bowl.x0 && o.x0 < bowl.x1));

  /** Puts a fixed front over every bowl in the scene that shows, and takes off those with no bowl behind them. Returns
   * whether any cabinet changed. */
  function followBowls(scene: EditorScene): boolean {
    const bowls = bowlsIn(studioCtx, scene.wardrobes);
    const changed = scene.wardrobes.filter(({ id, state }) => {
      const { fixedTop: had = {}, ...fronts } = state.fronts ?? {};
      if (!fittingsShowFronts(state) || !bowls.has(id) && !Object.keys(had).length) return false;
      const fixedTop = Object.fromEntries(sectionWidths(studioCtx, state).flatMap((_, bay) => {
        const here = bodiesInBay(studioCtx, state, bay, bowls.get(id));
        return here.length && (had[bay] !== undefined || here.some(bowl => shows(state, bowl))) ? [[bay, had[bay] ?? DOWN]] : [];
      }));
      if (JSON.stringify(fixedTop) === JSON.stringify(had)) return false;
      const after = { ...state, fronts: Object.keys(fixedTop).length ? { ...fronts, fixedTop } : fronts };
      // The doors under it stay as they are hung.
      state.fronts = state.doors !== 'none' || fronts.leaves ? frontsKept(studioCtx, state, after).fronts : after.fronts;
      return true;
    });
    return changed.length > 0;
  }
  return { followBowls };
}
