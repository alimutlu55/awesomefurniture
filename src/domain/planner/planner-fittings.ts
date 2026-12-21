import { allowsPresetFitting, piecePreset } from '../furniture/piece-presets';
import type { PlannerConfig } from './wardrobe-planner';
import { fittingOffered } from '../wardrobe/fitting-offer';

import type { KnownItems } from '../catalog/known-items';
/**
 * Whether Auto design may place a fitting kind (B23): the storage preset takes it (`allowsPresetFitting`), and the
 * business offers it (`cfg.fittings`, absent on the platform: every kind). Free space is never refused. The one rule the
 * selection planner asks, for a candidate module and for a finished plan (`fittingOffered`, the one offer rule).
 */
export function plannerTakes(cfg: Pick<PlannerConfig, 'piecePreset' | 'fittings'>, kind: string, known: KnownItems): boolean {
  return allowsPresetFitting(piecePreset(cfg.piecePreset, known), kind) && fittingOffered(cfg.fittings, kind);
}
