/**
 * The hinges a door leaf can hang on, and what is asked of them before one is placed: their definitions, the ordered rules
 * that pick a leaf's role (HINGE_RULES) and how many hinges a height and a weight take. Apart from choosing a leaf's hinge
 * and placing it (hinges.ts), so the front styles and the leaves read it without the room a door has beside it.
 *
 * Declared in the domain hardware registry (`HINGE_ENTRY`, `PLATE_ENTRY` in `src/catalogue/domain/hardware/hinges-hardware.ts`).
 * The hardware list, Make (cups, plates, the buy list) and the drawings ask it; never copy its kinds or sizes into
 * another file.
 */
import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import { HINGE_ENTRY, PLATE_ENTRY } from '../../../catalogue/domain/hardware/hinges-hardware';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { hasTrait, ownsFront } from '../../../design/domain/wardrobe/fittings';
import { frontThicknessOf } from './front-values';
import type { HardwareVariantSpec } from '../../../catalogue/domain/hardware/hardware-types';
import type { FurnitureKind } from '../furniture-module';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { FrontOwn } from './made-fronts';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** What stands beside one end of a piece, centimetres from its side; Infinity: nothing near. */
export interface Beside {
  /** The nearest other piece beside its body, with no wall before it. */
  readonly piece: number;
  /** The nearest wall in front of its face, where its doors swing. */
  readonly wall: number;
}
/** What stands beside a piece's left and right ends, as you face it (room-pieces.ts sets it from the room). */
export interface SideRoom { readonly left: Beside; readonly right: Beside }

/** Where hinge values come from, shown wherever a person reads them. */
export const HINGE_SOURCE = HINGE_ENTRY.source;

/** The cup bored in the back of the door: diameter and depth (mm), and its centre's distance from the hinge edge. */
export interface HingeCup { readonly d: number; readonly depth: number; readonly fromEdge: number }
/** The mounting plate on the upright: two screw holes `pitch` apart, on the System 32 line `line` in from the front. Mm. */
export interface HingePlate { readonly pitch: number; readonly line: number; readonly screw: { readonly d: number; readonly depth: number } }

export interface HingeDef {
  readonly key: string;
  /** The platform job this hinge performs (standard, wide, widest, zero, thick, glass, corner). */
  readonly role: HingeRole;
  readonly name: string;
  readonly code?: string;
  readonly supplier?: string;
  readonly picture?: string;
  /** What one costs, euros before VAT, where it states a price. */
  readonly priceEur?: number;
  /** How Make's buy list sizes it (a hinge "110°"). */
  readonly size: string;
  /** How far the door opens, degrees. */
  readonly angle: number;
  /** Where it is used, in a few words. */
  readonly use: string;
  /** Its cup; none for a hinge clamped to glass (nothing is drilled in the door). */
  readonly cup: HingeCup | null;
  readonly plate: HingePlate;
  /** A soft-close version is made. */
  readonly softClose: boolean;
  /** The door weight one hinge carries, kg. */
  readonly loadKg: number;
  /** Door thickness range for an own hinge (mm); absent for platform hinges (uses entry rules). */
  readonly boardThicknessMm?: { readonly min: number; readonly max: number };
}

const PLATE_HOLE = PLATE_ENTRY.drilling[0]!;
const PLATE: HingePlate = {
  pitch: PLATE_HOLE.pitchMm ?? 32,
  line: PLATE_HOLE.lineMm,
  screw: { d: PLATE_HOLE.dMm, depth: PLATE_HOLE.depthMm },
};

export type HingeKind = 'standard' | 'wide' | 'widest' | 'zero' | 'thick' | 'glass' | 'corner';
export type HingeRole = HingeKind;

export function hingeFromVariant(v: HardwareVariantSpec): HingeDef {
  return {
    key: v.key,
    role: (v.role ?? v.key) as HingeRole,
    name: v.name,
    ...(v.code ? { code: v.code } : {}),
    ...(v.supplier ? { supplier: v.supplier } : {}),
    ...(v.picture ? { picture: v.picture } : {}),
    ...(v.priceEur !== undefined ? { priceEur: v.priceEur } : {}),
    size: v.sizeLabel,
    angle: v.angleDeg ?? 110,
    use: v.use ?? '',
    cup: v.cup ?? null,
    plate: PLATE,
    softClose: v.softClose ?? v.key !== 'glass',
    loadKg: v.loadKg ?? 4,
    ...(v.boardThicknessMm ? { boardThicknessMm: v.boardThicknessMm } : {}),
  };
}

