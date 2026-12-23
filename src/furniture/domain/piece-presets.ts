import type { PossessionKey } from '../../design/domain/wardrobe/possessions';
import { POSSESSION_KEYS } from '../../design/domain/wardrobe/possessions';
import type { EditorProfile } from '../../design/domain/wardrobe/editor-design';
import type { FittingKind } from '../../design/domain/wardrobe/fittings';
import type { FurnitureCategoryId } from '../../design/domain/furniture/furniture-taxonomy';
import type { SketchNode } from '../../design/domain/sketch/sketch';
import { STUDIO_DEFAULTS } from '../../design/domain/studio/studio';
import { tallestToStandUp } from './make/stand-up';
import { SHELF_SPAN } from './wardrobe/carcass';
import { DEFAULT_BOARD_MM } from '../../design/domain/make/board-stock';
import type { PieceStand } from '../../design/domain/furniture/piece-stand';
import type { CabinetPresetForm } from './cabinet-preset';
import type { StudioContext } from '../../catalogue/domain/studio-context';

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
  /** The lowest it may be made (cm), where that is lower than it starts and than furniture usually is: a seat for someone
   * small, a child's desk. As low as what it opens with still fits in, under a top that holds who sits on it. */
  readonly leastHeight?: number;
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
  /** Where one hangs when hung, to its underside (cm), where that is not a floating sideboard's 30 cm: a wall cupboard over
   * a desk, a mirror cabinet over a basin. The business's own is its `<kind>HangHeight` (starting-size-parameters.ts). */
  readonly hangsAt?: number;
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
      // Two rails either side of an upright: one rail across the whole unit bows under coats (the engineering pack's span).
      layout: { axis: 'h', at: 181.25, thicknessMm: SPANNING_SHELF_MM,
        a: { axis: 'v', at: uprightAt(DRESSING_WIDTH, 2, 1), a: { fill: 'rail', front: 'open' }, b: { fill: 'rail', front: 'open' } },
        b: { fill: 'empty', front: 'open' } },
    },
    {
      id: 'dressing-double', category: 'dressings', name: 'Double hanging unit', description: 'Two rails of shirts and jackets',
      size: size(DRESSING_WIDTH), holds: { short: 40 }, fittings: ['short', 'shelf'], doors: 'none', sketched: false,
      // Both rails within reach: each as low as shirts and jackets hang, and boxes over them. How long a jacket the 84 cm under
      // a rail takes is to confirm with a workshop.
      layout: { axis: 'h', at: 183.75, thicknessMm: SPANNING_SHELF_MM,
        a: { axis: 'h', at: 91.25, thicknessMm: SPANNING_SHELF_MM, a: { fill: 'rail', front: 'open' }, b: { fill: 'rail', front: 'open' } },
        b: { fill: 'empty', front: 'open' } },
    },
    {
      id: 'dressing-drawers', category: 'dressings', name: 'Drawers and shelves', description: 'Drawers below, open shelves above',
      size: size(60), holds: { folded: 30, small: 30 }, keeps: 'folded', fittings: ['drawer', 'sdrawer', 'folded', 'shelf'], doors: 'none', sketched: false,
      layout: { axis: 'h', at: 66.9, a: { fill: 'drawers', count: 3, front: 'open' }, b: { fill: 'shelves', count: 4, front: 'open' } },
    },
    {
      id: 'dressing-shoes', category: 'dressings', name: 'Shoe unit', description: 'Shoe racks, a shelf above',
      size: size(60), holds: { shoes: 24 }, keeps: 'accessories', fittings: ['shoe', 'shelf'], doors: 'none', sketched: false,
      layout: { axis: 'h', at: 144.9,
        a: { fill: 'fittings', front: 'open', items: [0, 24, 48, 72, 96, 120].map(y => ({ k: 'shoe', h: 24, y })) },
        b: { fill: 'shelves', count: 3, front: 'open' } },
    },
  ] as const satisfies readonly PiecePreset[];
}

/** The centre line of the board after bay `i` (1-based) of `bays` equal bays across a piece `w` wide, from the inside
 * face of its left side: the way a sketch places an upright (sketch.ts). */
function uprightAt(w: number, bays: number, i: number): number {
  const board = DEFAULT_BOARD_MM / 10, bay = (w - 2 * board - (bays - 1) * board) / bays;
  return Math.round((i * bay + (i - 1) * board + board / 2) * 10) / 10;
}

