import { thinAxis, tiltOf } from '../../furniture/domain/boards/board-measures';
import type { Vec3 } from '../../basics/domain/geometry/vec3';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import type { MakePiece } from './make-parts';
import { benchRoom, matArea } from './drawer-film';
import { entryOf, FITTED_BEFORE } from './make-fixing';

/**
 * Where each board waits before it goes in: lying flat on the floor in front of the piece, in the order they are
 * needed, in rows, as parts come out of the box. Centimetres in the piece's frame (y from the piece's own floor line,
 * so a hung unit's parts lie `floor` below it). `tilt` levels a sloped board (a turn about z, first); `lie` turns the
 * board flat: a quarter turn about x or z (the other way round when `flip`, or turned over when it already lies flat),
 * then about y when that puts its length across the room.
 */
export interface Staged {
  readonly at: Vec3; readonly lie: 'x' | 'z' | null; readonly spin: boolean; readonly size: Vec3; readonly tilt: number; readonly flip: boolean;
}

/** Parts lie this far apart: more than a fastener waits from its hole (WAIT) and its length, so one waiting to go into a
 * board's end waits in the clear, not inside the next board. */
const GAP = 16, FRONT = 30;
/** How wide the drawer parts' rows beside the mat run, cm. */
const BESIDE = 260;

/** A board's size lying flat: [across the room, thickness, front to back], and how it is turned to lie so. */
export function lyingFlat(b: Board, flip = false) {
  const e = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0] as const, thin = thinAxis(b), tilt = -tiltOf(b);
  // Thin across (a side): a quarter turn about z lays it down, its height along x. Thin front to back (a back, a
  // door): a quarter turn about x, its height going back. Thin upright (a shelf): it already lies flat; a sloped top
  // once it is levelled, as long as its slope and as thick as it is cut.
  const [w, t, d] = tilt ? [b.cut.length, b.cut.thickness, e[2]] : thin === 'x' ? [e[1], e[0], e[2]] : thin === 'z' ? [e[0], e[2], e[1]] : [e[0], e[1], e[2]];
  const spin = d > w;
  return { lie: tilt ? null : thin === 'x' ? 'z' as const : thin === 'z' ? 'x' as const : null, spin, size: (spin ? [d, t, w] : [w, t, d]) as Vec3, tilt, flip };
}

/** Which way up board `i` lies: the face it is drilled from and has bolts, dowels or hinges put into turned up, so all of
 * that goes in from above (what goes in before the boards come together counts most). */
function flipped(piece: MakePiece, i: number) {
  const b = piece.boards[i]!, along = (axis: number, sign: number): Vec3 => [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0];
  const ways: [Vec3, number][] = piece.holes.filter(h => h.board === i).map(h => [along(h.axis, h.sign), 1]);
  piece.fittings.forEach((f, k) => {
    const e = FITTED_BEFORE.has(f.kind) ? entryOf(piece, k) : null;
    if (e && e.board === i) ways.push([e.dir, 10]);
  });
  const down = (flip: boolean) => { const s = { ...lyingFlat(b, flip), at: [0, 0, 0] as Vec3 }; return ways.reduce((m, [v, w]) => m + (lyingDir(s, v)[1] < -.5 ? w : 0), 0); };
  return down(true) > down(false);
}

