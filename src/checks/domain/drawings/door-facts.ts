import type { DrawingInput, PlacedPiece } from '../../../furniture/domain/placed-piece';
import { pieceBoards } from '../../../furniture/domain/boards/piece-boards';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoorLeaves } from '../../../furniture/domain/wardrobe/door-layout';
import { leafHingeCount } from '../../../furniture/domain/wardrobe/door-leaf';
import { leafClamped } from '../../../furniture/domain/wardrobe/door-fit';
import { leafKey, styleGrips } from '../../../furniture/domain/wardrobe/front-styles';
import { hingeStations, resolveHinge } from '../../../furniture/domain/wardrobe/hinges';
import { hingeDisplayName } from '../../../furniture/domain/wardrobe/hinge-rules';
import { handleLabel, handlePlacement, resolveLeafHandle } from '../../../catalogue/domain/wardrobe/handles';
import { doorHandleHeight } from '../../../furniture/domain/wardrobe/front-values';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { decorBadge, getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { mm } from '../../../basics/domain/drawings/drawing';
import { isFrontBoard, piecefronts } from '../../../furniture/domain/drawings/fronts';
import { cornerFaceWidths } from '../../../furniture/domain/boards/corner-widths';
import { derivedOf, derivingOnce } from '../../../kit/domain/drawings/derive-once';
import { placedOnce } from '../../../layout/domain/room-pieces';
import { makePlacedPiece } from '../../../build/domain/make-parts';
import { analyzeFrontClearance } from '../../../build/domain/wardrobe/front-clearance';
import { RULES } from './manufacturing-rules/index';
import { frontMadeStyle, pieceFront } from '../../../furniture/domain/wardrobe/made-fronts';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** One door leaf's facts, as the hardware list and the rules have them. Millimetres, except `hinges.at` and the drawing's
 * own centimetres. */
export interface DoorFacts {
  readonly key: string;
  readonly width: number; readonly height: number; readonly thickness: number;
  readonly decor: string;
  readonly hinges: { readonly name: string; readonly count: number; readonly softClose: boolean; readonly angle: number; readonly side: 'left' | 'right';
    /** Centres up from the leaf's bottom edge, mm. */
    readonly at: readonly number[] };
  /** The handle as the hardware list names it, or push-to-open; where its centre is on the leaf (mm from its bottom left). */
  readonly handle: { readonly label: string; readonly x: number; readonly y: number } | null;
  /** A handle-rail door's grip, by its style's name, in place of a handle. */
  readonly grip?: string | undefined;
  /** The engineering rules' word on this leaf: none, or the worst finding's severity, its rule and fix. */
  readonly status: { readonly severity: 'ok' | 'warning' | 'critical'; readonly rule?: string | undefined; readonly fix?: string | undefined };
}

/**
 * A chosen door leaf's facts (P1-11), from the same functions the hardware list and the manufacturing rules use, so the
 * panel never says other than the lists: its cut size and decor, its hinges (kind, how many for its height, soft-close,
 * opening angle, where each is), its handle, and what the rules say about it. Null when the piece has no such leaf.
 */
export function doorFacts(studioCtx: StudioContext, input: DrawingInput, wardrobe: number, key: string): DoorFacts | null {
  return pieceDoorFacts(studioCtx, input, wardrobe, [key])[0] ?? null;
}

/** The facts of a piece's doors: those under `keys`, or every door it has. What is worked out once for the piece (its
 * boards, what the rules find, the piece as Make builds it) is shared by its doors, and by every piece asked about in one
 * pass (derive-once.ts). */
export function pieceDoorFacts(studioCtx: StudioContext, input: DrawingInput, wardrobe: number, keys?: readonly string[]): DoorFacts[] {
  return derivingOnce(() => doorFactsIn(studioCtx, input, wardrobe, keys));
}

function doorFactsIn(studioCtx: StudioContext, input: DrawingInput, wardrobe: number, keys?: readonly string[]): DoorFacts[] {
  const pieces = placedOnce(studioCtx, input), p = pieces.find(x => x.id === wardrobe);
  if (!p) return [];
  const d = p.design, editing = { ...d, sel: 0, item: -1, divider: -1, space: null };
  // The doors under their keys in the fronts model: a unit door's leaf, or a door a fitting hangs (a fridge's).
  const hung = piecefronts(studioCtx, d, cornerFaceWidths(studioCtx, p, pieces)).fronts.filter(f => f.opens === 'side' && f.leaf !== undefined);
  const leaves = d.doors === 'none' ? [] : cabinetDoorLeaves(studioCtx, d, createWardrobeGeometry(studioCtx, () => editing).widths());
  const shared = lazy(() => {
    const made = makePlacedPiece(studioCtx, p, pieces);
    return { boards: pieceBoards(studioCtx, p, pieces), findings: derivedOf('rule findings', pieces, () => RULES.flatMap(rule => rule(studioCtx, input, pieces))), made, blocked: made ? analyzeFrontClearance(made).blocked : [] };
  });
  return (keys ?? hung.map(f => f.leaf!)).flatMap(key => {
    const front = hung.find(f => f.leaf === key), leaf = leaves.find(l => leafKey(l.bay, l.row, l.leaf) === key) ?? front;
    return leaf && front ? [factsOf(studioCtx, p, key, front, leaf, shared())] : [];
  });
}

const lazy = <T>(make: () => T) => { let value: T | undefined; return () => value ??= make(); };
type Hung = ReturnType<typeof piecefronts>['fronts'][number];
type Shared = { boards: ReturnType<typeof pieceBoards>; findings: ReturnType<(typeof RULES)[number]>; made: ReturnType<typeof makePlacedPiece>;
  blocked: ReturnType<typeof analyzeFrontClearance>['blocked'] };

function factsOf(studioCtx: StudioContext, p: PlacedPiece, key: string, front: Hung, leaf: Hung | ReturnType<typeof cabinetDoorLeaves>[number], { boards, findings: all, made: built, blocked }: Shared): DoorFacts {
  const d = p.design, index = boards.findIndex(b => (b.stock === 'door' || b.stock === 'front') && isFrontBoard(front, b)), board = boards[index];
  const height = (board ? board.y1 : front.y1) - front.y0, materials = resolveMaterials(d);
  const kind = resolveHinge(studioCtx, front, d, front.glass ?? leafClamped(studioCtx, d, leaf), p.sides), handle = resolveLeafHandle(studioCtx, materials, leaf.handle);
  const made = frontMadeStyle(studioCtx, d, pieceFront(studioCtx, d, { ...front, ...leaf, opens: 'side' }));
  const place = handlePlacement({ x0: front.x0, x1: front.x1, y0: front.y0, y1: front.y0 + height, outline: board?.outline, door: true, hinge: front.hinge }, handle, doorHandleHeight(d));
  // Its hinges as Make sets them out; else as many as its height and its weight take (door-leaf.ts leafHingeCount).
  const centres = hingeCentres(built, index) ?? hingeStations(height, leafHingeCount(studioCtx, d, leaf, kind, height)).map(y => Math.round(y * 10));
  const findings = all.filter(f => f.at?.mark === p.mark && f.at.board === index);
  const clearance = index >= 0 ? blocked.find(b => b.blockedByDoor === index) : undefined;
  const worst = findings.find(f => f.severity === 'critical') ?? findings[0]
    ?? (clearance ? { severity: 'warning' as const, rule: clearance.summary, fix: clearance.fix } : undefined);
  return {
    key, width: mm(front.x1 - front.x0), height: mm(height), thickness: board ? Math.round(board.cut.thickness * 10) : 0,
    decor: decorBadge(getDecor(studioCtx, leaf.decorId ?? materials.frontDecorId)),
    hinges: { name: hingeDisplayName(kind), count: centres.length, softClose: kind.softClose, angle: kind.angle, side: front.hinge ?? 'left', at: centres },
    ...(styleGrips(made) ? { handle: null, grip: made.name } : { handle: handle.none ? null : { label: handleLabel(studioCtx, handle), x: mm(place.x - front.x0), y: mm(place.y - front.y0) } }),
    status: worst ? { severity: worst.severity, rule: worst.rule, fix: worst.fix } : { severity: 'ok' },
  };
}

/** Where Make hangs the leaf's hinges, mm up from its lower end: moved clear of drawers behind it, as the lists have them. */
function hingeCentres(made: Shared['made'], index: number): number[] | null {
  const leaf = index < 0 ? undefined : made?.boards[index];
  const at = made && leaf ? made.fittings.filter(f => f.kind === 'hinge' && f.boards[0] === index).map(f => Math.round((f.at[1] - leaf.y0) * 10)) : [];
  return at.length ? at.sort((a, b) => a - b) : null;
}
