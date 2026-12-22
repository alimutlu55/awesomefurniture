import type { DrawingInput, DrawingPiece } from '../drawings/room-pieces';
import type { HeightFor } from '../ergonomics/working-heights';
import { piecePreset } from '../furniture/piece-presets';
import { standsInRuns } from '../furniture/furniture';
import { atPresetHeight } from '../kitchen/kitchen-design';
import { isWorktopFixture, kitchenUnit } from '../kitchen/kitchen-units';
import { unitAxes } from '../kitchen/kitchen-runs';
import { worktopThickness } from '../materials/configured-materials';
import { planRooms, roomHolding } from '../studio/room-polygons';
import { roomHeight } from '../studio/studio';
import type { EditorDesign } from '../wardrobe/editor-design';
import { hungAt, nearestStand, suitedStorageSize, suitedWorktop, worktopOn } from './suited-height';

import type { StudioContext } from './studio-context';
/**
 * How high what already stands in a room should be for the person who uses it (ergonomics/working-heights.ts): each kitchen
 * as one thing (every cabinet under its worktop takes the new height, and the sink, the hob and what hangs over it move
 * with it), each desk and each bench. Done by application/commands/height-fit.ts.
 */
export interface HeightStep {
  readonly what: HeightFor;
  /** How high it is now, and the height that suits the person (cm over the floor; a kitchen's: the top of its worktop). */
  readonly from: number; readonly to: number;
  /** The pieces that take another height. */
  readonly pieces: readonly number[];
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

/** What stands at another height than suits a person this tall: each kitchen, then the desks and the benches. */
export function heightSteps(studioCtx: StudioContext, input: DrawingInput, person: number): HeightStep[] {
  const steps: HeightStep[] = [], worktop = suitedWorktop(studioCtx, person);
  for (const kitchen of kitchensOf(input)) {
    const now = worktopOf(studioCtx, kitchen);
    if (now && Math.abs(now.top - worktop) >= .05) steps.push({ what: 'worktop', from: now.top, to: worktop, pieces: now.units.map(piece => piece.id) });
  }
  for (const { id, design } of input.pieces.filter(onFloor)) {
    const preset = piecePreset(studioCtx, design.piecePreset);
    if (!preset?.heightFor || preset.ownSize?.h !== undefined) continue;
    const to = suitedStorageSize(studioCtx, preset.id, person).h, same = steps.findIndex(step => step.what === preset.heightFor && step.to === to);
    if (Math.abs(design.h - to) < .05) continue;
    if (same < 0) steps.push({ what: preset.heightFor, from: design.h, to, pieces: [id] });
    else steps[same] = { ...steps[same]!, pieces: [...steps[same]!.pieces, id] };
  }
  return steps;
}
