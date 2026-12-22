import { applyFix } from '../../application/engine/engine-fixes';
import type { createDesignCommands } from '../../application/commands/design-commands';
import type { createMakeCommands } from '../../application/commands/make-commands';
import type { createSceneCommands } from '../../application/commands/scene-commands';
import type { EditorScene } from '../../application/projects/editor-scene';
import type { FixAction } from '../../domain/engine/rules/engine-rules';

export interface InsightFixPorts {
  readonly model: { readonly scene: EditorScene };
  readonly commands: ReturnType<typeof createDesignCommands>;
  readonly sceneCommands: ReturnType<typeof createSceneCommands>;
  readonly makeCommands: ReturnType<typeof createMakeCommands>;
  readonly rendering: { build(): void };
  readonly inspector: { update(keep?: boolean): void };
  /** Makes a piece, or the whole kitchen it is part of, that high, as the offer over the toolbar does (height-offer.ts). */
  readonly fitHeight: (piece: number, to: number) => boolean;
}

/** A finding's fix applied with the editor's own commands (engine-fixes.ts): one undo step each. */
export const createInsightFixes = ({ model, commands, sceneCommands, makeCommands, rendering, inspector, fitHeight }: InsightFixPorts) => {
  /** Draws the change a command left to its caller; what it answered goes on. */
  const drawn = (changed: boolean) => { if (changed) { rendering.build(); inspector.update(true); } return changed; };
  return (action: FixAction): boolean => applyFix(action, {
    scene: () => model.scene, select: id => { model.scene.activeWardrobe = id; inspector.update(false); },
    splitSelectedBay: () => commands.splitBay(), thickerShelves: (id, bay) => drawn(makeCommands.thickerShelves(id, bay)),
    topThickness: mm => drawn(sceneCommands.setTop({ thicknessMm: mm })),
    setConstruction: (id, change) => makeCommands.setConstruction(id, change),
    setBayWidths: commands.setBayWidths, setSliding: commands.setSlidingDoors, raiseItem: commands.raiseItem,
    resize: (axis, value) => drawn(!!sceneCommands.setCabinetSize(axis, value, true)),
    comfort: { lowerFittings: commands.lowerFittings, toPullDownRail: commands.toPullDownRail, setBayFloor: commands.setBayFloor,
      hangAt: y => drawn(sceneCommands.setCabinetPose('y', y)) },
    setWallStrip: (side, width) => drawn(sceneCommands.setWallStrip(side, width)),
    fitHeight, movePieces: to => drawn(sceneCommands.movePieces(to)),
    moveOntoWorktop: id => drawn(sceneCommands.moveOntoWorktop(id)), putCabinetUnder: id => drawn(sceneCommands.putCabinetUnder(id)),
    fitBetweenWalls: () => drawn(sceneCommands.fillSpace()),
    centreOverHob: id => drawn(sceneCommands.centreOverHob(id)),
  });
};
