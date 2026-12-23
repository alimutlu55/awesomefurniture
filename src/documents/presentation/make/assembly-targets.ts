import type { Vec3 } from '../../../basics/domain/geometry/vec3';
import type { MakePiece } from '../../../build/domain/make-parts';
import { drawerBoardOffset, runnerTravel } from '../../../build/domain/drawer-installation';
import { installWindow, posePoint } from '../../../build/domain/drawer-film';
import { slidingFilm } from '../../../build/domain/sliding-film';
import { entryOf, WAIT } from '../../../build/domain/make-fixing';
import { drillAt, fittedAt, fixingNow, seeThrough, type Playhead, type Timeline } from '../../../build/domain/make-timeline';
import type { AssemblyTarget } from './assembly-visibility';

/** The fittings that build a drawer box or hold it on its runners (drawer-box.ts): the box's front is no finished face then. */
const BOX_PURPOSES: ReadonlySet<string> = new Set(['box-front', 'box-sides', 'box-back', 'drawer-plate', 'drawer-lock', 'drawer-front']);

/** Visibility is assessed for the active hardware, not every component in a chapter. */
export function assemblyTargets(piece: MakePiece, tl: Timeline, ph: Playhead, floor = 0): AssemblyTarget[] {
  const targets: AssemblyTarget[] = [], fixing = fixingNow(tl, ph);
  for (const i of fixing?.items ?? []) {
    const e = entryOf(piece, i);
    if (!e || e.board === null) continue;
    const progress = fittedAt(tl, ph, i, piece.fittings[i]!.kind);
    if (progress === null) continue;
    const purpose = piece.fittings[i]!.purpose ?? '';
    const throughFronts = BOX_PURPOSES.has(purpose);
    const plate = purpose === 'drawer-plate';
    const pull = plate ? runnerTravel(piece, tl, ph, e.board) : 0;
    // Probe just outside the entry face, so a visible screw does not fade the board supporting it.
    for (const distance of [.2, Math.max(.2, WAIT * (1 - progress) ** 3)])
      targets.push({
        board: e.board,
        at: [e.at[0] - e.dir[0] * distance, e.at[1] - e.dir[1] * distance, e.at[2] + pull - e.dir[2] * distance],
        throughFronts,
        ...(plate ? { inPiece: true } : {}),
      });
  }
  if (!fixing) piece.holes.forEach((h, i) => {
    if (drillAt(tl, ph, i) === null) return;
    const throughFronts = piece.boards[h.board]?.note === 'drawer box' || piece.boards[h.board]?.stock === 'front';
    targets.push({ board: h.board, at: h.at.map((v, k) => v - (h.axis === k ? h.sign * .2 : 0)) as unknown as Vec3, throughFronts });
  });
  // While a door clips on, expose only panels hiding its hinge cups and arms from this camera.
  piece.fittings.forEach(f => {
    const board = f.boards[0];
    if (f.kind === 'hinge' && board !== undefined && seeThrough(tl, ph, board))
      targets.push({ board, at: [f.at[0], f.at[1], f.at[2] - .2] });
  });
  if (piece.steps[ph.step]?.stage === 'drawers' && !fixing) {
    (piece.drawers ?? []).forEach((drawer, j) => {
      const win = installWindow(piece, tl, j);
      if (!win || ph.t < win[0] || ph.t > win[1]) return;
      drawer.sides.forEach((id, k) => {
        const b = piece.boards[id]!;
        for (const z of [b.z0 + 5, b.z1 - 5]) targets.push({ board: id, at: [k === 0 ? b.x0 - .2 : b.x1 + .2, b.y0 + 2, z] });
      });
    });
  }
  if (piece.steps[ph.step]?.stage === 'drawer-test') {
    const runners = piece.fittings.filter(f => f.runner), phase = tl.steps[ph.step]!.place;
    const fraction = Math.max(0, Math.min(.999, (ph.t - phase[0]) / (phase[1] - phase[0])));
    const runner = runners[Math.floor(fraction * runners.length)];
    // A completed/closed drawer is the finished product, not an internal mechanism demonstration.
    // The chapter can remain selected after its motion ends (including the film's final frame).
    const moving = runner?.runner?.moving ?? [], first = moving[0];
    if (first !== undefined && drawerBoardOffset(piece, tl, ph, first)[2] > .05) moving.forEach((id, k) => {
      const b = piece.boards[id]!;
      if (b.stock === 'front') return;
      for (const z of [b.z0 + 5, b.z1 - 5]) targets.push({ board: id, at: [k === 0 ? b.x0 - .2 : b.x1 + .2, b.y0 + 3.2, z] });
    });
  }
  // For cargo pull-out units: while runners, chassis, baskets, or travel test are active,
  // ensure any intervening carcass side panel between camera and interior mechanism becomes cutaway!
  const currentStage = piece.steps[ph.step]?.stage;
  const sliding = piece.sliding;
  if (sliding && currentStage === 'sliding-tracks') {
    const head = ph.place < .48, host = piece.boards.findIndex(b => b.name === (head ? 'Top' : 'Base'));
    for (const cut of sliding.cuts.filter(c => c.at === (head ? 'head' : 'floor'))) {
      const y = head ? sliding.opening.top - .2 : sliding.opening.floor + .2;
      for (const fraction of [.2, .5, .8]) targets.push({
        board: host, inPiece: true, at: [cut.x0 + (cut.x1 - cut.x0) * fraction, y, (cut.z0 + cut.z1) / 2],
      });
    }
  }
  if (sliding && (currentStage === 'sliding-hang' || currentStage === 'sliding-adjust') && ph.place < 1) {
    const count = sliding.leaves.length, order = [...sliding.leaves];
    if (currentStage === 'sliding-hang') order.sort((a, b) => b.track - a.track || a.index - b.index);
    const leaf = order[Math.floor(ph.place * count)]!;
    const bottom = currentStage === 'sliding-adjust' && sliding.setup.system.carriage === 'bottom';
    if (currentStage === 'sliding-adjust' || ph.place * count % 1 > .44) {
      const state = slidingFilm(sliding, currentStage, ph.place, floor).leaves[leaf.index]!;
      const y = bottom ? leaf.y0 - .2 : leaf.y1 + .2;
      for (const x of [leaf.x0 + 8, leaf.x1 - 8]) {
        targets.push({ board: leaf.boards[0]!, inPiece: true, throughFronts: true, at: posePoint(state.pose, [x, y, leaf.z]) });
      }
    }
  }
  const isCargoStep = currentStage === 'drawer-runners' || currentStage === 'cargo-frame' || currentStage === 'cargo-baskets'
    || currentStage === 'drawers' || currentStage === 'fronts' || currentStage === 'drawer-test';
  const hasCargo = piece.fittings.some(f => f.size?.includes('cargo'));
  if (isCargoStep && hasCargo) {
    const sideBoards = piece.boards
      .map((b, i) => ({ b, i }))
      .filter(({ b }) => b.stock === 'carcass' && b.x1 - b.x0 < 4 && b.y1 - b.y0 > 40);
    const midY = piece.size.h / 2, midZ = piece.size.d / 2;
    for (const { b, i } of sideBoards) {
      const innerX = b.x0 < piece.size.w / 2 ? b.x1 + 1 : b.x0 - 1;
      targets.push(
        { board: i, at: [innerX, midY, midZ] },
        { board: i, at: [innerX, midY * 0.4, midZ] },
        { board: i, at: [innerX, midY * 1.5, midZ] },
        { board: i, at: [innerX, midY, piece.size.d * 0.25] },
        { board: i, at: [innerX, midY, piece.size.d * 0.75] }
      );
    }
  }
  return targets;
}
