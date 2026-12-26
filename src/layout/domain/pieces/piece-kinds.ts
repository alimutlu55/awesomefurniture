import { FURNITURE } from '../../../furniture/domain/furniture';
import { furnitureKind } from '../../../design/domain/furniture/furniture-traits';
import { basePresetOf, PIECE_PRESETS, piecePreset } from '../../../furniture/domain/piece-presets';
import { KITCHEN_PRESETS } from '../../../furniture/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS, kitchenUnit, unitHangsOnWall, type KitchenUnitDef } from '../../../design/domain/kitchen/kitchen-units';
import { FIXTURES, type FixtureKind } from '../../../design/domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS, type FurnishingKind } from '../../../design/domain/studio/furnishings/furnishing-kinds';
import type { CabinetData } from './cabinet-piece';
import { standOf } from '../../../design/domain/furniture/piece-stand';
import type { Mobility, Needs } from './piece-model';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
export function kitchenMobility(unit: KitchenUnitDef): Mobility {
  if (unit.elevation <= 0) return 'floor';
  return unitHangsOnWall(unit) ? 'on-wall' : 'on-worktop';
}
/** How a cabinet moves in the room: hung on its wall as it stands (piece-stand.ts), a sink or hob on a worktop, else on the
 * floor. */
export function pieceMobility(state: CabinetData['state']): Mobility {
  if (standOf(state) === 'wall') return 'on-wall';
  return state.unit !== undefined && kitchenMobility(kitchenUnit(state.unit)) === 'on-worktop' ? 'on-worktop' : 'floor';
}

const cabinetNeeds: Needs = { front: 60, sides: 0 };

const modules = FURNITURE.map(source => ({
  family: 'cabinet' as const, id: source.key, source, mobility: 'floor' as const, placing: 'wall' as const, blocks: true, needs: cabinetNeeds,
}));
const presets = PIECE_PRESETS.map(source => ({
  family: 'cabinet' as const, id: source.id, source, mobility: 'floor' as const, placing: 'wall' as const, blocks: true, needs: cabinetNeeds,
}));
const units = (KITCHEN_UNITS as readonly KitchenUnitDef[]).map(source => ({
  family: 'cabinet' as const, id: source.key, source, mobility: kitchenMobility(source),
  placing: kitchenMobility(source) === 'on-worktop' ? 'worktop' as const : 'wall' as const, blocks: true, needs: cabinetNeeds,
}));
const kitchenPresets = KITCHEN_PRESETS.filter(source => source.key !== source.unit).map(source => {
  const unit = units.find(entry => entry.id === source.unit)!;
  return { ...unit, id: source.key, source };
});
const fixtures = (FIXTURES as readonly FixtureKind[]).map(source => ({
  family: 'fixture' as const, id: source.key, source, mobility: 'along-wall' as const, placing: 'wall' as const,
  blocks: true, needs: { front: source.use, sides: 0 },
}));
const furnishings = (FURNISHINGS as readonly FurnishingKind[]).map(source => ({
  family: 'furnishing' as const, id: source.key, source, mobility: 'floor' as const, placing: source.placing, blocks: source.stands !== 'flat', needs: source.use,
}));

/** Every room-piece kind, derived from the catalogues that own its sizes, variants and finishes. */
export const PIECE_KINDS = {
  cabinet: [...modules, ...presets, ...units, ...kitchenPresets],
  fixture: fixtures,
  furnishing: furnishings,
} as const;
export type PieceKind<F extends keyof typeof PIECE_KINDS> = typeof PIECE_KINDS[F][number];
export const fixturePieceKind = (id: string) => fixtures.find(entry => entry.id === id);
export const furnishingPieceKind = (id: string) => furnishings.find(entry => entry.id === id);

export function cabinetPieceKind(studioCtx: StudioContext, state: CabinetData['state']): PieceKind<'cabinet'> {
  const product = furnitureKind(state);
  if (product === 'kitchen') return units.find(entry => entry.id === kitchenUnit(state.unit).key)!;
  // A business's own preset is a piece of the platform preset it is based on (B63).
  const preset = piecePreset(studioCtx, state.piecePreset), base = preset && basePresetOf(preset);
  return presets.find(entry => entry.id === base) ?? modules.find(entry => entry.id === product) ?? modules[0]!;
}
