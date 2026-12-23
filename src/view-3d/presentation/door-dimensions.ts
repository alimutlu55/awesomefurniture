import { Vector3 } from 'three';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { doorFace } from '../../furniture/domain/drawings/fronts';
import { decorateMeasurementBadge } from '../../kit/presentation/components/measurement-badge';
import { lengthText, unitSuffix } from '../../kit/presentation/length-unit-state';
import { chosenLeaf, type createSelectionState } from '../../editing/presentation/selection-state.js';
import { doorFrontKey, type FrontMotionState } from './front-motion-state';

interface Label { visible?: boolean }
interface Ports {
  readonly studioCtx: StudioContext;
  /** A ruler between two points of the piece with its text (cabinet-layout-renderer.js). */
  readonly dimLine: (a: Vector3, b: Vector3, text: string, cls: string, axis: string) => HTMLElement;
  readonly renderState: { readonly labs: Label[]; readonly frontMotion: Pick<FrontMotionState, 'label'> };
  readonly selectionState: ReturnType<typeof createSelectionState>;
}

/** A chosen door's own width and height, on its edges, as a chosen drawer shows its own: never the room behind it. They
 * stand on the shut door, so they show only while it is shut; its name line keeps saying its size.
 * True while a door of the piece is chosen. */
export function createDoorDimensions({ studioCtx, dimLine, renderState, selectionState }: Ports) {
  requireStudioCtx(studioCtx, 'createDoorDimensions');
  return (piece: Pick<EditorCabinet, 'id' | 'state' | 'chosen'> | null): boolean => {
    const key = piece && chosenLeaf(selectionState, piece.id, piece.chosen), face = key ? doorFace(studioCtx, piece.state, key) : undefined;
    if (!key || !face) return false;
    const { id: wardrobe, state: design } = piece;
    const at = (x: number, y: number) => new Vector3(x - design.w / 2, y, design.d / 2), front = doorFrontKey(wardrobe, key);
    const mark = (a: Vector3, b: Vector3, letter: string, value: number, side: 'width' | 'height') => {
      const el = dimLine(a, b, letter + ' ' + lengthText(value) + unitSuffix(), 'lbl dim space-ruler item-dimension item-' + side, side === 'width' ? 'under' : side);
      decorateMeasurementBadge(el, { id: 'door-' + side, label: 'Door ' + side, value, orientation: side === 'width' ? 'horizontal' : 'vertical', readOnly: true });
      const drawn = renderState.labs[renderState.labs.length - 1];
      if (drawn) Object.defineProperty(drawn, 'visible', { get: () => renderState.frontMotion.label(front) === 'Open' });
    };
    mark(at(face.x0, face.y0), at(face.x1, face.y0), 'W', face.x1 - face.x0, 'width');
    mark(at(face.x1, face.y0), at(face.x1, face.y1), 'H', face.y1 - face.y0, 'height');
    return true;
  };
}
