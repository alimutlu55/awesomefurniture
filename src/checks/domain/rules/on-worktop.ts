import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { roomUnder } from '../../../build/domain/fit/room-under';
import { isWorktopFixture, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { type WorktopEdge, type WorktopStand, hasBoardRound, leastBoard, onWorktop, shortEdges, turnOn, worktopStand, worktopsOf } from '../../../layout/domain/kitchen/on-worktop';
import { placeFor } from '../../../layout/domain/kitchen/worktop-places';
import { hobsBeside } from '../practice/practice-rules';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { BuildModel } from '../../../build/domain/build-model';
import { type EngineFinding, type Fix, showPiece } from './engine-rules';
import { roomOutline } from './room-outline';

/**
 * A sink or hob off its worktop (kitchen/on-worktop.ts), in an old project or a design made elsewhere: the editor and a
 * design spec never leave one there. It is let into a cut-out, so one with no worktop under its whole rim cannot be built
 * and blocks; so does one with no room for it in the cabinet under it, whose own faults the fit proof lists. One with little
 * board beside it can be built, and is a warning. A hob with little at its side is the planning rule
 * `beside-hob`'s, which asks for more there. Part of the buildability pack.
 */
const cm = (value: number) => Math.round(value * 10) / 10;
const EDGE: Readonly<Record<WorktopEdge, string>> = { left: 'end', right: 'end', back: 'back', front: 'front' };
const SIDE: Readonly<Record<WorktopEdge, string>> = { left: 'beside', right: 'beside', back: 'behind', front: 'in front of' };

/** What is wrong with where it stands, and by how much. */
function whatIsWrong({ top, board, lift }: WorktopStand): { readonly what: string; readonly off?: number } {
  if (!top) return { what: 'stands on no worktop' };
  const past = (Object.keys(EDGE) as WorktopEdge[]).sort((a, b) => board[a] - board[b])[0]!;
  if (board[past] < 0) return { what: `hangs ${cm(-board[past])} cm past the ${EDGE[past]} of the worktop`, off: -board[past] };
  return { what: lift > 0 ? `stands ${cm(lift)} cm over its worktop` : `stands ${cm(-lift)} cm inside its worktop`, off: Math.abs(lift) };
}

export function worktopFindings(studioCtx: StudioContext, model: BuildModel): EngineFinding[] {
  const fixtures = model.placed.filter(p => isWorktopFixture(p.design));
  if (!fixtures.length) return [];
  const poseOf = (p: PlacedPiece) => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design });
  const units = model.placed.map(poseOf), tops = worktopsOf(studioCtx, units, true), room = roomUnder(studioCtx, model.placed);
  const told = fixtures.some(p => p.fixture === 'hob') ? hobsBeside(roomOutline(studioCtx, model)) : new Set<number>();
  return fixtures.flatMap((p): EngineFinding[] => {
    const fixture = poseOf(p), stand = worktopStand(tops, fixture);
    const stands = hasBoardRound(stand);
    if (stands && room(fixture)) return [];
    const noun = kitchenUnit(p.design.unit).name.toLowerCase(), place = placeFor(studioCtx, tops, fixture, units, { turn: turnOn(tops, fixture) }, room);
    const narrower = place && place.w < p.design.w ? place.w : undefined, width = narrower === undefined ? '' : `, ${narrower} cm wide`;
    const fix: Fix = !place ? { label: 'Put a cabinet under it', action: { kind: 'cabinet-under', piece: p.id } }
      : { label: stands ? `Put it where it has room${width}` : `Move it onto the worktop${width}`,
        action: { kind: 'onto-worktop', piece: p.id, place: { x: cm(place.x), z: cm(place.z), turn: place.angle }, ...(narrower === undefined ? {} : { width: narrower }) } };
    const about = { pack: 'buildability' as const, piece: p.id, mark: p.mark };
    if (stands) return [{ ...about, id: 'buildability:no-room-under:' + p.mark, severity: 'blocking', title: `${p.mark}: the ${noun} has no room in the cabinet under it`,
      why: `A ${noun} hangs through the worktop into the cabinet under it, and parts of that cabinet are in its way.`, fixes: [fix, showPiece(p.id)] }];
    if (onWorktop(stand)) {
      const edge = shortEdges(stand).filter(e => !told.has(p.id) || e === 'front' || e === 'back').sort((a, b) => stand.board[a] - stand.board[b])[0];
      if (!edge) return [];
      const left = Math.max(0, stand.board[edge]);
      return [{ ...about, id: 'buildability:worktop-edge:' + p.mark, severity: 'warning', title: `${p.mark}: the ${noun} has only ${cm(left)} cm of worktop ${SIDE[edge]} it`,
        why: `A cut-out close to the worktop's edge leaves a thin strip of board that breaks. Leave ${leastBoard()} cm or more, to confirm with the workshop that cuts it.`,
        measured: { value: Math.round(left * 10), unit: 'mm' }, limit: { value: leastBoard() * 10, unit: 'mm' }, fixes: [fix, showPiece(p.id)] }];
    }
    const { what, off } = whatIsWrong(stand);
    return [{ ...about, id: 'buildability:off-worktop:' + p.mark, severity: 'blocking', title: `${p.mark}: the ${noun} ${what}`,
      why: `A ${noun} is let into a cut-out in the worktop, so its whole rim needs worktop under it.`,
      ...(off === undefined ? {} : { measured: { value: Math.round(off * 10), unit: 'mm' as const } }), fixes: [fix, showPiece(p.id)] }];
  });
}
