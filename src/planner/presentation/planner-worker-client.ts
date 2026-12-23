import type { CatalogOrigin } from '../../catalogue/domain/studio-context';
import type { PlannerConfig } from '../../furniture/domain/planner/planner-types';
import { backgroundThread } from '../../kit/presentation/background-thread';
import type { PlannerProposal } from '../domain/planner-proposal';

export const PLANNER_THREAD = 'planner';
export interface PlannerJob { readonly cfg: PlannerConfig }

const thread = backgroundThread<PlannerJob, PlannerProposal[]>(PLANNER_THREAD);

/** Plans Auto design's layouts in the background. Returns null where there is no thread (tests, very old browsers): the
 * caller then plans in place. A failed plan resolves to null as well. `catalog`: the source of the page's catalog
 * (`StudioContext.source`), which the thread resolves its own from. */
export const planInBackground = (cfg: PlannerConfig, catalog: CatalogOrigin | undefined): Promise<PlannerProposal[] | null> | null =>
  thread.ask(catalog, { cfg });
