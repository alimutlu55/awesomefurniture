import type { DrawingInput, DrawingPiece } from '../drawings/room-pieces';
import { type HeightFor, workingHeight } from '../ergonomics/working-heights';
import { personFor, type PieceUser, pieceUser, suitedHeight, userText } from '../ergonomics/piece-users';
import { hangsOnWall } from '../furniture/piece-stand';
import { atHeight } from '../furniture/height-share';
import { piecePreset } from '../furniture/piece-presets';
import { standsInRuns } from '../furniture/furniture';
import { createCabinetGeometry } from '../geometry/cabinet-geometry.js';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { atPresetHeight } from '../kitchen/kitchen-design';
import { isWorktopFixture, kitchenUnit } from '../kitchen/kitchen-units';
import { unitAxes } from '../kitchen/kitchen-runs';
import { worktopThickness } from '../materials/configured-materials';
import { planRooms, roomHolding } from '../studio/room-polygons';
import { roomHeight } from '../studio/studio';
import { ceilingClearance } from '../studio/studio-clearance';
import { studioObstacles } from '../studio/studio-obstacles';
import type { EditorDesign } from '../wardrobe/editor-design';
import { resolveShape } from '../wardrobe/shape/wardrobe-shape';
import { canStand, hungAt, nearestHeight, nearestStand, worktopOn } from './suited-height';

import type { StudioContext } from './studio-context';
/**
 * How high what already stands in a room can be made for the person who uses it (ergonomics/working-heights.ts): each
 * kitchen as one thing (every cabinet under its worktop takes the new height, and the sink, the hob and what hangs over it
 * move with it), each desk and each bench. The height is the one nearest to theirs that every piece can really be made at,
 * as it is filled and where it stands: a dishwasher goes no lower than it is made, a ceiling is a ceiling. So what is
 * offered can be done. Read by the offer over the toolbar and a design spec's `fitHeights`
 * (application/commands/height-fit.ts) and by the Comfort check (engine/rules/comfort-heights.ts): one height on every route.
 */
export interface HeightStep {
  readonly what: HeightFor;
  /** How high it is now, and the height it is given (cm over the floor; a kitchen's: the top of its worktop). */
  readonly from: number; readonly to: number;
  /** The height that suits the person: `to` is as near it as the pieces go. */
  readonly suits: number;
  /** The pieces that take another height. */
  readonly pieces: readonly number[];
  /** Whose height it is where that is not the home's person's: the pieces' own user. */
  readonly user?: PieceUser | undefined;
}

const tenth = (cm: number) => Math.round(cm * 10) / 10;
export const onFloor = (piece: Pick<DrawingPiece, 'y'>) => Math.abs(piece.y || 0) < .5;
/** Whether the middle of `piece` is over `under`, seen from above. */
function over(piece: DrawingPiece, under: DrawingPiece): boolean {
  const { u, v } = unitAxes(under.angle), x = piece.x - under.x, z = piece.z - under.z;
  return Math.abs(x * u.x + z * u.z) < under.design.w / 2 && Math.abs(x * v.x + z * v.z) < under.design.d / 2;
}
const commonest = (values: readonly number[]) => [...values].sort((a, b) => values.filter(v => v === b).length - values.filter(v => v === a).length)[0]!;

/** The height a piece is known by: a unit under a worktop by the worktop's top, any other by its own. */
const topOf = (studioCtx: StudioContext, design: EditorDesign) => standsInRuns(design) ? tenth(worktopOn(studioCtx, design)) : design.h;
/** How high the piece itself is made for its top to be at `top`. */
export const heightUnder = (studioCtx: StudioContext, design: EditorDesign, top: number) => standsInRuns(design) ? tenth(top - worktopThickness(studioCtx, design)) : top;

/** The kitchen pieces of each room of the plan, together; with no room, all of them. */
export function kitchensOf({ studio, pieces }: DrawingInput): DrawingPiece[][] {
  const rooms = studio ? planRooms(studio) : [], byRoom = new Map<unknown, DrawingPiece[]>();
  for (const piece of pieces.filter(({ design }) => standsInRuns(design))) {
    const room = roomHolding(rooms, piece);
    byRoom.set(room, [...byRoom.get(room) ?? [], piece]);
  }
  return [...byRoom.values()];
}

