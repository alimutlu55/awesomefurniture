import type { PlanInBackground } from '../../planner/presentation/planner-worker-client';
import type { BuildInBackground } from '../../spec/presentation/spec-worker-client';

/** What the editor has done beside the page's own thread, so it stays responsive: Auto design's layouts, and a design built
 * from its spec. The app makes the threads (src/app/background-work.ts). */
export interface BackgroundWork {
  readonly planInBackground: PlanInBackground;
  readonly buildInBackground: BuildInBackground;
}
