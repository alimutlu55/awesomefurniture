import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { furnitureModule } from '../../domain/furniture/furniture';
import { kindStand, standOf, STAND_LABELS, type PieceStand } from '../../domain/furniture/piece-stand';
import { interiorFloorOf, plinthOf } from '../../domain/wardrobe/carcass';
import { topThickness } from '../../domain/wardrobe/top-values';
import { refitToInterior } from '../../domain/furniture/stand-refit';
import { wallAgainst } from '../../domain/studio/scene-gaps';
import { drawerFrontChoices, type DrawerFrontForm } from '../../domain/wardrobe/drawer-fronts';
import { keepSizing, stretchStacks } from '../../domain/wardrobe/drawer-stacks';
import type { StudioContext } from '../../domain/catalog/studio-context';

interface PieceStandOptions {
  checkpoint(): void;
  discardCheckpoint(): void;
  report(message: string): void;
  active(): EditorCabinet;
  /** Why the piece cannot be where it is now (it runs into something), else null. */
  blocked(candidate: EditorCabinet): string | null;
  /** How high a piece hangs when hung, to its underside (cm; the business's, catalog/starting-values.ts hangingHeight). */
  hangingHeight(design: EditorCabinet['state']): number | undefined;
}

/**
 * How the chosen piece stands and how its drawers show their fronts (C5): each one undo step, refused with the reason. A
 * piece keeps its outer size whichever way it stands: the plinth goes from under its carcass, or comes back, and the inside
 * takes the difference at its top, where the fittings reaching it share it (stand-refit.ts). A piece hung on its wall
 * hangs with its underside at its kind's hanging height (the business's, starting-size-parameters.ts); one set down
 * stands on the floor. So standing it back as it was gives back the same piece. A stand that is the kind's own is saved
 * as nothing, so a piece set back as its kind stands saves as it always has.
 */
export function createPieceStandCommands(studioCtx: StudioContext, getScene: () => EditorScene, options: PieceStandOptions) {
  const { checkpoint, discardCheckpoint, report, active, blocked, hangingHeight } = options;
  return {
    setPieceStand(stand: PieceStand): boolean {
      const cabinet = active(), state = cabinet.state, module = furnitureModule(state);
      if (standOf(state) === stand) return false;
      if (!module.stands(state, studioCtx).includes(stand)) {
        report(`A ${module.noun} cannot stand ${STAND_LABELS[stand].toLowerCase()} here.`);
        return false;
      }
      const studio = getScene().studio;
      if (stand === 'wall' && studio && !wallAgainst({ x: cabinet.x, z: cabinet.z, angle: cabinet.angle, d: state.d }, studio)) {
        report(`Move the ${module.noun} against a wall to hang it.`);
        return false;
      }
      const top = state.h - interiorFloorOf(studioCtx, state) - topThickness(studioCtx, state), plinth = plinthOf(state);
      const stood = { ...state, stands: stand === kindStand(state) ? undefined : stand }, change = plinth - plinthOf(stood);
      // Drawers whose fronts were set out equal or growing take the change so again; what is left of it is shared as ever.
      const next = { ...stood, secs: stretchStacks(studioCtx, state, highest => Math.abs((highest.y ?? NaN) + highest.h - top) < .05 ? change : 0) };
      const secs = refitToInterior(studioCtx, next, top, change);
      if (!secs) {
        report(`The ${module.noun}'s drawers reaching its top cannot give up the ${plinthOf(next)} cm plinth within their heights: make them lower first.`);
        return false;
      }
      const before = { y: cabinet.y, stands: state.stands, secs: state.secs };
      checkpoint();
      if (next.stands === undefined) delete state.stands; else state.stands = next.stands;
      state.secs = secs;
      cabinet.y = stand === 'wall' ? hangingHeight(state) ?? cabinet.y ?? 0 : 0;
      const problem = blocked(cabinet);
      if (problem) {
        cabinet.y = before.y; state.secs = before.secs;
        if (before.stands === undefined) delete state.stands; else state.stands = before.stands;
        discardCheckpoint();
        report(problem);
        return false;
      }
      return true;
    },
    setDrawerFronts(form: DrawerFrontForm): boolean {
      const state = active().state;
      if (!drawerFrontChoices(state).includes(form) || (state.drawerFronts ?? 'inner') === form) return false;
      const { drawerFronts: _was, ...rest } = state, next = form === 'overlay' ? { ...rest, drawerFronts: form } : rest;
      // Overlay fronts cover the boards round them and inset ones do not: a stack that was equal is made equal again.
      const secs = keepSizing(studioCtx, state, next);
      checkpoint();
      if (form === 'overlay') state.drawerFronts = 'overlay'; else delete state.drawerFronts;
      state.secs = secs;
      return true;
    },
  };
}
