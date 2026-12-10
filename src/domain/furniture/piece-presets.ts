import type { PossessionKey } from '../wardrobe/possessions';
import { POSSESSION_KEYS } from '../wardrobe/possessions';
import type { EditorProfile } from '../wardrobe/editor-design';
import type { FittingKind } from '../wardrobe/fittings';
import type { FurnitureCategoryId } from './furniture-taxonomy';
import { installedItems } from '../catalog/installed-items';
import type { SketchNode } from '../sketch/sketch';

/**
 * Empty storage furniture. Each preset supplies the carcass size, fittings offered in Add, and the demand
 * shown when the user opens Auto design.
 */
export interface PiecePreset {
  readonly id: string;
  /** Where the Add sheet files it (furniture-taxonomy.ts). */
  readonly category: FurnitureCategoryId;
  readonly name: string;
  readonly description: string;
  /** Outer size, centimetres. */
  readonly size: { readonly w: number; readonly h: number; readonly d: number };
  /** What it is planned for: counts by possession; the rest is zero. */
  readonly holds: Partial<Readonly<Record<PossessionKey, number>>>;
  readonly fittings: readonly FittingKind[];
  readonly smallItemsLabel?: string;
  readonly doors: 'none' | 'hinged';
  /** How its card is drawn: rows of drawers, or a pair of doors. */
  readonly look: 'drawers' | 'doors';
  /** A business's own preset only (B63): the platform preset it is, under the business's name, place and size. It
   * keeps that preset's holds, fittings, doors and look, and is sized through its size kind (size-kinds.ts). */
  readonly basedOn?: PiecePresetId;
  /** A business's own preset only: the axes of `size` the business set (cm); the others are its base's. */
  readonly ownSize?: Partial<Readonly<Record<'w' | 'h' | 'd', number>>>;
  /** A business's own preset only (B74): the boards, fills and fronts a new one opens with, in the design spec's
   * `layout` form, applied once when the piece is created (createEditorState); absent: it starts empty. */
  readonly layout?: SketchNode;
  /** A business's own preset only (B74): the front style (`front-styles`) and handle (`handles`) a new one takes. */
  readonly frontStyle?: string;
  readonly handle?: string;
}

export const PIECE_PRESETS = [
  {
    id: 'chest', category: 'chests', name: 'Chest of drawers', description: 'Drawers for a bedroom',
    size: { w: 80, h: 90, d: 45 }, holds: { folded: 24, small: 30 },
    fittings: ['drawer', 'sdrawer', 'folded', 'shelf'], doors: 'none', look: 'drawers',
  },
  {
    id: 'sideboard', category: 'sideboards', name: 'Sideboard', description: 'Low and wide, for a living or dining room',
    size: { w: 180, h: 75, d: 45 }, holds: { small: 30 }, smallItemsLabel: 'Small items',
    fittings: ['shelf', 'drawer', 'sdrawer'], doors: 'none', look: 'drawers',
  },
  {
    id: 'tv-unit', category: 'sideboards', name: 'TV unit', description: 'Low under a screen',
    size: { w: 200, h: 50, d: 40 }, holds: { small: 24 }, smallItemsLabel: 'Small items',
    fittings: ['shelf', 'drawer', 'sdrawer'], doors: 'none', look: 'drawers',
  },
  {
    id: 'shoe-cabinet', category: 'shoe-cabinets', name: 'Shoe cabinet', description: 'For the hallway',
    size: { w: 80, h: 120, d: 35 }, holds: { shoes: 16 },
    fittings: ['shoe', 'shelf'], doors: 'none', look: 'doors',
  },
] as const satisfies readonly PiecePreset[];

export type PiecePresetId = typeof PIECE_PRESETS[number]['id'];
export const PIECE_PRESET_IDS = PIECE_PRESETS.map(p => p.id);

/** A platform preset (the registry), else a business's own one from the installed catalog's known items, retired ones
 * included, so a saved design of an own preset keeps opening after the business retires it (D3). None on the server,
 * which installs no catalog. */
export function piecePreset(id: string | undefined): PiecePreset | undefined {
  if (id === undefined) return undefined;
  return PIECE_PRESETS.find(p => p.id === id) ?? installedItems()?.get('piece-presets', id)?.item;
}

/** The platform preset a preset is, or is based on: whose size kind sizes it. */
export const basePresetOf = (preset: PiecePreset): PiecePresetId => preset.basedOn ?? preset.id as PiecePresetId;

/** The needs a preset is planned for, every possession named (those it does not hold are zero). */
export function presetNeeds(preset: PiecePreset, needs = preset.holds): Record<PossessionKey, number> {
  return Object.fromEntries(POSSESSION_KEYS.map(k => [k, k in preset.holds ? needs[k] ?? 0 : 0])) as Record<PossessionKey, number>;
}

export function presetProfile(profile: EditorProfile, preset: PiecePreset): EditorProfile {
  return { ...profile, needs: presetNeeds(preset), jackets: 0, coats: 0, upper: 'none' };
}

export function allowsPresetFitting(preset: PiecePreset | undefined, kind: string): boolean {
  return !preset || kind === 'void' || preset.fittings.some(fitting => fitting === kind);
}

/** The preset to add a piece from, so the new piece is made that kind at its own starting size; empty for no preset. */
export function presetChoice(id: string | undefined): { preset?: string } {
  const preset = id ? piecePreset(id) : undefined;
  return preset ? { preset: preset.id } : {};
}
