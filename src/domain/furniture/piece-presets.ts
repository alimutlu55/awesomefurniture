import type { PossessionKey } from '../wardrobe/possessions';
import { POSSESSION_KEYS } from '../wardrobe/possessions';
import type { EditorProfile } from '../wardrobe/editor-design';
import type { FittingKind } from '../wardrobe/fittings';
import type { FurnitureCategoryId } from './furniture-taxonomy';
import { installedItems } from '../catalog/installed-items';
import type { KnownItems } from '../catalog/known-items';
import type { SketchNode } from '../sketch/sketch';
import { STUDIO_DEFAULTS } from '../studio/studio';
import { tallestToStandUp } from '../make/stand-up';
import { SHELF_SPAN } from '../wardrobe/carcass';
import { DEFAULT_BOARD_MM } from '../make/board-stock';
import type { PieceStand } from './piece-stand';
import type { CabinetPresetForm } from './cabinet-preset';

/**
 * Storage furniture, in the one preset form (cabinet-preset.ts): a factory default, built as a workshop delivers it (its
 * `layout`), with the fittings Add item offers first, and the demand shown when the user opens Auto design.
 */
export interface PiecePreset extends CabinetPresetForm {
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
  /** A business's own preset only (B63): the platform preset it is, under the business's name, place and size. It
   * keeps that preset's holds, fittings and doors, and is sized through its size kind (size-kinds.ts). */
  readonly basedOn?: PiecePresetId;
  /** A business's own preset only: the axes of `size` the business set (cm); the others are its base's. */
  readonly ownSize?: Partial<Readonly<Record<'w' | 'h' | 'd', number>>>;
  /** The boards, fills and fronts a new one opens with, in the design spec's `layout` form, applied once when the piece
   * is created (createEditorState): a platform preset's (the dressings, B81) or a business's own (B74); absent: it starts
   * empty. Positions are measured up from the interior's floor, so a taller piece gains its space at the top. */
  readonly layout?: SketchNode;
  /** A business's own preset only (B74): the front style (`front-styles`) and handle (`handles`) a new one takes. */
  readonly frontStyle?: string;
  readonly handle?: string;
  /** How a new one stands, then the other ways it may (piece-stand.ts); absent: on its plinth or on the floor. */
  readonly stands?: readonly PieceStand[];
  /** Not a ready-made sketch (Sketch's catalogue, sketch-catalog.ts): the walk-in dressing units. */
  readonly sketched?: false;
}

/** How a wardrobe, or a storage piece whose preset says nothing, may stand: on its plinth (as a new one does) or on the floor. */
export const WARDROBE_STANDS: readonly PieceStand[] = ['plinth', 'floor'];

/** A dressing unit is as deep as a hanging rail needs, and as tall as can still be stood up, once built lying down,
 * under the walls of a room a person adds (stand-up.ts: the clearance Design check asks for over the diagonal). */
const DRESSING_DEPTH = 60;
const DRESSING_HEIGHT = Math.floor(tallestToStandUp(STUDIO_DEFAULTS.height, DRESSING_DEPTH));
/** The hanging units' width. */
const DRESSING_WIDTH = 100;

/** The board of a shelf that spans a whole 100 cm dressing unit over its rail: thicker than an 18 mm shelf, which spans at
 * most 80 cm (carcass.ts SHELF_SPAN, D2), the thickness that spans it. */
const SPANNING_SHELF_MM = Object.keys(SHELF_SPAN).map(Number).sort((a, b) => a - b).find(mm => SHELF_SPAN[mm]! >= DRESSING_WIDTH - 2 * DEFAULT_BOARD_MM / 10)!;

/** The open units of a walk-in dressing room (B81), each opening furnished with its `layout` (Auto design may be off).
 * `at` is a board's centre line, up from the interior's floor; a rail hangs the tallest garments its space allows. */
