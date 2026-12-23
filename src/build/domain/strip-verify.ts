import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { FRONT_REVEAL_MM } from '../../furniture/domain/wardrobe/front-values';
import { screwLength } from './make-fixings';
import type { MakePiece } from './make-parts';
import { inDriversWay } from './make-sequence';
import type { BuildDefect } from './make-verify';
import { STRIP_HOLD_MM, boardsInPlace } from './strip-joints';

/**
 * Whether a piece's filler strips can be built and put on, for verifyPiece (make-verify.ts): each is cut to its gap and
 * what is cut away of it on site; the strip is glued to its batten and the batten screwed on at two points or more; each
 * screw holds in the batten without coming out of it, and a driver reaches it from inside the piece as it stands.
 */

/** The widest gap there is between two doors, and so between a door and a strip, centimetres. */
const DOOR_GAP = FRONT_REVEAL_MM.max / 10;
const mm = (cm: number) => Number((cm * 10).toPrecision(12));
const INSIDE = 'A filler strip is screwed on from inside the piece, where a driver reaches.';

/** A strip's cutting width against the place it fills: the gap beside a door takes up to a door gap of it. */
function cutWidth(b: Board, board: number): BuildDefect[] {
  if (b.strip?.over === undefined || b.outline) return [];
  const wide = Math.min(b.x1 - b.x0, b.y1 - b.y0), spare = b.cut.width - b.strip.over - wide;
  if (spare >= -1e-7 && spare <= DOOR_GAP + 1e-7) return [];
  return [{ kind: 'cut-size', board, measured: mm(spare), limit: mm(DOOR_GAP), why: 'A filler strip is cut to its gap and the part that is cut away to the wall.',
    what: `${b.name} is cut ${mm(b.cut.width)} mm wide for a place ${mm(wide)} mm wide` }];
}

function held(mp: MakePiece, b: Board, board: number): BuildDefect[] {
  const face = b.strip!.part === 'face', holds = mp.fittings.filter(f => f.boards.includes(board) && (face ? f.kind === 'dowel' : f.purpose === 'strip-fixing')).length;
  if (holds >= 2) return [];
  return [{ kind: 'unheld', board, what: b.name + (face ? ' is not glued to its batten' : ' cannot be screwed on from inside'),
    why: face ? 'A filler strip is glued to the batten behind it.' : INSIDE }];
}

/** Every defect of the piece's filler strips; none for a piece without one. */
export function stripDefects(mp: MakePiece): BuildDefect[] {
  const out = mp.boards.flatMap((b, i) => b.strip ? [...cutWidth(b, i), ...held(mp, b, i)] : []);
  if (!mp.boards.some(b => b.strip)) return out;
  const fixed = boardsInPlace(mp.boards, new Set(mp.drawers.flatMap(d => [d.front, ...d.sides, d.back, d.bottom])));
  mp.fittings.forEach((f, i) => {
    if (f.purpose !== 'strip-fixing') return;
    const board = f.boards[1]!, on = mp.boards[f.boards[0]!]!, batten = mp.boards[board]!;
    const hold = Number(((screwLength(f.size ?? '') ?? 0) - mm(on.cut.thickness)).toPrecision(6)), room = mm(batten.cut.thickness) - STRIP_HOLD_MM.wall;
    if (hold > room || hold < STRIP_HOLD_MM.least) out.push({ kind: 'fastener', board, measured: hold, limit: hold > room ? room : STRIP_HOLD_MM.least,
      what: `A ${f.size} screw stands ${hold} mm in ${batten.name}`, why: `A screw holds from ${STRIP_HOLD_MM.least} mm of thread and stays inside the batten it is driven into.` });
    const head = mp.holes.find(h => h.of === i && h.depth === 0), inWay = head && fixed.find(b => b !== on && inDriversWay(b, head.at, head.axis, -head.sign as 1 | -1));
    if (!head || inWay) out.push({ kind: 'joint', board, why: INSIDE,
      what: `A screw into ${batten.name}` + (inWay ? ` cannot be reached: ${inWay.name} stands in the way` : ' has no hole set out for it') });
  });
  return out;
}
