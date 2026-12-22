import { fittingsShowFronts } from '../furniture/furniture-traits';
/**
 * Hinges: every kind of concealed hinge a door leaf can hang on, and the one rule for how many a leaf takes and where.
 *
 * Declared in the domain hardware registry (`HINGE_ENTRY`, `PLATE_ENTRY` in `src/domain/hardware/hinges-hardware.ts`).
 * The hardware list, Make (cups, plates, the buy list) and the drawings ask it; never copy its kinds or sizes into
 * another file.
 */
import { HINGE_ENTRY, PLATE_ENTRY } from '../hardware/hinges-hardware';
import type { HardwareVariantSpec } from '../hardware/hardware-types';
import { type FurnitureKind } from '../furniture/furniture-module';
import { getDecor } from '../materials/decor-catalog';
import { hasTrait, ownsFront } from './fittings';
import type { EditorDesign } from './editor-design';
import { frontThicknessOf } from './front-values';
import { wallStopsSquare, type SideRoom } from './door-room';
import type { FrontOwn } from './made-fronts';
import type { StudioContext } from '../catalog/studio-context';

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
export const STOP_90 = '90° opening stop';
export const hingeDisplayName = (def: HingeDef): string => def.code ? `${def.name} · ${def.code}` : def.name;

/** Whether a door whose hinge edge stands at `edgeX` can hang from an upright `thick` centimetres thick with its face at
 * `face`: a concealed hinge's plate is screwed to that face and its arm cranks out to the cup in the door, so the edge
 * stands over the upright (overlay) or beside its face (inset), never farther than the upright's thickness and the 2 cm
 * the arm adjusts by. A door with no upright within reach has nothing to hang from (make/front-mechanism.ts). */
export const hingeReaches = (edgeX: number, face: number, thick: number) => Math.abs(face - edgeX) <= thick + 2;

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
 * through door-layout's leafThickness, which reaches this module through front-styles. */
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
    // `glass` is a leaf clamped at its edge (door-layout.ts leafClamped): a pane. A mirror on a carrier board is not.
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

/**
 * The hinge role a door leaf takes: the kind set for it if it is a platform role; else the first matching rule in
 * `HINGE_RULES`. `leaf.bay` is a wardrobe door's bay.
 */
export function hingeFor(studioCtx: StudioContext, leaf: HingeLeaf, design: HingeDesign, glass: boolean, room?: SideRoom): HingeKind {
  if (leaf.hingeKind && HINGE_KINDS.includes(leaf.hingeKind as HingeKind)) return leaf.hingeKind as HingeKind;
  return HINGE_RULES.find(rule => rule.applies(leaf, design, glass, room, studioCtx))?.role ?? DEFAULT_HINGE;
}

/**
 * The hinge definition a door leaf hangs on: the leaf's own `hingeKind` if set, else the piece's chosen hinge for the
 * role `hingeFor` picks (`design.fronts.hinges[role]`), else that role's platform hinge. Its `angle` is how far the leaf
 * opens where it stands: square where a stop is set (`stop90`) or a wall beside the piece asks for one (`wallStopsSquare`).
 */
export function resolveHinge(
  studioCtx: StudioContext,
  leaf: HingeLeaf,
  design: HingeDesign,
  glass: boolean, room?: SideRoom,
): HingeDef {
  const role = hingeFor(studioCtx, leaf, design, glass, room);
  const base = findHinge(studioCtx, leaf.hingeKind) ?? hinge(studioCtx, design.fronts?.hinges?.[role] ?? role);
  // Keep the original cup, plate, load and cranking. Only the installed travel changes.
  const stopped = typeof leaf.leaf === 'string' && design.fronts?.leaves?.[leaf.leaf]?.stop90;
  if (base.angle <= 90 || !stopped && !(room && wallStopsSquare(studioCtx, design, leaf, base.angle, room))) return base;
  return { ...base, angle: 90, name: base.name + ' + ' + STOP_90, size: base.size + ' + ' + STOP_90 };
}

/**
 * The hinges a leaf may hang on as its thickness changes, for the range a piece's fronts may take: the hinge it takes on
 * a thinner door (`thin`) and, where the thick-door rule may reach it, the piece's thick-door hinge (`thick`). A leaf
 * with its own hinge, beside a blind corner or of glass keeps one hinge whatever its thickness.
 */