function dressings() {
  const size = (w: number) => ({ w, h: DRESSING_HEIGHT, d: DRESSING_DEPTH });
  return [
    {
      id: 'dressing-hanging', category: 'dressings', name: 'Hanging unit', description: 'Long hanging under a top shelf',
      size: size(DRESSING_WIDTH), holds: { long: 16 }, fittings: ['long', 'short', 'shelf'], doors: 'none', sketched: false,
      layout: { axis: 'h', at: 181.25, thicknessMm: SPANNING_SHELF_MM, a: { fill: 'rail', front: 'open' }, b: { fill: 'empty', front: 'open' } },
    },
    {
      id: 'dressing-double', category: 'dressings', name: 'Double hanging unit', description: 'Two rails of shirts and jackets',
      size: size(DRESSING_WIDTH), holds: { short: 40 }, fittings: ['short', 'shelf'], doors: 'none', sketched: false,
      layout: { axis: 'h', at: 119.25, thicknessMm: SPANNING_SHELF_MM, a: { fill: 'rail', front: 'open' }, b: { fill: 'rail', front: 'open' } },
    },
    {
      id: 'dressing-drawers', category: 'dressings', name: 'Drawers and shelves', description: 'Drawers below, open shelves above',
      size: size(60), holds: { folded: 30, small: 30 }, fittings: ['drawer', 'sdrawer', 'folded', 'shelf'], doors: 'none', sketched: false,
      layout: { axis: 'h', at: 66.9, a: { fill: 'drawers', count: 3, front: 'open' }, b: { fill: 'shelves', count: 4, front: 'open' } },
    },
    {
      id: 'dressing-shoes', category: 'dressings', name: 'Shoe unit', description: 'Shoe racks, a shelf above',
      size: size(60), holds: { shoes: 24 }, fittings: ['shoe', 'shelf'], doors: 'none', sketched: false,
      layout: { axis: 'h', at: 144.9,
        a: { fill: 'fittings', front: 'open', items: [0, 24, 48, 72, 96, 120].map(y => ({ k: 'shoe', h: 24, y })) },
        b: { fill: 'shelves', count: 3, front: 'open' } },
    },
  ] as const satisfies readonly PiecePreset[];
}

export const PIECE_PRESETS = [
  {
    id: 'chest', category: 'chests', name: 'Chest of drawers', description: 'Drawers for a bedroom',
    size: { w: 80, h: 90, d: 45 }, holds: { folded: 24, small: 30 },
    fittings: ['drawer', 'sdrawer', 'folded', 'shelf'], doors: 'none', drawerFronts: 'overlay',
    layout: { fill: 'drawers', count: 4, front: 'open' },
  },
  {
    id: 'sideboard', category: 'sideboards', name: 'Sideboard', description: 'Low and wide, for a living or dining room',
    size: { w: 180, h: 75, d: 45 }, holds: { small: 30 }, smallItemsLabel: 'Small items',
    fittings: ['shelf', 'drawer', 'sdrawer'], doors: 'none', drawerFronts: 'overlay', stands: ['plinth', 'floor', 'wall'],
    layout: { axis: 'v', at: 58.5, a: { fill: 'drawers', count: 3, front: 'open' },
      b: { axis: 'v', at: 117.9, a: { fill: 'shelves', count: 1, front: 'pair' }, b: { fill: 'shelves', count: 1, front: 'pair' } } },
  },
  {
    id: 'tv-unit', category: 'sideboards', name: 'TV unit', description: 'Low under a screen',
    size: { w: 200, h: 50, d: 40 }, holds: { small: 24 }, smallItemsLabel: 'Small items',
    fittings: ['shelf', 'drawer', 'sdrawer'], doors: 'none', drawerFronts: 'overlay', stands: ['plinth', 'floor', 'wall'],
    layout: { axis: 'v', at: 65.2, a: { fill: 'drawers', count: 2, front: 'open' },
      b: { axis: 'v', at: 131.2, a: { fill: 'empty', front: 'open' }, b: { fill: 'drawers', count: 2, front: 'open' } } },
  },
  {
    id: 'shoe-cabinet', category: 'shoe-cabinets', name: 'Shoe cabinet', description: 'For the hallway',
    size: { w: 80, h: 120, d: 35 }, holds: { shoes: 16 },
    fittings: ['shoe', 'shelf'], doors: 'none', drawerFronts: 'overlay',
    layout: { fill: 'fittings', front: 'pair', items: [0, 27, 54, 81].map(y => ({ k: 'shoe', h: 27, y })) },
  },
  ...dressings(),
] as const satisfies readonly PiecePreset[];

export type PiecePresetId = typeof PIECE_PRESETS[number]['id'];
export const PIECE_PRESET_IDS = PIECE_PRESETS.map(p => p.id);

/** A platform preset (the registry), else a business's own one from `known` or the installed catalog's known items,
 * retired ones included, so a saved design of an own preset keeps opening after the business retires it (D3). */
export function piecePreset(id: string | undefined, known?: KnownItems): PiecePreset | undefined {
  if (id === undefined) return undefined;
  return PIECE_PRESETS.find(p => p.id === id) ?? (known ?? installedItems()).get('piece-presets', id)?.item;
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

/** The preset to add a piece from, so the new piece is made that kind at its own starting size; empty for no preset.
 * `empty`: its empty carcass (every category offers one, C5). */
export function presetChoice(id: string | undefined, empty = false): { preset?: string; empty?: true } {
  const preset = id ? piecePreset(id) : undefined;
  return preset ? { preset: preset.id, ...(empty ? { empty: true as const } : {}) } : {};
}

/** A preset's empty carcass: the preset as it stands, with nothing laid out in it. */
export const emptyCarcass = (preset: PiecePreset): PiecePreset => (({ layout: _layout, ...rest }) => rest)(preset);
