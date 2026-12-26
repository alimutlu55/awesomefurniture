import type { PieceWorkbench } from '../../../furniture/application/commands/piece-design-commands';
import { createFrontCommands } from './front-commands';
import { createOpeningBoardCommands } from './opening-boards';

/** What the doors add to a piece's commands: hanging, shaping and styling them, and the board that parts an opening too large for one. */
export function createDoorCommands({ studioCtx, getDesign, choose, effects, rules, run, step, options: { items, limits } }: PieceWorkbench) {
  return {
    ...createFrontCommands({ studioCtx, getDesign, widths: () => rules.widths(), run, step, report: message => effects.report(message), items, limits }),
    ...createOpeningBoardCommands({ studioCtx, getDesign, choose, effects }),
  };
}
export type DoorCommands = ReturnType<typeof createDoorCommands>;
