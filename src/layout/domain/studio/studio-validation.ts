import type { Studio } from '../../../design/domain/studio/studio';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { roomProblems } from '../../../room/domain/studio-validation';
import { furnishingClashes, furnishingProblems } from './furnishings/furnishing-validation';

/** Why a studio is not buildable, worded as what to do about it: the room itself first, then what stands in it. Empty when it is fine. */
export function studioProblems(studioCtx: StudioContext, studio: Studio): string[] {
  const problems = roomProblems(studio);
  for (const f of studio.furnishings ?? []) problems.push(...furnishingProblems(f));
  if (studio.furnishings?.length) problems.push(...furnishingClashes(studioCtx, studio));
  return [...new Set(problems)];
}