export function variantFromHinge(h: HingeDef): HardwareVariantSpec {
  return {
    key: h.key,
    role: h.role,
    name: h.name,
    ...(h.code ? { code: h.code } : {}),
    ...(h.supplier ? { supplier: h.supplier } : {}),
    ...(h.picture ? { picture: h.picture } : {}),
    ...(h.priceEur !== undefined ? { priceEur: h.priceEur } : {}),
    sizeLabel: h.size,
    angleDeg: h.angle,
    use: h.use,
    cup: h.cup,
    softClose: h.softClose,
    loadKg: h.loadKg,
    ...(h.boardThicknessMm ? { boardThicknessMm: h.boardThicknessMm } : {}),
  };
}

export const HINGES: readonly (HingeDef & { readonly key: HingeKind })[] = (HINGE_ENTRY.variants ?? []).map(
  v => hingeFromVariant(v) as HingeDef & { readonly key: HingeKind },
);

export const HINGE_KINDS = HINGES.map(h => h.key) as readonly HingeKind[];
export const DEFAULT_HINGE: HingeKind = (HINGE_ENTRY.defaultVariant ?? 'standard') as HingeKind;
/** A hinge by id: `known`'s when given, else the installed catalog's (own hinges too); undefined when unknown. */
export const findHinge = (studioCtx: StudioContext, key: string | undefined): HingeDef | undefined =>
  key === undefined ? undefined : studioCtx.get('hinges', key)?.item;
/** A hinge by id; throws for an id the catalog does not know (B87: never the first hinge instead). */
export const hinge = (studioCtx: StudioContext, key: string | undefined): HingeDef => {
  const def = findHinge(studioCtx, key);
  if (!def) throw new Error(`Unknown hinge: ${key}`);
  return def;
};
export const hingeDisplayName = (def: HingeDef): string => def.code ? `${def.name} · ${def.code}` : def.name;

/** A door hinged at a cabinet's end with another piece nearer than this beside it opens wider, so it clears that piece. Cm. */
export const TIGHT_SIDE = (HINGE_ENTRY.rules.clearanceMm.side ?? 100) / 10;

export interface HingeLeaf extends FrontOwn {
  /** Drawing fronts use the complete leaf key. A bare leaf index has no opening context. */
  readonly leaf?: string | number | undefined;
  readonly hingeKind?: string | undefined;
  /** The leaf's own front decor, when it has one: its thickness is the leaf's. */
  readonly decorId?: string | undefined;
  readonly hinge?: 'left' | 'right' | undefined;
  readonly bay?: number | undefined;
  readonly corner?: boolean | undefined;
  readonly x0: number;
  readonly x1: number;
  readonly y0?: number | undefined; readonly y1?: number | undefined;
}

/** What hinge choice reads of a piece: its width and spaces (where a leaf is), its chosen hinges, and what sets its fronts'
 * thickness (front-values.ts). */
export type HingeDesign = Pick<EditorDesign, 'w' | 'secs'>
  & Partial<Pick<EditorDesign, 'fronts' | 'materials' | 'doors' | 'product' | 'construction' | 'frontThickness' | 'unit'>>;

export interface HingeRule {
  readonly role: HingeRole;
  readonly slot: string;
  readonly label: string;
  readonly kinds: (kind: FurnitureKind) => boolean;
  readonly applies: (leaf: HingeLeaf, design: HingeDesign, glass: boolean, room: SideRoom | undefined, studioCtx: StudioContext) => boolean;
}

/** A wooden leaf's thickness in whole millimetres: its own decor's, else the piece's fronts'. Read directly rather than
 * through door-fit's leafThickness, which reaches this module through front-styles. */
const leafThicknessMm = (studioCtx: StudioContext, leaf: HingeLeaf, design: HingeDesign) =>
  Math.round(leaf.decorId ? getDecor(studioCtx, leaf.decorId).thicknessMm : frontThicknessOf(studioCtx, design) * 10);
/** The thinnest door the piece's thick-door hinge takes, in mm: where the thick-door rule starts. None: it never applies. */
export const thickDoorFromMm = (studioCtx: StudioContext, design: Pick<EditorDesign, 'fronts'>) =>
  hinge(studioCtx, design.fronts?.hinges?.thick ?? 'thick').boardThicknessMm?.min;

const GLASS_ROLE = (HINGE_ENTRY.rules.exclusions?.find(e => e.material === 'glass')?.fallbackVariant ?? 'glass') as HingeRole;

