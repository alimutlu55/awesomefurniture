import { applyFix } from '../application/engine-fixes';
import type { PieceDesignCommands } from '../../furniture/application/commands/piece-design-commands';
import type { createMakeCommands } from '../../build/application/commands/make-commands';
import type { createSceneCommands } from '../../layout/application/commands/scene-commands';
import { createHeightFit, heightRefusal } from '../../layout/application/commands/height-fit';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import type { Selection } from '../../editing/application/selection';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { FixAction } from '../domain/rules/engine-rules';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';

export interface InsightFixPorts {
  readonly model: { readonly scene: EditorScene };
  readonly studioCtx: StudioContext;
  /** The piece's own commands, with its doors' (doors/application/commands/front-commands.ts). */
  readonly commands: PieceDesignCommands & { readonly hangLeaf: (leaf: string, side: 'left' | 'right') => boolean };
  readonly sceneCommands: ReturnType<typeof createSceneCommands>;
  readonly makeCommands: ReturnType<typeof createMakeCommands>;
  readonly selectionState: Pick<Selection, 'toFurniture'>;
  readonly history: Pick<DesignHistory, 'replaceWith'>;
  readonly shell: { toast(message: string): void };
}

/** A finding's fix applied with the editor's own commands (engine-fixes.ts): one undo step each. */
export const createInsightFixes = ({ model, studioCtx, commands, sceneCommands, makeCommands, selectionState, history, shell }: InsightFixPorts) => {
  const heights = createHeightFit({ studioCtx });
  /** The kitchen, the desk or the bench piece `id` belongs to, made `to` cm high as one undo step, or why it cannot be. */
  function fitHeight(id: number, to: number): boolean {
    const step = heights.heightStep(model.scene, id, to), fit = step && heights.fitHeight(model.scene, step);
    if (!step || !fit) return false;
    if (fit.ok === false) { shell.toast(heightRefusal(fit, step.what, lengthWithUnit)); return false; }
    history.replaceWith(fit.scene);
    shell.toast(`Set to ${lengthWithUnit(step.to)}.`);
    return true;
  }
  return (action: FixAction): boolean => applyFix(action, {
    scene: () => model.scene, select: id => selectionState.toFurniture({ piece: id }),
    splitSelectedBay: parts => commands.splitBay(parts), thickerShelves: makeCommands.thickerShelves,
    topThickness: mm => sceneCommands.setTop({ thicknessMm: mm }),
    setConstruction: makeCommands.setConstruction,
    setBayWidths: commands.setBayWidths, setSliding: commands.setSlidingDoors, raiseItem: commands.raiseItem,
    resize: (axis, value) => !!sceneCommands.setCabinetSize(axis, value, true),
    comfort: { lowerFittings: commands.lowerFittings, toPullDownRail: commands.toPullDownRail, setBayFloor: commands.setBayFloor,
      hangAt: y => sceneCommands.setCabinetPose('y', y) },
    setWallStrip: sceneCommands.setWallStrip, hangDoor: commands.hangLeaf,
    fitHeight, movePieces: sceneCommands.movePieces,
    moveOntoWorktop: sceneCommands.moveOntoWorktop, putCabinetUnder: sceneCommands.putCabinetUnder,
    fitBetweenWalls: () => sceneCommands.fillSpace(),
    centreOverHob: sceneCommands.centreOverHob,
  });
};
