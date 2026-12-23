import { createDoorCommands } from '../../../doors/application/commands/door-commands';
import { createPieceWorkbench, createPieceDesignCommands } from '../../../furniture/application/commands/piece-design-commands';
import { createPlannerCommands } from './planner-commands';

/** Every command of a piece on one workbench: its own, its doors' and the planner's. */
export function createDesignCommands(...workbench: Parameters<typeof createPieceWorkbench>) {
  const bench = createPieceWorkbench(...workbench), piece = createPieceDesignCommands(bench);
  return { ...piece, ...createDoorCommands(bench), ...createPlannerCommands(bench, piece) };
}
export type DesignCommands = ReturnType<typeof createDesignCommands>;