/**
 * The ordered rules that pick a door's hinge role: blind corner (a mechanism, whatever the door), glass/mirror clamp
 * (clamped, whatever its thickness), zero-protrusion over pull-outs, wide beside another piece, a door at least as thick
 * as the piece's thick-door hinge takes, else standard. Zero and wide come before thick: their hinges take doors up to
 * 28 mm, and a thick-door hinge there would clash with what is there. Beside a wall a door keeps the hinge it has elsewhere,
 * stopped square (`resolveHinge`). Read by `hingeFor` and by the `hinges` collection's slots.
 */
export const HINGE_RULES: readonly HingeRule[] = [
  {
    role: 'corner',
    slot: 'corner',
    label: 'Beside a blind corner',
    kinds: kind => kind === 'kitchen',
    applies: (leaf) => !!leaf.corner,
  },
  {
    // `glass` is a leaf clamped at its edge (door-fit.ts leafClamped): a pane. A mirror on a carrier board is not.
    role: GLASS_ROLE,
    slot: 'glass',
    label: 'Glass and mirror doors',
    kinds: () => true,
    applies: (_leaf, _design, glass) => glass,
  },
  {
    role: 'zero',
    slot: 'pull-outs',
    label: 'Doors with pull-outs behind',
    kinds: () => true,
    // A kitchen pull-out that shows its own front (a drawer, a cargo) is never behind a door: the door spaces leave it out.
    applies: (leaf, design) => leaf.bay !== undefined && !!design.secs[leaf.bay]?.some(it => hasTrait(it.k, 'pullout') && !(fittingsShowFronts(design) && ownsFront(it.k))),
  },
  {
    role: 'wide',
    slot: 'by-a-wall',
    label: 'Doors beside another cabinet, or by a wall when set here',
    kinds: () => true,
    applies: (leaf, design, _glass, room) => {
      const side = leaf.hinge ?? 'left';
      const atEnd = side === 'left' ? leaf.x0 < 2 : leaf.x1 > design.w - 2;
      return !!room && atEnd && (room[side].piece < TIGHT_SIDE || room[side].wall < TIGHT_SIDE && design.fronts?.hinges?.wide !== undefined);
    },
  },
  {
    role: 'thick',
    slot: 'thick-doors',
    label: 'Doors thicker than the others take',
    kinds: () => true,
    applies: (leaf, design, _glass, _room, studioCtx: StudioContext) => {
      const from = thickDoorFromMm(studioCtx, design);
      return from !== undefined && leafThicknessMm(studioCtx, leaf, design) >= from;
    },
  },
  {
    role: DEFAULT_HINGE,
    slot: 'doors',
    label: 'Other doors',
    kinds: () => true,
    applies: () => true,
  },
];

const THRESHOLDS = HINGE_ENTRY.rules.quantityByHeightMm ?? [[900, 2], [1600, 3], [2000, 4], [Infinity, 5]];
export const EDGE_INSET_CM = (HINGE_ENTRY.rules.edgeInsetMm ?? 100) / 10;

/** Concealed hinges by a door's height (mm), as common practice advises: up to 900 mm two, to 1600 three, to 2000 four,
 * above five. */
export const hingesFor = (heightMm: number) => (THRESHOLDS.find(([max]) => heightMm <= max) ?? THRESHOLDS.at(-1)!)[1];

/** Two hinges on one edge are never nearer than this, centimetres. */
export const MIN_HINGE_GAP = 8;
export const MIN_INSET_CM = (HINGE_ENTRY.rules.minEdgeInsetMm ?? 70) / 10;
/** The shortest edge a door hangs on: two hinges, each at the hinge's least inset from an end and no nearer each other
 * than hinges go. A shorter front is a drawer front or a flap, not a side-hung door. Centimetres. */
export const HINGE_LEAST_EDGE = 2 * MIN_INSET_CM + MIN_HINGE_GAP;

/**
 * The hinges a door takes along `heightMm` of its hinge edge: as many as its height asks for (`hingesFor`), and enough
 * to carry its weight, `kg`, at `loadKg` a hinge (the hinge's own rating). A chipboard door within the leaf limits is
 * carried by its height's count; a heavier one (MDF, a mirror on its carrier) takes more. Never more than fit along the
 * edge MIN_HINGE_GAP apart: a door heavier than that is over its hinges' rating, and the engine's hinge-load check says so.
 */
export function hingesCarrying(heightMm: number, kg: number, loadKg: number): number {
  const byHeight = hingesFor(heightMm), byWeight = loadKg > 0 ? Math.ceil(kg / loadKg - 1e-9) : 0;
  const fit = Math.floor((heightMm / 10 - 2 * EDGE_INSET_CM) / MIN_HINGE_GAP + 1e-9) + 1;
  return Math.max(byHeight, Math.min(byWeight, fit));
}