export function hingesByThickness(studioCtx: StudioContext, leaf: HingeLeaf, design: HingeDesign, glass: boolean, room?: SideRoom): { thin: HingeDef; thick?: HingeDef } {
  const explicit = leaf.hingeKind ? findHinge(studioCtx, leaf.hingeKind) : undefined;
  if (explicit) return { thin: explicit };
  const thickAt = HINGE_RULES.findIndex(rule => rule.role === 'thick');
  const at = HINGE_RULES.findIndex((rule, index) => index !== thickAt && rule.applies(leaf, design, glass, room, studioCtx));
  const rule = HINGE_RULES[at] ?? HINGE_RULES.at(-1)!, thin = hinge(studioCtx, design.fronts?.hinges?.[rule.role] ?? rule.role);
  if (at < thickAt || thickDoorFromMm(studioCtx, design) === undefined) return { thin };
  return { thin, thick: hinge(studioCtx, design.fronts?.hinges?.thick ?? 'thick') };
}

const THRESHOLDS = HINGE_ENTRY.rules.quantityByHeightMm ?? [[900, 2], [1600, 3], [2000, 4], [Infinity, 5]];
const EDGE_INSET_CM = (HINGE_ENTRY.rules.edgeInsetMm ?? 100) / 10;

/** Concealed hinges by a door's height (mm), as common practice advises: up to 900 mm two, to 1600 three, to 2000 four,
 * above five. */
export const hingesFor = (heightMm: number) => (THRESHOLDS.find(([max]) => heightMm <= max) ?? THRESHOLDS.at(-1)!)[1];

/** Two hinges on one edge are never nearer than this, centimetres. */
const MIN_HINGE_GAP = 8;
const MIN_INSET_CM = (HINGE_ENTRY.rules.minEdgeInsetMm ?? 70) / 10;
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

/** Hinge centres along a door `length` cm tall: 10 cm from each end and evenly between. `count` hinges where the door's
 * weight asks for more than its height does (`hingesCarrying`), else as many as its height takes. On an edge too short
 * for that the end hinges move out, as far as the hinge's least inset, so they stay MIN_HINGE_GAP apart. */
export function hingeStations(length: number, count?: number): number[] {
  const n = Math.max(2, count ?? hingesFor(Math.round(length * 10)));
  const inset = Math.min(EDGE_INSET_CM, Math.max(MIN_INSET_CM, (length - (n - 1) * MIN_HINGE_GAP) / 2));
  return Array.from({ length: n }, (_, k) => inset + (length - 2 * inset) * k / (n - 1));
}

/** How far a hinge's plate and arm stay from anything that pulls out past them, centimetres. */
export const HINGE_PULLOUT_CLEAR = (HINGE_ENTRY.rules.clearanceMm.pullout ?? 30) / 10;
/** Moved hinges still span at least this share of the usual distance between the outer two. */
const MIN_SPREAD = .5;

/**
 * Hinge centres along a door `length` cm tall, each clear of the spans in `blocked` (centimetres up from the door's lower
 * end) that something slides past on the hinge side: a drawer behind the door, its box and runners. The hinge plate and
 * arm stand in the cabinet's front corner, so a drawer there would hit them; a flat-pack wardrobe moves its drawers up
 * a hole for hinged doors, and a made wardrobe moves the hinge instead. A hinge in a span goes to the nearest place
 * outside it (HINGE_PULLOUT_CLEAR above or below): the outer two as near their usual places as they can be, the rest evenly
 * between, none nearer an end than the hinge's least inset or nearer another hinge than MIN_HINGE_GAP. Where there is no
 * such place, or the free stretches are too short to spread the hinges (MIN_SPREAD), they stay where hingeStations has
 * them and the clash is reported (`hingeClashes`, the hinge-drawer rule) so the drawers move instead.
 */