/** Equal bays across a piece `w` wide, each with its own space: the uprights between them, left to right. */
function bays(w: number, spaces: readonly SketchNode[]): SketchNode {
  const split = (from: number): SketchNode => from === spaces.length - 1 ? spaces[from]!
    : { axis: 'v', at: uprightAt(w, spaces.length, from + 1), a: spaces[from]!, b: split(from + 1) };
  return split(0);
}

/**
 * The storage pieces of the ready-made rooms (furniture sets, spec/domain/sets): a bookcase, a display cabinet, a desk, benches
 * and window seats, lockers and cupboards, kids' storage and bathroom cabinets, each a carcass with its boards, fills and
 * fronts as a workshop delivers it. Sizes are common retail sizes; a business sets its own starting size and limits.
 */
function roomPieces() {
  return [
    {
      id: 'bookcase', category: 'bookcases', name: 'Bookcase', description: 'Open shelves for books, floor to head height',
      size: { w: 80, h: 200, d: 35 }, holds: { books: 20 }, keeps: 'books',
      fittings: ['shelf', 'drawer'], doors: 'none', stands: ['plinth', 'floor'],
      layout: { fill: 'shelves', count: 5, front: 'open' },
    },
    {
      id: 'bookcase-cupboard', category: 'bookcases', name: 'Bookcase with cupboard', description: 'Shelves above, a cupboard with doors below',
      size: { w: 80, h: 200, d: 35 }, holds: { books: 12 }, keeps: 'books',
      fittings: ['shelf', 'drawer'], doors: 'none', stands: ['plinth', 'floor'],
      layout: { axis: 'h', at: 75, a: { fill: 'shelves', count: 1, front: 'pair' }, b: { fill: 'shelves', count: 3, front: 'open' } },
    },
    {
      id: 'wall-shelves', category: 'bookcases', name: 'Wall shelves', description: 'An open shelf unit hung on the wall',
      size: { w: 80, h: 60, d: 25 }, holds: { books: 4 }, keeps: 'books',
      fittings: ['shelf'], doors: 'none', stands: ['wall', 'floor'], hangsAt: 140,
      layout: { fill: 'shelves', count: 1, front: 'open' },
    },
    {
      id: 'wall-cupboard', category: 'bookcases', name: 'Wall cupboard', description: 'A cupboard with doors hung on the wall',
      size: { w: 80, h: 60, d: 35 }, holds: { books: 4 }, keeps: 'books',
      fittings: ['shelf'], doors: 'none', stands: ['wall', 'floor'], hangsAt: 140,
      layout: { fill: 'shelves', count: 1, front: 'pair' },
    },
    {
      id: 'display-cabinet', category: 'display-cabinets', name: 'Display cabinet', description: 'Glass doors over shelves',
      size: { w: 80, h: 190, d: 40 }, holds: { books: 12 }, keeps: 'dishes',
      fittings: ['shelf', 'drawer'], doors: 'none', stands: ['plinth', 'floor'],
      layout: { fill: 'shelves', count: 4, front: 'pair', glass: 'glass' },
    },
    {
      id: 'drinks-cabinet', category: 'display-cabinets', name: 'Drinks cabinet', description: 'Glass doors over bottles and glasses, drawers below',
      size: { w: 100, h: 120, d: 45 }, holds: { small: 20 }, keeps: 'drinks', smallItemsLabel: 'Bottles and glasses',
      fittings: ['shelf', 'drawer', 'sdrawer'], doors: 'none', drawerFronts: 'overlay', stands: ['plinth', 'floor'],
      // Two bays, each a glass door over two drawers: an 18 mm shelf spans 80 cm at most (D2), so the piece takes a partition.
      layout: bays(100, (['left', 'right'] as const).map(hinge => ({ axis: 'h', at: 36, a: { fill: 'drawers', count: 2, front: 'open' },
        b: { fill: 'shelves', count: 2, front: 'door', hinge, glass: 'glass' } }) as const)),
    },
    {
      id: 'desk', category: 'desks', name: 'Desk with drawers', description: 'Drawers either side of the knee space',
      size: { w: 140, h: 75, d: 60 }, leastHeight: 51, holds: { small: 20 }, smallItemsLabel: 'Papers and small things',
      fittings: ['drawer', 'sdrawer', 'shelf'], doors: 'none', drawerFronts: 'overlay', stands: ['floor', 'plinth'],
      // 60 cm between the drawers for the knees: to confirm with a workshop. Beside it a drawer takes A4 paper: 21 cm
      // inside its box, whose sides and runners take 6.1 cm of the bay.
      kneeSpace: { width: 60, beside: 27.5 }, heightFor: 'desk',
      layout: { axis: 'v', at: 37.3, a: { fill: 'drawers', count: 3, front: 'open' },
        b: { axis: 'v', at: 99.1, a: { fill: 'empty', front: 'open', floor: 'open' }, b: { fill: 'drawers', count: 3, front: 'open' } } },
    },
    {
      id: 'storage-bench', category: 'benches', name: 'Storage bench', description: 'A seat with drawers under it',
      size: { w: 120, h: 45, d: 40 }, leastHeight: 43, heightFor: 'seat', onTop: 'people', holds: { shoes: 6, small: 10 },
      fittings: ['drawer', 'shoe', 'shelf'], doors: 'none', drawerFronts: 'overlay', stands: ['plinth', 'floor'],
      layout: bays(120, [{ fill: 'drawers', count: 2, front: 'open' }, { fill: 'drawers', count: 2, front: 'open' }]),
    },
    {
      id: 'window-seat', category: 'benches', name: 'Window seat', description: 'A deep seat under a window, drawers below',
      size: { w: 160, h: 48, d: 50 }, leastHeight: 43, heightFor: 'seat', onTop: 'people', holds: { folded: 16 },
      fittings: ['drawer', 'folded', 'shelf'], doors: 'none', drawerFronts: 'overlay', stands: ['plinth', 'floor'],
      layout: bays(160, [0, 1, 2].map(() => ({ fill: 'drawers', count: 2, front: 'open' }) as const)),
    },
    {
      id: 'lockers', category: 'cupboards', name: 'Lockers', description: 'Tall lockers, a coat rail under a shelf in each',
      // As deep as a rail from side to side needs for coats on hangers, so a locker may be as narrow as 45 cm inside.
      size: { w: 120, h: 190, d: 55 }, holds: { long: 12, shoes: 4 }, keeps: 'accessories', row: true,
      fittings: ['long', 'short', 'shelf', 'shoe'], doors: 'none', stands: ['plinth', 'floor'],
      // A coat hangs clear of the floor, with room under it for shoes or a bag; the shelf over the rail reaches the top.
      layout: bays(120, [0, 1].map(() => ({ fill: 'fittings', front: 'door', items: [{ k: 'long', h: 150, y: 0 }, { k: 'shelf', h: 28.4, y: 150 }] }) as const)),
    },
    {
      id: 'tall-cupboard', category: 'cupboards', name: 'Tall cupboard', description: 'Shelves behind one door: linen, cleaning or tools',
      size: { w: 60, h: 200, d: 45 }, holds: { folded: 20 }, keeps: 'folded',
      fittings: ['shelf', 'folded', 'drawer'], doors: 'none', stands: ['plinth', 'floor'],
      layout: { fill: 'shelves', count: 5, front: 'door' },
    },
    {
      id: 'toy-storage', category: 'kids-storage', name: 'Toy storage', description: 'Low open cubbies for toys and books, at a child\'s reach',
      size: { w: 120, h: 80, d: 40 }, holds: { books: 9 }, keeps: 'books',
      fittings: ['shelf', 'drawer'], doors: 'none', stands: ['plinth', 'floor'],
      layout: bays(120, [0, 1, 2].map(() => ({ fill: 'shelves', count: 1, front: 'open' }) as const)),
    },
    {
      id: 'changing-unit', category: 'kids-storage', name: 'Changing unit', description: 'Drawers at changing height, deep enough for a mat',
      size: { w: 80, h: 92, d: 50 }, holds: { folded: 20, small: 30 },
      fittings: ['drawer', 'sdrawer', 'shelf'], doors: 'none', drawerFronts: 'overlay', stands: ['plinth', 'floor'],
      layout: { fill: 'drawers', count: 4, front: 'open' },
    },
    {
      id: 'bathroom-tall', category: 'bathroom-cabinets', name: 'Tall bathroom cabinet', description: 'A narrow cabinet of shelves behind a door',
      size: { w: 40, h: 170, d: 35 }, holds: { folded: 12 }, keeps: 'folded',
      fittings: ['shelf', 'folded', 'drawer'], doors: 'none', stands: ['wall', 'floor'],
      layout: { fill: 'shelves', count: 4, front: 'door' },
    },
    {
      id: 'mirror-cabinet', category: 'bathroom-cabinets', name: 'Mirror cabinet', description: 'Mirrored doors over a basin, shelves behind',
      size: { w: 60, h: 70, d: 20 }, holds: { small: 12 }, keeps: 'accessories', smallItemsLabel: 'Toiletries',
      fittings: ['shelf'], doors: 'none', stands: ['wall'], hangsAt: 120,
      layout: { fill: 'shelves', count: 2, front: 'pair', glass: 'mirror' },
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
    size: { w: 180, h: 75, d: 45 }, holds: { small: 30 }, keeps: 'dishes', smallItemsLabel: 'Small items',
    fittings: ['shelf', 'drawer', 'sdrawer'], doors: 'none', drawerFronts: 'overlay', stands: ['plinth', 'floor', 'wall'],
    layout: { axis: 'v', at: 58.5, a: { fill: 'drawers', count: 3, front: 'open' },
      b: { axis: 'v', at: 117.9, a: { fill: 'shelves', count: 1, front: 'pair' }, b: { fill: 'shelves', count: 1, front: 'pair' } } },
  },
  {
    id: 'tv-unit', category: 'sideboards', name: 'TV unit', description: 'Low under a screen',
    size: { w: 200, h: 50, d: 40 }, onTop: 'television', holds: { small: 24 }, smallItemsLabel: 'Small items',
    fittings: ['shelf', 'drawer', 'sdrawer'], doors: 'none', drawerFronts: 'overlay', stands: ['plinth', 'floor', 'wall'],
    layout: { axis: 'v', at: 65.2, a: { fill: 'drawers', count: 2, front: 'open' },
      b: { axis: 'v', at: 131.2, a: { fill: 'empty', front: 'open' }, b: { fill: 'drawers', count: 2, front: 'open' } } },
  },
  {
    id: 'shoe-cabinet', category: 'shoe-cabinets', name: 'Shoe cabinet', description: 'For the hallway',
    size: { w: 80, h: 120, d: 35 }, holds: { shoes: 16 },
    fittings: ['shoe', 'shelf'], doors: 'none', drawerFronts: 'overlay',
    // Four racks share the 108.4 cm between its floor and its top: a last one short of the top would bring a shelf under it.
    layout: { fill: 'fittings', front: 'pair', items: [0, 27.1, 54.2, 81.3].map(y => ({ k: 'shoe', h: 27.1, y })) },
  },
  ...dressings(),
  ...roomPieces(),
] as const satisfies readonly PiecePreset[];

export type PiecePresetId = typeof PIECE_PRESETS[number]['id'];
export const PIECE_PRESET_IDS = PIECE_PRESETS.map(p => p.id);

/** A platform preset (the registry), else a business's own one from `known` or the installed catalog's known items,
 * retired ones included, so a saved design of an own preset keeps opening after the business retires it (D3). */
const PRESET_BY_ID: ReadonlyMap<string, PiecePreset> = new Map(PIECE_PRESETS.map(preset => [preset.id, preset as PiecePreset]));
/** A platform preset by id (the registry's own, never a business's): for what is built from the registry alone. */
export const platformPreset = (id: string): PiecePreset | undefined => PRESET_BY_ID.get(id);

export function piecePreset(studioCtx: StudioContext, id: string | undefined): PiecePreset | undefined {
  if (id === undefined) return undefined;
  return PRESET_BY_ID.get(id) ?? studioCtx.get('piece-presets', id)?.item;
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
export function presetChoice(studioCtx: StudioContext, id: string | undefined, empty = false): { preset?: string; empty?: true } {
  const preset = id ? piecePreset(studioCtx, id) : undefined;
  return preset ? { preset: preset.id, ...(empty ? { empty: true as const } : {}) } : {};
}

/** A preset's empty carcass: the preset as it stands, with nothing laid out in it. */
export const emptyCarcass = (preset: PiecePreset): PiecePreset => (({ layout: _layout, ...rest }) => rest)(preset);
