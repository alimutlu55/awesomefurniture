import type { EditorDesign } from '../wardrobe/editor-design';
import { cabinetBoards, type Board } from './cabinet-boards';
import { innerFrontBehindDoor } from './fronts';

/**
 * A wardrobe's or storage piece's drawer fronts as Make cuts them (cabinetBoards: after the stack's reveal, the hinge
 * spacers and the side gaps), with whether each is on show or behind closed doors (a plain board with a finger grip). The
 * one rectangle the 3D view, Make, the hardware list and the piece's hardware decide a drawer front's style on
 * (made-fronts.ts). Centimetres, from the piece's left face and the floor.
 */
export function drawerFronts(design: EditorDesign): readonly (Board & { readonly behindDoor: boolean })[] {
  return cabinetBoards(design).filter(b => b.name === 'Drawer front' && b.kind).map(b => ({ ...b, behindDoor: innerFrontBehindDoor(design, { k: b.kind! }) }));
}