export function hingeStationsClear(length: number, blocked: readonly (readonly [number, number])[], count?: number): number[] {
  const even = hingeStations(length, count), spans = blocked.map(([a, b]) => [a - HINGE_PULLOUT_CLEAR, b + HINGE_PULLOUT_CLEAR] as const);
  if (!hingeClashes(even, blocked).length) return even;
  const lo = Math.min(MIN_INSET_CM, length / 2), hi = Math.max(length - MIN_INSET_CM, length / 2);
  const free = (y: number) => y >= lo - 1e-9 && y <= hi + 1e-9 && !spans.some(([a, b]) => y > a + 1e-9 && y < b - 1e-9);
  const edges = [lo, hi, ...spans.flatMap(([a, b]) => [a, b])].filter(free);
  const nearest = (y: number, ok: (y: number) => boolean = () => true) =>
    [y, ...edges].filter(v => free(v) && ok(v)).sort((p, q) => Math.abs(p - y) - Math.abs(q - y))[0];
  // The outer hinges as near their usual places as they can be, the others evenly between them, each then moved out of
  // what it would block.
  const first = nearest(even[0]!) ?? even[0]!, last = nearest(even.at(-1)!) ?? even.at(-1)!, n = even.length;
  const placed: number[] = [];
  for (let k = 0; k < n; k++) {
    const want = n === 1 ? first : first + (last - first) * k / (n - 1);
    placed.push(nearest(want, y => placed.every(p => Math.abs(p - y) >= MIN_HINGE_GAP - 1e-9)) ?? want);
  }
  // Hinges crowded into a short free stretch no longer hold the door square: they stay where they were and the clash is
  // reported, so the drawers move instead.
  if (Math.max(...placed) - Math.min(...placed) < (even.at(-1)! - even[0]!) * MIN_SPREAD) return even;
  // Drilled to the whole millimetre.
  return placed.map(y => Math.round(y * 10) / 10).sort((p, q) => p - q);
}

/** The hinge centres among `stations` that still sit in a blocked span (see hingeStationsClear). */
export const hingeClashes = (stations: readonly number[], blocked: readonly (readonly [number, number])[]) =>
  stations.filter(y => blocked.some(([a, b]) => y > a - HINGE_PULLOUT_CLEAR + 1e-9 && y < b + HINGE_PULLOUT_CLEAR - 1e-9));

/**
 * Deterministic System 32 hinge-station staggering shared by Editor 3D and Make:
 * takes `hingeStationsClear(edgeTop - base, blocked)` and steps each station by whole `pitch`
 * increments when `isClear(worldY)` fails, never stepping back into a drawer or shelf span and
 * keeping this door's own hinges at least `2 * pitch` apart. Each station takes its first clear step;
 * when that leaves a later one nowhere clear (a short door whose plates meet another door's on the
 * same upright), the earlier stations try their other steps too. A station with no whole step clear takes a quarter one.
 * Returns world-Y stations (cm).
 */
export function staggerHingeStations(
  base: number,
  edgeTop: number,
  blocked: readonly (readonly [number, number])[],
  pitch: number,
  isClear: (worldY: number) => boolean,
  count?: number,
): number[] {
  const steps = [0, pitch, -pitch, 2 * pitch, -2 * pitch, 3 * pitch, -3 * pitch];
  // Between whole steps, for a hinge that has no whole one clear: a gap between two drawers is often shorter than a step.
  const parts = [1, -1, 2, -2, 3, -3].map(k => k * pitch / 4);
  const stations = hingeStationsClear(edgeTop - base, blocked, count), seen = new Map<number, boolean>();
  const clear = (y: number) => { const k = Math.round(y * 1000); if (!seen.has(k)) seen.set(k, isClear(base + y)); return seen.get(k)!; };
  // Each station's steps that are clear, those off every drawer and shelf span first.
  const options = stations.map(s => {
    const off = (d: number) => clear(s + d) && !hingeClashes([s + d], blocked).length;
    const open = steps.some(off) ? steps.filter(d => clear(s + d)) : [...parts.filter(off), ...steps.filter(d => clear(s + d))];
    return [...open.filter(d => !hingeClashes([s + d], blocked).length), ...open.filter(d => hingeClashes([s + d], blocked).length)].map(d => s + d);
  });
  const hung: number[] = [];
  let tries = 0;
  const place = (i: number): boolean => {
    if (i === stations.length) return true;
    for (const y of options[i]!) {
      if (++tries > 5000) return false;
      if (!hung.every(q => Math.abs(q - y) >= 2 * pitch)) continue;
      hung.push(y);
      if (place(i + 1)) return true;
      hung.pop();
    }
    return false;
  };
  if (place(0)) return hung.map(y => base + y);
  // Nowhere clear for every hinge: each takes its first clear step, or stays, and the clash is reported.
  const kept: number[] = [];
  return stations.map(s => {
    const ok = (dy: number) => clear(s + dy) && kept.every(q => Math.abs(q - (s + dy)) >= 2 * pitch);
    const dy = [...steps, ...parts].find(d => ok(d) && !hingeClashes([s + d], blocked).length) ?? steps.find(ok) ?? 0;
    kept.push(s + dy);
    return base + s + dy;
  });
}
