import { allowsPresetFitting, piecePreset } from '../../furniture/domain/piece-presets';
import type { PlannerConfig } from '../../furniture/domain/planner/planner-types';
import { fittingOffered } from '../../furniture/domain/wardrobe/fitting-offer';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * Whether Auto design may place a fitting kind (B23): the storage preset takes it (`allowsPresetFitting`), and the
 * business offers it (`cfg.fittings`, absent on the platform: every kind). Free space is never refused. The one rule the
 * selection planner asks, for a candidate module and for a finished plan (`fittingOffered`, the one offer rule).
 */
export function plannerTakes(studioCtx: StudioContext, cfg: Pick<PlannerConfig, 'piecePreset' | 'fittings'>, kind: string): boolean {
  return allowsPresetFitting(piecePreset(studioCtx, cfg.piecePreset), kind) && fittingOffered(cfg.fittings, kind);
}
