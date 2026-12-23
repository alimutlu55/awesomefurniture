import type { PlacedPiece } from '../../../../furniture/domain/placed-piece';
import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import { fixedPanelThroughMm, hardwareThicknessLimits, thicknessLimitText } from '../../../../furniture/domain/construction/parameter-limits';
import { CONFIRMAT_ENTRY, hardware, HINGE_ENTRY, NAIL_ENTRY, SLIDING_PROFILE_ENTRY, DRAWER_LOCK_ENTRY, RUNNER_ENTRY } from '../../../../catalogue/domain/hardware/hardware-registry';
import { pieceHardwareLimits } from '../../../../furniture/domain/hardware/piece-hardware';
import { resolveHinge } from '../../../../furniture/domain/wardrobe/hinges';
import { hingeDisplayName } from '../../../../furniture/domain/wardrobe/hinge-rules';
import { drawerBoxes } from '../../../../furniture/domain/boards/drawer-box';
import { confirmatHolds } from '../../../../build/domain/make-connectors';
import { isPane } from '../../../../catalogue/domain/materials/substrate';
import { resolveMaterials } from '../../../../catalogue/domain/materials/configured-materials';
import { isTrayFront } from '../../../../furniture/domain/wardrobe/shoe-tray';
import type { MountedBoard } from '../../../../furniture/domain/boards/cabinet-boards';
import { cornerFaceWidths } from '../../../../furniture/domain/boards/corner-widths';
import { isFrontBoard, piecefronts } from '../../../../furniture/domain/drawings/fronts';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/** Whether it goes right through its board from the outer face, and never into one from inside: as long as it is made, it
 * says how thick that board may be. What goes in from inside is as deep in a thick board as in a thin one. */
const goesThrough = (key: string) => {
  const holes = hardware(key)?.drilling ?? [];
  return holes.some(hole => hole.face === 'outside' && hole.depthMm === 0) && !holes.some(hole => hole.face === 'inside');
};

export function hardwareThicknessFindings(studioCtx: StudioContext, piece: PlacedPiece, pieces: readonly PlacedPiece[], boards: readonly MountedBoard[]): ManufacturingFinding[] {
  const { design, mark } = piece;
  const layout = piecefronts(studioCtx, design, cornerFaceWidths(studioCtx, piece, pieces));
  const entries = pieceHardwareLimits(studioCtx, design, layout);
  if (!entries.length) return [];
  const { fronts } = layout;
  const frontDecor = resolveMaterials(design).frontDecorId;
  const upright = boards.find(board => board.role === 'side');
  const reported = new Set<string>();
  const out: ManufacturingFinding[] = [];
  boards.forEach((board, index) => {
    // A hinge spacer is packing screwed to the face of an upright (hinge-spacers.ts, make-hardware.ts): no connector, hinge
    // or pin goes in it, and how thick it is follows from how far the hinges reach, so the hardware's boards do not bind it.
    if (board.name === 'Hinge spacer') return;
    const { role } = board, isFront = board.stock === 'door' || board.stock === 'front';
    const front = isFront ? fronts.find(front => isFrontBoard(front, board)) : undefined;
    // A pane of glass or mirror is clamped: no hinge or screw goes in it. A mirror on a carrier board is a board door.
    if (isFront && (front?.glass ?? isPane(studioCtx, board.decorId ?? frontDecor))) return;

    const measured = Number((board.cut.thickness * 10).toPrecision(12));
    const common = { severity: 'critical' as const, area: 'assembly' as const, marks: [mark],
      measured, at: { mark, board: index } };
    if (front?.opens === 'side' && !front.label && !front.own) {
      const leafHinge = resolveHinge(studioCtx, front, design, false, piece.sides);
      const hingeMax = leafHinge.boardThicknessMm?.max ?? HINGE_ENTRY.rules.boardThicknessMm.max;
      if (hingeMax !== undefined && measured > hingeMax) {
        // Keep the existing hinged-leaf finding so drawings and the editor still identify it.
        out.push({ ...common, id: `leaf-thickness:${mark}:${index}`, limit: hingeMax,
          message: `${mark} ${board.name} is ${measured} mm thick`,
          rule: leafHinge.boardThicknessMm
            ? `${hingeDisplayName(leafHinge)} takes up to ${hingeMax} mm board`
            : `The available hinges take up to ${hingeMax} mm board` });
        return;
      }
    }

    // Framed sliders carry the profile around the infill. The track and damper carry the assembled frame.
    // The drawer bottom is grooved, with the lock on that bottom and the runner supporting the box sides.
    // A shoe tray's own front is a drawer's front to its runner, not one of the walls it carries: the box is joined to it from behind.
    const trayFront = isTrayFront(board);
    const mounted = trayFront ? entries.filter(entry => entry.key === RUNNER_ENTRY.key)
      : role === 'sliding-infill' ? entries.filter(entry => entry.key === SLIDING_PROFILE_ENTRY.key)
      : role === 'sliding-door' ? entries.filter(entry => entry.key !== SLIDING_PROFILE_ENTRY.key)
      : role === 'drawer-bottom' ? entries.filter(entry => entry.key === DRAWER_LOCK_ENTRY.key)
      : role === 'drawer-box' ? entries.filter(entry => entry.key !== NAIL_ENTRY.key && entry.key !== DRAWER_LOCK_ENTRY.key)
      : entries;
    const target = trayFront ? 'front' : role === 'drawer-bottom' ? 'drawer-box'
      : role === 'sliding-door' || role === 'sliding-infill' ? 'door'
      : role === 'fixed-front' ? 'front' : role === 'end-panel' || role === 'filler' || role === 'batten' ? undefined : role;
    const limits = hardwareThicknessLimits(mounted, target ? [target] : [], role === 'fixed-front' || role === 'end-panel' ? fixedPanelThroughMm(studioCtx, design) : undefined);
    // A top of its own, thicker than the boards it lies on and than the screw is made for, is set on dowels from below, as
    // Make joins it (make-connectors.ts): only what goes right through it says how thick it may be at most.
    const { max, upper } = role === 'top' && upright && !confirmatHolds(board, upright)
      ? hardwareThicknessLimits(mounted.filter(({ key }) => key !== CONFIRMAT_ENTRY.key && goesThrough(key)), [target!]) : limits;
    const entry = measured < limits.min ? limits.lower : measured > max ? upper : undefined;
    if (!entry) return;
    const limit = measured < limits.min ? limits.min : max;
    // Whole wardrobe stock is shared by the carcass and plinth. Report each failed stock limit once.
    const stock = role === 'plinth' || role === 'top' || role === 'base' || role === 'side' || role === 'partition' ? 'carcass' : role;
    const key = `${stock}:${measured}:${limit}`;
    if (reported.has(key)) return;
    reported.add(key);
    out.push({ ...common, id: `hardware-thickness:${mark}:${index}:${entry.key}`, limit,
      message: `${mark} ${board.name} is ${measured} mm thick`,
      rule: `${entry.key}${entry.sizeLabel ? ' ' + entry.sizeLabel : ''} takes ${thicknessLimitText(entry)} board` });
  });
  return out;
}

export const hardwareThickness: Rule = (studioCtx: StudioContext, _input, pieces) => pieces.flatMap(piece => {
  const cut = pieceBoards(studioCtx, piece, pieces);
  return hardwareThicknessFindings(studioCtx, piece, pieces, [...cut, ...drawerBoxes(studioCtx, piece, cut)]);
});
