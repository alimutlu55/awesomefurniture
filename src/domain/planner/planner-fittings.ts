import { allowsPresetFitting, piecePreset } from '../furniture/piece-presets';
import type { PlannerConfig } from './wardrobe-planner';

/**
 * Whether Auto design may place a fitting kind (B23): the storage preset takes it (`allowsPresetFitting`), and the
 * business offers it (`cfg.fittings`, absent on the platform: every kind). Free space is never refused. The one rule the
 * selection planner asks, for a candidate module and for a finished plan.
 */
export function plannerTakes(cfg: Pick<PlannerConfig, 'piecePreset' | 'fittings'>, kind: string): boolean {
  if (!allowsPresetFitting(piecePreset(cfg.piecePreset), kind)) return false;
  return kind === 'void' || !cfg.fittings || (cfg.fittings as readonly string[]).includes(kind);
}
