import { KITCHEN_PRESETS } from '../kitchen/kitchen-design';
import type { EditorDesign } from '../wardrobe/editor-design';
import { furnitureModule } from './furniture';
import { standsInRuns } from './furniture-traits';

/** What a piece is: a storage piece by its preset, a kitchen unit by the preset its unit and fittings are (a corner pull-out
 * is `kitchen:corner`, not the base unit it is made from), else its kind of furniture. */
export function pieceKind(state: EditorDesign): string {
  if (state.piecePreset) return state.piecePreset;
  if (!standsInRuns(state)) return furnitureModule(state).key;
  const kinds = (parts: readonly (readonly [string, ...unknown[]])[]) => parts.map(p => p[0]).filter(Boolean).sort().join(',');
  const has = kinds((state.secs ?? []).flat().map(item => [item.k] as const));
  return 'kitchen:' + (KITCHEN_PRESETS.find(p => p.unit === state.unit && kinds(p.parts) === has)?.key ?? state.unit ?? '');
}
