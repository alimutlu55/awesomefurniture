import type { Board } from '../drawings/cabinet-boards';
import { INSERT_FIT } from '../wardrobe/drawer-inserts';
import { boxInside } from './drawer-insert-boards';
import type { MakePiece } from './make-parts';
import type { BuildDefect } from './make-verify';
import { thinAxis } from './make-measures';

/**
 * Whether the inserts standing in a piece's drawers can be put together and lifted out, for verifyPiece (make-verify.ts):
 * each divider stands on the drawer's bottom, clear of its walls and under their top, and wherever two cross, the slots
 * take away all they would share. From the boards alone.
 */
const EPS = 1e-4;
const mm = (cm: number) => Number((cm * 10).toPrecision(6));

/** The heights left of a divider at a place along it, from its lower edge up, its slots taken out. */
function leftOf(b: Board, x: number, z: number): [number, number][] {
  const cuts = (b.machining ?? []).filter(m => m.kind === 'slot' && x > Math.min(...m.outline.map(p => p.x)) - EPS && x < Math.max(...m.outline.map(p => p.x)) + EPS && z > m.z0 - EPS && z < m.z1 + EPS)
    .map(m => [Math.min(...m.outline.map(p => p.y)), Math.max(...m.outline.map(p => p.y))] as const).sort((a, c) => a[0] - c[0]);
  const out: [number, number][] = [];
  let y = b.y0;
  for (const [low, high] of cuts) { if (low > y + EPS) out.push([y, low]); y = Math.max(y, high); }
  if (b.y1 > y + EPS) out.push([y, b.y1]);
  return out;
}
/** How much of the height two crossing dividers would share, their slots cut: at the corners of where they cross. */
function shared(a: Board, b: Board): number {
  const xs = [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)], zs = [Math.max(a.z0, b.z0), Math.min(a.z1, b.z1)];
  if (xs[1]! - xs[0]! < EPS || zs[1]! - zs[0]! < EPS) return 0;
  return Math.max(...xs.flatMap(x => zs.flatMap(z => leftOf(a, x, z).flatMap(([p0, p1]) => leftOf(b, x, z).map(([q0, q1]) => Math.min(p1, q1) - Math.max(p0, q0))))), 0);
}

/** Every defect of the piece's drawer inserts; none for a piece without one. */
export function insertDefects(mp: MakePiece): BuildDefect[] {
  const why = 'An insert stands loose in its drawer: it lifts out.', out: BuildDefect[] = [], held = new Set(mp.drawers.flatMap(d => d.insert ?? []));
  mp.boards.forEach((b, board) => {
    if (b.stock === 'insert' && !held.has(board)) out.push({ kind: 'insert', board, what: `${b.name} stands in no drawer`, why });
  });
  for (const d of mp.drawers) {
    const inside = boxInside(mp.boards, d);
    for (const board of d.insert ?? []) {
      const b = mp.boards[board]!, fault = (what: string, rule: string, measured?: number, limit?: number) => out.push({ kind: 'insert', board, what: `${b.name} ${what}`, why: rule, measured, limit });
      const clear = Math.min(b.x0 - inside.x0, inside.x1 - b.x1, b.z0 - inside.z0, inside.z1 - b.z1);
      if (clear < INSERT_FIT.sideMm / 10 - EPS) fault('is too tight in its drawer to lift out', why, mm(clear), INSERT_FIT.sideMm);
      if (inside.y1 - b.y1 < INSERT_FIT.underTopMm / 10 - EPS) fault('stands too near the top of its drawer', why, mm(inside.y1 - b.y1), INSERT_FIT.underTopMm);
      if (Math.abs(b.y0 - inside.y0) > EPS) fault('does not stand on the bottom of its drawer', 'An insert stands on the drawer\'s bottom.', mm(b.y0 - inside.y0), 0);
      for (const other of d.insert ?? []) {
        const o = mp.boards[other]!, through = other > board ? shared(b, o) : 0;
        if (through > EPS) fault(`does not go past ${o.name}: no slot takes ${mm(through)} mm of it`, 'Where two dividers cross, the slot of each takes what is left of the other.', mm(through), 0);
      }
      // One crossing another holds it up; alone it would fall over.
      if (!d.insert!.some(k => thinAxis(mp.boards[k]!) !== thinAxis(b))) fault('has no slot with another in it', 'Loose dividers hold each other up.');
    }
  }
  return out;
}