/** Where a kitchen's worktop is, and the units that carry it there: the height most of its cabinets have. One that could
 * stand nearer to it was made higher or lower for a reason (a bar) and is not among them. Null with no worktop. */
export function worktopOf(studioCtx: StudioContext, kitchen: readonly DrawingPiece[]): { readonly top: number; readonly units: readonly DrawingPiece[] } | null {
  const floor = kitchen.filter(piece => onFloor(piece) && kitchenUnit(piece.design.unit).heightFor);
  const usual = floor.filter(({ design }) => !atPresetHeight(design));
  if (!usual.length) return null;
  const top = commonest(usual.map(({ design }) => topOf(studioCtx, design)));
  return { top, units: floor.filter(({ design }) => Math.abs(nearestStand(studioCtx, design, heightUnder(studioCtx, design, top)) - design.h) < .05) };
}

/** Which pieces a step moves without a new height: what stands on the worktop and what hangs over it. */
export function piecesAbove(input: DrawingInput, step: Pick<HeightStep, 'what' | 'pieces'>): readonly DrawingPiece[] {
  if (step.what !== 'worktop') return [];
  const kitchen = kitchensOf(input).find(pieces => pieces.some(piece => step.pieces.includes(piece.id))) ?? [];
  const still = kitchen.filter(piece => onFloor(piece) && !step.pieces.includes(piece.id));
  return kitchen.filter(piece => !onFloor(piece) && !still.some(unit => over(piece, unit)));
}

/** How high each of them is once the worktop is `by` cm higher. What stands on the worktop goes with it. What hangs over
 * it goes as far, all by the same, held under the ceiling and within the heights the business hangs them at. */
export function raisedAbove(studioCtx: StudioContext, input: DrawingInput, above: readonly DrawingPiece[], by: number): ReadonlyMap<number, number> {
  const hung = above.filter(({ design }) => !isWorktopFixture(design)), ceiling = input.studio ? roomHeight(input.studio) : Infinity;
  const free = hung.map(({ y, design }) => Math.min(hungAt(studioCtx, design, y + by), Math.max(y, ceiling - design.h)) - y);
  const shift = by > 0 ? Math.max(0, Math.min(by, ...free)) : Math.min(0, Math.max(by, ...free));
  return new Map(above.map(piece => [piece.id, tenth(piece.y + (hung.includes(piece) ? shift : by))]));
}

/** Whether a loose board of the person's own, which a new height leaves where it is, still has its place `h` cm high. */
function boardsStay(studioCtx: StudioContext, design: EditorDesign): boolean {
  if (!design.dividers.length) return true;
  const next = { ...design, sel: 0, item: -1, divider: -1, space: null }, rules = createWardrobeGeometry(studioCtx, () => next);
  next.dividers = design.dividers.map(board => rules.clampDivider(board));
  return next.dividers.every((board, j) => rules.dividerValid(board, j));
}

/** Whether the pieces of a step have room at their new height where they stand: nothing in their way, nothing through the
 * ceiling, their loose boards where they were. */
function hasRoom(studioCtx: StudioContext, input: DrawingInput, step: Pick<HeightStep, 'what' | 'from' | 'to' | 'pieces'>): boolean {
  const above = raisedAbove(studioCtx, input, piecesAbove(input, step), step.to - step.from);
  const all = input.pieces.map(piece => {
    const { design } = piece, y = above.get(piece.id);
    if (!step.pieces.includes(piece.id)) return { ...piece, y: y ?? piece.y, state: design, moved: y !== undefined };
    const h = heightUnder(studioCtx, design, step.to);
    return { ...piece, state: atHeight(studioCtx, design, h) ?? { ...design, h }, moved: true };
  });
  const moved = all.filter(piece => piece.moved), { cabinetCollides } = createCabinetGeometry(studioCtx, () => all, () => studioObstacles(input.studio));
  return moved.every(piece => boardsStay(studioCtx, piece.state) && !cabinetCollides(piece)
    && !ceilingClearance(input.studio, { ...piece, w: piece.state.w, d: piece.state.d })(resolveShape(studioCtx, piece.state)));
}