/** `clear` keeps the floor in front of the piece free that far out: where its carcass lies while it is built lying down. */
export function stagingLayout(piece: MakePiece, floor = 0, clear = 0): Staged[] {
  const order = piece.steps.flatMap(s => s.boards), out: Staged[] = piece.boards.map(() => ({ at: [0, 0, 0], lie: null, spin: false, size: [0, 0, 0], tilt: 0, flip: false }));
  const span = Math.max(piece.size.w * 1.6, 240), x0 = piece.size.w / 2 - span / 2;
  // Beyond the mat the drawer boxes are built on (drawer-film.ts), when there is one.
  let x = x0, z = piece.size.d + FRONT + benchRoom(piece) + clear, row = 0;
  // A drawer box's parts lie beside the mat they are built on, in rows of their own, not out among the carcass's.
  const box = new Set((piece.drawers ?? []).flatMap(d => [d.front, d.bottom, d.back, ...d.sides])), mat = matArea(piece, floor);
  // To the right of the rows the carcass's parts lie in, level with the mat.
  const bx0 = Math.max(mat ? mat.x1 : 0, x0 + span) + GAP;
  let bx = bx0, bz = mat ? mat.z0 : 0, brow = 0;
  // Each drawer's parts together, in the order the drawers are built: its front and bottom in one row, its sides and back
  // in the next, so what one chapter takes of a drawer lies side by side.
  const drawerOf = (i: number) => (piece.drawers ?? []).findIndex(d => [d.front, d.bottom, d.back, ...d.sides].includes(i));
  const first = (i: number) => piece.steps.find(st => st.boards.includes(i))?.stage === 'drawer-boxes';
  const boxOrder = order.filter(i => box.has(i)).sort((a, b) => drawerOf(a) - drawerOf(b) || Number(first(b)) - Number(first(a)));
  let lastDrawer = -1, lastFirst = false;
  for (const i of [...order.filter(i => !box.has(i)), ...boxOrder]) {
    const flat = lyingFlat(piece.boards[i]!, flipped(piece, i)), [w, t, d] = flat.size;
    if (mat && box.has(i)) {
      const next = lastDrawer >= 0 && (drawerOf(i) !== lastDrawer || lastFirst !== first(i));
      lastDrawer = drawerOf(i); lastFirst = first(i);
      if (bx > bx0 && (next || bx + w > bx0 + BESIDE)) { bx = bx0; bz += brow + GAP; brow = 0; }
      out[i] = { ...flat, at: [bx + w / 2, floor + t / 2, bz + d / 2] };
      bx += w + GAP; brow = Math.max(brow, d);
      continue;
    }
    if (x > x0 && x + w > x0 + span) { x = x0; z += row + GAP; row = 0; }
    out[i] = { ...flat, at: [x + w / 2, floor + t / 2, z + d / 2] };
    x += w + GAP; row = Math.max(row, d);
  }
  return out;
}

/** Floor staging positions for major hardware mechanisms (runners, cargo chassis, baskets, brackets). */
export function hardwareStagingLayout(piece: MakePiece, stagedBoards: readonly Staged[], floor = 0): Map<number, Staged> {
  const map = new Map<number, Staged>();
  const cargoFittings = piece.fittings
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => f.kind === 'runner'
      || (f.size?.includes('cargo') && (f.kind === 'support' || f.kind === 'rail' || f.kind === 'bracket' || f.kind === 'plate')));
  if (!cargoFittings.length) return map;

  const maxZ = stagedBoards.length ? Math.max(...stagedBoards.map(s => s.at[2] + s.size[2] / 2)) : piece.size.d + FRONT;
  const minX = stagedBoards.length ? Math.min(...stagedBoards.map(s => s.at[0] - s.size[0] / 2)) : 0;
  let x = minX, z = maxZ + GAP * 1.5;

  for (const { f, i } of cargoFittings) {
    let size: Vec3 = [15, 3, 50];
    if (f.kind === 'runner') size = [12, 4, Number(f.size) / 10 || 50];
    else if (f.kind === 'support' && f.size?.includes('cargo frame')) size = [20, 4, piece.size.d - 6];
    else if (f.kind === 'rail' && f.size?.includes('cargo basket')) size = [22, 10, piece.size.d - 10];
    else if ((f.kind === 'bracket' || f.kind === 'plate') && f.size?.includes('cargo')) size = [8, 4, 8];

    const [w, t, d] = size;
    map.set(i, {
      at: [x + w / 2, floor + t / 2, z + d / 2],
      lie: null,
      spin: false,
      size,
      tilt: 0,
      flip: false,
    });
    x += w + GAP;
  }
  return map;
}

/** A direction of a board as it stands built, turned as the board lies flat: levelled, then a quarter turn about x
 * takes y to z and z down, one about z takes x up (the other way round when flipped; a flipped flat board is turned
 * over), and the spin about y takes z to x. */
export function lyingDir(staged: Staged, v: Vec3): Vec3 {
  let [x, y, z] = v;
  const c = Math.cos(staged.tilt), s = Math.sin(staged.tilt);
  [x, y] = [x * c - y * s, x * s + y * c];
  if (staged.lie === 'x') [y, z] = staged.flip ? [z, -y] : [-z, y];
  else if (staged.lie === 'z') [x, y] = staged.flip ? [y, -x] : [-y, x];
  else if (staged.flip) [y, z] = [-y, -z];
  if (staged.spin) [x, z] = [z, -x];
  return [x, y, z];
}
/** Where a point of a board (in the piece's frame, as it stands built) is while the board waits lying flat. */
export function lyingPoint(board: Board, staged: Staged, p: Vec3): Vec3 {
  const v = lyingDir(staged, [p[0] - (board.x0 + board.x1) / 2, p[1] - (board.y0 + board.y1) / 2, p[2] - (board.z0 + board.z1) / 2]);
  return [staged.at[0] + v[0], staged.at[1] + v[1], staged.at[2] + v[2]];
}
