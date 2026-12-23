import { studioContext } from '../catalogue/domain/studio-context';
import { WardrobePlanner } from '../furniture/domain/planner/wardrobe-planner.js';
import { generateDesignedLayouts } from '../planner/domain/wardrobe-composer';
import type { PlannerJob } from '../planner/presentation/planner-worker-client';
import { answerJobs } from './answer-jobs';

/** Auto design's layouts, computed off the page's thread: the editor stays responsive while they are planned.
 * The same planner as on the page, configured as the page configures it before planning. */
answerJobs<PlannerJob>((catalog, { cfg }) => {
  WardrobePlanner.configure(cfg);
  return generateDesignedLayouts(studioContext(catalog), cfg);
});
