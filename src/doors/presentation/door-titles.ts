import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { DOOR_LIMITS } from '../../furniture/domain/wardrobe/door-leaf';
import { doorFace, hungFrontAt } from '../../furniture/domain/drawings/fronts';
import { doorAt } from '../../furniture/domain/wardrobe/door-shaping';
import { doorFault } from '../domain/door-offers';
import { frontLeafCount } from '../../furniture/domain/part-capabilities';
import { lengthText, lengthWithUnit, unitSuffix } from '../../kit/presentation/length-unit-state';
import type { PlacingBoard } from './door-mode.ports';
import type { ToolbarTitle } from '../../kit/presentation/toolbar-head';

/**
 * What the bar's name line says of a piece's doors: a chosen door and its size (in red when it
 * has become too large to hang true), a board being placed and what it leaves each side.
 */
export function createDoorsTitle({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDoorsTitle');
  return function doorsTitle(design: EditorDesign, widths: readonly number[], selection: 'placing' | 'leaf', key: string | null, board: PlacingBoard | null): ToolbarTitle {
    // Whole centimetres are what a person calls a door by; in another unit it is said exactly.
    const said = (cm: number) => unitSuffix().trim() === 'cm' ? Math.round(cm) : cm, size = (cm: number) => lengthWithUnit(said(cm));
    if (selection === 'placing' && board) {
      const [first, second] = board.sides, [one, other] = board.kind === 'divider' ? ['left', 'right'] : ['below', 'above'];
      return { name: board.kind === 'divider' ? 'Divider' : 'Shelf', detail: `${size(first.size)} ${one}, ${size(second.size)} ${other}` };
    }
    if (!key) return { name: 'Door', up: true };
    const face = doorFace(studioCtx, design, key), sizes = face && lengthText(said(face.x1 - face.x0)) + ' × ' + lengthText(said(face.y1 - face.y0)) + unitSuffix();
    if (key.startsWith('sliding:')) return { name: 'Door', detail: sizes, up: true };
    const front = hungFrontAt(studioCtx, design, key), of = front ? frontLeafCount(front, key) : 1, door = doorAt(studioCtx, design, widths, key);
    const fault = door && (front?.type ?? 'hinged') === 'hinged' ? doorFault(studioCtx, design, door) : undefined;
    if (fault) return { name: of > 1 ? of + ' doors' : 'Door', up: true, bad: true, detail: fault.problem === 'wide'
      ? `${size(fault.size)} ${of > 1 ? 'each' : 'wide'}, ${size(DOOR_LIMITS.width)} at most` : `${size(fault.size)} tall, ${size(DOOR_LIMITS.height)} at most` };
    return { name: of > 1 ? of + ' doors' : 'Door', detail: !sizes ? undefined : of > 1 ? sizes + ' each' : front!.hinge ? `${sizes}, hinges ${front!.hinge}` : sizes, up: true };
  };
}
