import { fixedPanelThroughMm, hardwareThicknessLimits, thicknessLimitText } from '../../construction/parameter-limits';
import { HINGE_ENTRY, NAIL_ENTRY, SLIDING_PROFILE_ENTRY, DRAWER_LOCK_ENTRY } from '../../hardware/hardware-registry';
import { pieceHardware } from '../../hardware/piece-hardware';
import { drawerBoxes } from '../../make/drawer-box';
import { getDecor } from '../../materials/decor-catalog';
import { resolveMaterials } from '../../materials/configured-materials';
import type { MountedBoard } from '../cabinet-boards';
import { cornerFaceWidths } from '../corner-widths';
import { isFrontBoard, piecefronts } from '../fronts';
import type { ManufacturingFinding } from '../manufacturing-validation';
import { pieceBoards } from '../unit-detail';
import type { PlacedPiece } from '../room-pieces';
import type { Rule } from './index';

export function hardwareThicknessFindings(piece: PlacedPiece, pieces: readonly PlacedPiece[], boards: readonly MountedBoard[]): ManufacturingFinding[] {
  const { design, mark } = piece;
  const entries = pieceHardware(design);
  if (!entries.length) return [];
  const fronts = piecefronts(design, cornerFaceWidths(piece, pieces)).fronts;
  const frontDecor = resolveMaterials(design).frontDecorId;
  const reported = new Set<string>();
  const out: ManufacturingFinding[] = [];
  boards.forEach((board, index) => {
    const { role } = board, isFront = board.stock === 'door' || board.stock === 'front';
    const front = isFront ? fronts.find(front => isFrontBoard(front, board)) : undefined;
    if (isFront && (front?.glass ?? getDecor(board.decorId ?? frontDecor).category === 'glass_mirror')) return;

    const measured = Number((board.cut.thickness * 10).toPrecision(12));
    const common = { severity: 'critical' as const, area: 'assembly' as const, marks: [mark],
      measured, at: { mark, board: index } };
    const hingeMax = HINGE_ENTRY.rules.boardThicknessMm.max;
    if (front?.opens === 'side' && !front.label && !front.own && hingeMax !== undefined && measured > hingeMax) {
      // Keep the existing hinged-leaf finding so drawings and the editor still identify it.
      out.push({ ...common, id: `leaf-thickness:${mark}:${index}`, limit: hingeMax,
        message: `${mark} ${board.name} is ${measured} mm thick`, rule: `The available hinges take up to ${hingeMax} mm board` });
      return;
    }

    // Framed sliders carry the profile around the infill. The track and damper carry the assembled frame.
    // The drawer bottom is grooved, with the lock on that bottom and the runner supporting the box sides.
    const mounted = role === 'sliding-infill' ? entries.filter(entry => entry === SLIDING_PROFILE_ENTRY)
      : role === 'sliding-door' ? entries.filter(entry => entry !== SLIDING_PROFILE_ENTRY)
      : role === 'drawer-bottom' ? entries.filter(entry => entry === DRAWER_LOCK_ENTRY)
      : role === 'drawer-box' ? entries.filter(entry => entry !== NAIL_ENTRY && entry !== DRAWER_LOCK_ENTRY)
      : entries;
    const target = role === 'drawer-bottom' ? 'drawer-box'
      : role === 'sliding-door' || role === 'sliding-infill' ? 'door'
      : role === 'fixed-front' ? 'front' : role === 'end-panel' ? undefined : role;
    const limits = hardwareThicknessLimits(mounted, target ? [target] : [], role === 'fixed-front' || role === 'end-panel' ? fixedPanelThroughMm(design) : undefined);
    const entry = measured < limits.min ? limits.lower : measured > limits.max ? limits.upper : undefined;
    if (!entry) return;
    const limit = measured < limits.min ? limits.min : limits.max;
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

export const hardwareThickness: Rule = (_input, pieces) => pieces.flatMap(piece => {
  const cut = pieceBoards(piece, pieces);
  return hardwareThicknessFindings(piece, pieces, [...cut, ...drawerBoxes(piece, cut)]);
});
