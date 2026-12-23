import type { BackgroundWork } from '../editor/presentation/background-work.ports';
import { createBackgroundPlanner } from '../planner/presentation/planner-worker-client';
import { createBackgroundBuilder } from '../spec/presentation/spec-worker-client';

/** The page's threads beside its own, one of each however many editors are mounted, started at their first job. */
export const BACKGROUND_WORK: BackgroundWork = {
  planInBackground: createBackgroundPlanner(() => new Worker(new URL('./planner-worker.ts', import.meta.url), { type: 'module' })),
  buildInBackground: createBackgroundBuilder(() => new Worker(new URL('./spec-worker.ts', import.meta.url), { type: 'module' })),
};
