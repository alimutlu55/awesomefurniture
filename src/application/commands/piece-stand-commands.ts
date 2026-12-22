import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { furnitureModule } from '../../domain/furniture/furniture';
import { kindStand, type PieceStand } from '../../domain/furniture/piece-stand';
import { onFurnitureLegs, standChoiceOf, standChoices, STAND_CHOICE_LABELS, type StandChoice } from '../../domain/furniture/stand-choice';
import { withLegs, withoutLegs, type LegsChange, type LegsChanged } from '../../domain/wardrobe/legs-change';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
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
  /** Why the piece's legs were not set. */
  refused(reason: string): void;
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
  const { checkpoint, discardCheckpoint, report, refused, active, blocked, hangingHeight } = options;

  /** The piece standing as `next` has it, its underside `y` up, as one undo step; or why it cannot stand so where it is. */
  function put(cabinet: EditorCabinet, next: EditorDesign, y: number): boolean {
    const { state } = cabinet, problem = blocked({ ...cabinet, y, state: next as EditorCabinet['state'] });
    if (problem) { report(problem); return false; }
    checkpoint();
    for (const key of Object.keys(state)) if (!(key in next)) delete (state as unknown as Record<string, unknown>)[key];
    Object.assign(state, next);
    cabinet.y = y;
    return true;
  }
  /** The piece put on legs, moved to other ones or taken off them (wardrobe/legs-change.ts). */
  function legs(cabinet: EditorCabinet, changed: LegsChanged, y: number): boolean {
    if ('refusal' in changed) { refused(changed.refusal); return false; }
    return JSON.stringify(changed.design) !== JSON.stringify(cabinet.state) && put(cabinet, changed.design, y);
  }

  return {
    /** The chosen piece's legs: which, how tall and their colour; a piece on none is put on them. */
    setLegs(change: LegsChange): boolean {
      const cabinet = active();
      if (!standChoices(studioCtx, cabinet.state).includes('legs')) { refused(`A ${furnitureModule(cabinet.state).noun} cannot stand on legs here.`); return false; }
      return legs(cabinet, withLegs(studioCtx, cabinet.state, change), 0);
    },
    setPieceStand(choice: StandChoice): boolean {
      const cabinet = active(), state = cabinet.state, module = furnitureModule(state);
      if (standChoiceOf(state) === choice) return false;
      if (!standChoices(studioCtx, state).includes(choice)) {
        report(`A ${module.noun} cannot stand ${STAND_CHOICE_LABELS[choice].toLowerCase()} here.`);
        return false;
      }
      if (choice === 'legs') return legs(cabinet, withLegs(studioCtx, state), 0);
      const stand: PieceStand = choice;
      const studio = getScene().studio;
      if (stand === 'wall' && studio && !wallAgainst({ x: cabinet.x, z: cabinet.z, angle: cabinet.angle, d: state.d }, studio)) {
        report(`Move the ${module.noun} against a wall to hang it.`);
        return false;
      }
      if (onFurnitureLegs(state)) {
        const changed = withoutLegs(studioCtx, state, stand);
        return legs(cabinet, changed, stand === 'wall' && 'design' in changed ? hangingHeight(changed.design as EditorCabinet['state']) ?? cabinet.y ?? 0 : 0);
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
