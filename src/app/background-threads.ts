import { offerThread } from '../kit/presentation/background-thread';
import { PLANNER_THREAD } from '../planner/presentation/planner-worker-client';
import { SPEC_THREAD } from '../spec/presentation/spec-worker-client';

/** The threads the editor's page has beside its own. */
export function offerThreads(): void {
  offerThread(PLANNER_THREAD, () => new Worker(new URL('./planner-worker.ts', import.meta.url), { type: 'module' }));
  offerThread(SPEC_THREAD, () => new Worker(new URL('./spec-worker.ts', import.meta.url), { type: 'module' }));
}
