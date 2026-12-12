import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { furnitureModule } from '../../domain/furniture/furniture';
import { kindStand, standOf, STAND_LABELS, type PieceStand } from '../../domain/furniture/piece-stand';
import { interiorFloorOf, plinthOf, DEFAULT_PLINTH_CM, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { refitToInterior } from '../../domain/furniture/stand-refit';
import { wallAgainst } from '../../domain/studio/scene-gaps';
import { drawerFrontChoices, type DrawerFrontForm } from '../../domain/wardrobe/drawer-fronts';

interface PieceStandOptions {
  checkpoint(): void;
  discardCheckpoint(): void;
  report(message: string): void;
  active(): EditorCabinet;
  /** Why the piece cannot be where it is now (it runs into something), else null. */
  blocked(candidate: EditorCabinet): string | null;
}

/**
 * How the chosen piece stands and how its drawers show their fronts (C5): each one undo step, refused with the reason. The
 * carcass stays as it was, inside and out: the plinth goes or comes under it, so the outer height changes by the plinth
 * (where the kind's heights allow it; else the outer height stays and the inside takes the difference at the top). A piece
 * hung on its wall lifts off the floor by the plinth it stood on, its top where it was; one set back down stands on the
 * floor again. A stand that is the kind's own is saved as nothing, so a piece set back as its kind stands saves as it
 * always has.
 */
export function createPieceStandCommands(getScene: () => EditorScene, options: PieceStandOptions) {
  const { checkpoint, discardCheckpoint, report, active, blocked } = options;
  return {
    setPieceStand(stand: PieceStand): boolean {
      const cabinet = active(), state = cabinet.state, module = furnitureModule(state);
      if (standOf(state) === stand) return false;
      if (!module.stands(state).includes(stand)) {
        report(`A ${module.noun} cannot stand ${STAND_LABELS[stand].toLowerCase()} here.`);
        return false;
      }
      const studio = getScene().studio;
      if (stand === 'wall' && studio && !wallAgainst({ x: cabinet.x, z: cabinet.z, angle: cabinet.angle, d: state.d }, studio)) {
        report(`Move the ${module.noun} against a wall to hang it.`);
        return false;
      }
      const before = { y: cabinet.y, h: state.h, stands: state.stands, secs: state.secs }, plinth = plinthOf(state), lift = plinth || DEFAULT_PLINTH_CM;
      const top = state.h - interiorFloorOf(state) - wardrobePanelThickness(state);
      checkpoint();
      if (stand === kindStand(state)) delete state.stands; else state.stands = stand;
      const h = Math.round((state.h - plinth + plinthOf(state)) * 10) / 10, [low, high] = module.sizes(state).h;
      if (h >= low - 1e-9 && h <= high + 1e-9) state.h = h;
      else {
        // Its outer height stays: the inside takes the plinth at its top, and the drawers reaching it share it.
        const refit = refitToInterior(state, top, plinth - plinthOf(state));
        if (!refit) {
          if (before.stands === undefined) delete state.stands; else state.stands = before.stands;
          discardCheckpoint();
          report(`The ${module.noun}'s fittings do not fit its inside on a plinth: make it shorter first.`);
          return false;
        }
        state.secs = refit;
      }
      cabinet.y = stand === 'wall' ? Math.max(cabinet.y || 0, lift) : 0;
      const problem = blocked(cabinet);
      if (problem) {
        cabinet.y = before.y; state.h = before.h; state.secs = before.secs;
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
      checkpoint();
      if (form === 'overlay') state.drawerFronts = 'overlay'; else delete state.drawerFronts;
      return true;
    },
  };
}
