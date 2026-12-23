import { applyFix } from '../application/engine-fixes';
import type { createDesignCommands } from '../../furniture/application/commands/design-commands';
import type { createMakeCommands } from '../../build/application/commands/make-commands';
import type { createSceneCommands } from '../../layout/application/commands/scene-commands';
import { createHeightFit, heightRefusal } from '../../layout/application/commands/height-fit';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { FixAction } from '../domain/rules/engine-rules';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';

export interface InsightFixPorts {
  readonly model: { readonly scene: EditorScene; snapshot(): string; restore(raw: string): void };
  readonly studioCtx: StudioContext;
  readonly commands: ReturnType<typeof createDesignCommands>;
  readonly sceneCommands: ReturnType<typeof createSceneCommands>;
  readonly makeCommands: ReturnType<typeof createMakeCommands>;
  readonly rendering: { build(): void };
  readonly inspector: { update(keep?: boolean): void; histUI(): void };
  readonly history: { checkpoint(snapshot: string): void };
  readonly shell: { toast(message: string): void };
}

/** A finding's fix applied with the editor's own commands (engine-fixes.ts): one undo step each. */
export const createInsightFixes = ({ model, studioCtx, commands, sceneCommands, makeCommands, rendering, inspector, history, shell }: InsightFixPorts) => {
  const heights = createHeightFit({ studioCtx });
  /** The kitchen, the desk or the bench piece `id` belongs to, made `to` cm high as one undo step, or why it cannot be. */
  function fitHeight(id: number, to: number): boolean {
    const step = heights.heightStep(model.scene, id, to), fit = step && heights.fitHeight(model.scene, step);
    if (!step || !fit) return false;
    if (fit.ok === false) { shell.toast(heightRefusal(fit, step.what, lengthWithUnit)); return false; }
    history.checkpoint(model.snapshot());
    model.restore(JSON.stringify(fit.scene));
    inspector.update(true); inspector.histUI();
    shell.toast(`Set to ${lengthWithUnit(step.to)}.`);
    return true;
  }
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