/** The step that brings `units` from `from` as near to `suits` as all of them can be made; none where that is where they are. */
function stepTo(studioCtx: StudioContext, input: DrawingInput, what: HeightFor, units: readonly DrawingPiece[], from: number, suits: number): HeightStep | null {
  const pieces = units.map(piece => piece.id);
  const to = nearestHeight(suits, from, top => units.every(({ design }) => canStand(studioCtx, design, heightUnder(studioCtx, design, top)))
    && hasRoom(studioCtx, input, { what, from, to: top, pieces }));
  return Math.abs(to - from) < .05 ? null : { what, from, to, suits, pieces };
}

/** One kitchen's worktop brought to `suits`, or as near it as every one of its cabinets goes. */
export function worktopStep(studioCtx: StudioContext, input: DrawingInput, kitchen: readonly DrawingPiece[], suits: number): HeightStep | null {
  const now = worktopOf(studioCtx, kitchen);
  return now && Math.abs(now.top - suits) >= .05 ? stepTo(studioCtx, input, 'worktop', now.units, now.top, suits) : null;
}

/** What a desk's or a bench's height follows, read from its preset; nothing for any other piece, and for a business's own
 * preset with a height of its own. */
export function followedHeight(studioCtx: StudioContext, design: EditorDesign): HeightFor | undefined {
  const preset = piecePreset(studioCtx, design.piecePreset);
  return preset?.ownSize?.h === undefined ? preset?.heightFor : undefined;
}

/** One desk or bench brought to `suits`, or as near it as it goes with what is in it. */
export function storageStep(studioCtx: StudioContext, input: DrawingInput, piece: DrawingPiece, suits: number): HeightStep | null {
  const what = followedHeight(studioCtx, piece.design);
  if (!what || !onFloor(piece) || hangsOnWall(piece.design) || Math.abs(piece.design.h - suits) < .05) return null;
  return stepTo(studioCtx, input, what, [piece], piece.design.h, suits);
}

/** What stands at another height than suits the person who uses it, where it is known who that is: each kitchen, then the
 * desks and the benches, those that go to one height for one user together. */
export function heightSteps(studioCtx: StudioContext, input: DrawingInput): HeightStep[] {
  const { person } = input, tall = person?.height;
  const steps = tall === undefined ? [] : kitchensOf(input).flatMap(kitchen => worktopStep(studioCtx, input, kitchen, workingHeight('worktop', tall)) ?? []);
  for (const piece of input.pieces) {
    const what = followedHeight(studioCtx, piece.design), best = what && suitedHeight(what, personFor(piece.design, person));
    const found = best === undefined ? null : storageStep(studioCtx, input, piece, best), user = pieceUser(piece.design), step = found && { ...found, ...user ? { user } : {} };
    if (!step) continue;
    const same = steps.findIndex(other => other.what === step.what && other.to === step.to && (other.user && userText(other.user)) === (user && userText(user)));
    if (same < 0) steps.push(step); else steps[same] = { ...steps[same]!, pieces: [...steps[same]!.pieces, piece.id] };
  }
  return steps;
}

/** The step that brings the kitchen, the desk or the bench piece `id` belongs to to `to`: what a finding's fix and an
 * agent's step name. Null where the piece follows no height or is there already. */
export function stepOfPiece(studioCtx: StudioContext, input: DrawingInput, id: number, to: number): HeightStep | null {
  const piece = input.pieces.find(p => p.id === id);
  if (!piece) return null;
  const what = followedHeight(studioCtx, piece.design);
  if (what) return onFloor(piece) && Math.abs(piece.design.h - to) >= .05 ? { what, from: piece.design.h, to, suits: to, pieces: [id] } : null;
  const now = worktopOf(studioCtx, kitchensOf(input).find(kitchen => kitchen.includes(piece)) ?? []);
  return now && Math.abs(now.top - to) >= .05 ? { what: 'worktop', from: now.top, to, suits: to, pieces: now.units.map(unit => unit.id) } : null;
}
